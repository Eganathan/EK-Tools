// What the PDF tools do to a PDF, as plain functions on bytes (Browser Tool Spec B-21). The library (pdf-lib, kept on our own site) is passed in,
// so a test in Node and the page use the same code and the same file. Every function returns a new file; the original bytes are never changed (B-14).
import { toWinAnsi } from './pdf.mjs';

let loaded;
// The library is large, so a page loads it only when a PDF is chosen (B-5). A page calls this; a test passes the module in directly.
export const loadPdfLib = () => (loaded ??= import('../_vendor/pdf-lib/pdf-lib.esm.min.js'));

export class PdfProblem extends Error {}   // a problem the visitor can act on, with a message that says what to do (B-15)

// Pages from text like "1-3, 5, 8-" (to the end), "last", "odd", "even", "all", or a backwards range "5-2". Page numbers start at 1.
// Returns 0-based indices in the order written (a page may repeat), and the problems found.
export function parseRanges(text, count) {
  const pages = [], errors = [];
  const tokens = String(text ?? '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
  if (!tokens.length) errors.push('Write the pages, for example 1-3, 5, 8-');
  const num = s => (s === 'last' ? count : /^\d+$/.test(s) ? Number(s) : NaN);
  for (const t of tokens) {
    if (t === 'all') { for (let i = 0; i < count; i++) pages.push(i); continue; }
    if (t === 'odd' || t === 'even') { for (let i = t === 'odd' ? 0 : 1; i < count; i += 2) pages.push(i); continue; }
    const m = t.match(/^([a-z0-9]+)(?:-([a-z0-9]*))?$/);
    if (!m) { errors.push(`"${t}" is not a page or a range. Write pages like 3 or ranges like 1-3.`); continue; }
    const a = num(m[1]), b = m[2] === undefined ? a : m[2] === '' ? count : num(m[2]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) { errors.push(`"${t}" is not a page or a range. Write pages like 3 or ranges like 1-3.`); continue; }
    const bad = [a, b].find(n => n < 1 || n > count);
    if (bad !== undefined) { errors.push(`Page ${bad} is not in this file, which has ${count} page${count === 1 ? '' : 's'}.`); continue; }
    if (a <= b) for (let p = a; p <= b; p++) pages.push(p - 1); else for (let p = a; p >= b; p--) pages.push(p - 1);
  }
  return { pages, errors };
}

// Pages from the text a visitor wrote; the first problem becomes a message they can act on.
export const pickPages = (text, count) => { const r = parseRanges(text, count); if (r.errors.length) throw new PdfProblem(r.errors[0]); return r.pages; };

// Open a PDF. A password-protected or damaged file gets a message that says what to do.
export async function openPdf(L, bytes) {
  try {
    const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    if (!doc.getPageCount()) throw new Error('no pages');   // the library accepts a cut-short file as an empty one: that is a damaged file, not a PDF with no pages
    return doc;
  } catch (e) {
    if (/encrypt/i.test(e?.message ?? '') || e?.constructor?.name === 'EncryptedPDFError') throw new PdfProblem('This PDF is locked with a password. Open it with the Unlock PDF tool first.');
    throw new PdfProblem('This file could not be read as a PDF. It may be damaged, cut short, or not a PDF.');
  }
}
const save = async doc => doc.save({ useObjectStreams: true });
const result = async (doc, notes = []) => { const bytes = await save(doc); return { bytes, pages: doc.getPageCount(), notes }; };

// One file made of several, in the order given.
export async function mergePdfs(L, files) {
  const out = await L.PDFDocument.create(); const notes = [];
  for (const [i, f] of files.entries()) {
    let src; try { src = await openPdf(L, f.bytes); } catch (e) { throw new PdfProblem(`${f.name ?? `File ${i + 1}`}: ${e.message}`); }
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
  }
  return result(out, notes);
}

// Keep these pages, in this order (extract, remove and reorder are all this). `order` is 0-based indices.
export async function selectPages(L, bytes, order) {
  const src = await openPdf(L, bytes);
  if (!order.length) throw new PdfProblem('That would leave no pages. Choose at least one page to keep.');
  const out = await L.PDFDocument.create();
  for (const p of await out.copyPages(src, order)) out.addPage(p);
  return result(out);
}
// Everything except these pages.
export async function removePages(L, bytes, remove) {
  const src = await openPdf(L, bytes), drop = new Set(remove);
  return selectPages(L, bytes, src.getPageIndices().filter(i => !drop.has(i)));
}

// Several files from one: each group is a list of 0-based pages.
export async function splitPdf(L, bytes, groups) {
  const out = [];
  for (const g of groups) { const r = await selectPages(L, bytes, g); out.push({ ...r, from: g[0] + 1, to: g[g.length - 1] + 1, count: g.length }); }
  return out;
}
export const everyN = (count, n) => { const g = []; for (let i = 0; i < count; i += Math.max(1, n)) g.push(Array.from({ length: Math.min(n, count - i) }, (_, k) => i + k)); return g; };

// Turn pages clockwise by 90, 180 or 270 degrees, added to any turn they already have.
export async function rotatePages(L, bytes, angle, pages) {
  const doc = await openPdf(L, bytes), a = ((Math.round(angle / 90) * 90) % 360 + 360) % 360, all = doc.getPages(), idx = pages ?? all.map((_, i) => i);
  for (const i of idx) { const p = all[i]; p.setRotation(L.degrees((((p.getRotation().angle + a) % 360) + 360) % 360)); }
  return result(doc);
}

// The visible area of a page, and how to place something at a point of the page AS IT APPEARS (a turned page included).
function frame(page) {
  const box = page.getCropBox(), r = (((page.getRotation().angle % 360) + 360) % 360), W = box.width, H = box.height;
  const vw = r % 180 ? H : W, vh = r % 180 ? W : H;
  const toUser = (vx, vy) => [[box.x + vx, box.y + vy], [box.x + W - vy, box.y + vx], [box.x + W - vx, box.y + H - vy], [box.x + vy, box.y + H - vx]][r / 90];
  return { vw, vh, r, toUser };
}
const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h ?? ''); const n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

