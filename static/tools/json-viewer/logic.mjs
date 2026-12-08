// JSON viewer: reads JSON, lays it out as a tree that opens and closes, and can show one part of it.
//   path: user.addresses[0].city      Names and [numbers], from the top. Quote a name with dots: data["a.b"]
// Nothing is sent anywhere: a link keeps the text after "#". Do not share a link that holds passwords or tokens.
const MAX_NODES = 2000, MAX_PRETTY = 30000;
const cut = (text, max = 120) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
// Optional text slots a model or person can fill: title, description, summary (a headline for people), legend (how to read it), note.
// Empty ones are left out, so the page shows no blank heading or gap.
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
const kindOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const size = (v, kind) => { const n = kind === 'array' ? v.length : Object.keys(v).length; return `${n} ${kind === 'array' ? 'item' : 'key'}${n === 1 ? '' : 's'}`; };
const describe = v => { const kind = kindOf(v); return kind === 'object' || kind === 'array' ? `${kind}, ${size(v, kind)}` : `${kind}: ${cut(JSON.stringify(v), 80)}`; };
function whereIs(text, error) {
  const at = /position (\d+)/.exec(error.message);
  if (!at) return cut(error.message, 160);
  const before = text.slice(0, Number(at[1])).split('\n');
  return `${error.message.replace(/\s+(in JSON\s+)?at position.*$/, '')} at line ${before.length}, column ${before[before.length - 1].length + 1}`;
}
function pick(value, path) {
  const steps = [...path.replace(/^\$\.?/, '').matchAll(/\[\s*"((?:[^"\\]|\\.)*)"\s*\]|\[\s*(\d+)\s*\]|\.?([^.[\]]+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
  let at = value;
  for (const step of steps) {
    if (at === null || typeof at !== 'object' || !Object.hasOwn(at, step)) return { found: false, step };
    at = at[step];
  }
  return { found: true, value: at };
}
export function run(data, input) {
  const notes = new Set();
  const text = String(input?.json ?? '').replace(/^﻿/, '').trim();
  if (!text) return fail(input, 'Paste some JSON, for example {"name": "Aliasly", "tags": ["cli"]}.', notes);
  let value;
  try { value = JSON.parse(text); } catch (e) { return fail(input, `Not valid JSON: ${whereIs(text, e)}. Comments, single quotes and trailing commas are not allowed.`, notes); }
  if (/[:\[,]\s*-?\d{17,}/.test(text)) notes.add('A number with 17 or more digits may have lost its last digits.');
  const path = String(input?.path ?? '').trim();
  if (path) {
    const got = pick(value, path);
    if (!got.found) return fail(input, `Nothing at "${cut(path, 80)}": there is no "${cut(String(got.step), 40)}" there.`, notes);
    value = got.value;
  }
  const open = String(input?.open ?? '').trim().toLowerCase();
  const depth = open === 'all' ? Infinity : open === '1' ? 1 : 2;
  let count = 0;
  const node = (key, v, level) => {
    count++;
    const kind = kindOf(v);
    if (kind !== 'object' && kind !== 'array') return { key, kind, text: cut(JSON.stringify(v), 400) };
    const children = [];
    for (const [k, child] of Object.entries(v)) {
      if (count >= MAX_NODES) { notes.add(`Only the first ${MAX_NODES} values are shown.`); break; }
      children.push(node(k, child, level + 1));
    }
    return { key, kind, text: size(v, kind), open: level < depth, children };
  };
  const root = node(path || '', value, 0);
  let pretty = JSON.stringify(value, null, 2);
  if (pretty.length > MAX_PRETTY) { pretty = pretty.slice(0, MAX_PRETTY); notes.add('The formatted text was cut because it is very long.'); }
  const kind = kindOf(value);
  const matches = kind === 'object' || kind === 'array'
    ? Object.entries(value).slice(0, 50).map(([k, v]) => ({ id: k, label: kind === 'array' ? `[${k}]` : k, detail: describe(v) }))
    : [{ id: 'value', label: path || 'value', detail: describe(value) }];
  return { ok: true, input, summary: `Valid JSON: ${describe(value)}${path ? ` at ${cut(path, 80)}` : ''}`, matches, notes: [...notes], slots: slots(input), view: { type: 'json', root, pretty } };
}
