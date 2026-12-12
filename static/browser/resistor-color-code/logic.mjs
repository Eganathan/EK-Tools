// Resistor colour codes, both ways: the bands on a through-hole resistor to its value, and a value to the bands for 4, 5 and 3 bands. Resistance is kept in whole milliohms,
// so values like 0.47 ohm or 4.7 kilohm never meet rounding error. Plain functions (Browser Tool Spec B-21).
import { COLORS, DIGITS, NAMES, cap, colorList, axialSvg } from '../_shared/colour-bands.mjs';
const ALL = NAMES.map(c => [c, cap(c)]);
export const meta = { id: 'resistor-color-code', access: 'open', sample: { mode: 'bands', count: '4', band1: 'yellow', band2: 'violet', band3: 'red', band4: 'gold', band5: 'brown', band6: 'brown', value: '4.7k', tolerance: '5' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'bands', options: [['bands', 'Colour bands to value'], ['value', 'Value to colour bands']] },
  { name: 'count', label: 'Number of bands', type: 'select', default: '4', options: [['3', '3 bands'], ['4', '4 bands'], ['5', '5 bands'], ['6', '6 bands (with temperature coefficient)']], when: { mode: ['bands'] } },
  { name: 'band1', label: 'Band 1', type: 'select', default: 'yellow', options: ALL, when: { mode: ['bands'] } },
  { name: 'band2', label: 'Band 2', type: 'select', default: 'violet', options: ALL, when: { mode: ['bands'] } },
  { name: 'band3', label: 'Band 3', type: 'select', default: 'red', options: ALL, when: { mode: ['bands'] } },
  { name: 'band4', label: 'Band 4', type: 'select', default: 'gold', options: ALL, when: { mode: ['bands'], count: ['4', '5', '6'] } },
  { name: 'band5', label: 'Band 5', type: 'select', default: 'brown', options: ALL, when: { mode: ['bands'], count: ['5', '6'] } },
  { name: 'band6', label: 'Band 6', type: 'select', default: 'brown', options: ALL, when: { mode: ['bands'], count: ['6'] } },
  { name: 'value', label: 'Resistance (4.7k, 4k7, 470, 2M2, 0.47, 4R7, 100 ohm)', type: 'text', placeholder: 'for example 4.7k', when: { mode: ['value'] } },
  { name: 'tolerance', label: 'Tolerance', type: 'select', default: '5', options: [['1', '±1%'], ['2', '±2%'], ['5', '±5% (the usual)'], ['10', '±10%'], ['0.5', '±0.5%'], ['0.25', '±0.25%'], ['0.1', '±0.1%'], ['0.05', '±0.05%'], ['20', '±20% (no tolerance band)']], when: { mode: ['value'] } }] };

export const MULT = { black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, violet: 7, grey: 8, white: 9, gold: -1, silver: -2 };   // the power of ten
export const TOLERANCE = { brown: 1, red: 2, green: 0.5, blue: 0.25, violet: 0.1, grey: 0.05, gold: 5, silver: 10 };   // percent
export const TEMPCO = { black: 250, brown: 100, red: 50, orange: 15, yellow: 25, green: 20, blue: 10, violet: 5, grey: 1 };   // parts per million per kelvin
const BY_POWER = Object.fromEntries(Object.entries(MULT).map(([c, p]) => [p, c])), BY_TOL = Object.fromEntries(Object.entries(TOLERANCE).map(([c, t]) => [t, c]));

