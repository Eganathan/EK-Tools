// The numbers printed on small surface-mount (SMD) resistors, both ways: a code such as 472, 4701, 4R7 or 68X to its value, and a value to every code that can write it.
// Three schemes: 3 digits (two digits and a power of ten), 4 digits (three digits and a power of ten), the letter R as a decimal point, and EIA-96 (a number from 01 to 96 that stands for
// one of the 96 values of the E96 series, then a letter for the multiplier). Resistance is whole milliohms.
import { smdSvg } from '../_shared/colour-bands.mjs';
import { parseOhms, formatOhms, rkm, E96, series } from '../resistor-color-code/logic.mjs';
export const meta = { id: 'smd-resistor-code', access: 'open', sample: { mode: 'code', code: '01C', value: '4.7k' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'code', options: [['code', 'Printed code to value'], ['value', 'Value to printed codes']] },
  { name: 'code', label: 'The code on the chip (472, 4701, 4R7, R47, 68X, 01C)', type: 'text', placeholder: 'for example 472', when: { mode: ['code'] } },
  { name: 'value', label: 'Resistance (4.7k, 4k7, 470, 0.47, 100 ohm)', type: 'text', placeholder: 'for example 4.7k', when: { mode: ['value'] } }] };
// EIA-96 multiplier letters, as a power of ten of ohms
export const LETTERS = { Z: -3, Y: -2, R: -2, X: -1, S: -1, A: 0, B: 1, H: 1, C: 2, D: 3, E: 4, F: 5 };
const LETTER_OF = { '-3': 'Z', '-2': 'Y', '-1': 'X', '0': 'A', '1': 'B', '2': 'C', '3': 'D', '4': 'E', '5': 'F' };
const fail = m => { throw new Error(m); };
export function decodeSmd(raw) {   // -> { mo, scheme, tolerance }
  const t = String(raw).trim().toUpperCase().replace(/[\sΩ]/g, '');
  if (!t) fail('Write the code printed on the chip.');
  if (/^0{1,4}$/.test(t)) return { mo: 0, scheme: 'zero-ohm link', tolerance: 'a wire link: no tolerance' };
  let m;
  if ((m = /^(\d{2})([ZYRXSABHCDEF])$/.exec(t))) {   // EIA-96
    const i = Number(m[1]); if (i < 1 || i > 96) fail('In an EIA-96 code the two digits run from 01 to 96.');
    return { mo: E96[i - 1] * 10 ** (LETTERS[m[2]] + 3), scheme: `EIA-96 (value ${E96[i - 1]} from code ${m[1]}, times 10^${LETTERS[m[2]]})`, tolerance: '±1%' };
  }
  if ((m = /^(\d*)R(\d+)$/.exec(t))) {                // R as the decimal point
    if (m[2].length > 3) fail('Too many digits after the R: a chip code has at most 3.');
    return { mo: Number((m[1] || '0') + m[2]) * 10 ** (3 - m[2].length), scheme: 'R as the decimal point', tolerance: 'not printed: see the data sheet' };
  }
  if ((m = /^(\d+)R$/.exec(t))) return { mo: Number(m[1]) * 1000, scheme: 'ohms, with R meaning ohm', tolerance: 'not printed: see the data sheet' };
  if (/^\d{3}$/.test(t)) return { mo: Number(t.slice(0, 2)) * 10 ** (Number(t[2]) + 3), scheme: '3 digits: two digits and a power of ten', tolerance: 'usually ±5% (sometimes ±2% or ±1%)' };
  if (/^\d{4}$/.test(t)) return { mo: Number(t.slice(0, 3)) * 10 ** (Number(t[3]) + 3), scheme: '4 digits: three digits and a power of ten', tolerance: 'usually ±1% (sometimes ±0.5% or ±0.1%)' };
  fail(`"${t}" is not a code I know. A chip resistor shows 3 digits (472), 4 digits (4701), an R as the decimal point (4R7), or two digits and a letter (68X).`);
}
export function encodeSmd(mo) {   // every code that can write this value: [{ code, scheme, tolerance }]
  const out = [];
  if (mo === 0) return [{ code: '000', scheme: '3 digits', tolerance: 'a wire link' }, { code: '0000', scheme: '4 digits', tolerance: 'a wire link' }];
  for (let p = 0; p <= 9; p++) { const s = 10 ** (p + 3); if (mo % s === 0) { const D = mo / s; if (D >= 10 && D <= 99) { out.push({ code: `${D}${p}`, scheme: '3 digits', tolerance: 'usually ±5%' }); break; } } }
  for (let p = 0; p <= 9; p++) { const s = 10 ** (p + 3); if (mo % s === 0) { const D = mo / s; if (D >= 100 && D <= 999) { out.push({ code: `${D}${p}`, scheme: '4 digits', tolerance: 'usually ±1%' }); break; } } }
  if (mo < 10000) {
    const ohms = Math.floor(mo / 1000), frac = String(mo % 1000).padStart(3, '0').replace(/0+$/, '');
    const code = ohms === 0 ? `R${frac}` : `${ohms}R${frac || '0'}`; if (code.length <= 4) out.push({ code, scheme: 'R as the decimal point', tolerance: 'see the data sheet' });
  }
  for (let e = -3; e <= 5; e++) { const s = 10 ** (e + 3); if (mo % s === 0) { const i = E96.indexOf(mo / s); if (i >= 0) { out.push({ code: `${String(i + 1).padStart(2, '0')}${LETTER_OF[e]}`, scheme: 'EIA-96', tolerance: '±1%' }); break; } } }
  return out;
}
export function run({ mode = 'code', code = '', value = '' } = {}) {
  if (mode === 'code') {
    if (!String(code).trim()) return { ok: true, summary: 'Write the code printed on the chip.', outputs: [] };
    let r; try { r = decodeSmd(code); } catch (e) { return { ok: false, summary: e.message }; }
    const ohms = r.mo / 1000, notes = [];
    if (/^\d{2}R$/.test(String(code).trim().toUpperCase())) notes.push('Two digits and an R are read here as EIA-96 (R means ×0.01). Older notation uses "47R" for 47 ohms: if this chip is an old one, the other reading may be right.');
    const s = series(r.mo); if (s.length) notes.push(`${formatOhms(ohms)} is a standard ${s.join(', ')} value.`);
    return { ok: true, summary: `${formatOhms(ohms)}.`, outputs: [{ label: 'On the chip', value: String(code).trim().toUpperCase(), svg: smdSvg(String(code).trim().toUpperCase()) }, { label: 'Resistance', value: formatOhms(ohms) }, { label: 'Also written', value: `${rkm(r.mo)}  ·  ${+ohms.toFixed(3)} Ω` }, { label: 'Scheme', value: r.scheme }, { label: 'Tolerance', value: r.tolerance }], notes };
  }
  if (!String(value).trim()) return { ok: true, summary: 'Write a resistance to see its codes.', outputs: [] };
  let mo; try { mo = parseOhms(value); } catch (e) { return { ok: false, summary: e.message }; }
  const codes = encodeSmd(mo);
  if (!codes.length) return { ok: false, summary: `${formatOhms(mo / 1000)} cannot be written with a 3-digit, 4-digit, R or EIA-96 code. These codes carry 2 or 3 significant digits.` };
  return { ok: true, summary: `${formatOhms(mo / 1000)} can be printed as ${codes.map(c => c.code).join(', ')}.`, outputs: [{ label: 'On the chip', value: codes[0].code, svg: smdSvg(codes[0].code) }, ...codes.map(c => ({ label: c.scheme, value: c.code, note: `Tolerance: ${c.tolerance}` }))], notes: ['The same value is often printed in more than one scheme: use the one that matches the size and the maker of your chip. Very small chips (0402 and smaller) are often not marked at all.'] };
}
