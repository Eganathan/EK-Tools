// Format or minify JSON. Values are written back exactly as they came in: long numbers are not rounded and repeated keys are not dropped.
import { parseJson, writeJson, repeatedKeys, tooLong, INDENTS, indentOf } from '../_shared/json-doc.mjs';
export const meta = { id: 'json-formatter', access: 'open', sample: { input: '{"id":12345678901234567890,"name":"Ada","tags":["math","code"],"active":true,"score":1.50}', mode: 'format', indent: '2', sort: false }, inputs: [
  { name: 'input', label: 'JSON', type: 'textarea', rows: 10, placeholder: 'Paste JSON here' },
  { name: 'mode', label: 'What to do', type: 'select', default: 'format', options: [['format', 'Format'], ['minify', 'Minify']] },
  { name: 'indent', label: 'Indent', type: 'select', default: '2', options: INDENTS, when: { mode: ['format'] } },
  { name: 'sort', label: 'Sort keys', type: 'checkbox' }] };
export function run({ input = '', mode = 'format', indent = '2', sort = false } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Paste some JSON to format it.', outputs: [] };
  const long = tooLong(input); if (long) return long;
  const read = parseJson(input);
  if (!read.ok) return { ok: false, summary: read.message };
  const out = writeJson(read.root, mode === 'minify' ? '' : indentOf(indent), !!sort);
  const { root } = read, count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const what = root.t === 'obj' ? `an object with ${count(root.entries.length, 'key')}` : root.t === 'arr' ? `a list with ${count(root.items.length, 'item')}` : 'a single value';
  const twice = repeatedKeys(root);
  return { ok: true, summary: `Valid JSON: ${what}. ${count(String(input).length, 'character')} became ${out.length}.`,
    outputs: [{ label: mode === 'minify' ? 'Minified' : 'Formatted', value: out, block: true, download: mode === 'minify' ? 'data.min.json' : 'data.json' }],
    notes: twice.length ? [`A key appears more than once in the same object: ${twice.slice(0, 5).join(', ')}. Most programs keep only the last one.`] : [] };
}