// Page numbers. `format` can hold {n} and {total}. Position: bottom|top and left|center|right.
export async function numberPages(L, bytes, { format = '{n}', position = 'bottom-center', start = 1, size = 10, margin = 28, color = '#333333', pages } = {}) {
  const doc = await openPdf(L, bytes), font = await doc.embedFont(L.StandardFonts.Helvetica), all = doc.getPages(), total = all.length + start - 1;
  const [row, col] = position.split('-'), idx = pages ?? all.map((_, i) => i), c = hex(color); let replaced = 0;
  for (const i of idx) {
    const raw = String(format).replaceAll('{n}', i + start).replaceAll('{total}', total), t = toWinAnsi(raw); replaced += t.replaced;
    const f = frame(all[i]), w = font.widthOfTextAtSize(t.text, size);
    const vx = col === 'left' ? margin : col === 'right' ? f.vw - margin - w : (f.vw - w) / 2, vy = row === 'top' ? f.vh - margin - size * 0.72 : margin - size * 0.2;
    const [x, y] = f.toUser(vx, vy);
    all[i].drawText(t.text, { x, y, size, font, color: L.rgb(...c), rotate: L.degrees(f.r) });
  }
  return result(doc, replaced ? [`${replaced} character${replaced === 1 ? '' : 's'} could not be drawn and became "?".`] : []);
}

