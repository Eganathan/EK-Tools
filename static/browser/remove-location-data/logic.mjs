// Remove location data (and other hidden details) from a JPEG or PNG without re-encoding it, so the picture stays exactly as it was.
// JPEG: drops the Exif, XMP, IPTC, comment and other application blocks, and keeps the colour profile and the JFIF/Adobe blocks.
// It writes back a tiny Exif block holding only the photo's rotation, so a phone photo does not turn sideways.
// PNG: drops the text, Exif and time chunks. Pure functions on bytes: the page, Node and the tests run the same code.
const SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
const ascii = (b, from, to) => { let s = ''; for (let i = from; i < to && b[i]; i++) s += String.fromCharCode(b[i]); return s; };
const same = (b, at, text) => text.split('').every((c, i) => b[at + i] === c.charCodeAt(0));

// Read the Exif block: where the photo was taken, with what, and when. `at` is where the TIFF header starts, `end` where the block ends.
export function readExif(b, at, end) {
  const out = { location: null, make: '', model: '', software: '', date: '', orientation: 1 };
  if (at + 8 > end) return out;
  const le = b[at] === 0x49 && b[at + 1] === 0x49;
  if (!le && !(b[at] === 0x4d && b[at + 1] === 0x4d)) return out;
  const u16 = o => (o >= 0 && o + 2 <= end ? (le ? b[o] | b[o + 1] << 8 : b[o] << 8 | b[o + 1]) : undefined);
  const u32 = o => (o >= 0 && o + 4 <= end ? (le ? (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0 : (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0) : undefined);
  const ifd = off => {
    const base = at + off, n = u16(base), list = [];
    if (n === undefined || n > 200) return list;
    for (let i = 0; i < n; i++) {
      const e = base + 2 + i * 12, tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      if (tag === undefined || type === undefined || count === undefined || !SIZES[type]) continue;
      const bytes = SIZES[type] * count, value = bytes <= 4 ? e + 8 : at + u32(e + 8);
      if (value < at || value + bytes > end) continue;
      list.push({ tag, type, count, value });
    }
    return list;
  };
  const text = e => ascii(b, e.value, Math.min(e.value + e.count, end)).trim();
  const rationals = e => Array.from({ length: e.count }, (_, i) => { const d = u32(e.value + i * 8 + 4); return d ? u32(e.value + i * 8) / d : 0; });
  const first = u32(at + 4);
  if (first === undefined) return out;
  let gps = null, exifPtr = null;
  for (const e of ifd(first)) {
    if (e.tag === 0x010f) out.make = text(e);
    else if (e.tag === 0x0110) out.model = text(e);
    else if (e.tag === 0x0131) out.software = text(e);
    else if (e.tag === 0x0132) out.date = out.date || text(e);
    else if (e.tag === 0x0112) out.orientation = u16(e.value) || 1;
    else if (e.tag === 0x8825) gps = u32(e.value);
    else if (e.tag === 0x8769) exifPtr = u32(e.value);
  }
  if (exifPtr !== null) for (const e of ifd(exifPtr)) if (e.tag === 0x9003) out.date = text(e);
  if (gps !== null) {
    const g = {};
    for (const e of ifd(gps)) g[e.tag] = e;
    if (g[2] && g[4] && g[2].count === 3 && g[4].count === 3) {
      const deg = a => a[0] + a[1] / 60 + a[2] / 3600;
      const lat = deg(rationals(g[2])) * (g[1] && text(g[1]).startsWith('S') ? -1 : 1);
      const lon = deg(rationals(g[4])) * (g[3] && text(g[3]).startsWith('W') ? -1 : 1);
      if (Number.isFinite(lat) && Number.isFinite(lon)) out.location = { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
    }
  }
  return out;
}

// An Exif block that holds only the rotation, so a phone photo keeps standing up after the rest is gone.
function orientationBlock(value) {
  const tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, value & 255, 0, 0, 0, 0, 0, 0, 0];
  const len = 2 + 6 + tiff.length;
  return Uint8Array.from([0xff, 0xe1, len >> 8, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}

export function detect(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length > 8 && b[0] === 0x89 && same(b, 1, 'PNG') && b[4] === 0x0d) return 'png';
  return null;
}

const fail = error => ({ ok: false, error });
const label = (kind, id) => kind === 'jpeg'
  ? ({ 0xe1: 'XMP details', 0xed: 'IPTC details', 0xfe: 'Comment' }[id] ?? `Other application block (${(id - 0xe0).toString()})`)
  : ({ tEXt: 'Text note', zTXt: 'Compressed text note', iTXt: 'Text note', eXIf: 'Exif details', tIME: 'Last-changed time' }[id] ?? id);

function cleanJpeg(b) {
  const kept = [], removed = [], found = { location: null, make: '', model: '', software: '', date: '', orientation: 1 };
  let pos = 2, scanFrom = -1;
  while (pos < b.length) {
    if (b[pos] !== 0xff) return fail('This JPEG has a damaged block and was not changed.');
    while (b[pos] === 0xff) pos++;
    const marker = b[pos++];
    if (marker === 0xd9) { kept.push(Uint8Array.of(0xff, 0xd9)); scanFrom = -2; break; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { kept.push(Uint8Array.of(0xff, marker)); continue; }
    if (pos + 2 > b.length) return fail('This JPEG ends in the middle of a block and was not changed.');
    const len = b[pos] << 8 | b[pos + 1], end = pos + len;
    if (len < 2 || end > b.length) return fail('This JPEG ends in the middle of a block and was not changed.');
    const seg = b.subarray(pos - 2, end);
    if (marker === 0xda) { kept.push(seg); scanFrom = end; break; }
    const body = pos + 2, isApp = marker >= 0xe0 && marker <= 0xef, isCom = marker === 0xfe;
    let keep = !(isApp || isCom);
    if (marker === 0xe0 || marker === 0xee) keep = true;                         // JFIF and Adobe: needed to show the colours right
    if (marker === 0xe2 && same(b, body, 'ICC_PROFILE')) keep = true;            // the colour profile
    if (marker === 0xe1 && same(b, body, 'Exif\0\0')) { const x = readExif(b, body + 6, end); for (const k of Object.keys(x)) if (x[k]) found[k] = x[k]; }
    if (keep) kept.push(seg); else removed.push({ what: marker === 0xe1 ? (same(b, body, 'Exif\0\0') ? 'Exif details' : 'XMP details') : label('jpeg', marker), bytes: seg.length });
    pos = end;
  }
  if (scanFrom < 0) return fail('This JPEG has no picture data and was not changed.');
  const tail = scanFrom > 0 ? b.subarray(scanFrom) : new Uint8Array(0);
  const parts = [Uint8Array.of(0xff, 0xd8)];
  if (found.orientation > 1 && found.orientation <= 8) parts.push(orientationBlock(found.orientation));
  const out = new Uint8Array([...parts, ...kept, tail].reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of [...parts, ...kept, tail]) { out.set(p, at); at += p.length; }
  return { ok: true, kind: 'jpeg', bytes: out, found, removed, keptRotation: found.orientation > 1 && found.orientation <= 8 };
}

function cleanPng(b) {
  const out = [b.subarray(0, 8)], removed = [], found = { location: null, make: '', model: '', software: '', date: '', orientation: 1 };
  let pos = 8, sawEnd = false;
  while (pos + 12 <= b.length) {
    const len = (b[pos] << 24 | b[pos + 1] << 16 | b[pos + 2] << 8 | b[pos + 3]) >>> 0, type = ascii(b, pos + 4, pos + 8), end = pos + 12 + len;
    if (end > b.length) return fail('This PNG ends in the middle of a block and was not changed.');
    const chunk = b.subarray(pos, end);
    if (['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'].includes(type)) {
      if (type === 'eXIf') { const x = readExif(b, pos + 8, pos + 8 + len); for (const k of Object.keys(x)) if (x[k]) found[k] = x[k]; }
      if (type === 'tEXt') { const key = ascii(b, pos + 8, pos + 8 + len); if (key === 'Software') found.software = ascii(b, pos + 8 + key.length + 1, pos + 8 + len); }
      removed.push({ what: label('png', type), bytes: chunk.length });
    } else out.push(chunk);
    pos = end;
    if (type === 'IEND') { sawEnd = true; break; }
  }
  if (!sawEnd) return fail('This PNG has no end block and was not changed.');
  const total = out.reduce((n, p) => n + p.length, 0), bytes = new Uint8Array(total);
  let at = 0; for (const p of out) { bytes.set(p, at); at += p.length; }
  return { ok: true, kind: 'png', bytes, found, removed, keptRotation: false };
}

// Clean one file's bytes. { ok, kind, bytes, found, removed } or { ok: false, error }.
export function clean(bytes) {
  const kind = detect(bytes);
  if (kind === 'jpeg') return cleanJpeg(bytes);
  if (kind === 'png') return cleanPng(bytes);
  if (bytes.length > 12 && same(bytes, 4, 'ftyp')) return fail('This looks like a HEIC or HEIF photo. Convert it to JPEG first (on an iPhone: Settings, Camera, Formats, Most Compatible).');
  if (bytes.length > 12 && same(bytes, 0, 'RIFF') && same(bytes, 8, 'WEBP')) return fail('WebP files are not supported yet. Only JPEG and PNG for now.');
  return fail('This is not a JPEG or PNG picture.');
}
