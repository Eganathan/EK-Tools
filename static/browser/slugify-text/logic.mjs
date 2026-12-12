// Turn a title into a URL-friendly "slug": accents removed, symbols dropped, words joined by a separator.
export const meta = { id: 'slugify-text', access: 'open', sample: { input: 'Crème brûlée & Café — 10 Tips for Naïve Users!', sep: '-', lower: true, max: '' }, inputs: [
  { name: 'input', label: 'Text', type: 'textarea', rows: 3, placeholder: 'A title or a sentence' },
  { name: 'sep', label: 'Separator', type: 'select', default: '-', options: [['-', 'Hyphen (-)'], ['_', 'Underscore (_)'], ['.', 'Dot (.)'], ['', 'None']] },
  { name: 'lower', label: 'Lower case', type: 'checkbox', default: true },
  { name: 'max', label: 'Longest slug (characters, empty for no limit)', type: 'number', default: '' }] };
const SPECIAL = { ß: 'ss', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D', ł: 'l', Ł: 'L', þ: 'th', Þ: 'Th', ð: 'd', Ð: 'D', '&': ' and ', '@': ' at ', '%': ' percent ', '+': ' plus ' };
export function slugify(text, { sep = '-', lower = true, max } = {}) {
  let s = [...String(text)].map(c => SPECIAL[c] ?? c).join('').normalize('NFKD').replace(/[̀-ͯ]/g, '');
  if (lower) s = s.toLowerCase();
  s = s.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).join(sep);
  const n = Number(max); if (n > 0 && s.length > n) { s = s.slice(0, n); if (sep) s = s.replace(new RegExp(`${sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}+$`), ''); }
  return s;
}
export function run(input = {}) {
  if (!String(input.input ?? '').trim()) return { ok: true, summary: 'Write a title to make a slug.', outputs: [] };
  const out = slugify(input.input, input);
  return { ok: true, summary: out ? `${out.length} characters.` : 'Nothing left: the text has no Latin letters or digits.', outputs: out ? [{ label: 'Slug', value: out }] : [], notes: /[^\x00-\x7f]/.test(out) ? [] : /[^\x00-\x7f]/.test(String(input.input)) ? ['Letters outside the Latin alphabet (for example Hindi, Arabic or Chinese) are dropped: this tool does not translate them.'] : [] };
}
