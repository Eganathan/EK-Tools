// Flow. Steps in order (one per line, or separated by commas, semicolons or arrows), with optional loops back
// ("3>2": step 3 goes back to step 2; several loops are separated by commas). The page draws the boxes and arrows.
const MAX_STEPS = 30;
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

export function run(data, input) {
  const notes = new Set();
  const text = String(input?.steps ?? '').replace(/\s*(?:->|→|=>)\s*/g, '\n');
  const steps = split(text).map(p => clean(p.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, ''), notes)).filter(Boolean);
  if (steps.length < 2) return { ok: false, input, summary: 'Give at least two steps: one per line, or separated by commas or arrows (->).', matches: [], notes: [...notes] };
  if (steps.length > MAX_STEPS) return { ok: false, input, summary: `A flow can have at most ${MAX_STEPS} steps; this one has ${steps.length}.`, matches: [], notes: [...notes] };
  const loops = [];
  for (const raw of split(String(input?.loop ?? '').replace(/\n/g, ','))) {
    const m = /^(\d+)\s*>\s*(\d+)$/.exec(raw);
    const from = m ? Number(m[1]) : 0, to = m ? Number(m[2]) : 0;
    if (!m || from < 1 || to < 1 || from > steps.length || to > steps.length || to >= from) {
      return { ok: false, input, summary: `Loop "${raw}" must look like 3>2: a later step back to an earlier one, both between 1 and ${steps.length}.`, matches: [], notes: [...notes] };
    }
    if (loops.some(l => l.from === from)) { notes.add(`Step ${from} already loops back; the extra loop was ignored.`); continue; }
    loops.push({ from, to });
  }
  return {
    ok: true, input,
    summary: `${steps.length} steps${loops.map(l => `, step ${l.from} loops back to step ${l.to}`).join('')}`,
    matches: steps.map((label, i) => ({ id: label, label, detail: `step ${i + 1}${loops.filter(l => l.from === i + 1).map(l => `, loops back to step ${l.to}`).join('')}` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'flow', steps, loops }
  };
}
