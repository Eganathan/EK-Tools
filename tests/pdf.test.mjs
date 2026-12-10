// The PDF writer builds files byte by byte, so these tests check the structure itself (every cross-reference points at its object)
// and, where the poppler tools are installed, ask a real PDF reader what it sees.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { imagesToPdf, textToPdf, jpegInfo, toWinAnsi } from '../static/browser/_shared/pdf.mjs';

const RED = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAUKADAAQAAAABAAAAPAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAPABQAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQABf/aAAwDAQACEQMRAD8A+X6KKK/Ez/UAKKKKACiiigAooooAKKKKAP/Q+X6KKK/Ez/UAKKKKACiiigAooooAKKKKAP/R+X6KKK/Ez/UAKKKKACiiigAooooAKKKKAP/S+X6KKK/Ez/UAKKKKACiiigAooooAKKKKAP/Z', 'base64'));    // 80 x 60
const BLUE = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAKKADAAQAAAABAAAAWgAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAWgAoAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAA//aAAwDAQACEQMRAD8A+U6KKK/0EP5jCiiigAooooA//9D5Tooor/QQ/mMKKKKACiiigD//0flOiiiv9BD+YwooooAKKKKAP//S+U6KKK/0EP5jCiiigAooooA//9P5Tooor/QQ/mMKKKKACiiigD//1PlOiiiv9BD+YwooooAKKKKAP//Z', 'base64'));  // 40 x 90
const img = b => ({ jpeg: b, ...jpegInfo(b) });
const text = b => Buffer.from(b).toString('latin1');
const tool = name => spawnSync(name, ['-v']).error ? null : name;
const dir = mkdtempSync(path.join(tmpdir(), 'pdf-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

// Every entry of the cross-reference table must point at "N 0 obj".
function checkStructure(bytes) {
  const s = text(bytes);
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  const start = Number(/startxref\n(\d+)\n%%EOF/.exec(s)[1]);
  assert.ok(s.slice(start).startsWith('xref\n'));
  const lines = s.slice(start).split('\n'), [, count] = lines[1].split(' ').map(Number);
  for (let id = 1; id < count; id++) {
    const [off, , kind] = lines[2 + id].split(' ');
    assert.equal(kind, 'n');
    assert.ok(s.slice(Number(off)).startsWith(`${id} 0 obj`), `object ${id} is not where the table says`);
  }
  assert.ok(lines[2].startsWith('0000000000 65535 f'));
}
const info = bytes => { const f = path.join(dir, `t${Math.random().toString(36).slice(2)}.pdf`); writeFileSync(f, bytes); return { f, out: spawnSync('pdfinfo', ['-f', '1', '-l', '9', f], { encoding: 'utf8' }).stdout }; };

test('jpegInfo reads size and colour type, and refuses what is not a JPEG', () => {
  assert.deepEqual(jpegInfo(RED), { width: 80, height: 60, components: 3, adobe: false });
  assert.equal(jpegInfo(Uint8Array.of(1, 2, 3, 4, 5)), null);
});

test('pictures become pages: the structure is sound and the page turns to suit the picture', { skip: !tool('pdfinfo') && 'pdfinfo is not installed' }, () => {
  const r = imagesToPdf([img(RED), img(BLUE)], { size: 'a4', margin: 24, title: 'Holiday' });
  assert.equal(r.pages, 2);
  checkStructure(r.bytes);
  const { out } = info(r.bytes);
  assert.match(out, /Pages:\s+2/);
  assert.match(out, /Title:\s+Holiday/);
  assert.match(out, /Page\s+1 size:\s+841\.89 x 595\.28/);   // wide picture: landscape page
  assert.match(out, /Page\s+2 size:\s+595\.28 x 841\.89/);   // tall picture: portrait page
});

test('"fit" makes each page the size of its picture', { skip: !tool('pdfinfo') && 'pdfinfo is not installed' }, () => {
  const r = imagesToPdf([img(RED)], { size: 'fit' });
  checkStructure(r.bytes);
  assert.match(info(r.bytes).out, /Page\s+1 size:\s+60 x 45/);
});

test('the picture is drawn in the middle of the page, in its own colour', { skip: !tool('pdftoppm') && 'pdftoppm is not installed' }, () => {
  const r = imagesToPdf([img(RED)], { size: 'a4', margin: 24 }), f = path.join(dir, 'red.pdf');
  writeFileSync(f, r.bytes);
  const ppm = spawnSync('pdftoppm', ['-r', '20', '-singlefile', '-png', f, path.join(dir, 'red')]);
  assert.equal(ppm.status, 0);
  const py = spawnSync('python3', ['-c', `from PIL import Image; im=Image.open(${JSON.stringify(path.join(dir, 'red.png'))}).convert('RGB'); w,h=im.size; print(im.getpixel((w//2,h//2)), im.getpixel((2,2)))`], { encoding: 'utf8' });
  const [centre, corner] = py.stdout.trim().split(') (').map(s => s.replace(/[()]/g, '').split(', ').map(Number));
  assert.ok(centre[0] > 150 && centre[1] < 90 && centre[2] < 90, `centre ${centre}`);
  assert.ok(corner.every(v => v > 240), `corner ${corner}`);
});

test('text becomes pages, wrapped inside the margins, and a real reader gets the words back', { skip: !tool('pdftotext') && 'pdftotext is not installed' }, () => {
  const long = Array.from({ length: 120 }, (_, i) => `Line ${i + 1}: the quick brown fox jumps over the lazy dog, again and again until the line has to wrap.`).join('\n');
  const r = textToPdf(long, { size: 'a4', title: 'Fox' });
  assert.ok(r.pages >= 3);
  checkStructure(r.bytes);
  const f = path.join(dir, 'long.pdf'); writeFileSync(f, r.bytes);
  const out = spawnSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }).stdout;
  assert.match(out, /Line 1: the quick brown fox/);
  assert.match(out, /Line 120:/);
  assert.match(out, new RegExp(`1\\s*/\\s*${r.pages}`));
  // nothing runs past the right margin: no extracted line is longer than the width allows
  assert.ok(Math.max(...out.split('\n').map(l => l.length)) < 120);
});

test('markdown headings and bullets are styled; with markdown off they are plain text', { skip: !tool('pdftotext') && 'pdftotext is not installed' }, () => {
  const md = '# Title\n\nSome words.\n\n- first item\n- second item';
  const on = textToPdf(md, { markdown: true }), off = textToPdf(md, { markdown: false });
  const read = r => { const f = path.join(dir, `m${Math.random().toString(36).slice(2)}.pdf`); writeFileSync(f, r.bytes); return spawnSync('pdftotext', [f, '-'], { encoding: 'utf8' }).stdout; };
  assert.doesNotMatch(read(on), /# Title/);
  assert.match(read(on), /Title/);
  assert.match(read(on), /•\s*first item/);
  assert.match(read(off), /# Title/);
  assert.match(read(off), /- first item/);
});

test('characters outside Windows Latin-1 become a question mark and are counted; accents and quotes survive', () => {
  const r = toWinAnsi('café “quoted” — 日本');
  assert.equal(r.replaced, 2);
  assert.equal(r.text, 'caf\xe9 \x93quoted\x94 \x97 ??');
  const doc = textToPdf('Plain text', { font: 'courier' });
  assert.equal(doc.replaced, 0);
  checkStructure(doc.bytes);
});

test('a very long word is broken instead of running off the page', () => {
  const r = textToPdf('x'.repeat(400));
  assert.ok(r.pages === 1);
  checkStructure(r.bytes);
});
