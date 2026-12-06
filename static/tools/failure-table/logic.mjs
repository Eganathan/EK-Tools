// Failure table (HLD step 7: what happens when each part fails?). One failure per line: Part | What fails | Effect | Handling.
// A failure with no handling is flagged: the guard of the step is that none is left open.
const MAX_ROWS = 40;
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
export function run(data, input) {
  const notes = new Set(), rows = [];
  for (const raw of String(input?.rows ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const line = raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ''), cells = line.split('|').map(p => clean(p, notes));
    if (cells.length < 2 || !cells[0] || !cells[1]) return fail(input, `"${raw}" should look like Part | What fails | Effect | Handling.`, notes);
    const [part, fails, effect = '', handling = ''] = cells;
    rows.push({ part, fails, effect, handling, open: !handling || /^(none|n\/a|tbd|todo|\?|-+)$/i.test(handling) });
  }
  if (!rows.length) return fail(input, 'Add at least one failure: Chat webhook | times out | message is lost | retry three times, then log.', notes);
  if (rows.length > MAX_ROWS) { notes.add(`Only the first ${MAX_ROWS} rows are shown.`); rows.length = MAX_ROWS; }
  const open = rows.filter(r => r.open);
  return {
    ok: true, input,
    summary: open.length ? `${rows.length} failures, ${open.length} with no handling yet: ${open.map(r => `${r.part} (${r.fails})`).join('; ')}` : `${rows.length} failures, every one has a handling`,
    matches: rows.map(r => ({ id: `${r.part}: ${r.fails}`, label: `${r.part}: ${r.fails}`, detail: r.open ? 'no handling' : r.handling })),
    notes: [...notes], slots: slots(input),
    view: { type: 'table', columns: [{ name: 'Part' }, { name: 'What fails' }, { name: 'Effect' }, { name: 'Handling' }], rows: rows.map(r => [r.part, r.fails, r.effect, r.open ? '' : r.handling]), flags: rows.map(r => r.open), flagText: 'No handling yet', count: rows.length, of: rows.length, sort: null, totals: {} }
  };
}
