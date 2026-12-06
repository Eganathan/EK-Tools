// Running-time lookup. Pure function: same input and data give the same result in a browser, in Node and from an agent.
export function toNumber(text) {
  const t = String(text ?? '').trim().replace(/,/g, '');
  const power = /^(\d+(?:\.\d+)?)\^(\d+)$/.exec(t);
  const n = power ? Math.pow(Number(power[1]), Number(power[2])) : Number(t);
  return t !== '' && Number.isFinite(n) && n >= 0 ? n : null;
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
  const n = toNumber(input?.n);
  if (n === null) return { ok: false, input, summary: 'Enter a number such as 100000, 10^5 or 1e5.', matches: [] };
  const row = data.rows.find(r => n <= r.max) ?? data.above;
  const detail = `${n.toLocaleString('en-US')} falls in "${row.limit}"${row.note ? `: ${row.note}` : ''}`;
  return { ok: true, input, summary: `For n = ${n.toLocaleString('en-US')}: ${row.answer}`, matches: [{ id: row.limit, label: row.answer, detail }], slots: slots(input) };
}
