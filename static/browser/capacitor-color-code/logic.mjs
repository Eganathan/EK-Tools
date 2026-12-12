// Capacitor codes, both ways: the colour bands of older capacitors (value, tolerance, voltage), and the numbers printed on modern ones (such as 104K). Values are kept in hundredths of a
// picofarad, whole numbers, so 4.7 pF and 0.1 uF never meet rounding error. Plain functions (Browser Tool Spec B-21).
//
// There is no single standard for capacitor colours: several old schemes exist, and they differ for tolerance and voltage. This tool uses the most widely listed one. Check the data sheet for yours.
import { COLORS, DIGITS, NAMES, cap, colorList, axialSvg } from '../_shared/colour-bands.mjs';
const ALL = NAMES.map(c => [c, cap(c)]);
export const meta = { id: 'capacitor-color-code', access: 'open', sample: { mode: 'bands', count: '5', band1: 'brown', band2: 'black', band3: 'yellow', band4: 'white', band5: 'red', value: '100n', tolerance: '10', voltage: '250', code: '104K' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'bands', options: [['bands', 'Colour bands to value'], ['value', 'Value to colour bands'], ['code', 'Printed code (like 104K) to value'], ['printed', 'Value to printed code']] },
  { name: 'count', label: 'Number of bands', type: 'select', default: '5', options: [['3', '3 bands (value only)'], ['4', '4 bands (value and tolerance)'], ['5', '5 bands (value, tolerance and voltage)']], when: { mode: ['bands'] } },
  { name: 'band1', label: 'Band 1', type: 'select', default: 'brown', options: ALL, when: { mode: ['bands'] } },
  { name: 'band2', label: 'Band 2', type: 'select', default: 'black', options: ALL, when: { mode: ['bands'] } },
  { name: 'band3', label: 'Band 3 (multiplier)', type: 'select', default: 'yellow', options: ALL, when: { mode: ['bands'] } },
  { name: 'band4', label: 'Band 4 (tolerance)', type: 'select', default: 'white', options: ALL, when: { mode: ['bands'], count: ['4', '5'] } },
  { name: 'band5', label: 'Band 5 (voltage)', type: 'select', default: 'red', options: ALL, when: { mode: ['bands'], count: ['5'] } },
  { name: 'value', label: 'Capacitance (100n, 0.1u, 4.7 µF, 22p, 470 nF)', type: 'text', placeholder: 'for example 100n', when: { mode: ['value', 'printed'] } },
  { name: 'tolerance', label: 'Tolerance', type: 'select', default: '10', options: [['1', '±1%'], ['2', '±2%'], ['3', '±3%'], ['5', '±5%'], ['10', '±10%'], ['20', '±20%']], when: { mode: ['value', 'printed'] } },
  { name: 'voltage', label: 'Voltage (for 5 bands)', type: 'select', default: '250', options: [['100', '100 V'], ['250', '250 V'], ['300', '300 V'], ['400', '400 V'], ['500', '500 V'], ['600', '600 V'], ['700', '700 V'], ['800', '800 V'], ['900', '900 V'], ['1000', '1000 V'], ['2000', '2000 V']], when: { mode: ['value'] } },
  { name: 'code', label: 'Printed code (104, 104K, 473J, 4R7, 22)', type: 'text', placeholder: 'for example 104K', when: { mode: ['code'] } }] };

export const MULT = { black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, grey: -2, white: -1 };   // the power of ten of picofarads
const BY_POWER = Object.fromEntries(Object.entries(MULT).map(([c, p]) => [p, c]));
export const TOLERANCE = { black: 20, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, white: 10 }, BY_TOL = Object.fromEntries(Object.entries(TOLERANCE).map(([c, t]) => [t, c]));
export const VOLTAGE = { brown: 100, red: 250, orange: 300, yellow: 400, green: 500, blue: 600, violet: 700, grey: 800, white: 900, gold: 1000, silver: 2000 }, BY_VOLT = Object.fromEntries(Object.entries(VOLTAGE).map(([c, v]) => [v, c]));
export const LETTERS = { B: '±0.1 pF', C: '±0.25 pF', D: '±0.5 pF', F: '±1%', G: '±2%', H: '±3%', J: '±5%', K: '±10%', M: '±20%', Z: '+80% / −20%' }, LETTER_OF_TOL = { 1: 'F', 2: 'G', 3: 'H', 5: 'J', 10: 'K', 20: 'M' };

