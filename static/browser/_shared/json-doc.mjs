// A JSON reader that keeps every value as it was written. JSON.parse would round a long id (12345678901234567890) and lose a repeated key without a word;
// this keeps the number's own text, keeps every key in order, and says where the text goes wrong.
export const MAX_DEPTH = 400;
export const MAX_CHARS = 2_000_000;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;

export function parseJson(source) {
  const text = String(source).replace(/^﻿/, '');
  let at = 0;
  const fail = (message, pos = at) => { const before = text.slice(0, pos).split('\n'); throw Object.assign(new Error(message), { line: before.length, column: before[before.length - 1].length + 1 }); };
  const space = () => { while (' \n\r\t'.includes(text[at]) && at < text.length) at++; };
  const match = re => { re.lastIndex = at; const m = re.exec(text); if (!m) return null; at = re.lastIndex; return m[0]; };
  const string = () => {
    const raw = match(STRING);
    if (raw === null) fail('A string is not finished, or holds a line break or a bad \\ escape.');
    return { t: 'str', raw, value: JSON.parse(raw) };
  };
  function value(depth) {
    if (depth > MAX_DEPTH) fail(`Nested more than ${MAX_DEPTH} levels deep.`);
    space();
    const c = text[at];
    if (c === '{' || c === '[') {
      const object = c === '{', close = object ? '}' : ']', node = object ? { t: 'obj', entries: [] } : { t: 'arr', items: [] };
      at++; space();
      if (text[at] === close) { at++; return node; }
      for (;;) {
        if (object) {
          space();
          if (text[at] !== '"') fail(text[at] === close ? 'A comma before } is not allowed.' : 'A key must be a string in double quotes.');
          const key = string(); space();
          if (text[at] !== ':') fail('Put a : between a key and its value.');
          at++;
          node.entries.push({ key, value: value(depth + 1) });
        } else {
          space();
          if (text[at] === close) fail('A comma before ] is not allowed.');
          node.items.push(value(depth + 1));
        }
        space();
        if (text[at] === ',') { at++; continue; }
        if (text[at] === close) { at++; return node; }
        fail(at >= text.length ? `The text ends before the closing ${close}.` : `Expected a comma or ${close}.`);
      }
    }
    if (c === '"') return string();
    const number = match(NUMBER);
    if (number !== null) return { t: 'num', raw: number };
    for (const word of ['true', 'false', 'null']) if (text.startsWith(word, at)) { at += word.length; return { t: 'lit', raw: word }; }
    fail(at >= text.length ? 'The text ends where a value should be.' : c === "'" ? 'Strings need double quotes, not single quotes.' : 'This is not a JSON value.');
  }
  try {
    const root = value(0);
    space();
    if (at < text.length) fail('There is something after the end of the value.');
    return { ok: true, root };
  } catch (e) {
    if (e.line === undefined) throw e;
    return { ok: false, message: `Line ${e.line}, column ${e.column}: ${e.message}`, line: e.line, column: e.column };
  }
}

const sorted = (entries, sort) => (sort ? [...entries].sort((a, b) => (a.key.value < b.key.value ? -1 : a.key.value > b.key.value ? 1 : 0)) : entries);
// indent is '' for one line with no spaces at all.
export function writeJson(node, indent = '  ', sort = false, level = 0) {
  if (node.t !== 'obj' && node.t !== 'arr') return node.raw;
  const object = node.t === 'obj';
  const parts = object ? sorted(node.entries, sort).map(e => `${e.key.raw}:${indent ? ' ' : ''}${writeJson(e.value, indent, sort, level + 1)}`) : node.items.map(i => writeJson(i, indent, sort, level + 1));
  const [open, close] = object ? ['{', '}'] : ['[', ']'];
  if (!parts.length) return open + close;
  if (!indent) return open + parts.join(',') + close;
  const inner = indent.repeat(level + 1);
  return `${open}\n${inner}${parts.join(`,\n${inner}`)}\n${indent.repeat(level)}${close}`;
}
export const repeatedKeys = node => {
  const found = new Set();
  (function walk(n) {
    if (n.t === 'obj') { const seen = new Set(); for (const e of n.entries) { if (seen.has(e.key.value)) found.add(e.key.value); seen.add(e.key.value); walk(e.value); } }
    else if (n.t === 'arr') n.items.forEach(walk);
  })(node);
  return [...found];
};
export const tooLong = input => (String(input).length > MAX_CHARS ? { ok: false, summary: `This is past the limit of ${MAX_CHARS.toLocaleString('en')} characters.` } : null);
export const INDENTS = [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'A tab']];
export const indentOf = value => (value === 'tab' ? '\t' : ' '.repeat(value === '4' ? 4 : 2));
