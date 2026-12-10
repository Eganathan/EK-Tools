// A small PDF writer for the browser tools: pictures to pages, and text to pages. No libraries: the file is built byte by byte.
// Pure functions on bytes and strings, so the page, Node and the tests run the same code.
const latin1 = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
const n2 = n => String(Math.round(n * 100) / 100);
const concat = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

export const PAGE_SIZES = { a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] };

// Objects are numbered from 1. Reserve an id first when another object has to point at it.
class Doc {
  constructor() { this.bodies = [null]; }
  reserve() { this.bodies.push(null); return this.bodies.length - 1; }
  set(id, dict, stream) {
    this.bodies[id] = stream
      ? concat([latin1(`${id} 0 obj\n<<${dict} /Length ${stream.length}>>\nstream\n`), stream, latin1('\nendstream\nendobj\n')])
      : latin1(`${id} 0 obj\n${dict}\nendobj\n`);
    return id;
  }
  add(dict, stream) { return this.set(this.reserve(), dict, stream); }
  toBytes(root, info) {
    const parts = [Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a)], offsets = [];
    let at = parts[0].length;
    for (let id = 1; id < this.bodies.length; id++) { if (!this.bodies[id]) throw new Error(`object ${id} was reserved but never written`); offsets[id] = at; parts.push(this.bodies[id]); at += this.bodies[id].length; }
    const size = this.bodies.length;
    let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
    for (let id = 1; id < size; id++) xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    xref += `trailer\n<< /Size ${size} /Root ${root} 0 R${info ? ` /Info ${info} 0 R` : ''} >>\nstartxref\n${at}\n%%EOF\n`;
    parts.push(latin1(xref));
    return concat(parts);
  }
}

// Text that goes into a PDF string: Windows Latin-1 characters stay, others become "?" and are counted.
const WIN = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159 };
export function toWinAnsi(text) {
  let out = '', replaced = 0;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if (c === 9) out += '    ';
    else if (c === 10 || c === 13) out += ch;
    else if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) out += ch;
    else if (WIN[c]) out += String.fromCharCode(WIN[c]);
    else if (c === 0xfe0f || c === 0x200d || (c >= 0x300 && c <= 0x36f)) { /* joiners and accents with nothing to attach to: drop */ }
    else { out += '?'; replaced++; }
  }
  return { text: out, replaced };
}
const esc = s => s.replace(/[\\()]/g, m => '\\' + m);
const pdfTitle = t => `(${esc(toWinAnsi(t).text)})`;
const info = (doc, title) => doc.add(`<< ${title ? `/Title ${pdfTitle(title)} ` : ''}/Producer (tools.eknath.dev) >>`);

// ---- Pictures ----
// Read a JPEG's size and colour type without decoding it. Returns null if it is not a readable JPEG.
export function jpegInfo(b) {
  if (!(b.length > 4 && b[0] === 0xff && b[1] === 0xd8)) return null;
  let pos = 2, adobe = false;
  while (pos + 4 <= b.length) {
    if (b[pos] !== 0xff) return null;
    while (b[pos] === 0xff) pos++;
    const m = b[pos++];
    if (m === 0xd9 || m === 0xda) return null;
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) continue;
    const len = b[pos] << 8 | b[pos + 1];
    if (len < 2) return null;
    if (m === 0xee && len >= 7 && b[pos + 2] === 0x41 && b[pos + 3] === 0x64) adobe = true;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(m)) {
      const height = b[pos + 3] << 8 | b[pos + 4], width = b[pos + 5] << 8 | b[pos + 6], components = b[pos + 7];
      return height && width && [1, 3, 4].includes(components) ? { width, height, components, adobe } : null;
    }
    pos += len;
  }
  return null;
}

// images: [{ jpeg: bytes, width, height, components, adobe }]. size: 'a4' | 'a5' | 'letter' | 'legal' | 'fit' (the page is the picture's size).
export function imagesToPdf(images, { size = 'a4', margin = 24, title = '' } = {}) {
  if (!images.length) throw new Error('Add at least one picture.');
  const doc = new Doc(), catalog = doc.reserve(), pages = doc.reserve(), kids = [];
  for (const img of images) {
    const cs = img.components === 1 ? '/DeviceGray' : img.components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    const imgId = doc.add(`/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode${img.components === 4 && img.adobe ? ' /Decode [1 0 1 0 1 0 1 0]' : ''}`, img.jpeg);
    let pw, ph, x, y, w, h;
    if (size === 'fit') { pw = w = img.width * 0.75; ph = h = img.height * 0.75; x = y = 0; }
    else {
      [pw, ph] = PAGE_SIZES[size] ?? PAGE_SIZES.a4;
      if (img.width > img.height) [pw, ph] = [ph, pw];
      const m = Math.max(0, Math.min(margin, Math.min(pw, ph) / 3)), s = Math.min((pw - 2 * m) / img.width, (ph - 2 * m) / img.height);
      w = img.width * s; h = img.height * s; x = (pw - w) / 2; y = (ph - h) / 2;
    }
    const content = doc.add('', latin1(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(y)} cm /Im0 Do Q`));
    kids.push(doc.add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${n2(pw)} ${n2(ph)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  doc.set(pages, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] >>`);
  doc.set(catalog, `<< /Type /Catalog /Pages ${pages} 0 R >>`);
  return { bytes: doc.toBytes(catalog, info(doc, title)), pages: kids.length };
}

// ---- Text ----
// Widths of the standard Helvetica letters (per 1000 units), from the first printable ASCII character. Others count as 556.
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
export function defaultMeasure(font, bold, size, text) {
  if (font === 'courier') return [...text].length * 0.6 * size;
  let w = 0;
  for (const ch of text) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? HELV[c - 32] : 556; }
  return (w * size / 1000) * (bold ? 1.07 : 1);
}