export function parseFarads(text) {   // -> hundredths of a picofarad
  const t = String(text).trim().toLowerCase().replace(/[µμ]/g, 'u').replace(/farads?|f$/g, '').replace(/\s/g, '').replace(',', '.');
  const m = /^(\d+)(?:\.(\d+))?([pnu])?$/.exec(t);
  if (!m) throw new Error('Write the capacitance like 100n, 0.1u, 4.7u, 22p or 470nF.');
  if (!m[3]) throw new Error('Add a unit: p (picofarad), n (nanofarad) or u (microfarad), for example 100n.');
  const digits = m[1] + (m[2] ?? ''), frac = (m[2] ?? '').length, exp = { p: 0, n: 3, u: 6 }[m[3]], power = exp + 2 - frac, n = Number(digits);   // hundredths of pF = digits x 10^power
  if (power < 0) { if (n % 10 ** -power !== 0) throw new Error('That has more precision than 0.01 pF, which is as fine as this tool goes.'); return n / 10 ** -power; }
  const v = n * 10 ** power; if (v > 1e11) throw new Error('That is larger than 1 millifarad, beyond what these codes show.'); return v;
}
export function formatFarads(c) {   // c in hundredths of a pF
  const pf = c / 100; if (pf >= 1e6) return `${+(pf / 1e6).toFixed(4)} µF`; if (pf >= 1e3) return `${+(pf / 1e3).toFixed(3)} nF`; return `${+pf.toFixed(2)} pF`;
}
const allUnits = c => { const pf = c / 100; return `${+pf.toFixed(2)} pF  =  ${+(pf / 1e3).toFixed(5)} nF  =  ${+(pf / 1e6).toFixed(7)} µF`; };