// ---- values ----
export function parseOhms(text) {   // -> whole milliohms
  const t = String(text).trim().toLowerCase().replace(/ohms?|[ωΩ\s]/g, '').replace(',', '.');
  const fail = () => { throw new Error('Write the resistance like 4.7k, 4k7, 470, 2M2, 0.47 or 4R7. (M or m means mega, k means kilo, R means ohm.)'); };
  if (!t) fail();
  let digits, frac, exp; const unit = { r: 0, k: 3, m: 6, g: 9, '': 0 };
  let m = /^(\d*)([rkmg])(\d*)$/.exec(t);               // letter as the decimal point: 4k7, 4R7, R47
  if (m && (m[1] || m[3])) { digits = (m[1] || '0') + m[3]; frac = m[3].length; exp = unit[m[2]]; }
  else if ((m = /^(\d+)(?:\.(\d+))?([kmg]?)$/.exec(t))) { digits = m[1] + (m[2] ?? ''); frac = (m[2] ?? '').length; exp = unit[m[3]]; }
  else fail();
  const power = exp + 3 - frac, n = Number(digits);                      // milliohms = digits x 10^power
  if (power < 0) { if (n % 10 ** -power !== 0) throw new Error('That has more precision than 0.001 ohm, which is as fine as this tool goes.'); var mo = n / 10 ** -power; } else mo = n * 10 ** power;
  if (mo > 1e15) throw new Error('That is larger than 999 gigohms, beyond what bands can show.');
  return mo;
}
export function formatOhms(ohms) {   // a Number of ohms
  if (ohms === 0) return '0 Ω';
  const [div, unit] = ohms >= 1e9 ? [1e9, 'GΩ'] : ohms >= 1e6 ? [1e6, 'MΩ'] : ohms >= 1e3 ? [1e3, 'kΩ'] : [1, 'Ω'];
  return `${+(ohms / div).toFixed(3)} ${unit}`;
}
export function rkm(mo) {   // the "4k7" style
  if (mo === 0) return '0R';
  const ohms = mo / 1000, [div, L] = ohms >= 1e9 ? [1e9, 'G'] : ohms >= 1e6 ? [1e6, 'M'] : ohms >= 1e3 ? [1e3, 'k'] : [1, 'R'], s = String(+(ohms / div).toFixed(3));
  return s.includes('.') ? s.replace('.', L).replace(/^0(?=[RkMG])/, '') : s + L;
}
export function encodeBands(mo, digits) {   // -> { D, power } with D a string of exactly `digits` digits, or null
  if (!(mo > 0)) return null;
  for (let p = -2; p <= 9; p++) { const scale = 10 ** (p + 3); if (mo % scale !== 0) continue; const D = mo / scale; if (D >= 10 ** (digits - 1) && D < 10 ** digits) return { D: String(D), power: p }; }
  return null;
}
export function bandsFor(mo, digits, tol, tempco) {
  const e = encodeBands(mo, digits); if (!e) return null;
  const bands = [...e.D].map(d => DIGITS[Number(d)]); bands.push(BY_POWER[e.power]);
  if (tol !== 20) bands.push(BY_TOL[tol]);
  if (tempco) bands.push(tempco);
  return bands;
}
export function decodeBands(input) {
  const b = input.map(x => String(x).toLowerCase()), n = b.length;
  if (n < 3 || n > 6) throw new Error('A resistor has 3 to 6 bands.');
  const d = n >= 5 ? 3 : 2;
  for (let i = 0; i < d; i++) if (!DIGITS.includes(b[i])) throw new Error(`Band ${i + 1} is a digit, so it can be black, brown, red, orange, yellow, green, blue, violet, grey or white, not ${b[i]}.${['gold', 'silver'].includes(b[i]) && i === 0 ? ' Gold and silver mark the tolerance end: try reading the resistor from the other end.' : ''}`);
  if (!(b[d] in MULT)) throw new Error(`Band ${d + 1} is the multiplier, and ${b[d]} is not one.`);
  let tol = 20; if (n >= d + 2) { tol = TOLERANCE[b[d + 1]]; if (tol === undefined) throw new Error(`Band ${d + 2} is the tolerance, which can be brown, red, green, blue, violet, grey, gold or silver, not ${b[d + 1]}.`); }
  let tempco = null; if (n === 6) { tempco = TEMPCO[b[5]]; if (tempco === undefined) throw new Error(`Band 6 is the temperature coefficient, which can be black, brown, red, orange, yellow, green, blue, violet or grey, not ${b[5]}.`); }
  const D = Number(b.slice(0, d).map(c => DIGITS.indexOf(c)).join('')), power = MULT[b[d]];
  return { mo: D * 10 ** (power + 3), D, power, tol, tempco, bands: b };
}
const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
export const E96 = [100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130, 133, 137, 140, 143, 147, 150, 154, 158, 162, 165, 169, 174, 178, 182, 187, 191, 196, 200, 205, 210, 215, 221, 226, 232, 237, 243, 249, 255, 261, 267, 274, 280, 287, 294, 301, 309, 316, 324, 332, 340, 348, 357, 365, 374, 383, 392, 402, 412, 422, 432, 442, 453, 464, 475, 487, 499, 511, 523, 536, 549, 562, 576, 590, 604, 619, 634, 649, 665, 681, 698, 715, 732, 750, 768, 787, 806, 825, 845, 866, 887, 909, 931, 953, 976];
export function series(mo) {   // which standard preferred-value series the value belongs to
  if (!(mo > 0)) return []; let m = mo; while (m >= 1000) { if (m % 10) return []; m /= 10; } while (m < 100) m *= 10;
  const out = []; if (m % 10 === 0 && E12.includes(m / 10)) out.push('E12'); if (m % 10 === 0 && E24.includes(m / 10)) out.push('E24'); if (E96.includes(m)) out.push('E96'); return out;
}
const tolText = t => `±${t}%`;
function picture(bands, gapAfter) { return axialSvg(bands, { gapAfter }); }

