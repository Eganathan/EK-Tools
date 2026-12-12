// Temperatures between Celsius, Fahrenheit, Kelvin, Rankine and Réaumur.
export const meta = { id: 'temperature-converter', access: 'open', sample: { input: '98.6', unit: 'F' }, inputs: [
  { name: 'input', label: 'Temperature', type: 'text', placeholder: 'for example 21.5 or -40' },
  { name: 'unit', label: 'It is in', type: 'select', default: 'C', options: [['C', 'Celsius (°C)'], ['F', 'Fahrenheit (°F)'], ['K', 'Kelvin (K)'], ['R', 'Rankine (°R)'], ['Re', 'Réaumur (°Ré)']] }] };
const TO_C = { C: v => v, F: v => (v - 32) * 5 / 9, K: v => v - 273.15, R: v => (v - 491.67) * 5 / 9, Re: v => v * 5 / 4 };
const FROM_C = { C: c => c, F: c => c * 9 / 5 + 32, K: c => c + 273.15, R: c => (c + 273.15) * 9 / 5, Re: c => c * 4 / 5 };
export const LABELS = { C: '°C', F: '°F', K: 'K', R: '°R', Re: '°Ré' };
export const convert = (v, from, to) => FROM_C[to](TO_C[from](v));
const round = v => { const r = Math.round(v * 1e6) / 1e6; return Object.is(r, -0) ? 0 : r; };
export function run({ input = '', unit = 'C' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Write a temperature to convert.', outputs: [] };
  const t = String(input).trim().replace(/,/g, '.').replace(/[°\s]|[cfkr]$/gi, ''), v = /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : NaN;
  if (!TO_C[unit]) return { ok: false, summary: 'Choose a unit.' }; if (Number.isNaN(v)) return { ok: false, summary: 'Write the temperature as a number, for example 21.5 or -40.' };
  const c = TO_C[unit](v); if (c < -273.15 - 1e-9) return { ok: false, summary: 'That is below absolute zero (-273.15 °C), which cannot be reached.' };
  return { ok: true, summary: `${round(v)} ${LABELS[unit]} in every unit.`, outputs: Object.keys(FROM_C).map(u => ({ label: { C: 'Celsius', F: 'Fahrenheit', K: 'Kelvin', R: 'Rankine', Re: 'Réaumur' }[u], value: `${round(convert(v, unit, u))} ${LABELS[u]}` })) };
}
