// Guided journey: a list of steps you walk through one at a time. Each step has what to do, what to produce (the output)
// and a check before moving on (the guard). Steps come from a ready journey (see presets in data.json) or from your own lines.
// Where you are (at) and what is finished (done) are inputs, so a link can open a journey at a given step.
const MAX_STEPS = 40;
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
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}
// Your own steps, one per line: Title | Do | Output | Guard. Several things to do are separated by ";".
function parseOwn(text, notes) {
  return String(text ?? '').replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const [title = '', doText = '', output = '', guard = ''] = line.split('|').map(p => p.trim());
    const clean1 = t => clean(t, notes);
    return title ? { title: clean1(title), ask: '', why: '', lead: '', do: doText.split(';').map(clean1).filter(Boolean), words: '', output: clean1(output), guard: clean1(guard) } : null;
  }).filter(Boolean);
}
const numbers = (text, max, notes, what) => {
  const out = [];
  for (const part of String(text ?? '').split(/[,\s]+/).filter(Boolean)) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 1 || n > max) { notes.add(`Ignored "${part}" in ${what}: it is not a step number from 1 to ${max}.`); continue; }
    if (!out.includes(n)) out.push(n);
  }
  return out.sort((a, b) => a - b);
};
export function run(data, input) {
  const notes = new Set();
  const own = parseOwn(input?.steps, notes);
  const presetId = String(input?.preset ?? '').trim();
  let steps, source = '', name = '';
  if (own.length) { steps = own; name = 'Your journey'; }
  else if (presetId) {
    const preset = data.presets?.[presetId];
    if (!preset) return { ok: false, input, summary: `There is no journey called "${presetId}". Choose one of: ${Object.keys(data.presets ?? {}).join(', ')}.`, matches: [], notes: [...notes] };
    steps = preset.steps; source = preset.source ?? ''; name = preset.title;
  } else return { ok: false, input, summary: 'Choose a journey, or write your own steps: one per line as Title | Do | Output | Guard.', matches: [], notes: [...notes] };
  if (steps.length > MAX_STEPS) { notes.add(`Only the first ${MAX_STEPS} steps are used.`); steps = steps.slice(0, MAX_STEPS); }
  const n = steps.length;
  const done = numbers(input?.done, n, notes, 'done');
  let at = null;
  if (String(input?.at ?? '').trim()) { const a = numbers(input.at, n, notes, 'at'); at = a[0] ?? null; }
  const finished = done.length === n;
  if (at === null) at = finished ? n : ([...Array(n).keys()].map(i => i + 1).find(i => !done.includes(i)) ?? 1);
  const percent = Math.round(100 * done.length / n);
  const status = i => (i === at ? 'current' : done.includes(i) ? 'done' : 'todo');
  const view = { type: 'journey', key: presetId && !own.length ? presetId : `own-${steps.map(s => s.title).join('~').slice(0, 60)}`, name, source, at, done, percent, finished,
    steps: steps.map((s, i) => ({ n: i + 1, ...s, status: status(i + 1) })) };
  return {
    ok: true, input,
    summary: finished ? `All ${n} steps done (100%)` : `Step ${at} of ${n}: ${steps[at - 1].title} (${done.length} done, ${percent}%)`,
    matches: steps.map((s, i) => ({ id: s.title, label: s.title, detail: status(i + 1) })),
    notes: [...notes], slots: slots(input), view
  };
}
