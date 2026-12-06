// Reach matrix (HLD step 2: can the parts really talk to each other?). Parts, then one link per line: A -> B | yes, no or unproven | how.
// A design that depends on a link that is "no" or "unproven" is a guess: the result says which links to prove first.
const MAX_PARTS = 14;
// Small helpers, kept inside this file so the tool is one download (logic.mjs + data.json).
const MAX_LEN = 120;
// Split a list: one item per line if there are line breaks (commas stay inside items), otherwise on commas and semicolons.
// Quotes keep a comma inside one item: "Write, review docs".
function split(text) {
  const s = String(text ?? '').replace(/\r/g, '');
  const parts = []; let cur = '', quoted = false;
  const lines = s.includes('\n');
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === '\n' || (!lines && (ch === ',' || ch === ';')))) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map(p => p.trim()).filter(Boolean);
}
const clean = (text, notes) => {
  let t = text.replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened an item to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + '…'; }
  return t;
};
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
// A number from text: 1,000  40%  10^5  1e5  2k  1.5m
function toNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[%$€£\s_]/g, '').replace(/,/g, '');
  const power = /^(\d+(?:\.\d+)?)\^(-?\d+)$/.exec(t); if (power) return Math.pow(Number(power[1]), Number(power[2]));
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}
const STATES = { yes: 'yes', y: 'yes', ok: 'yes', proven: 'yes', no: 'no', n: 'no', blocked: 'no', unproven: 'unproven', unknown: 'unproven', '?': 'unproven', maybe: 'unproven', '': 'unproven' };
export function run(data, input) {
  const notes = new Set();
  const parts = []; for (const p of split(input?.parts)) { const name = clean(p, notes); if (name && !parts.some(x => x.toLowerCase() === name.toLowerCase())) parts.push(name); }
  if (parts.length < 2) return fail(input, 'Name at least two parts, separated by commas or one per line: Build server, Chat, Cloud function.', notes);
  if (parts.length > MAX_PARTS) return fail(input, `At most ${MAX_PARTS} parts.`, notes);
  const pick = name => parts.find(p => p.toLowerCase() === String(name).trim().toLowerCase());
  const cells = [];
  for (const raw of String(input?.links ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const [pair = '', stateText = '', how = ''] = raw.split('|').map(p => p.trim());
    const m = /^(.+?)\s*(?:->|→|=>)\s*(.+)$/.exec(pair);
    if (!m) return fail(input, `"${raw}" should look like A -> B | yes | how.`, notes);
    const from = pick(m[1]), to = pick(m[2]);
    if (!from || !to) return fail(input, `"${!from ? m[1].trim() : m[2].trim()}" is not one of the parts (${parts.join(', ')}).`, notes);
    const state = STATES[stateText.toLowerCase()]; if (!state) return fail(input, `"${stateText}" is not a state. Use yes, no or unproven.`, notes);
    if (from === to) { notes.add(`Ignored "${from} -> ${to}": a part calling itself is not a link.`); continue; }
    if (cells.some(c => c.from === from && c.to === to)) { notes.add(`"${from} -> ${to}" was listed twice; the first one is used.`); continue; }
    cells.push({ from, to, state, how: clean(how, notes) });
  }
  if (!cells.length) return fail(input, 'Add at least one link: Build server -> Chat | unproven | webhook, needs an outbound rule.', notes);
  const count = { yes: 0, no: 0, unproven: 0 }; for (const c of cells) count[c.state]++;
  const risky = cells.filter(c => c.state !== 'yes');
  const summary = `${cells.length} link${cells.length === 1 ? '' : 's'}: ${count.yes} proven, ${count.no} impossible, ${count.unproven} unproven${risky.length ? `. Prove first: ${risky.map(c => `${c.from} -> ${c.to}`).join('; ')}` : '. Every link is proven.'}`;
  if (count.no) notes.add('A link marked no means the design must change: redesign before going on.');
  return {
    ok: true, input, summary,
    matches: cells.map(c => ({ id: `${c.from} -> ${c.to}`, label: `${c.from} -> ${c.to}`, detail: `${c.state}${c.how ? `: ${c.how}` : ''}` })),
    notes: [...notes], slots: slots(input), view: { type: 'reach', parts, cells, count, guardOk: !risky.length }
  };
}
