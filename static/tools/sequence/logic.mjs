// Sequence diagram: ordered messages between named actors, drawn with solid calls (->) and dashed replies (-->).
const MAX_STEPS = 40, MAX_ACTORS = 8, MAX_LEN = 100;
const clean = (text, notes) => {
  let t = String(text ?? '').replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened a label to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + '…'; }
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

export function run(data, input) {
  const notes = new Set();
  const lines = String(input?.messages ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) {
    return { ok: false, input, summary: 'Give one message per line, like "Browser -> API: POST /login" or "API --> Browser: 200 OK".', matches: [], notes: [...notes] };
  }
  const actors = [], actorIdx = new Map(), steps = [];
  const addActor = name => {
    const k = name.toLowerCase();
    if (actorIdx.has(k)) return actorIdx.get(k);
    if (actors.length >= MAX_ACTORS) return -1;
    const idx = actors.length;
    actors.push(name);
    actorIdx.set(k, idx);
    return idx;
  };
  for (const raw0 of lines) {
    const raw = raw0.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim();
    const m = /^(.+?)\s*(-->|->|\.\.>|=>|→)\s*(.+?)\s*(?:[:|]\s*(.*))?$/.exec(raw);
    if (!m) { notes.add(`Skipped "${clean(raw0, notes)}": write "From -> To: message".`); continue; }
    const from = clean(m[1], notes), arrow = m[2], to = clean(m[3], notes), label = clean(m[4] ?? '', notes) || (arrow.includes('--') || arrow.includes('..') ? 'reply' : 'call');
    if (!from || !to) { notes.add(`Skipped "${clean(raw0, notes)}": needs both sender and receiver.`); continue; }
    const fi = addActor(from), ti = addActor(to);
    if (fi < 0 || ti < 0) { notes.add(`Stopped at ${MAX_ACTORS} actors.`); break; }
    if (steps.length >= MAX_STEPS) { notes.add(`Only the first ${MAX_STEPS} messages are shown.`); break; }
    steps.push({ n: steps.length + 1, from: actors[fi], to: actors[ti], fromIndex: fi, toIndex: ti, label, dashed: arrow === '-->' || arrow === '..>' });
  }
  if (!steps.length) {
    return { ok: false, input, summary: 'No messages could be read. Write one per line as "Client -> API: request".', matches: [], notes: [...notes] };
  }
  return {
    ok: true, input,
    summary: `${steps.length} message${steps.length === 1 ? '' : 's'} across ${actors.length} actor${actors.length === 1 ? '' : 's'}`,
    matches: steps.map(s => ({ id: `${s.n}-${s.from}->${s.to}`, label: `${s.from} ${s.dashed ? '-->' : '->'} ${s.to}`, detail: s.label })),
    notes: [...notes], slots: slots(input),
    view: { type: 'sequence', actors, steps }
  };
}
