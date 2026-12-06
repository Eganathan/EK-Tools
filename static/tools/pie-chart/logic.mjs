// Pie chart. Input: lines or comma-separated "name=number" (or "name: number"). Output: the slices with their share,
// and a view for the page to draw. Same name twice is added up; zero is left out; negative or unreadable values are refused.
const MAX_SLICES = 12;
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
function number(text) {
  const t = String(text).replace(/[%\s_]/g, '').replace(/,/g, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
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
  const notes = new Set();
  const parts = split(input?.data);
  // "A=1,000" is split at the comma; a bare three-digit piece right after a number is the rest of that number.
  const entries = [];
  for (const p of parts) {
    if (/^\d{3}(\.\d+)?$/.test(p) && entries.length && /\d$/.test(entries[entries.length - 1])) entries[entries.length - 1] += p; else entries.push(p);
  }
  const sums = new Map(), names = new Map(), skipped = [];
  for (const entry of entries) {
    let at = entry.lastIndexOf('='); if (at < 0) at = entry.lastIndexOf(':');
    const label = at > 0 ? clean(entry.slice(0, at), notes) : '';
    const value = at > 0 ? number(entry.slice(at + 1)) : NaN;
    if (!label || !Number.isFinite(value)) { skipped.push(`"${entry}" is not name=number (for example Done=5; no negative numbers)`); continue; }
    if (value > 1e12) { skipped.push(`"${entry}" is too large to draw`); continue; }
    if (value === 0) { notes.add(`"${label}" is 0, so it has no slice.`); continue; }
    // The same name in a different case is the same slice; the first spelling is kept.
    const key = label.toLowerCase(), first = names.get(key) ?? label;
    names.set(key, first);
    if (sums.has(first)) notes.add(`"${first}" appeared twice; the values were added.`);
    sums.set(first, (sums.get(first) ?? 0) + value);
  }
  let slices = [...sums].map(([label, value]) => ({ label, value }));
  for (const line of skipped) notes.add(`Skipped ${line}.`);
  if (!slices.length) return { ok: false, input, summary: skipped.length ? `${skipped[0]}. Nothing else to draw.` : 'Give at least one value above zero, for example Done=5, Pending=3.', matches: [], notes: [...notes] };
  if (slices.length > MAX_SLICES) {
    slices.sort((a, b) => b.value - a.value);
    const rest = slices.slice(MAX_SLICES - 1);
    slices = [...slices.slice(0, MAX_SLICES - 1), { label: `Other (${rest.length})`, value: rest.reduce((s, x) => s + x.value, 0) }];
    notes.add(`More than ${MAX_SLICES} slices: the smallest ${rest.length} are grouped as Other.`);
  }
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  for (const s of slices) s.percent = Math.round(1000 * s.value / total) / 10;
  return {
    ok: true, input,
    summary: `${Math.round(total * 100) / 100} in total: ${slices.map(s => `${s.label} ${s.percent}%`).join(', ')}`,
    matches: slices.map(s => ({ id: s.label, label: s.label, detail: `${s.value} (${s.percent}%)` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'pie', total, slices }
  };
}
