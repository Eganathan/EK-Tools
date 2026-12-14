// JSON to CSV and CSV to JSON. CSV follows RFC 4180: quotes around a field with a separator, a quote or a line break, and a quote inside written twice.
import { parseJson, writeJson, tooLong, INDENTS, indentOf } from '../_shared/json-doc.mjs';
const SEPARATORS = { comma: ',', semicolon: ';', tab: '\t' };
export const meta = { id: 'json-csv', access: 'open', sample: { mode: 'tocsv', input: '[{"name":"Ada","born":1815,"address":{"city":"London"}},\n {"name":"Grace, Rear Admiral","born":1906,"tags":["navy","cobol"]}]', separator: 'auto', types: true, safe: false, indent: '2' }, inputs: [
  { name: 'mode', label: 'Direction', type: 'select', default: 'tocsv', options: [['tocsv', 'JSON to CSV'], ['tojson', 'CSV to JSON']] },
  { name: 'input', label: 'Input', type: 'textarea', rows: 10, placeholder: 'Paste JSON or CSV here' },
  { name: 'separator', label: 'Separator', type: 'select', default: 'auto', options: [['auto', 'Auto (comma when writing)'], ['comma', 'Comma'], ['semicolon', 'Semicolon'], ['tab', 'Tab']] },
  { name: 'types', label: 'Read numbers, true, false and null as values', type: 'checkbox', default: true, when: { mode: ['tojson'] } },
  { name: 'indent', label: 'Indent', type: 'select', default: '2', options: INDENTS, when: { mode: ['tojson'] } },
  { name: 'safe', label: 'Stop spreadsheets reading a cell as a formula', type: 'checkbox', when: { mode: ['tocsv'] } }] };

export function readCsv(text, separator) {
  const src = String(text).replace(/^﻿/, '');
  const rows = []; let row = [], field = '', at = 0, quoted = false, line = 1, opened = 1;
  const endField = () => { row.push(field); field = ''; };
  const endRow = () => { endField(); rows.push(row); row = []; };
  while (at < src.length) {
    const c = src[at];
    if (quoted) {
      if (c === '"') { if (src[at + 1] === '"') { field += '"'; at += 2; continue; } quoted = false; at++; continue; }
      if (c === '\n') line++;
      field += c; at++; continue;
    }
    if (c === '"' && field === '') { quoted = true; opened = line; at++; continue; }
    if (c === separator) { endField(); at++; continue; }
    if (c === '\r' && src[at + 1] === '\n') { at++; continue; }
    if (c === '\n' || c === '\r') { endRow(); line++; at++; continue; }
    field += c; at++;
  }
  if (quoted) return { ok: false, message: `The quote opened on line ${opened} is never closed.` };
  if (field !== '' || row.length) endRow();
  return { ok: true, rows: rows.filter(r => !(r.length === 1 && r[0] === '')) };
}
export function guessSeparator(text) {
  const first = String(text).split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  return ['\t', ';', ','].map(s => [s, first.split(s).length - 1]).sort((a, b) => b[1] - a[1])[0][1] ? ['\t', ';', ','].reduce((best, s) => (first.split(s).length > first.split(best).length ? s : best), ',') : ',';
}

