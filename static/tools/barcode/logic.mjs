// QR codes and barcodes from text. One file, no imports: the same code runs in the page, in cli.mjs and for an agent.
// The result carries the image as SVG (view.svg): black on white with the quiet zone the scanners need.

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- QR (ISO/IEC 18004), byte mode, versions 1 to 40 ----------------
const LEVELS = ['L', 'M', 'Q', 'H'];
const FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
const ECC_PER_BLOCK = {
  L: [7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
  M: [10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
  Q: [13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
  H: [17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
};
const BLOCKS = {
  L: [1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
  M: [1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
  Q: [1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
  H: [1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81],
};
const rawModules = v => {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
};
const dataBytes = (v, level) => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[level][v - 1] * BLOCKS[level][v - 1];
const gfMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function rsDivisor(degree) {
  const out = new Array(degree).fill(0); out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) { out[j] = gfMul(out[j], root); if (j + 1 < degree) out[j] ^= out[j + 1]; }
    root = gfMul(root, 2);
  }
  return out;
}
function rsRemainder(data, divisor) {
  const out = divisor.map(() => 0);
  for (const b of data) { const f = b ^ out.shift(); out.push(0); divisor.forEach((c, i) => { out[i] ^= gfMul(c, f); }); }
  return out;
}
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];
function penalty(m) {
  const size = m.length; let score = 0, dark = 0;
  const line = get => {
    let run = 1, text = '';
    for (let i = 0; i < size; i++) {
      text += get(i) ? '1' : '0';
      if (i && get(i) === get(i - 1)) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else run = 1;
    }
    const padded = `0000${text}0000`;
    for (let i = 0; i + 11 <= padded.length; i++) { const w = padded.slice(i, i + 11); if (w === '10111010000' || w === '00001011101') score += 40; }
  };
  for (let a = 0; a < size; a++) { line(i => m[a][i]); line(i => m[i][a]); }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (m[y][x]) dark++;
    if (x + 1 < size && y + 1 < size && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
  }
  return score + (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
}
export function qrMatrix(text, level = 'M', minVersion = 1) {
  const bytes = [...new TextEncoder().encode(text)];
  let version = minVersion;
  for (; version <= 40; version++) if (4 + (version < 10 ? 8 : 16) + bytes.length * 8 <= dataBytes(version, level) * 8) break;
  if (version > 40) return null;
  const bits = [];
  const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  push(4, 4); push(bytes.length, version < 10 ? 8 : 16); bytes.forEach(b => push(b, 8));
  const capacity = dataBytes(version, level) * 8;
  push(0, Math.min(4, capacity - bits.length)); push(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // Split into blocks, add error correction to each, then interleave.
  const count = BLOCKS[level][version - 1], eccLen = ECC_PER_BLOCK[level][version - 1], total = Math.floor(rawModules(version) / 8);
  const shortCount = count - total % count, shortLen = Math.floor(total / count) - eccLen, divisor = rsDivisor(eccLen);
  const blocks = [], eccs = [];
  for (let i = 0, k = 0; i < count; i++) { const len = shortLen + (i < shortCount ? 0 : 1), part = data.slice(k, k + len); k += len; blocks.push(part); eccs.push(rsRemainder(part, divisor)); }
  const words = [];
  for (let i = 0; i <= shortLen; i++) for (const b of blocks) if (i < b.length) words.push(b[i]);
  for (let i = 0; i < eccLen; i++) for (const e of eccs) words.push(e[i]);

  const size = version * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { m[y][x] = !!dark; fixed[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  const align = [];
  if (version > 1) {
    const n = Math.floor(version / 7) + 2, step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
    for (let pos = size - 7; align.length < n - 1; pos -= step) align.unshift(pos);
    align.unshift(6);
  }
  align.forEach((cx, i) => align.forEach((cy, j) => {
    const last = align.length - 1;
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = mask => {
    const value = (FORMAT_BITS[level] << 3) | mask; let rem = value;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((value << 10) | rem) ^ 0x5412, bit = i => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (version >= 7) {
    let rem = version; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const v = (version << 12) | rem;
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3), dark = (v >>> i) & 1; set(a, b, dark); set(b, a, dark); }
  }
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
      if (!fixed[y][x] && index < words.length * 8) { m[y][x] = !!((words[index >>> 3] >>> (7 - (index & 7))) & 1); index++; }
    }
  }
  const apply = mask => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x]; };
  let best = 0, bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) { apply(mask); format(mask); const s = penalty(m); if (s < bestScore) { best = mask; bestScore = s; } apply(mask); }
  apply(best); format(best);
  return { version, level, size, modules: m };
}

// ---------------- Linear barcodes: each returns the widths of bar, space, bar, space... in modules ----------------
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 '
  + '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 '
  + '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '
  + '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 '
  + '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 '
  + '114131 311141 411131 211412 211214 211232 2331112').split(' ');
function code128(text, force) {
  const codes = [...text].map(c => c.charCodeAt(0));
  const digits = i => { let n = 0; while (i + n < codes.length && codes[i + n] >= 48 && codes[i + n] <= 57) n++; return n; };
  const fits = (set, c) => (set === 'A' ? c < 96 : c >= 32);
  const values = []; let set = null;
  const use = next => { if (set === next) return; values.push(set === null ? { A: 103, B: 104, C: 105 }[next] : { A: 101, B: 100, C: 99 }[next]); set = next; };
  for (let i = 0; i < codes.length;) {
    const run = digits(i);
    const wantC = force === 'C' || (!force && set !== 'C' && run % 2 === 0 && (run >= 6 || (run >= 4 && (i === 0 || i + run === codes.length)) || (run === codes.length && run >= 2)));
    if (wantC || (set === 'C' && run >= 2)) {
      if (run < 2) return { error: 'Subset C takes digits only, an even number of them.' };
      use('C'); values.push((codes[i] - 48) * 10 + codes[i + 1] - 48); i += 2; continue;
    }
    let next = force;
    if (!next) {
      if (set && set !== 'C' && fits(set, codes[i])) next = set;
      else { const rest = codes.slice(i).find(c => c < 32 || c >= 96); next = rest !== undefined && rest < 32 ? 'A' : 'B'; }
    }
    if (!fits(next, codes[i])) return { error: `Subset ${next} cannot hold the character at position ${i + 1}.` };
    use(next); values.push(next === 'A' && codes[i] < 32 ? codes[i] + 64 : codes[i] - 32); i++;
  }
  const check = values.reduce((sum, v, i) => sum + v * Math.max(i, 1), 0) % 103;
  return { widths: [...values, check, 106].map(v => C128[v]).join('').split('').map(Number) };
}
const C39_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*';
const C39 = ('nnnwwnwnn wnnwnnnnw nnwwnnnnw wnwwnnnnn nnnwwnnnw wnnwwnnnn nnwwwnnnn nnnwnnwnw wnnwnnwnn nnwwnnwnn wnnnnwnnw nnwnnwnnw wnwnnwnnn nnnnwwnnw wnnnwwnnn '
  + 'nnwnwwnnn nnnnnwwnw wnnnnwwnn nnwnnwwnn nnnnwwwnn wnnnnnnww nnwnnnnww wnwnnnnwn nnnnwnnww wnnnwnnwn nnwnwnnwn nnnnnnwww wnnnnnwwn nnwnnnwwn nnnnwnwwn '
  + 'wwnnnnnnw nwwnnnnnw wwwnnnnnn nwnnwnnnw wwnnwnnnn nwwnwnnnn nwnnnnwnw wwnnnnwnn nwwnnnwnn nwnwnwnnn nwnwnnnwn nwnnnwnwn nnnwnwnwn nwnnwnwnn').split(' ');
const ITF = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'];
const width = c => (c === 'w' ? 3 : 1);
const code39 = value => ({ widths: [...`*${value}*`].flatMap((c, i, all) => [...[...C39[C39_CHARS.indexOf(c)]].map(width), ...(i < all.length - 1 ? [1] : [])]) });
function itf(value) {
  const widths = [1, 1, 1, 1];
  for (let i = 0; i < value.length; i += 2) for (let j = 0; j < 5; j++) widths.push(width(ITF[+value[i]][j]), width(ITF[+value[i + 1]][j]));
  widths.push(3, 1, 1);
  return { widths };
}
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map(p => [...p].map(b => (b === '1' ? '0' : '1')).join(''));
const G = R.map(p => [...p].reverse().join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const runs = bits => bits.match(/0+|1+/g).map(r => r.length);
function ean(value) {
  if (value.length === 8) return { widths: runs(`101${[...value.slice(0, 4)].map(d => L[d]).join('')}01010${[...value.slice(4)].map(d => R[d]).join('')}101`) };
  const left = [...value.slice(1, 7)].map((d, i) => (PARITY[+value[0]][i] === 'L' ? L : G)[d]).join('');
  return { widths: runs(`101${left}01010${[...value.slice(7)].map(d => R[d]).join('')}101`) };
}
// The mod 10 check digit used by EAN, UPC, GTIN and SSCC: weights 3 and 1 from the right.
export const checkDigit = digits => String((10 - [...digits].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0) % 10) % 10);

// ---------------- Images ----------------
function qrSvg(qr) {
  const quiet = 4, side = qr.size + quiet * 2;
  let path = '';
  qr.modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) path += `M${x + quiet} ${y + quiet}h1v1h-1z`; }));
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${side * 8}" height="${side * 8}" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`, width: side * 8, height: side * 8 };
}
function barSvg(widths, label) {
  const quiet = 11, bars = widths.reduce((a, b) => a + b, 0), w = bars + quiet * 2, tall = Math.max(40, Math.min(70, Math.round(w * 0.35))), h = tall + 22;
  let x = quiet, rects = '';
  widths.forEach((n, i) => { if (i % 2 === 0) rects += `M${x} 6h${n}v${tall}h-${n}z`; x += n; });
  const font = Math.max(6, Math.min(11, Math.floor((w - 8) / Math.max(label.length, 1) / 0.62)));
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/><path d="${rects}" fill="#000" shape-rendering="crispEdges"/><text x="${w / 2}" y="${tall + 17}" font-family="monospace" font-size="${font}" text-anchor="middle" fill="#000">${esc(label)}</text></svg>`, width: w * 3, height: h * 3 };
}

// ---------------- The tool ----------------
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) { const t = String(input[key] ?? '').trim(); if (t) out[key] = t.slice(0, max); }
  return out;
}

export function run(data, input) {
  const notes = [];
  const fail = summary => ({ ok: false, input, summary, matches: [], notes });
  let type = String(input.type ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'qr';
  type = { qrcode: 'qr', upc: 'upca', itf14: 'itf', interleaved2of5: 'itf', ean: 'ean13' }[type] ?? type;
  if (!data.types[type]) { notes.push(`There is no type called "${input.type}", so this is a QR code.`); type = 'qr'; }
  const name = data.types[type].title;
  const raw = String(input.text ?? '');
  if (!raw.trim()) return fail('Give the text or number to encode.');
  if (raw.length > 3000) return fail('That is too long: 3,000 characters at most.');
  const done = (value, image, summary, extra = []) => ({
    ok: true, input, summary,
    matches: [{ id: type, label: name, detail: value }, ...extra], notes, slots: slots(input),
    view: image ? { type: 'code', kind: type, value, ...image } : null,
  });

  if (type === 'qr') {
    const level = LEVELS.includes(String(input.level ?? '').toUpperCase()) ? String(input.level).toUpperCase() : 'M';
    if (input.level && level !== String(input.level).toUpperCase()) notes.push('Error correction is L, M, Q or H, so M was used.');
    const qr = qrMatrix(raw, level);
    if (!qr) return fail('Too much text for one QR code. Shorten it or use a lower error correction level.');
    return done(raw, qrSvg(qr), `QR code, version ${qr.version}, error correction ${level}, ${qr.size} × ${qr.size} modules.`);
  }

  const compact = raw.replace(/[\s-]/g, '');
  if (type === 'check') {
    if (!/^\d{1,30}$/.test(compact)) return fail('A check digit is worked out from digits only (30 at most).');
    const next = checkDigit(compact), whole = compact.length > 1 && checkDigit(compact.slice(0, -1)) === compact.slice(-1);
    return done(compact + next, null, `Check digit for ${compact}: ${next}. As a complete number, its last digit is ${whole ? 'correct' : 'not a correct check digit'}.`,
      [{ id: 'verify', label: 'Last digit of what you typed', detail: whole ? 'correct' : 'not correct' }]);
  }
  if (['ean13', 'ean8', 'upca'].includes(type)) {
    const length = { ean13: 13, ean8: 8, upca: 12 }[type];
    if (!/^\d+$/.test(compact) || (compact.length !== length && compact.length !== length - 1)) return fail(`${name} takes ${length - 1} digits (the check digit is added) or ${length} (it is verified).`);
    const body = compact.slice(0, length - 1), digit = checkDigit(body), value = body + digit;
    if (compact.length === length && compact !== value) return fail(`Wrong check digit: ${compact} should end in ${digit}.`);
    const image = barSvg(ean(type === 'upca' ? `0${value}` : value).widths, value);
    return done(value, image, `${name} ${value} (check digit ${digit} ${compact.length === length ? 'verified' : 'added'}).`);
  }
  const addCheck = /^(yes|true|1|on)$/i.test(String(input.check ?? ''));
  if (type === 'itf') {
    let value = compact;
    if (!/^\d{1,80}$/.test(value)) return fail('ITF takes digits only (80 at most).');
    if (addCheck) value += checkDigit(value);
    if (value.length % 2) { value = `0${value}`; notes.push('ITF needs an even number of digits, so a leading 0 was added.'); }
    return done(value, barSvg(itf(value).widths, value), `ITF ${value}${addCheck ? ' (check digit added)' : ''}.`);
  }
  if (type === 'code39') {
    let value = raw.toUpperCase();
    if (value.length > 60 || ![...value].every(c => c !== '*' && C39_CHARS.includes(c))) return fail('Code 39 takes up to 60 of: 0-9, A-Z, space and - . $ / + %.');
    if (value !== raw) notes.push('Code 39 has no lower case, so the letters were converted.');
    if (addCheck) value += C39_CHARS[[...value].reduce((s, c) => s + C39_CHARS.indexOf(c), 0) % 43];
    return done(value, barSvg(code39(value).widths, value), `Code 39, ${value.length} characters${addCheck ? ' including the check character' : ''}.`);
  }
  if (raw.length > 250 || [...raw].some(c => c.charCodeAt(0) > 127)) return fail('Code 128 takes up to 250 plain ASCII characters. Use a QR code for other text.');
  const bars = code128(raw);
  if (bars.error) return fail(bars.error);
  return done(raw, barSvg(bars.widths, raw.replace(/[\x00-\x1f\x7f]/g, ' ')), `Code 128, ${raw.length} characters.`);
}
