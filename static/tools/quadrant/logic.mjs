// Quadrant (a 2x2 grid): points placed by two scores, in four named areas. For example effort against impact.
// Input: points (one per line: Label | x | y | note), x_label, y_label, quadrants (four names) and max (the top of both scales, 10 by default).
// x grows to the right and y grows upward. The four names go in the order: top left, top right, bottom left, bottom right.
// A point on the middle line belongs to the higher side.
const MAX_POINTS = 40;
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
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
// A number from text: 1,000  40%  10^5  1e5  2k  1.5m
function toNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[%$€£\s_]/g, '').replace(/,/g, '');
  const power = /^(\d+(?:\.\d+)?)\^(-?\d+)$/.exec(t); if (power) return Math.pow(Number(power[1]), Number(power[2]));
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}
const DEFAULT_NAMES = ['Top left', 'Top right', 'Bottom left', 'Bottom right'];
const round = n => Math.round(n * 100) / 100;

export function run(data, input) {
  const notes = new Set();
  let max = 10;
  const rawMax = String(input?.max ?? '').trim();
  if (rawMax) { const m = toNumber(rawMax); if (m > 0 && m <= 1e6) max = m; else notes.add('The scale (max) must be a number above 0 and up to 1,000,000; using 10.'); }

  const named = split(input?.quadrants).map(n => clean(n, notes));
  let names = DEFAULT_NAMES, hasNames = false;
  if (named.length === 4) { names = named; hasNames = true; }
  else if (named.length) notes.add(`Give four quadrant names (top left, top right, bottom left, bottom right) or none; you gave ${named.length}, so they were left out.`);

  const points = [];
  for (const raw of String(input?.points ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const line = raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ''), cells = line.split('|').map(p => p.trim());
    if (cells.length < 3) return fail(input, `"${raw}" should look like Label | x | y | note (the note is optional), for example Search box | 2 | 8.`, notes);
    const label = clean(cells[0], notes), x0 = toNumber(cells[1]), y0 = toNumber(cells[2]);
    if (!label) return fail(input, `"${raw}" needs a label before the first |.`, notes);
    if (Number.isNaN(x0)) return fail(input, `The x value of "${label}" ("${cells[1]}") is not a number.`, notes);
    if (Number.isNaN(y0)) return fail(input, `The y value of "${label}" ("${cells[2]}") is not a number.`, notes);
    const x = Math.min(Math.max(x0, 0), max), y = Math.min(Math.max(y0, 0), max);
    if (x !== x0 || y !== y0) notes.add(`"${label}" is outside the scale 0 to ${round(max)}, so it is drawn on the edge.`);
    const quadrant = (y >= max / 2 ? 0 : 2) + (x >= max / 2 ? 1 : 0);
    points.push({ n: points.length + 1, label, x: round(x), y: round(y), note: clean(cells.slice(3).join(' | '), notes), quadrant });
  }
  if (!points.length) return fail(input, 'Add at least one point, one per line: Search box | 2 | 8 | quick win.', notes);
  if (points.length > MAX_POINTS) { notes.add(`Only the first ${MAX_POINTS} points are shown.`); points.length = MAX_POINTS; }

  const counts = [0, 0, 0, 0]; for (const p of points) counts[p.quadrant]++;
  const where = counts.map((c, i) => c ? `${c} in ${names[i]}` : '').filter(Boolean).join(', ');
  return {
    ok: true, input,
    summary: `${points.length} point${points.length === 1 ? '' : 's'}: ${where}`,
    matches: points.map(p => ({ id: p.label, label: p.label, detail: `${names[p.quadrant]} (x ${p.x}, y ${p.y})${p.note ? `: ${p.note}` : ''}` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'quadrant', xLabel: clean(String(input?.x_label ?? ''), notes), yLabel: clean(String(input?.y_label ?? ''), notes), max: round(max), names, hasNames, points }
  };
}
