// Text to its bytes written in binary, hex, decimal or octal, and back. Text is UTF-8, so a letter such as é is two bytes.
export const meta = { id: 'text-binary', access: 'open', sample: { mode: 'to', base: '2', input: 'Hi é' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'to', options: [['to', 'Text to bytes'], ['from', 'Bytes to text']] },
  { name: 'base', label: 'Written in', type: 'select', default: '2', options: [['2', 'Binary (8 digits each)'], ['16', 'Hexadecimal'], ['10', 'Decimal'], ['8', 'Octal']] },
  { name: 'input', label: 'Input', type: 'textarea', rows: 5, placeholder: 'Type or paste here' }] };
const WIDTH = { 2: 8, 16: 2, 10: 3, 8: 3 }, DIGITS = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[0-9a-f]+$/i };
export function run({ mode = 'to', base = '2', input = '' } = {}) {
  const b = Number(base); if (!WIDTH[b]) return { ok: false, summary: 'Choose binary, hex, decimal or octal.' };
  if (!String(input).length) return { ok: true, summary: 'Write something to convert.', outputs: [] };
  if (mode === 'to') { const bytes = new TextEncoder().encode(input); return { ok: true, summary: `${bytes.length} byte${bytes.length === 1 ? '' : 's'}.`, outputs: [{ label: ['', '', 'Binary', '', '', '', '', '', 'Octal', '', 'Decimal', '', '', '', '', '', 'Hex'][b], value: [...bytes].map(x => x.toString(b).padStart(WIDTH[b], '0')).join(' ') }] }; }
  let tokens = String(input).trim().replace(/0x/gi, '').split(/[\s,;]+/).filter(Boolean);
  if (b !== 10 && tokens.length === 1 && tokens[0].length > WIDTH[b]) tokens = tokens[0].match(new RegExp(`.{1,${WIDTH[b]}}`, 'g'));   // one long run: cut it into bytes
  if (tokens.some(t => !DIGITS[b].test(t))) return { ok: false, summary: `Some of this is not ${{ 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hex' }[b]}. Use only ${{ 2: '0 and 1', 8: 'the digits 0 to 7', 10: 'digits', 16: 'the digits 0-9 and a-f' }[b]}, separated by spaces.` };
  const nums = tokens.map(t => parseInt(t, b)); if (nums.some(n => n > 255)) return { ok: false, summary: 'A byte is at most 255 (11111111 in binary, ff in hex). One of these is bigger.' };
  try { return { ok: true, summary: `${nums.length} byte${nums.length === 1 ? '' : 's'} read.`, outputs: [{ label: 'Text', value: new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(nums)) }] }; }
  catch { return { ok: false, summary: 'These bytes are not valid UTF-8 text. Check the base, and that no byte is missing.' }; }
}