// Text across the page: a watermark (turned, large, faint) or a stamp (such as DRAFT or PAID). tile repeats it across the whole page.
export async function stampText(L, bytes, { text = 'DRAFT', size = 64, opacity = 0.25, angle = 45, color = '#c0392b', tile = false, bold = true, pages } = {}) {
  const doc = await openPdf(L, bytes), font = await doc.embedFont(bold ? L.StandardFonts.HelveticaBold : L.StandardFonts.Helvetica), all = doc.getPages(), idx = pages ?? all.map((_, i) => i);
  const t = toWinAnsi(text); if (!t.text.trim()) throw new PdfProblem('Write the text to put on the pages.');
  const c = hex(color), w = font.widthOfTextAtSize(t.text, size), h = font.heightAtSize(size) * 0.7, rad = (angle * Math.PI) / 180;
  for (const i of idx) {
    const f = frame(all[i]);
    // One stamp: its middle goes on the middle of the page, so the start point is moved back along the turned text.
    const spots = tile ? (() => { const out = [], stepX = w + size * 1.5, stepY = size * 3, d = Math.hypot(f.vw, f.vh); for (let y = -d / 2, row = 0; y < d * 1.5; y += stepY, row++) for (let x = -d / 2 + (row % 2) * stepX / 2; x < d * 1.5; x += stepX) out.push([x, y]); return out; })() : [[f.vw / 2 - (w / 2) * Math.cos(rad) + (h / 2) * Math.sin(rad), f.vh / 2 - (w / 2) * Math.sin(rad) - (h / 2) * Math.cos(rad)]];
    for (const [sx, sy] of spots) {
      // the text is turned about the middle of the page (or of the tile area)
      const cx = f.vw / 2, cy = f.vh / 2, dx = sx - cx, dy = sy - cy;
      const vx = cx + (tile ? dx * Math.cos(rad) - dy * Math.sin(rad) : dx), vy = cy + (tile ? dx * Math.sin(rad) + dy * Math.cos(rad) : dy);
      if (tile && (vx < -w || vx > f.vw + w || vy < -size || vy > f.vh + size)) continue;
      const [x, y] = f.toUser(vx, vy);
      all[i].drawText(t.text, { x, y, size, font, color: L.rgb(...c), opacity, rotate: L.degrees(angle + f.r) });
    }
  }
  return result(doc, t.replaced ? [`${t.replaced} character${t.replaced === 1 ? '' : 's'} could not be drawn and became "?".`] : []);
}

// Cut margins off pages (in points, 72 to an inch; 1 mm is 2.835). The content is hidden, not deleted, so it can be shown again by a PDF editor.
export async function cropPages(L, bytes, { top = 0, right = 0, bottom = 0, left = 0, pages } = {}) {
  const doc = await openPdf(L, bytes), all = doc.getPages(), idx = pages ?? all.map((_, i) => i), notes = [];
  for (const i of idx) {
    const p = all[i], f = frame(p), t = Math.max(0, top), r = Math.max(0, right), b = Math.max(0, bottom), l = Math.max(0, left);
    if (l + r >= f.vw - 1 || t + b >= f.vh - 1) { notes.push(`Page ${i + 1}: the margins are larger than the page, so it was left as it is.`); continue; }
    const [ax, ay] = f.toUser(l, b), [bx, by] = f.toUser(f.vw - r, f.vh - t), x = Math.min(ax, bx), y = Math.min(ay, by);
    p.setCropBox(x, y, Math.abs(bx - ax), Math.abs(by - ay));
  }
  return result(doc, notes);
}

// The details stored in the file, not drawn on a page.
export const META_FIELDS = ['title', 'author', 'subject', 'keywords', 'creator', 'producer'];
export async function readMetadata(L, bytes) {
  const d = await openPdf(L, bytes);
  return { title: d.getTitle() ?? '', author: d.getAuthor() ?? '', subject: d.getSubject() ?? '', keywords: d.getKeywords() ?? '', creator: d.getCreator() ?? '', producer: d.getProducer() ?? '', pages: d.getPageCount() };
}
export async function setMetadata(L, bytes, fields = {}, { clear = false } = {}) {
  const doc = await openPdf(L, bytes);
  if (clear) { const info = doc.getInfoDict(); for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate']) info.delete(L.PDFName.of(k)); }
  const set = { title: 'setTitle', author: 'setAuthor', subject: 'setSubject', creator: 'setCreator', producer: 'setProducer' };
  for (const [k, fn] of Object.entries(set)) if (fields[k] !== undefined && fields[k] !== '') doc[fn](fields[k]);
  if (fields.keywords) doc.setKeywords(String(fields.keywords).split(/[,;]+/).map(s => s.trim()).filter(Boolean));
  return result(doc);
}
