// State machine: the states of a thing and the moves between them, one per line: From -> To: event.
// Flags what usually goes wrong: a state nothing leads to, a state with no way out that is not marked final, and one event that
// leads to two different states. Drawn with the diagram tool when the host can run it, otherwise as a table of moves.
const MAX_STATES = 30, MAX_MOVES = 80;
const MAX_LEN = 120;
const clean = (text, notes) => {
  let t = String(text ?? "").replace(/^"(.*)"$/, "$1").replace(/\s+/g, " ").trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened an item to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + "…"; }
  return t;
};
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? "").replace(/\s+/g, " ").trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + "…" : text;
  }
  return out;
}
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
function toNumber(text) {
  let t = String(text ?? "").trim().toLowerCase().replace(/[%$€£\s_]/g, "").replace(/,/g, "");
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}
export function run(data, input, host) {
  const notes = new Set(), moves = [], states = [], seen = new Set();
  const addState = name => { const k = name.toLowerCase(); if (!seen.has(k)) { seen.add(k); states.push(name); } return states.find(s => s.toLowerCase() === k); };
  for (const raw of String(input?.moves ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const line = raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '');
    const m = /^(.+?)\s*(?:->|→)\s*(.+?)\s*(?::|\|)\s*(.*)$/.exec(line) || /^(.+?)\s*(?:->|→)\s*(.+)$/.exec(line);
    if (!m) return fail(input, `"${raw}" should look like Draft -> Review: submit.`, notes);
    const from = addState(clean(m[1], notes)), to = addState(clean(m[2], notes)), event = clean(m[3] ?? '', notes);
    if (!from || !to) return fail(input, `"${raw}" needs a state on both sides of the arrow.`, notes);
    if (moves.some(x => x.from === from && x.to === to && x.event.toLowerCase() === event.toLowerCase())) { notes.add('Merged a move written twice.'); continue; }
    if (moves.length >= MAX_MOVES) { notes.add(`Only the first ${MAX_MOVES} moves are used.`); break; }
    moves.push({ from, to, event });
  }
  if (!moves.length) return fail(input, 'Add at least one move: Draft -> Review: submit.', notes);
  if (states.length > MAX_STATES) { notes.add(`Only the first ${MAX_STATES} states are shown.`); states.length = MAX_STATES; }
  const find = name => states.find(s => s.toLowerCase() === String(name ?? '').trim().toLowerCase());
  const start = find(input?.start) ?? states[0];
  if (String(input?.start ?? '').trim() && !find(input.start)) notes.add(`The start state "${String(input.start).trim()}" is not in the moves, so ${start} is used.`);
  const endNames = String(input?.end ?? '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
  const ends = new Set(endNames.map(find).filter(Boolean));
  for (const n of endNames) if (!find(n)) notes.add(`The final state "${n}" is not in the moves, so it is ignored.`);
  const out = new Map(states.map(s => [s, moves.filter(m => m.from === s)]));
  const hasEnds = ends.size > 0;
  if (!hasEnds) for (const s of states) if (!out.get(s).length) ends.add(s);
  if (!hasEnds) notes.add('No final states were given, so every state with no way out counts as final.');
  const reach = new Set([start]), queue = [start];
  while (queue.length) for (const m of out.get(queue.shift()) ?? []) if (!reach.has(m.to)) { reach.add(m.to); queue.push(m.to); }
  const unreachable = states.filter(s => !reach.has(s));
  const deadEnds = states.filter(s => !out.get(s).length && !ends.has(s));
  const conflicts = [];
  for (const s of states) {
    const byEvent = new Map();
    for (const m of out.get(s)) { if (!m.event) continue; const k = m.event.toLowerCase(); byEvent.set(k, [...(byEvent.get(k) ?? []), m.to]); }
    for (const [ev, tos] of byEvent) if (new Set(tos).size > 1) conflicts.push(`${s} on "${ev}" goes to ${[...new Set(tos)].join(' or ')}`);
  }
  const problems = [...unreachable.map(s => `${s} is unreachable`), ...deadEnds.map(s => `${s} has no way out and is not final`), ...conflicts];
  const role = s => [s === start ? 'start' : '', ends.has(s) ? 'final' : '', unreachable.includes(s) ? 'unreachable' : '', deadEnds.includes(s) ? 'dead end' : ''].filter(Boolean).join(', ') || 'in between';
  const spec = moves.map(m => `${m.from} -> ${m.to}${m.event ? `: ${m.event}` : ''}`).join('\n');
  let view = null;
  if (host?.run) { try { const d = host.run('diagram', { spec, direction: 'lr' }); if (d?.ok && d.view) view = d.view; } catch { /* fall back to the table */ } }
  if (!view) view = { type: 'table', columns: [{ name: 'From' }, { name: 'Event' }, { name: 'To' }], rows: moves.map(m => [m.from, m.event, m.to]), flags: moves.map(m => unreachable.includes(m.from) || conflicts.some(c => c.startsWith(`${m.from} on`))), flagText: 'Check', count: moves.length, of: moves.length, sort: null, totals: {} };
  return {
    ok: true, input,
    summary: problems.length ? `${states.length} states, ${moves.length} moves; ${problems.length} to look at: ${problems.join('; ')}` : `${states.length} states, ${moves.length} moves; every state is reachable and every non-final state has a way out`,
    matches: states.map(s => ({ id: s, label: s, detail: role(s) })),
    notes: [...notes], slots: slots(input), view
  };
}
