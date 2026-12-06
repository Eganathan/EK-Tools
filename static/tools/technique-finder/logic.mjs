// Technique finder. Pure function: ticked signals in, ranked techniques out, each with the signals that matched.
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
  const ticked = new Set(Array.isArray(input?.signals) ? input.signals : []);
  const chosen = data.signals.filter(s => ticked.has(s.id));
  if (!chosen.length) return { ok: false, input, summary: 'Tick at least one thing you notice.', matches: [] };
  const found = new Map();
  for (const signal of chosen) for (const name of signal.try) {
    const hit = found.get(name) ?? { id: name, label: name, because: [], first: found.size };
    hit.because.push(signal.label); found.set(name, hit);
  }
  const matches = [...found.values()].sort((a, b) => b.because.length - a.because.length || a.first - b.first)
    .map(h => ({ id: h.id, label: h.label, detail: `Matches: ${h.because.join('; ')}` }));
  return { ok: true, input, summary: `${matches.length} technique${matches.length === 1 ? '' : 's'} to try, best match first.`, matches, slots: slots(input) };
}
