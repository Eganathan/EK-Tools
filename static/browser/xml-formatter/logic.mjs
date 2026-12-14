// Format or minify XML, and say where it is not well formed. Nothing is re-encoded: names, attribute values and text are written back as they were.
// An element that holds text is copied exactly, so no space is added inside a sentence.
import { tooLong, INDENTS, indentOf, MAX_DEPTH } from '../_shared/json-doc.mjs';
export const meta = { id: 'xml-formatter', access: 'open', sample: { input: '<?xml version="1.0"?><library><!-- two books --><book id="1"><title>Dune &amp; sequels</title><note>Read <b>this</b> one</note></book><book id="2"/></library>', mode: 'format', indent: '2' }, inputs: [
  { name: 'input', label: 'XML', type: 'textarea', rows: 10, placeholder: 'Paste XML here' },
  { name: 'mode', label: 'What to do', type: 'select', default: 'format', options: [['format', 'Format'], ['minify', 'Minify']] },
  { name: 'indent', label: 'Indent', type: 'select', default: '2', options: INDENTS, when: { mode: ['format'] } }] };
const NAME = /[A-Za-z_:À-⿿、-퟿豈-�][\w.\-:·À-�]*/y;
const BUILT_IN = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

export function parseXml(source) {
  const src = String(source).replace(/^﻿/, '');
  let at = 0;
  const fail = (message, pos = at) => { const before = src.slice(0, pos).split('\n'); throw Object.assign(new Error(message), { line: before.length, column: before[before.length - 1].length + 1 }); };
  const top = { type: 'root', children: [] }, stack = [top];
  let elements = 0, rootSeen = false, doctype = false;
  const until = (end, what) => { const i = src.indexOf(end, at); if (i < 0) fail(`The ${what} is never closed with ${end}.`); const piece = src.slice(at, i + end.length); at = i + end.length; return piece; };
  const name = () => { NAME.lastIndex = at; const m = NAME.exec(src); if (!m) fail('A name was expected here.'); at = NAME.lastIndex; return m[0]; };
  const space = () => { while (at < src.length && ' \n\r\t'.includes(src[at])) at++; };
  const entities = (text, pos) => {
    for (let i = text.indexOf('&'); i >= 0; i = text.indexOf('&', i + 1)) {
      const m = /^&(#\d+|#x[0-9a-fA-F]+|[\w.\-:]+);/.exec(text.slice(i, i + 40));
      if (!m) fail('A & on its own is not allowed: write &amp;.', pos + i);
      if (m[1][0] !== '#' && !doctype && !BUILT_IN.has(m[1])) fail(`&${m[1]}; is not an XML entity. XML knows only amp, lt, gt, quot and apos.`, pos + i);
    }
  };
  const add = node => stack[stack.length - 1].children.push(node);
  try {
    while (at < src.length) {
      const start = at;
      if (src.startsWith('<!--', at)) { at += 4; const i = src.indexOf('--', at); if (i < 0) fail('The comment is never closed with -->.', start); if (src[i + 2] !== '>') fail('A comment cannot hold two dashes in a row.', i); at = i + 3; add({ type: 'comment', start, end: at }); continue; }
      if (src.startsWith('<![CDATA[', at)) { if (stack.length === 1) fail('CDATA must be inside an element.'); until(']]>', 'CDATA section'); add({ type: 'cdata', start, end: at }); continue; }
      if (src.startsWith('<!DOCTYPE', at)) {
        if (rootSeen) fail('DOCTYPE must come before the first element.');
        let depth = 0, quote = '';
        for (at += 9; at < src.length; at++) { const c = src[at]; if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '[') depth++; else if (c === ']') depth--; else if (c === '>' && depth <= 0) break; }
        if (at >= src.length) fail('The DOCTYPE is never closed.', start);
        at++; doctype = true; add({ type: 'doctype', start, end: at }); continue;
      }
      if (src.startsWith('<?', at)) { until('?>', 'processing instruction'); if (/^<\?xml\s/i.test(src.slice(start, at)) && start !== 0) fail('The <?xml …?> line must be the very first thing.', start); add({ type: 'pi', start, end: at }); continue; }
      if (src.startsWith('</', at)) {
        at += 2; const tag = name(); space();
        if (src[at] !== '>') fail('Expected > to end the closing tag.');
        at++;
        const open = stack.pop();
        if (!open || open.type === 'root') fail(`</${tag}> closes nothing.`, start);
        if (open.name !== tag) fail(`</${tag}> does not match <${open.name}>.`, start);
        open.end = at; open.closeStart = start; continue;
      }
      if (src[at] === '<') {
        at++; const node = { type: 'element', name: name(), attrs: [], children: [], start };
        if (stack.length === 1) { if (rootSeen) fail('There can be only one outer element.', start); rootSeen = true; }
        if (stack.length > MAX_DEPTH) fail(`Nested more than ${MAX_DEPTH} levels deep.`, start);
        const seen = new Set();
        for (;;) {
          const before = at; space();
          if (src[at] === '>') { at++; add(node); stack.push(node); break; }
          if (src.startsWith('/>', at)) { at += 2; node.selfClosing = true; node.end = at; add(node); break; }
          if (at >= src.length) fail(`<${node.name}> is never finished.`, start);
          if (before === at) fail('Put a space between attributes.');
          const attrAt = at, key = name(); space();
          if (src[at] !== '=') fail(`The attribute ${key} needs a value in quotes.`);
          at++; space();
          const quote = src[at];
          if (quote !== '"' && quote !== "'") fail(`The value of ${key} must be in quotes.`);
          const close = src.indexOf(quote, at + 1);
          if (close < 0) fail(`The value of ${key} is never closed.`);
          const value = src.slice(at + 1, close);
          if (value.includes('<')) fail('A < inside an attribute must be written &lt;.', at + 1);
          entities(value, at + 1);
          if (seen.has(key)) fail(`The attribute ${key} appears twice.`, attrAt);
          seen.add(key); node.attrs.push(`${key}=${src.slice(at, close + 1)}`); at = close + 1;
        }
        elements++; continue;
      }
      const next = src.indexOf('<', at); at = next < 0 ? src.length : next;
      const text = src.slice(start, at), blank = !/[^ \n\r\t]/.test(text);
      if (!blank && stack.length === 1) fail('There is text outside the outer element.', start + text.search(/[^ \n\r\t]/));
      if (!blank) { if (text.includes(']]>')) fail(']]> is not allowed in text.', start + text.indexOf(']]>')); entities(text, start); }
      add({ type: 'text', blank, start, end: at });
    }
    if (stack.length > 1) fail(`<${stack[stack.length - 1].name}> is never closed.`, stack[stack.length - 1].start);
    if (!rootSeen) fail('There is no element.');
    return { ok: true, tree: top, elements, source: src };
  } catch (e) {
    if (e.line === undefined) throw e;
    return { ok: false, message: `Line ${e.line}, column ${e.column}: ${e.message}` };
  }
}
export function writeXml({ tree, source }, indent) {
  const openTag = n => `<${n.name}${n.attrs.map(a => ` ${a}`).join('')}${n.selfClosing ? '/' : ''}>`;
  // Text, CDATA or xml:space="preserve" inside: the spacing means something, so the element is copied as it was.
  const exact = n => n.children.some(c => c.type === 'cdata' || (c.type === 'text' && !c.blank)) || n.attrs.some(a => /^xml:space=.preserve.$/.test(a));
  const lines = [];
  const walk = (node, level) => {
    const pad = indent.repeat(level);
    if (node.type === 'text') return;
    if (node.type !== 'element' || exact(node)) { lines.push(pad + source.slice(node.start, node.end)); return; }
    if (node.selfClosing) { lines.push(pad + openTag(node)); return; }
    const children = node.children.filter(c => c.type !== 'text');
    if (!children.length) { lines.push(`${pad}${openTag(node)}</${node.name}>`); return; }
    lines.push(pad + openTag(node));
    children.forEach(c => walk(c, level + 1));
    lines.push(`${pad}</${node.name}>`);
  };
  tree.children.forEach(c => walk(c, 0));
  return lines.join(indent ? '\n' : '');
}
export function run({ input = '', mode = 'format', indent = '2' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Paste some XML to format it.', outputs: [] };
  const long = tooLong(input); if (long) return long;
  const read = parseXml(String(input).trim());
  if (!read.ok) return { ok: false, summary: read.message };
  const minify = mode === 'minify';
  const out = writeXml(read, minify ? '' : indentOf(indent));
  return { ok: true, summary: `Well formed: ${read.elements} element${read.elements === 1 ? '' : 's'}. ${String(input).length} characters became ${out.length}.`,
    outputs: [{ label: minify ? 'Minified' : 'Formatted', value: out, block: true, download: minify ? 'data.min.xml' : 'data.xml' }] };
}
