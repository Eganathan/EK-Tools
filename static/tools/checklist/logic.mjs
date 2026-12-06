// Checklist. Items come from the input, so any list can be shown. Accepts a pasted Markdown task list, one item per line,
// or the done / pending lists. A model builds the link; the page shows it ticked.
const MAX_ITEMS = 200;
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
// Leading bullets and numbers are dropped; a [x] or [ ] marker decides done or pending.
function parse(text, forced, notes) {
  return split(text).map(raw => {
    let t = raw.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '');
    let done = forced;
    const box = /^\[\s*([xX✓✔]?)\s*\]\s*/.exec(t);
    if (box) { t = t.slice(box[0].length); if (forced === undefined) done = box[1] !== ''; }
    t = clean(t, notes);
    return t ? { label: t, done: done === true } : null;
  }).filter(Boolean);
}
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

export function run(data, input) {
  const notes = new Set();
  const all = [...parse(input?.done, true, notes), ...parse(input?.pending, false, notes), ...parse(input?.items, undefined, notes)];
  const seen = new Map(), items = [];
  for (const item of all) {
    const key = item.label.toLowerCase();
    if (seen.has(key)) { notes.add(seen.get(key) === item.done ? `"${item.label}" was listed twice; counted once.` : `"${item.label}" was in both done and pending; the first one was kept.`); continue; }
    seen.set(key, item.done); items.push(item);
  }
  if (!items.length) return { ok: false, input, summary: 'Add at least one item: paste a list into Items, or fill Done and Pending.', matches: [], notes: [...notes] };
  if (items.length > MAX_ITEMS) { notes.add(`Only the first ${MAX_ITEMS} items are shown.`); items.length = MAX_ITEMS; }
  const done = items.filter(i => i.done).length, percent = Math.round(100 * done / items.length);
  return {
    ok: true, input,
    summary: `${done} of ${items.length} done (${percent}%)`,
    matches: items.map(i => ({ id: i.label, label: i.label, detail: i.done ? 'done' : 'pending' })),
    notes: [...notes], slots: slots(input),
    view: { type: 'checklist', percent, items }
  };
}
