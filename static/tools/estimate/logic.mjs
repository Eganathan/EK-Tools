// Estimate (three-point): each task has a best, a likely and a worst case. Expected = (best + 4 x likely + worst) / 6 and the
// spread is (worst - best) / 6. The total spread adds the spreads as squares, because errors partly cancel out.
const MAX_ROWS = 40;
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
const r2 = x => Math.round(x * 100) / 100;
export function run(data, input) {
  const notes = new Set(), rows = [];
  const unit = clean(input?.unit ?? '', notes) || 'days';
  for (const raw of String(input?.rows ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const cells = raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').split('|').map(c => clean(c, notes));
    if (cells.length < 4 || !cells[0]) return fail(input, `"${raw}" should look like Task | best | likely | worst.`, notes);
    const [task, b, m, w] = [cells[0], toNumber(cells[1]), toNumber(cells[2]), toNumber(cells[3])];
    if ([b, m, w].some(Number.isNaN)) return fail(input, `"${raw}": best, likely and worst must be numbers.`, notes);
    if (b < 0 || m < 0 || w < 0) return fail(input, `"${raw}": estimates cannot be negative.`, notes);
    rows.push({ task, b, m, w, e: (b + 4 * m + w) / 6, sd: (w - b) / 6, bad: !(b <= m && m <= w) });
  }
  if (!rows.length) return fail(input, 'Add at least one task: Login screen | 2 | 3 | 6.', notes);
  if (rows.length > MAX_ROWS) { notes.add(`Only the first ${MAX_ROWS} tasks are used.`); rows.length = MAX_ROWS; }
  const sum = k => rows.reduce((s, r) => s + r[k], 0);
  const expected = sum('e'), spread = Math.sqrt(rows.reduce((s, r) => s + r.sd ** 2, 0)), safe = expected + 1.645 * spread;
  const bad = rows.filter(r => r.bad);
  if (bad.length) notes.add(`Check the order (best, likely, worst) for: ${bad.map(r => r.task).join(', ')}.`);
  return {
    ok: true, input,
    summary: `Expected ${r2(expected)} ${unit}, give or take ${r2(spread)}. Plan for ${r2(safe)} ${unit} to be about 95% sure${bad.length ? `; ${bad.length} task${bad.length === 1 ? ' has' : 's have'} estimates out of order` : ''}`,
    matches: rows.map(r => ({ id: r.task, label: r.task, detail: `expected ${r2(r.e)} ${unit}, give or take ${r2(r.sd)}` })),
    notes: [...notes], slots: slots(input),
    view: {
      type: 'table',
      columns: [{ name: 'Task' }, { name: 'Best', numeric: true }, { name: 'Likely', numeric: true }, { name: 'Worst', numeric: true }, { name: 'Expected', numeric: true }, { name: '± Spread', numeric: true }],
      rows: rows.map(r => [r.task, r2(r.b), r2(r.m), r2(r.w), r2(r.e), r2(r.sd)]),
      flags: rows.map(r => r.bad), flagText: 'Check the order', count: rows.length, of: rows.length, sort: null,
      totals: { Best: r2(sum('b')), Likely: r2(sum('m')), Worst: r2(sum('w')), Expected: r2(expected), '± Spread': r2(spread) }
    }
  };
}
