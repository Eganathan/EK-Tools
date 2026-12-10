// The browser tools run the same pure code in the page and here. These tests build small pictures with hidden details by hand,
// clean them, and check what is gone and what must stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, detect, readExif } from '../static/browser/remove-location-data/logic.mjs';

const u16 = n => [n & 255, n >> 8], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const entry = (tag, type, count, value) => [...u16(tag), ...u16(type), ...u32(count), ...value];
const ascii = s => [...s].map(c => c.charCodeAt(0)).concat(0);
// A little-endian TIFF with: Make, Orientation, a pointer to a GPS block (51.5 N, 0.25 W).
function exifTiff({ orientation = 6, gps = true } = {}) {
  const make = ascii('Acme');                                   // 5 bytes, stored after the tables
  const ifd0Count = gps ? 3 : 2, ifd0Size = 2 + ifd0Count * 12 + 4;
  const makeAt = 8 + ifd0Size, gpsAt = makeAt + make.length + (make.length % 2);
  const gpsIfd = [], gpsEntries = 4, gpsSize = 2 + gpsEntries * 12 + 4, dataAt = gpsAt + gpsSize;
  const rat = (a, b = 1) => [...u32(a), ...u32(b)];
  const lat = [...rat(51), ...rat(30), ...rat(0)], lon = [...rat(0), ...rat(15), ...rat(0)];
  gpsIfd.push(...u16(gpsEntries),
    ...entry(1, 2, 2, [78, 0, 0, 0]), ...entry(2, 5, 3, u32(dataAt)), ...entry(3, 2, 2, [87, 0, 0, 0]), ...entry(4, 5, 3, u32(dataAt + 24)), ...u32(0));
  const ifd0 = [...u16(ifd0Count), ...entry(0x010f, 2, make.length, u32(makeAt)), ...entry(0x0112, 3, 1, [...u16(orientation), 0, 0])];
  if (gps) ifd0.push(...entry(0x8825, 4, 1, u32(gpsAt)));
  ifd0.push(...u32(0));
  const body = [...ifd0, ...make, ...(make.length % 2 ? [0] : [])];
  return Uint8Array.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, ...body, ...(gps ? [...gpsIfd, ...lat, ...lon] : [])]);
}
const seg = (marker, body) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
function jpeg(opts) {
  const exif = [...ascii('Exif').slice(0, 4), 0, 0, ...exifTiff(opts)];
  return Uint8Array.from([0xff, 0xd8,
    ...seg(0xe0, [...ascii('JFIF'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...seg(0xe1, exif),
    ...seg(0xe1, ascii('http://ns.adobe.com/xap/1.0/').concat([...ascii('<x:xmpmeta/>')])),
    ...seg(0xfe, ascii('shot on a secret holiday')),
    ...seg(0xe2, ascii('ICC_PROFILE').concat([1, 1, 9, 9])),
    ...seg(0xdb, [0, 1, 2, 3]),
    ...seg(0xda, [1, 1, 0, 0, 63, 0]),
    1, 2, 3, 4, 5, 0xff, 0, 6, 7,                                  // picture data, with a stuffed 0xff
    0xff, 0xd9]);
}
const has = (b, text) => Buffer.from(b).includes(Buffer.from(text));

test('reads the place, camera and rotation from an Exif block', () => {
  const t = exifTiff({ orientation: 6 });
  const x = readExif(t, 0, t.length);
  assert.deepEqual(x.location, { lat: 51.5, lon: -0.25 });
  assert.equal(x.make, 'Acme');
  assert.equal(x.orientation, 6);
});

test('a JPEG loses its location, comment and XMP, and keeps its picture, colour profile and rotation', () => {
  const input = jpeg({ orientation: 6 });
  const r = clean(input);
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'jpeg');
  assert.deepEqual(r.found.location, { lat: 51.5, lon: -0.25 });
  assert.equal(r.keptRotation, true);
  assert.equal(has(r.bytes, 'secret holiday'), false);
  assert.equal(has(r.bytes, 'xmpmeta'), false);
  assert.equal(has(r.bytes, 'Acme'), false);
  assert.equal(has(r.bytes, 'ICC_PROFILE'), true);
  assert.equal(has(r.bytes, 'JFIF'), true);
  // the picture bytes after the scan header are untouched
  assert.deepEqual([...r.bytes.slice(-11)], [1, 2, 3, 4, 5, 0xff, 0, 6, 7, 0xff, 0xd9]);
  assert.deepEqual([...r.bytes.slice(0, 2)], [0xff, 0xd8]);
  // what is left has no place in it, but still knows how to stand up
  const e = r.bytes.indexOf(0x45, 2), tiff = r.bytes.subarray(e + 6);
  const again = readExif(tiff, 0, tiff.length);
  assert.equal(again.location, null);
  assert.equal(again.orientation, 6);
  assert.ok(r.removed.length >= 3);
});

test('a JPEG with no rotation gets no Exif block back', () => {
  const r = clean(jpeg({ orientation: 1 }));
  assert.equal(r.ok, true);
  assert.equal(r.keptRotation, false);
  assert.equal(has(r.bytes, 'Exif'), false);
});

test('a damaged or unsupported file is refused with a clear message and nothing is returned', () => {
  const cut = jpeg({}).slice(0, 40);
  assert.equal(clean(cut).ok, false);
  assert.match(clean(Uint8Array.of(1, 2, 3, 4)).error, /not a JPEG or PNG/);
  const heic = Uint8Array.from([0, 0, 0, 24, ...[...'ftypheic'].map(c => c.charCodeAt(0)), 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.match(clean(heic).error, /HEIC/);
  assert.equal(detect(jpeg({})), 'jpeg');
});

function chunk(type, data) {
  const len = [(data.length >>> 24) & 255, (data.length >> 16) & 255, (data.length >> 8) & 255, data.length & 255];
  return [...len, ...[...type].map(c => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
}
test('a PNG loses its text, Exif and time chunks and keeps the rest', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
    ...chunk('tEXt', [...ascii('Software').slice(0, 8), 0, ...[...'Gimp'].map(c => c.charCodeAt(0))]),
    ...chunk('eXIf', [...exifTiff({ orientation: 1 })]),
    ...chunk('tIME', [7, 234, 12, 1, 2, 3, 4]),
    ...chunk('IDAT', [1, 2, 3]),
    ...chunk('IEND', [])]);
  const r = clean(png);
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'png');
  assert.equal(r.removed.length, 3);
  assert.deepEqual(r.found.location, { lat: 51.5, lon: -0.25 });
  assert.equal(has(r.bytes, 'tEXt'), false);
  assert.equal(has(r.bytes, 'eXIf'), false);
  assert.equal(has(r.bytes, 'IDAT'), true);
  assert.equal(has(r.bytes, 'IHDR'), true);
  assert.equal(has(r.bytes, 'IEND'), true);
});
