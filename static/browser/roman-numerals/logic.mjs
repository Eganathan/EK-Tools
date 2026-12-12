// Whole numbers and Roman numerals, both ways, from 1 to 3999 (the largest the usual letters can write).
export const meta = { id: 'roman-numerals', access: 'open', sample: { input: '1994' }, inputs: [
  { name: 'input', label: 'A number (1 to 3999) or a Roman numeral', type: 'text', placeholder: 'for example 2026 or MMXXVI' }] };
const TABLE = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n) { if (!Number.isInteger(n) || n < 1 || n > 3999) throw new RangeError('Roman numerals here run from 1 to 3999.'); let out = ''; for (const [v, s] of TABLE) while (n >= v) { out += s; n -= v; } return out; }
export function fromRoman(text) {
  const t = String(text).trim().toUpperCase();
  if (!/^[IVXLCDM]+$/.test(t)) throw new Error('A Roman numeral uses only the letters I, V, X, L, C, D and M.');
  let n = 0; for (let i = 0; i < t.length; i++) { const v = TABLE.find(([, s]) => s === t[i])[0], nx = i + 1 < t.length ? TABLE.find(([, s]) => s === t[i + 1])[0] : 0; n += v < nx ? -v : v; }
  if (toRoman(n) !== t) throw new Error(`"${t}" is not written the standard way. ${n} is ${toRoman(n)}.`);
  return n;
}
export function run({ input = '' } = {}) {
  const t = String(input).trim(); if (!t) return { ok: true, summary: 'Write a number or a Roman numeral.', outputs: [] };
  try {
    if (/^\d+$/.test(t)) return { ok: true, summary: `${Number(t)} in Roman numerals.`, outputs: [{ label: 'Roman numeral', value: toRoman(Number(t)) }] };
    if (/^\d/.test(t) || /^[-+]/.test(t)) return { ok: false, summary: 'Write a whole number with digits only, from 1 to 3999.' };
    return { ok: true, summary: `${t.toUpperCase()} as a number.`, outputs: [{ label: 'Number', value: String(fromRoman(t)) }] };
  } catch (e) { return { ok: false, summary: e.message }; }
}
