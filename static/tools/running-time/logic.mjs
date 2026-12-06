// Running-time lookup. Pure function: same input and data give the same result in a browser, in Node and from an agent.
export function toNumber(text) {
  const t = String(text ?? '').trim().replace(/,/g, '');
  const power = /^(\d+(?:\.\d+)?)\^(\d+)$/.exec(t);
  const n = power ? Math.pow(Number(power[1]), Number(power[2])) : Number(t);
  return t !== '' && Number.isFinite(n) && n >= 0 ? n : null;
}
export function run(data, input) {
  const n = toNumber(input?.n);
  if (n === null) return { ok: false, input, summary: 'Enter a number such as 100000, 10^5 or 1e5.', matches: [] };
  const row = data.rows.find(r => n <= r.max) ?? data.above;
  const detail = `${n.toLocaleString('en-US')} falls in "${row.limit}"${row.note ? `: ${row.note}` : ''}`;
  return { ok: true, input, summary: `For n = ${n.toLocaleString('en-US')}: ${row.answer}`, matches: [{ id: row.limit, label: row.answer, detail }] };
}
