// Line chart: how numbers change along a row of labels (months, versions, sprints). One line per series.
// Input, either "name=number" for one line:      Jan=12, Feb=18, Mar=15
// or a header row and one row per label:         Month | Web | App
//                                                Jan   | 12  | 5
// A missing or unreadable cell leaves a gap in that line. Negative numbers are fine.
const MAX_POINTS = 120, MAX_SERIES = 6;
const cut = (text, max = 120) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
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
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
// A number from text: 1,000  40%  10^5  1e5  2k  1.5m
function toNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[%$€£\s_]/g, '').replace(/,/g, '');
  const power = /^(\d+(?:\.\d+)?)\^(-?\d+)$/.exec(t); if (power) return Math.pow(Number(power[1]), Number(power[2]));
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}
// Round steps for the value axis: 1, 2, 2.5 or 5 times a power of ten.
function ticks(low, high) {
  const raw = (high - low) / 4, power = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= raw * 0.999);
  const out = [], first = Math.floor(low / step), last = Math.ceil(high / step);
  for (let i = first; i <= last; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}
export function run(data, input) {
  const notes = new Set();
  const text = String(input?.data ?? '').replace(/\r/g, '').trim();
  if (!text) return fail(input, 'Give values in order, for example Jan=12, Feb=18, Mar=15.', notes);
  let names = [], rows = [];
  if (text.includes('|')) {
    const table = text.split('\n').filter(l => l.trim() && !/^[\s|:-]+$/.test(l)).map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    const header = table[0].slice(1).some(c => c && !Number.isFinite(toNumber(c))) ? table.shift() : null;
    const width = Math.max(1, ...table.map(r => r.length - 1), header ? header.length - 1 : 0);
    names = Array.from({ length: width }, (_, i) => cut(header?.[i + 1] || (width === 1 ? 'Value' : `Line ${i + 1}`), 40));
    rows = table.map(r => ({ label: cut(r[0] || '', 40), cells: names.map((_, i) => r[i + 1] ?? '') }));
  } else {
    names = ['Value'];
    const parts = text.includes('\n') ? text.split('\n') : text.split(/[;,](?!\d{3}\b)/);
    for (const part of parts.map(p => p.trim()).filter(Boolean)) {
      let at = part.lastIndexOf('='); if (at < 0) at = part.lastIndexOf(':');
      rows.push({ label: cut((at > 0 ? part.slice(0, at) : String(rows.length + 1)).trim(), 40), cells: [(at > 0 ? part.slice(at + 1) : part).trim()] });
    }
  }
  if (names.length > MAX_SERIES) { notes.add(`Only the first ${MAX_SERIES} lines are drawn (of ${names.length}).`); names.length = MAX_SERIES; }
  if (rows.length > MAX_POINTS) { notes.add(`Only the first ${MAX_POINTS} points are drawn (of ${rows.length}).`); rows.length = MAX_POINTS; }
  const series = names.map((name, i) => ({ name, values: rows.map(r => {
    const cell = r.cells[i] ?? '', value = toNumber(cell);
    if (Number.isFinite(value) && Math.abs(value) <= 1e15) return value;
    if (cell && cell !== '-') notes.add(`"${cut(cell, 30)}" at ${r.label} is not a number; that point is left out.`);
    return null;
  }) }));
  const all = series.flatMap(s => s.values).filter(v => v !== null);
  if (!all.length) return fail(input, 'No numbers found. Write for example Jan=12, Feb=18, Mar=15.', notes);
  // The axis starts at zero, so a small change does not look large. from=data fits it to the values instead.
  const fit = String(input?.from ?? '').trim().toLowerCase() === 'data';
  let low = Math.min(...all), high = Math.max(...all);
  if (!fit) { low = Math.min(low, 0); high = Math.max(high, 0); }
  if (low === high) { high += Math.abs(high) || 1; }
  const axis = ticks(low, high), unit = cut(String(input?.unit ?? '').trim(), 12), show = v => `${v}${unit ? ' ' + unit : ''}`;
  const matches = series.map((s, i) => {
    const have = s.values.map((v, k) => ({ v, label: rows[k].label })).filter(p => p.v !== null);
    if (!have.length) return null;
    const first = have[0], last = have[have.length - 1], change = Number((last.v - first.v).toPrecision(12));
    return { id: series.findIndex(o => o.name === s.name) === i ? s.name : `${s.name} ${i + 1}`, label: s.name, detail: `${show(first.v)} (${first.label}) to ${show(last.v)} (${last.label}), ${change > 0 ? '+' : ''}${show(change)}; lowest ${show(Math.min(...have.map(p => p.v)))}, highest ${show(Math.max(...have.map(p => p.v)))}` };
  }).filter(Boolean);
  const summary = matches.length === 1 ? `${rows.length} point${rows.length === 1 ? '' : 's'}: ${matches[0].detail}` : `${matches.length} lines over ${rows.length} point${rows.length === 1 ? '' : 's'}`;
  return { ok: true, input, summary, matches, notes: [...notes], slots: slots(input), view: { type: 'lines', labels: rows.map(r => r.label), series, unit, ticks: axis } };
}
