// Decision matrix. Criteria with weights (a leading "-" means lower is better), options with one score per criterion.
// Each option's score is the weighted average of its scores, as a percentage of the best possible. The arithmetic is shown.
const MAX_CRITERIA = 12, MAX_OPTIONS = 12;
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
export function run(data, input) {
  const notes = new Set();
  const scale = (() => { const n = toNumber(input?.scale); return Number.isFinite(n) && n > 0 ? n : 10; })();
  const criteria = split(input?.criteria).map(raw => {
    const invert = raw.startsWith('-'), body = raw.replace(/^-\s*/, ''), m = /^(.*?)[\s:=]+(\d+(?:\.\d+)?)$/.exec(body);
    return { name: clean(m ? m[1] : body, notes), weight: m ? Number(m[2]) : 1, invert };
  }).filter(c => c.name);
  if (criteria.length < 1) return fail(input, 'Give at least one criterion with its weight: Cost 5, Speed 3. Start with - when lower is better.', notes);
  if (criteria.length > MAX_CRITERIA) return fail(input, `At most ${MAX_CRITERIA} criteria.`, notes);
  if (criteria.some(c => !(c.weight > 0))) return fail(input, 'Every weight must be above zero.', notes);
  const lines = String(input?.options ?? '').replace(/\r/g, '').includes('\n') ? String(input.options).replace(/\r/g, '').split('\n') : String(input?.options ?? '').split(';');
  const options = [];
  for (const raw of lines.map(l => l.trim()).filter(Boolean)) {
    const at = raw.search(/[:|=]/); if (at < 1) return fail(input, `"${raw}" should look like Option A: 3, 4, 2 (a score for each criterion).`, notes);
    const name = clean(raw.slice(0, at), notes), scores = raw.slice(at + 1).split(/[,|]/).map(s => s.trim()).filter(s => s !== '').map(toNumber);
    if (scores.length !== criteria.length) return fail(input, `"${name}" has ${scores.length} scores but there are ${criteria.length} criteria (${criteria.map(c => c.name).join(', ')}).`, notes);
    if (scores.some(s => !Number.isFinite(s) || s < 0 || s > scale)) return fail(input, `Scores for "${name}" must be numbers from 0 to ${scale}.`, notes);
    if (options.some(o => o.name.toLowerCase() === name.toLowerCase())) { notes.add(`"${name}" was listed twice; the first one is used.`); continue; }
    options.push({ name, scores });
  }
  if (options.length < 2) return fail(input, 'Give at least two options, one per line: Option A: 3, 4, 2.', notes);
  if (options.length > MAX_OPTIONS) return fail(input, `At most ${MAX_OPTIONS} options.`, notes);
  const weightSum = criteria.reduce((s, c) => s + c.weight, 0);
  for (const o of options) {
    o.points = o.scores.map((s, i) => (criteria[i].invert ? scale - s : s) * criteria[i].weight);
    o.total = o.points.reduce((a, b) => a + b, 0);
    o.percent = Math.round(1000 * o.total / (scale * weightSum)) / 10;
  }
  const ranked = [...options].sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
  ranked.forEach((o, i) => { o.rank = i > 0 && o.percent === ranked[i - 1].percent ? ranked[i - 1].rank : i + 1; });
  const tie = ranked.filter(o => o.rank === 1).length > 1, margin = Math.round(10 * (ranked[0].percent - ranked[1].percent)) / 10;
  if (tie) notes.add('The top options are tied. Add a criterion or change a weight to separate them.');
  else if (margin < 5) notes.add(`The top two are within ${margin} points: treat this as a close call.`);
  return {
    ok: true, input,
    summary: tie ? `Tie for first: ${ranked.filter(o => o.rank === 1).map(o => o.name).join(', ')} (${ranked[0].percent}%)` : `${ranked[0].name} wins with ${ranked[0].percent}%, ahead of ${ranked[1].name} by ${margin} points`,
    matches: ranked.map(o => ({ id: o.name, label: o.name, detail: `rank ${o.rank}, ${o.percent}% (${o.total} of ${scale * weightSum})` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'matrix', scale, weightSum, criteria, options: ranked, tie, margin }
  };
}
