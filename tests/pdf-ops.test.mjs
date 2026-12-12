// The PDF tools' logic, run on real PDFs and read back by poppler (pdfinfo, pdftotext), a program that did not write them (Browser Tool Spec B-22, B-23).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as L from '../static/browser/_vendor/pdf-lib/pdf-lib.esm.min.js';
import { parseRanges, openPdf, mergePdfs, selectPages, removePages, splitPdf, everyN, rotatePages, numberPages, stampText, cropPages, readMetadata, setMetadata, PdfProblem } from '../static/browser/_shared/pdf-ops.mjs';

const hasPoppler = !spawnSync('pdfinfo', ['-v']).error;
const skip = !hasPoppler && 'poppler (pdfinfo, pdftotext) is not installed';
const run = (cmd, args, bytes, after = []) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pdfops-')), f = path.join(dir, 'a.pdf'); writeFileSync(f, bytes);
  const r = spawnSync(cmd, [...args, f, ...after], { encoding: 'utf8' }); rmSync(dir, { recursive: true, force: true }); return r.stdout + r.stderr;
};
const info = (bytes, ...a) => run('pdfinfo', a, bytes);
const text = (bytes, ...a) => run('pdftotext', [...a, '-layout'], bytes, ['-']).replace(/\f/g, '\n');
const pagesOf = bytes => Number(/Pages:\s+(\d+)/.exec(info(bytes))[1]);
// A PDF whose pages say "<label> 1", "<label> 2", ... so the order is visible in the text. Page 3 is landscape.
async function make(label, n, { title } = {}) {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 1; i <= n; i++) { const p = d.addPage(i === 3 ? [842, 595] : [595, 842]); p.drawText(`${label} ${i}`, { x: 100, y: 400, size: 30, font: f }); }
  if (title) d.setTitle(title);
  return await d.save();
}
const blank = async n => { const d = await L.PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage(i === 2 ? [842, 595] : [595, 842]); return await d.save(); };   // no text, so a stamp can be read on its own
const order = bytes => [...text(bytes).matchAll(/([A-Z]+) (\d+)/g)].map(m => m[1] + m[2]).join(' ');

