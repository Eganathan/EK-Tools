// Bar chart. Input: lines or comma-separated "name=number" (or "name: number"). Output: the bars sorted, with each bar as a share
// of the largest, and a view for the page to draw. Same name twice is added up; negative or unreadable values are refused.
const MAX_BARS = 40;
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
  const parts = split(input?.data), entries = [];
  for (const p of parts) { if (/^\d{3}(\.\d+)?$/.test(p) && entries.length && /\d$/.test(entries[entries.length - 1])) entries[entries.length - 1] += p; else entries.push(p); }
  const sums = new Map(), names = new Map(), skipped = [];
  for (const entry of entries) {
    let at = entry.lastIndexOf('='); if (at < 0) at = entry.lastIndexOf(':');
    const label = at > 0 ? clean(entry.slice(0, at), notes) : '', value = at > 0 ? toNumber(entry.slice(at + 1)) : NaN;
    if (!label || !Number.isFinite(value) || value < 0) { skipped.push(`"${entry}" is not name=number (for example Core=12; no negative numbers)`); continue; }
    if (value > 1e15) { skipped.push(`"${entry}" is too large to draw`); continue; }
    const key = label.toLowerCase(), first = names.get(key) ?? label; names.set(key, first);
    if (sums.has(first)) notes.add(`"${first}" appeared twice; the values were added.`);
    sums.set(first, (sums.get(first) ?? 0) + value);
  }
  let bars = [...sums].map(([label, value]) => ({ label, value }));
  for (const line of skipped) notes.add(`Skipped ${line}.`);
  if (!bars.length) return fail(input, skipped.length ? `${skipped[0]}. Nothing else to draw.` : 'Give at least one value, for example Core=12, Docs=5.', notes);
  const sort = ['name', 'none'].includes(String(input?.sort ?? '').trim().toLowerCase()) ? String(input.sort).trim().toLowerCase() : 'value';
  if (sort === 'value') bars.sort((a, b) => b.value - a.value); else if (sort === 'name') bars.sort((a, b) => a.label.localeCompare(b.label));
  if (bars.length > MAX_BARS) { notes.add(`Only the first ${MAX_BARS} bars are shown (of ${bars.length}).`); bars = bars.slice(0, MAX_BARS); }
  const max = Math.max(...bars.map(b => b.value)), total = bars.reduce((s, b) => s + b.value, 0), unit = String(input?.unit ?? '').trim().slice(0, 12);
  for (const b of bars) b.percent = max > 0 ? Math.round(1000 * b.value / max) / 10 : 0;
  const top = bars.reduce((a, b) => (b.value > a.value ? b : a), bars[0]);
  return {
    ok: true, input,
    summary: `${bars.length} bar${bars.length === 1 ? '' : 's'}; largest: ${top.label} (${top.value}${unit ? ' ' + unit : ''}); total ${Math.round(total * 100) / 100}${unit ? ' ' + unit : ''}`,
    matches: bars.map(b => ({ id: b.label, label: b.label, detail: `${b.value}${unit ? ' ' + unit : ''}` })),
    notes: [...notes], slots: slots(input), view: { type: 'bars', unit, total, max, bars }
  };
}