// One row per item. An object inside an object becomes columns named a.b; a list stays in one cell, as JSON.
function flatten(node, prefix, into) {
  if (node.t === 'obj' && (node.entries.length || !prefix)) for (const e of node.entries) flatten(e.value, prefix ? `${prefix}.${e.key.value}` : e.key.value, into);
  else into.set(prefix || 'value', node.t === 'str' ? node.value : node.t === 'arr' || node.t === 'obj' ? writeJson(node, '') : node.raw === 'null' ? '' : node.raw);
}
const cell = (value, separator) => (value.includes(separator) || /["\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
const FORMULA = /^[=+\-@\t\r]/;
function toCsv({ input, separator, safe }) {
  const read = parseJson(input);
  if (!read.ok) return { ok: false, summary: read.message };
  const sep = SEPARATORS[separator] ?? ',';
  const items = read.root.t === 'arr' ? read.root.items : [read.root];
  if (!items.length) return { ok: false, summary: 'The list is empty: there is nothing to make rows from.' };
  let columns, rows;
  if (items.every(i => i.t === 'arr')) {
    rows = items.map(i => i.items.map(v => (v.t === 'str' ? v.value : v.t === 'arr' || v.t === 'obj' ? writeJson(v, '') : v.raw === 'null' ? '' : v.raw)));
    columns = null;
  } else {
    const maps = items.map(i => { const m = new Map(); flatten(i, '', m); return m; });
    const names = new Set(); maps.forEach(m => m.forEach((_, k) => names.add(k)));
    columns = [...names];
    rows = maps.map(m => columns.map(c => m.get(c) ?? ''));
  }
  const risky = rows.some(r => r.some(v => FORMULA.test(v) && !/^-?\d/.test(v)));
  const write = r => r.map(v => cell(safe && FORMULA.test(v) && !/^-?\d/.test(v) ? `'${v}` : v, sep)).join(sep);
  const out = [...(columns ? [write(columns)] : []), ...rows.map(write)].join('\n');
  return { ok: true, summary: `${rows.length} row${rows.length === 1 ? '' : 's'}${columns ? `, ${columns.length} column${columns.length === 1 ? '' : 's'}` : ''}.`,
    outputs: [{ label: 'CSV', value: out, block: true, download: sep === '\t' ? 'data.tsv' : 'data.csv' }],
    notes: risky && !safe ? ['Some cells start with =, +, - or @. A spreadsheet may run them as formulas: tick the box above if the data is not yours.'] : [] };
}
const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
function toJson({ input, separator, types, indent }) {
  const sep = SEPARATORS[separator] ?? guessSeparator(input);
  const read = readCsv(input, sep);
  if (!read.ok) return { ok: false, summary: read.message };
  if (read.rows.length < 2) return { ok: false, summary: 'Give a first line with the column names and at least one row under it.' };
  const [header, ...body] = read.rows;
  const used = new Set();
  const names = header.map((name, i) => { const base = name || `column${i + 1}`; let unique = base; for (let n = 2; used.has(unique); n++) unique = `${base}_${n}`; used.add(unique); return unique; });
  const value = v => (types && (JSON_NUMBER.test(v) || v === 'true' || v === 'false' || v === 'null') ? { t: 'num', raw: v } : { t: 'str', raw: JSON.stringify(v) });
  let uneven = 0, extra = 0;
  const items = body.map(r => {
    if (r.length !== names.length) uneven++;
    if (r.length > names.length) extra += r.length - names.length;
    return { t: 'obj', entries: names.map((n, i) => ({ key: { raw: JSON.stringify(n), value: n }, value: value(r[i] ?? '') })) };
  });
  const notes = [];
  if (uneven) notes.push(`${uneven} row${uneven === 1 ? ' does' : 's do'} not have ${names.length} fields: missing ones are empty${extra ? `, and ${extra} extra field${extra === 1 ? ' was' : 's were'} left out` : ''}.`);
  if (names.some((n, i) => n !== header[i])) notes.push('Empty or repeated column names were given a number, so no column is lost.');
  return { ok: true, summary: `${items.length} row${items.length === 1 ? '' : 's'}, ${names.length} column${names.length === 1 ? '' : 's'}, read with ${sep === '\t' ? 'tabs' : sep === ';' ? 'semicolons' : 'commas'}.`,
    outputs: [{ label: 'JSON', value: writeJson({ t: 'arr', items }, indentOf(indent)), block: true, download: 'data.json' }], notes };
}
export function run({ mode = 'tocsv', input = '', separator = 'auto', types = true, safe = false, indent = '2' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Paste something to convert.', outputs: [] };
  const long = tooLong(input); if (long) return long;
  return mode === 'tojson' ? toJson({ input, separator, types, indent }) : toCsv({ input, separator, safe });
}
