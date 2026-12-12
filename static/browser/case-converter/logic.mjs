// Change the case of text, or its style (camelCase, snake_case and so on). Words are found at spaces, - _ . / and at the places a camelCase or an acronym changes
// ("HTTPServerError" is HTTP, Server, Error).
export const meta = { id: 'case-converter', access: 'open', sample: { input: 'The quick brown fox: HTTPServerError in user_profile-page.v2' }, inputs: [
  { name: 'input', label: 'Text', type: 'textarea', rows: 4, placeholder: 'Type or paste here' }] };
export function words(text) {
  return String(text).replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/(\d)([A-Za-z])/g, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
const cap = w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export const STYLES = [
  ['lower', 'lower case', t => t.toLowerCase()], ['upper', 'UPPER CASE', t => t.toUpperCase()],
  ['title', 'Title Case', t => t.toLowerCase().replace(/(^|[\s\-(["'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())],
  ['sentence', 'Sentence case', t => t.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a, b) => a + b.toUpperCase())],
  ['camel', 'camelCase', t => words(t).map((w, i) => (i ? cap(w) : w.toLowerCase())).join('')], ['pascal', 'PascalCase', t => words(t).map(cap).join('')],
  ['snake', 'snake_case', t => words(t).map(w => w.toLowerCase()).join('_')], ['constant', 'CONSTANT_CASE', t => words(t).map(w => w.toUpperCase()).join('_')],
  ['kebab', 'kebab-case', t => words(t).map(w => w.toLowerCase()).join('-')], ['train', 'Train-Case', t => words(t).map(cap).join('-')],
  ['dot', 'dot.case', t => words(t).map(w => w.toLowerCase()).join('.')], ['path', 'path/case', t => words(t).map(w => w.toLowerCase()).join('/')],
  ['alternating', 'aLtErNaTiNg', t => [...t.toLowerCase()].map((c, i) => (i % 2 ? c.toUpperCase() : c)).join('')],
  ['swap', 'sWAP cASE', t => [...t].map(c => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join('')],
];
export function run({ input = '' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Write some text to see it in every style.', outputs: [] };
  return { ok: true, summary: `${words(input).length} word${words(input).length === 1 ? '' : 's'} found.`, outputs: STYLES.map(([, label, fn]) => ({ label, value: fn(String(input)) })) };
}
