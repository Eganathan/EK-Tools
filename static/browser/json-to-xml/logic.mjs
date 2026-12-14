// JSON to XML. A key becomes an element, a list repeats its element, and text is escaped. XML has stricter names than JSON has keys: a key that is not a legal name is adjusted and reported.
import { parseJson, tooLong, INDENTS, indentOf } from '../_shared/json-doc.mjs';
export const meta = { id: 'json-to-xml', access: 'open', sample: { input: '{"book":{"title":"Dune & sequels","year":1965,"author":["Frank Herbert"],"in print":true,"notes":null}}', root: 'root', indent: '2' }, inputs: [
  { name: 'input', label: 'JSON', type: 'textarea', rows: 10, placeholder: 'Paste JSON here' },
  { name: 'root', label: 'Outer element', type: 'text', default: 'root' },
  { name: 'indent', label: 'Indent', type: 'select', default: '2', options: INDENTS }] };
const START = 'A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD';
const NAME = new RegExp(`^[${START}][${START}\\-.0-9\\u00B7]*$`);
export function xmlName(key) {
  if (NAME.test(key)) return key;
  const cleaned = key.replace(new RegExp(`[^${START}\\-.0-9\\u00B7]`, 'g'), '_');
  return NAME.test(cleaned) ? cleaned : `_${cleaned}`;
}
// Characters XML 1.0 cannot hold at all, not even as &#...;
const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
export function run({ input = '', root = 'root', indent = '2' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Paste some JSON to see it as XML.', outputs: [] };
  const long = tooLong(input); if (long) return long;
  const read = parseJson(input);
  if (!read.ok) return { ok: false, summary: read.message };
  const renamed = new Map(); let dropped = 0, nulls = 0, elements = 0;
  const name = key => { const n = xmlName(key); if (n !== key) renamed.set(key, n); return n; };
  const text = s => s.replace(ILLEGAL, () => { dropped++; return ''; }).replace(/[&<>\r]/g, c => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&#13;'));
  const step = indentOf(indent);
  function element(tag, node, level) {
    const pad = step.repeat(level);
    elements++;
    if (node.t === 'obj' || node.t === 'arr') {
      const children = node.t === 'obj'
        ? node.entries.flatMap(e => (e.value.t === 'arr' ? (e.value.items.length ? e.value.items.map(i => element(name(e.key.value), i, level + 1)) : [element(name(e.key.value), { t: 'str', value: '' }, level + 1)]) : [element(name(e.key.value), e.value, level + 1)]))
        : node.items.map(i => element('item', i, level + 1));
      return children.length ? `${pad}<${tag}>\n${children.join('\n')}\n${pad}</${tag}>` : `${pad}<${tag}/>`;
    }
    if (node.raw === 'null') { nulls++; return `${pad}<${tag}/>`; }
    const value = text(node.t === 'str' ? node.value : node.raw);
    return value ? `${pad}<${tag}>${value}</${tag}>` : `${pad}<${tag}/>`;
  }
  const out = `<?xml version="1.0" encoding="UTF-8"?>\n${element(name(String(root).trim() || 'root'), read.root, 0)}`;
  const notes = [];
  if (renamed.size) notes.push(`XML does not allow these names, so they were changed: ${[...renamed].slice(0, 6).map(([a, b]) => `"${a}" to ${b}`).join(', ')}.`);
  if (nulls) notes.push(`${nulls} null value${nulls === 1 ? ' became an empty element' : 's became empty elements'}. XML has no null.`);
  if (dropped) notes.push(`${dropped} control character${dropped === 1 ? '' : 's'} that XML cannot hold ${dropped === 1 ? 'was' : 'were'} removed.`);
  return { ok: true, summary: `${elements} element${elements === 1 ? '' : 's'}.`, outputs: [{ label: 'XML', value: out, block: true, download: 'data.xml' }], notes };
}