test('page ranges: numbers, ranges, open ends, words, backwards, and clear messages for what is wrong', () => {
  const ok = (t, n = 10) => { const r = parseRanges(t, n); assert.deepEqual(r.errors, [], t); return r.pages.map(p => p + 1); };
  assert.deepEqual(ok('1-3, 5, 8-'), [1, 2, 3, 5, 8, 9, 10]);
  assert.deepEqual(ok('all', 4), [1, 2, 3, 4]); assert.deepEqual(ok('odd'), [1, 3, 5, 7, 9]); assert.deepEqual(ok('even', 5), [2, 4]);
  assert.deepEqual(ok('last'), [10]); assert.deepEqual(ok('3-last', 5), [3, 4, 5]); assert.deepEqual(ok('5-2'), [5, 4, 3, 2], 'a backwards range reverses');
  assert.deepEqual(ok('2 2 1'), [2, 2, 1], 'a page may repeat');
  assert.match(parseRanges('11', 10).errors[0], /Page 11 is not in this file, which has 10 pages/);
  assert.match(parseRanges('0', 10).errors[0], /Page 0 is not in this file/);
  assert.match(parseRanges('banana', 10).errors[0], /not a page or a range/);
  assert.match(parseRanges('', 10).errors[0], /Write the pages/);
  assert.match(parseRanges('2', 1).errors[0], /has 1 page\./);
});
test('merge: pages come out in the order of the files, and a locked or damaged file names itself', { skip }, async () => {
  const a = await make('AAA', 3), b = await make('BBB', 2);
  const m = await mergePdfs(L, [{ name: 'a.pdf', bytes: a }, { name: 'b.pdf', bytes: b }]);
  assert.equal(m.pages, 5); assert.equal(pagesOf(m.bytes), 5); assert.equal(order(m.bytes), 'AAA1 AAA2 AAA3 BBB1 BBB2');
  await assert.rejects(mergePdfs(L, [{ name: 'a.pdf', bytes: a }, { name: 'broken.pdf', bytes: new TextEncoder().encode('not a pdf at all') }]), e => e instanceof PdfProblem && /^broken\.pdf: This file could not be read as a PDF/.test(e.message));
  await assert.rejects(mergePdfs(L, [{ name: 'empty.pdf', bytes: new Uint8Array(0) }]), /empty\.pdf/);
});
test('pick, remove, reorder and repeat pages', { skip }, async () => {
  const a = await make('AAA', 6);
  assert.equal(order((await selectPages(L, a, [4, 0, 0])).bytes), 'AAA5 AAA1 AAA1');
  const gone = await removePages(L, a, [1, 3]); assert.equal(gone.pages, 4); assert.equal(order(gone.bytes), 'AAA1 AAA3 AAA5 AAA6');
  await assert.rejects(selectPages(L, a, []), /no pages/);
  await assert.rejects(removePages(L, a, [0, 1, 2, 3, 4, 5]), /no pages/);
});
test('split: by ranges, every n pages and one file for each page, each read back on its own', { skip }, async () => {
  const a = await make('AAA', 7);
  const parts = await splitPdf(L, a, [[0, 1, 2], [3], [4, 5, 6]]);
  assert.deepEqual(parts.map(p => p.pages), [3, 1, 3]); assert.deepEqual(parts.map(p => [p.from, p.to]), [[1, 3], [4, 4], [5, 7]]);
  assert.equal(order(parts[2].bytes), 'AAA5 AAA6 AAA7');
  assert.deepEqual(everyN(7, 3), [[0, 1, 2], [3, 4, 5], [6]]); assert.deepEqual(everyN(2, 1), [[0], [1]]); assert.deepEqual(everyN(0, 3), []);
});
test('rotate: turns the chosen pages by the angle, adds to a turn they already have, and keeps the text readable', { skip }, async () => {
  const a = await make('AAA', 4), r = await rotatePages(L, a, 90, [0, 2]);
  const rots = [...info(r.bytes, '-f', '1', '-l', '4').matchAll(/Page\s+(\d) rot:\s+(\d+)/g)].map(m => m[2]).join(',');
  assert.equal(rots, '90,0,90,0');
  const again = await rotatePages(L, r.bytes, 270); assert.equal([...info(again.bytes, '-f', '1', '-l', '4').matchAll(/rot:\s+(\d+)/g)].map(m => m[1]).join(','), '0,270,0,270');
  assert.equal([...info((await rotatePages(L, a, -90, [1])).bytes, '-f', '2', '-l', '2').matchAll(/rot:\s+(\d+)/g)].map(m => m[1]).join(','), '270', 'a turn the other way');
});
test('page numbers: the right number on every page, in the format asked, on turned pages too', { skip }, async () => {
  const a = await make('AAA', 4);
  const n = await numberPages(L, a, { format: 'Page {n} of {total}', position: 'bottom-right' });
  const t = text(n.bytes); for (let i = 1; i <= 4; i++) assert.match(t, new RegExp(`Page ${i} of 4`));
  const s = await numberPages(L, a, { format: '{n}/{total}', start: 10, position: 'top-left', pages: [1, 2] });
  assert.match(text(s.bytes), /11\/13/); assert.match(text(s.bytes), /12\/13/); assert.doesNotMatch(text(s.bytes), /10\/13/);
  const turned = await numberPages(L, (await rotatePages(L, a, 90)).bytes, { format: 'p{n}', position: 'bottom-center' });
  assert.deepEqual([...text(turned.bytes).matchAll(/p(\d)/g)].map(m => m[1]), ['1', '2', '3', '4'], 'text on turned pages must still read as horizontal words');
  const odd = await numberPages(L, a, { format: 'é ✓ {n}' }); assert.equal(odd.notes.length, 1, 'a character that cannot be drawn is reported');
});
test('stamp: the text is on every chosen page, turned or repeated, and an empty text is refused', { skip }, async () => {
  const a = await blank(3), squash = b => text(b).replace(/\s+/g, '');   // text turned 45 degrees is read one letter at a time, so compare without spaces
  const s = await stampText(L, a, { text: 'DRAFT' }); assert.equal([...squash(s.bytes).matchAll(/DRAFT/g)].length, 3);
  const flat = await stampText(L, a, { text: 'DRAFT', angle: 0 }); assert.equal([...text(flat.bytes).matchAll(/DRAFT/g)].length, 3, 'a flat stamp reads as a word');
  const one = await stampText(L, a, { text: 'PAID', angle: 0, pages: [1] }); assert.equal([...text(one.bytes).matchAll(/PAID/g)].length, 1);
  const t = await stampText(L, a, { text: 'COPY', tile: true, size: 24, angle: 0 }); assert.ok([...text(t.bytes).matchAll(/COPY/g)].length > 12, 'repeated across the pages');
  const turned = await stampText(L, (await rotatePages(L, a, 90)).bytes, { text: 'PAID', angle: 0 }); assert.equal([...text(turned.bytes).matchAll(/PAID/g)].length, 3, 'a flat stamp stays flat on a turned page');
  await assert.rejects(stampText(L, a, { text: '   ' }), PdfProblem);
});
test('crop: the visible box shrinks by the margins on each side, a turned page included, and a box too big is left alone with a note', { skip }, async () => {
  const a = await make('AAA', 2), box = (b, p) => /CropBox:\s+([\d. ]+)/.exec(info(b, '-box', '-f', String(p), '-l', String(p)))[1].trim().split(/\s+/).map(Number).map(Math.round);
  const c = await cropPages(L, a, { top: 10, right: 20, bottom: 30, left: 40 });
  assert.deepEqual(box(c.bytes, 1), [40, 30, 575, 832]);      // an A4 page is 595 x 842 points
  const t = await cropPages(L, (await rotatePages(L, a, 90)).bytes, { top: 10, right: 20, bottom: 30, left: 40 });
  assert.deepEqual(box(t.bytes, 1), [10, 40, 565, 822], 'on a page turned 90 degrees the margins follow what is seen: visual left is the page bottom, visual top is its left edge, visual right its top, visual bottom its right edge');
  const big = await cropPages(L, a, { left: 400, right: 400 }); assert.equal(big.notes.length, 2); assert.deepEqual(box(big.bytes, 1), [0, 0, 595, 842]);
});
test('details: read, edit, keep the rest, and clear them all', { skip }, async () => {
  const a = await make('AAA', 1, { title: 'Old title' });
  assert.equal((await readMetadata(L, a)).title, 'Old title');
  const e = await setMetadata(L, a, { title: 'New title', author: 'Someone', keywords: 'a, b ;c' });
  const i = info(e.bytes); assert.match(i, /Title:\s+New title/); assert.match(i, /Author:\s+Someone/); assert.match(i, /Keywords:\s+a b c/);
  const kept = await setMetadata(L, e.bytes, { subject: 'S' }); assert.match(info(kept.bytes), /Title:\s+New title/);
  const gone = await setMetadata(L, e.bytes, {}, { clear: true }); assert.doesNotMatch(info(gone.bytes), /Title:|Author:|Keywords:/);
});
test('the original bytes are never changed, and an empty or damaged file gets a message that says what to do', async () => {
  const a = await make('AAA', 2), copy = a.slice();
  await rotatePages(L, a, 90); await mergePdfs(L, [{ bytes: a }]); await stampText(L, a, { text: 'X' });
  assert.deepEqual(a, copy);
  for (const bad of [new Uint8Array(0), new TextEncoder().encode('%PDF-1.4 cut short'), new Uint8Array([1, 2, 3])]) await assert.rejects(openPdf(L, bad), e => e instanceof PdfProblem && /could not be read as a PDF/.test(e.message));
});
