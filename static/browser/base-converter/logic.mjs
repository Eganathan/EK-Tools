// A whole number written in one base (2 to 36), shown in the common ones. Works for numbers of any size.
export const meta = { id: 'base-converter', access: 'open', sample: { input: '255', from: '10' }, inputs: [
  { name: 'input', label: 'Number', type: 'text', placeholder: 'for example 255, ff, 11111111 or -0x1F' },
  { name: 'from', label: 'It is written in', type: 'select', default: '10', options: [['10', 'Decimal (base 10)'], ['2', 'Binary (base 2)'], ['8', 'Octal (base 8)'], ['16', 'Hexadecimal (base 16)'], ...Array.from({ length: 33 }, (_, i) => i + 3).filter(b => ![8, 10, 16].includes(b)).map(b => [String(b), `Base ${b}`])] }] };
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
export function parse(text, base) {
  let t = String(text).trim().toLowerCase().replace(/[\s_,]/g, ''), neg = false;
  if (t[0] === '-' || t[0] === '+') { neg = t[0] === '-'; t = t.slice(1); }
  const prefix = { 2: '0b', 8: '0o', 16: '0x' }[base]; if (prefix && t.startsWith(prefix)) t = t.slice(2);
  if (!t) throw new Error('Write a number.');
  let n = 0n; for (const c of t) { const d = DIGITS.indexOf(c); if (d < 0 || d >= base) throw new Error(`"${c}" is not a digit in base ${base}.${base < 36 ? ` Base ${base} uses ${DIGITS.slice(0, base).toUpperCase().replace(/(.)(?=.)/g, '$1 ').slice(0, 40)}${base > 20 ? ' …' : ''}.` : ''}`); n = n * BigInt(base) + BigInt(d); }
  return neg ? -n : n;
}
export const format = (n, base) => (n < 0n ? '-' : '') + (n < 0n ? -n : n).toString(base);
export function run({ input = '', from = '10' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Write a number to convert.', outputs: [] };
  let n; try { n = parse(input, Number(from)); } catch (e) { return { ok: false, summary: e.message }; }
  return { ok: true, summary: `${n.toString()} in decimal.`, outputs: [['Decimal', 10], ['Binary', 2], ['Octal', 8], ['Hexadecimal', 16], ['Base 32', 32], ['Base 36', 36]].map(([label, b]) => ({ label, value: b > 10 ? format(n, b).toUpperCase() : format(n, b) })), notes: n > 2n ** 53n || n < -(2n ** 53n) ? ['This number is larger than a normal computer number can hold exactly; it is worked out exactly here.'] : [] };
}