export function encodeBands(c) {   // -> { D, power } with D two digits, or null
  if (!(c > 0)) return null;
  for (const p of [-2, -1, 0, 1, 2, 3, 4, 5, 6]) { const s = 10 ** (p + 2); if (c % s === 0) { const D = c / s; if (D >= 10 && D <= 99) return { D: String(D), power: p }; } }
  return null;
}
export function decodeBands(input) {
  const b = input.map(x => String(x).toLowerCase()), n = b.length;
  for (let i = 0; i < 2; i++) if (!DIGITS.includes(b[i])) throw new Error(`Band ${i + 1} is a digit, so it can be black, brown, red, orange, yellow, green, blue, violet, grey or white, not ${b[i]}.`);
  if (!(b[2] in MULT)) throw new Error(`Band 3 is the multiplier, which can be black, brown, red, orange, yellow, green, blue, grey or white, not ${b[2]}.`);
  let tol = 20; if (n >= 4) { tol = TOLERANCE[b[3]]; if (tol === undefined) throw new Error(`Band 4 is the tolerance, which can be black, brown, red, orange, yellow, green, blue or white, not ${b[3]}.`); }
  let volt = null; if (n === 5) { volt = VOLTAGE[b[4]]; if (volt === undefined) throw new Error(`Band 5 is the voltage, which can be brown, red, orange, yellow, green, blue, violet, grey, white, gold or silver, not ${b[4]}.`); }
  const D = Number(b.slice(0, 2).map(c => DIGITS.indexOf(c)).join('')), power = MULT[b[2]];
  return { c: D * 10 ** (power + 2), D, power, tol, volt, bands: b };
}
export function decodePrinted(raw) {   // -> { c, tolLetter, extra }
  const text = String(raw).trim().toUpperCase(); if (!text) throw new Error('Write the code printed on the capacitor.');
  const [first, ...rest] = text.split(/\s+/), extra = rest.join(' ');
  let m;
  if ((m = /^(\d*)R(\d+)([BCDFGHJKMZ])?$/.exec(first.replace(/[.]/, 'R')))) return { c: Number((m[1] || '0') + m[2]) * 10 ** (2 - m[2].length), tolLetter: m[3] ?? null, extra, scheme: 'R as the decimal point (picofarads)' };
  if ((m = /^(\d{1,2})([BCDFGHJKMZ])?$/.exec(first))) return { c: Number(m[1]) * 100, tolLetter: m[2] ?? null, extra, scheme: '1 or 2 digits: picofarads as printed' };
  if ((m = /^(\d{2})(\d)([BCDFGHJKMZ])?$/.exec(first))) { const pw = Number(m[2]), mult = pw === 8 ? -2 : pw === 9 ? -1 : pw; return { c: Number(m[1]) * 10 ** (mult + 2), tolLetter: m[3] ?? null, extra, scheme: '3 digits: two digits and a power of ten (picofarads)' }; }   // a 3rd digit of 8 means x0.01 and 9 means x0.1
  throw new Error(`"${first}" is not a code I know. A capacitor shows 3 digits and maybe a tolerance letter (104K), an R as the decimal point (4R7), or 1 or 2 digits for picofarads (22).`);
}
export function encodePrinted(c, tol) {
  const out = []; const letter = LETTER_OF_TOL[tol] ?? '';
  if (c < 10000) { const pf = c / 100, ip = Math.floor(pf), fr = String(Math.round(c % 100)).padStart(2, '0').replace(/0+$/, ''); out.push({ code: ip === 0 ? `R${fr}` : fr ? `${ip}R${fr}` : String(ip), scheme: pf < 10 ? 'R as the decimal point (picofarads)' : 'picofarads as printed' }); }
  for (const p of [0, 1, 2, 3, 4, 5, 6, 7]) { const s = 10 ** (p + 2); if (c % s === 0) { const D = c / s; if (D >= 10 && D <= 99) { out.push({ code: `${D}${p}`, scheme: '3 digits: two digits and a power of ten (picofarads)' }); break; } } }
  return out.map(o => ({ ...o, code: o.code + letter }));
}
export function run(input = {}) {
  const { mode = 'bands' } = input;
  if (mode === 'bands') {
    const n = Number(input.count) || 5, bands = [1, 2, 3, 4, 5].slice(0, n).map(i => String(input['band' + i] ?? ''));
    let r; try { r = decodeBands(bands); } catch (e) { return { ok: false, summary: e.message }; }
    const out = [{ label: 'Bands', value: colorList(r.bands), svg: axialSvg(r.bands, { gapAfter: n >= 4 ? 2 : -1, body: '#c8913a', ends: '#b3802e' }) }, { label: 'Capacitance', value: formatFarads(r.c) }, { label: 'In every unit', value: allUnits(r.c) }, { label: 'Tolerance', value: `±${r.tol}%` }];
    if (r.volt !== null) out.push({ label: 'Voltage', value: `${r.volt} V` });
    return { ok: true, summary: `${formatFarads(r.c)}, ±${r.tol}%${r.volt !== null ? `, ${r.volt} V` : ''}.`, outputs: out, notes: ['Several old colour schemes exist, and they differ for tolerance and voltage. Check the data sheet of your capacitor.'] };
  }
  if (mode === 'code') {
    if (!String(input.code ?? '').trim()) return { ok: true, summary: 'Write the code printed on the capacitor.', outputs: [] };
    let r; try { r = decodePrinted(input.code ?? ''); } catch (e) { return { ok: false, summary: e.message }; }
    const out = [{ label: 'Capacitance', value: formatFarads(r.c) }, { label: 'In every unit', value: allUnits(r.c) }, { label: 'Scheme', value: r.scheme }];
    if (r.tolLetter) out.push({ label: 'Tolerance', value: `${r.tolLetter}: ${LETTERS[r.tolLetter]}` }); if (r.extra) out.push({ label: 'Also printed', value: r.extra, note: 'Usually the voltage rating.' });
    return { ok: true, summary: `${formatFarads(r.c)}.`, outputs: out, notes: ['The first two digits are the value and the third is how many zeros follow, in picofarads: 104 is 10 followed by 4 zeros, 100,000 pF, which is 100 nF or 0.1 µF.'] };
  }
  if (!String(input.value ?? '').trim()) return { ok: true, summary: 'Write a capacitance to see its code.', outputs: [] };
  let c; try { c = parseFarads(input.value); } catch (e) { return { ok: false, summary: e.message }; }
  const tol = Number(input.tolerance) || 10;
  if (mode === 'printed') {
    const codes = encodePrinted(c, tol); if (!codes.length) return { ok: false, summary: `${formatFarads(c)} cannot be written as a 3-digit code. These codes carry 2 significant digits.` };
    return { ok: true, summary: `${formatFarads(c)} can be printed as ${codes.map(x => x.code).join(' or ')}.`, outputs: codes.map(x => ({ label: x.scheme, value: x.code })), notes: LETTER_OF_TOL[tol] ? [`The letter is the tolerance: ${LETTER_OF_TOL[tol]} means ${LETTERS[LETTER_OF_TOL[tol]]}.`] : [`There is no standard letter for ±${tol}%, so none is added.`] };
  }
  const e = encodeBands(c); if (!e) return { ok: false, summary: `${formatFarads(c)} cannot be shown with two digits and a multiplier. Colour bands carry 2 significant digits.` };
  const bands = [...e.D].map(d => DIGITS[Number(d)]); bands.push(BY_POWER[e.power]);
  const out = [{ label: '3 bands (value only, ±20%)', value: colorList(bands), svg: axialSvg(bands, { body: '#c8913a', ends: '#b3802e' }) }];
  if (BY_TOL[tol]) { const b4 = [...bands, BY_TOL[tol]]; out.push({ label: '4 bands (with tolerance)', value: colorList(b4), svg: axialSvg(b4, { gapAfter: 2, body: '#c8913a', ends: '#b3802e' }) }); const v = Number(input.voltage) || 250; if (BY_VOLT[v]) { const b5 = [...b4, BY_VOLT[v]]; out.push({ label: '5 bands (with voltage)', value: colorList(b5), svg: axialSvg(b5, { gapAfter: 2, body: '#c8913a', ends: '#b3802e' }) }); } }
  else out.push({ label: 'Tolerance', value: `No colour for ±${tol}% in this scheme.` });
  return { ok: true, summary: `${formatFarads(c)}.`, outputs: out, notes: ['Several old colour schemes exist, and they differ for tolerance and voltage. Check the data sheet of your capacitor.'] };
}
