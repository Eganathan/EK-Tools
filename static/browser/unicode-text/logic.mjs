// What a piece of text is made of: each character's code point, UTF-8 bytes and UTF-16 units, its kind, and ways to write it as an escape. Also the reverse, from code points.
export const meta = { id: 'unicode-text', access: 'open', sample: { mode: 'inspect', input: 'Aé₹😀' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'inspect', options: [['inspect', 'Text to code points'], ['build', 'Code points to text']] },
  { name: 'input', label: 'Input', type: 'textarea', rows: 4, placeholder: 'Type or paste text, or code points like U+1F600 U+0041' }] };
const KINDS = [['Lu', 'capital letter'], ['Ll', 'small letter'], ['Lt', 'title-case letter'], ['Lm', 'modifier letter'], ['Lo', 'other letter'], ['Mn', 'combining mark'], ['Mc', 'spacing mark'], ['Nd', 'digit'], ['Nl', 'letter-like number'], ['No', 'other number'], ['Pc', 'connector punctuation'], ['Pd', 'dash'], ['Ps', 'opening bracket'], ['Pe', 'closing bracket'], ['Pi', 'opening quote'], ['Pf', 'closing quote'], ['Po', 'punctuation'], ['Sm', 'maths symbol'], ['Sc', 'currency symbol'], ['Sk', 'modifier symbol'], ['So', 'symbol'], ['Zs', 'space'], ['Zl', 'line separator'], ['Zp', 'paragraph separator'], ['Cc', 'control character'], ['Cf', 'invisible format character'], ['Co', 'private use'], ['Cn', 'not assigned']];
export const kind = ch => (KINDS.find(([c]) => new RegExp(`^\\p{${c}}$`, 'u').test(ch)) ?? ['', 'unknown'])[1];
const hex = (n, w = 4) => n.toString(16).toUpperCase().padStart(w, '0');
export function inspect(text) {
  return [...text].map(ch => { const cp = ch.codePointAt(0), u8 = [...new TextEncoder().encode(ch)], u16 = []; for (let i = 0; i < ch.length; i++) u16.push(ch.charCodeAt(i)); return { ch, cp, hex: `U+${hex(cp)}`, utf8: u8.map(b => hex(b, 2)).join(' '), utf16: u16.map(u => hex(u)).join(' '), kind: kind(ch) }; });
}
export function run({ mode = 'inspect', input = '' } = {}) {
  if (!String(input).length) return { ok: true, summary: 'Write something to look inside.', outputs: [] };
  if (mode === 'build') {
    const t = String(input).trim().split(/[\s,;]+/).filter(Boolean), cps = [];
    for (const x of t) { const m = /^(?:U\+|\\u\{?|&#x|0x)?([0-9a-f]{1,6});?\}?$/i.exec(x); const n = m ? parseInt(m[1], 16) : NaN; if (!(n >= 0 && n <= 0x10ffff) || (n >= 0xd800 && n <= 0xdfff)) return { ok: false, summary: `"${x}" is not a valid code point. Write them like U+1F600, 1F600 or \\u{1F600}, separated by spaces.` }; cps.push(n); }
    return { ok: true, summary: `${cps.length} code point${cps.length === 1 ? '' : 's'}.`, outputs: [{ label: 'Text', value: String.fromCodePoint(...cps) }] };
  }
  const rows = inspect(String(input)), text = String(input);
  return { ok: true, summary: `${rows.length} character${rows.length === 1 ? '' : 's'}, ${new TextEncoder().encode(text).length} bytes in UTF-8, ${text.length} UTF-16 units.`, outputs: [
    { label: 'Code points', value: rows.map(r => r.hex).join(' ') },
    { label: 'UTF-8 bytes', value: rows.map(r => r.utf8).join(' | ') },
    { label: 'UTF-16 units', value: rows.map(r => r.utf16).join(' | ') },
    { label: 'JavaScript', value: rows.map(r => (r.cp > 0xffff ? `\\u{${hex(r.cp, 1)}}` : `\\u${hex(r.cp)}`)).join('') },
    { label: 'HTML', value: rows.map(r => `&#x${hex(r.cp, 1)};`).join('') },
    { label: 'Each one', value: rows.map(r => `${r.ch === '\n' ? '⏎' : r.ch}  ${r.hex}  ${r.kind}`).join('\n') }] };
}