export function run(input = {}) {
  const { mode = 'bands' } = input;
  if (mode === 'bands') {
    const n = Number(input.count) || 4, bands = [1, 2, 3, 4, 5, 6].slice(0, n).map(i => String(input['band' + i] ?? ''));
    let r; try { r = decodeBands(bands); } catch (e) { return { ok: false, summary: e.message }; }
    const ohms = r.mo / 1000, lo = ohms * (1 - r.tol / 100), hi = ohms * (1 + r.tol / 100), s = series(r.mo);
    const out = [{ label: 'Bands', value: colorList(r.bands), svg: picture(r.bands, n >= 4 ? (n >= 5 ? 3 : 2) : -1) }, { label: 'Resistance', value: formatOhms(ohms) }, { label: 'Tolerance', value: tolText(r.tol) }, { label: 'It could really be', value: `${formatOhms(lo)} to ${formatOhms(hi)}` },
      { label: 'Also written', value: `${rkm(r.mo)}  ·  ${+ohms.toFixed(3)} Ω` }, { label: 'How', value: `${r.D} × 10^${r.power} Ω` }];
    if (r.tempco !== null) out.push({ label: 'Temperature coefficient', value: `${r.tempco} ppm/K` });
    const notes = []; if (s.length) notes.push(`${formatOhms(ohms)} is a standard ${s.join(', ')} value.`); else notes.push('This is not a standard E12, E24 or E96 value: check the bands (and their order) again.');
    if (n === 3) notes.push('With no tolerance band the tolerance is ±20%.');
    return { ok: true, summary: `${formatOhms(ohms)}, ${tolText(r.tol)}.`, outputs: out, notes };
  }
  // value to bands
  if (!String(input.value ?? '').trim()) return { ok: true, summary: 'Write a resistance to see its bands.', outputs: [] };
  let mo; try { mo = parseOhms(input.value); } catch (e) { return { ok: false, summary: e.message }; }
  if (mo === 0) return { ok: true, summary: '0 Ω is a single black band: a wire link.', outputs: [{ label: 'Bands', value: 'Black', svg: picture(['black'], -1) }] };
  const tol = Number(input.tolerance) || 5, out = [], notes = [];
  const four = bandsFor(mo, 2, tol), five = bandsFor(mo, 3, tol), three = tol === 20 ? bandsFor(mo, 2, 20) : null;
  if (three) out.push({ label: '3 bands', value: colorList(three), svg: picture(three, -1) });
  if (four && tol !== 20) out.push({ label: '4 bands', value: colorList(four), svg: picture(four, 2) });
  if (five) out.push({ label: '5 bands', value: colorList(five), svg: picture(five, 3) });
  if (!out.length) return { ok: false, summary: `${formatOhms(mo / 1000)} cannot be shown with 2 or 3 digits and a multiplier. Resistor bands only carry 3 significant digits.` };
  if (!four && five) notes.push('Four bands cannot show this value: it needs three digits.');
  if (!five && four) notes.push('Five bands cannot show this value.');
  const s = series(mo); notes.push(s.length ? `${formatOhms(mo / 1000)} is a standard ${s.join(', ')} value.` : 'This is not a standard E-series value, so a shop may not stock it.');
  notes.push('Hold the resistor with the tolerance band (gold, silver or brown, set apart a little) on the right, and read from the left.');
  return { ok: true, summary: `${formatOhms(mo / 1000)}, ${tolText(tol)}.`, outputs: out, notes };
}
