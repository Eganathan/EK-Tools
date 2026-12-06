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
// Leading bullets and numbers are dropped. A marker sets the status: [x] done, [~] in progress, [!] blocked, [ ] pending.
const STATUS = { x: 'done', X: 'done', '\u2713': 'done', '\u2714': 'done', '~': 'doing', '!': 'blocked', '': 'pending' };
const LABELS = { done: 'Done', doing: 'In progress', blocked: 'Blocked', pending: 'Pending' };
function parse(text, forced, notes) {
  return split(text).map(raw => {
    let t = raw.replace(/^\s*(?:[-*+\u2022]|\d+[.)])\s+/, '');
    let status = forced ?? 'pending';
    const box = /^\[\s*([xX\u2713\u2714~!]?)\s*\]\s*/.exec(t);
    if (box) { t = t.slice(box[0].length); if (!forced) status = STATUS[box[1]]; }
    t = clean(t, notes);
    return t ? { label: t, status } : null;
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
  const all = [...parse(input?.done, 'done', notes), ...parse(input?.pending, 'pending', notes), ...parse(input?.items, undefined, notes)];
  const seen = new Map(), items = [];
  for (const item of all) {
    const key = item.label.toLowerCase();
    if (seen.has(key)) { notes.add(seen.get(key) === item.status ? `"${item.label}" was listed twice; counted once.` : `"${item.label}" was listed with two statuses; the first one was kept.`); continue; }
    seen.set(key, item.status); items.push(item);
  }
  if (!items.length) return { ok: false, input, summary: 'Add at least one item: paste a list into Items, or fill Done and Pending.', matches: [], notes: [...notes] };
  if (items.length > MAX_ITEMS) { notes.add(`Only the first ${MAX_ITEMS} items are shown.`); items.length = MAX_ITEMS; }
  const count = Object.fromEntries(Object.keys(LABELS).map(k => [k, items.filter(i => i.status === k).length]));
  const percent = Math.round(100 * count.done / items.length);
  const extra = [count.doing && `${count.doing} in progress`, count.blocked && `${count.blocked} blocked`].filter(Boolean).join(', ');
  return {
    ok: true, input,
    summary: `${count.done} of ${items.length} done (${percent}%)${extra ? `, ${extra}` : ''}`,
    matches: items.map(i => ({ id: i.label, label: i.label, detail: i.status === 'doing' ? 'in progress' : i.status })),
    notes: [...notes], slots: slots(input),
    view: { type: 'checklist', percent, items, legend: Object.keys(LABELS).filter(k => count[k]).map(k => ({ status: k, label: LABELS[k], count: count[k] })) }
  };
}