// Turn the text into styled lines: with markdown, "# Heading" lines are larger and bold and "- item" lines are bullets.
function styled(text, { markdown, fontSize }) {
  const out = [];
  for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    let m;
    if (markdown && (m = /^(#{1,3})\s+(.*)$/.exec(raw))) out.push({ text: m[2], size: fontSize * [0, 1.7, 1.4, 1.2][m[1].length], bold: true, indent: 0, before: fontSize * 0.5 });
    else if (markdown && (m = /^(\s*)[-*+]\s+(.*)$/.exec(raw))) out.push({ text: m[2], bullet: true, size: fontSize, bold: false, indent: 14 + Math.min(4, Math.floor(m[1].length / 2)) * 14, before: 0 });
    else out.push({ text: raw, size: fontSize, bold: false, indent: 0, before: 0 });
  }
  return out;
}

// text -> pages. measure(font, bold, size, text) -> width in points; the page can pass the browser's own measuring.
export function textToPdf(text, { size = 'a4', margin = 56, fontSize = 11, font = 'helvetica', markdown = true, numbers = true, title = '' } = {}, measure = defaultMeasure) {
  const conv = toWinAnsi(text), [pw, ph] = PAGE_SIZES[size] ?? PAGE_SIZES.a4, m = Math.max(24, Math.min(margin, 120));
  const width = pw - 2 * m, bottom = m + (numbers ? 8 : 0), pagesOps = [[]];
  let y = ph - m - fontSize;
  const room = need => { if (y - need < bottom) { pagesOps.push([]); y = ph - m - fontSize; } };
  for (const line of styled(conv.text, { markdown, fontSize })) {
    const lh = line.size * 1.35, avail = width - line.indent;
    if (!line.text.trim()) { room(lh); y -= lh * 0.7; continue; }
    y -= line.before;
    const words = line.text.split(/ +/).filter(Boolean), rows = [];
    let cur = '';
    const fits = s => measure(font, line.bold, line.size, s) <= avail;
    for (const word of words) {
      let w = word;
      while (!fits(w) && w.length > 1) { let k = w.length - 1; while (k > 1 && !fits(w.slice(0, k))) k--; if (cur) { rows.push(cur); cur = ''; } rows.push(w.slice(0, k)); w = w.slice(k); }
      const next = cur ? `${cur} ${w}` : w;
      if (fits(next)) cur = next; else { rows.push(cur); cur = w; }
    }
    if (cur) rows.push(cur);
    rows.forEach((r, i) => {
      room(lh);
      const ops = pagesOps[pagesOps.length - 1];
      if (line.bullet && i === 0) ops.push({ x: m + line.indent - 12, y, text: '\x95', size: line.size, bold: false });
      ops.push({ x: m + line.indent, y, text: r, size: line.size, bold: line.bold });
      y -= lh;
    });
  }
  const doc = new Doc(), catalog = doc.reserve(), pages = doc.reserve();
  const fonts = [['F1', 'Helvetica'], ['F2', 'Helvetica-Bold'], ['F3', 'Courier'], ['F4', 'Courier-Bold']].map(([n, base]) => `/${n} ${doc.add(`<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`)} 0 R`).join(' ');
  const face = (bold) => (font === 'courier' ? (bold ? 'F4' : 'F3') : (bold ? 'F2' : 'F1'));
  const kids = pagesOps.map((ops, i) => {
    let s = '';
    for (const o of ops) s += `BT /${face(o.bold)} ${n2(o.size)} Tf ${n2(o.x)} ${n2(o.y)} Td (${esc(o.text)}) Tj ET\n`;
    if (numbers) { const label = `${i + 1} / ${pagesOps.length}`; s += `BT /F1 9 Tf ${n2((pw - defaultMeasure('helvetica', false, 9, label)) / 2)} ${n2(m / 2)} Td (${label}) Tj ET\n`; }
    const content = doc.add('', latin1(s));
    return doc.add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${n2(pw)} ${n2(ph)}] /Resources << /Font << ${fonts} >> >> /Contents ${content} 0 R >>`);
  });
  doc.set(pages, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] >>`);
  doc.set(catalog, `<< /Type /Catalog /Pages ${pages} 0 R >>`);
  return { bytes: doc.toBytes(catalog, info(doc, title)), pages: kids.length, replaced: conv.replaced };
}
