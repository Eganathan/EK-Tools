// Table viewer. Paste a Markdown table or CSV/TSV (first row = column names). Optionally sort ("Name" or "-Name" for descending,
// or a column number), filter (rows containing the text) and total (column names, or * for every number column).
const MAX_ROWS = 500, MAX_COLS = 20;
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
function parseRows(text) {
  const lines = String(text ?? '').replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (!lines.length) return [];
  if (lines.filter(l => l.includes('|')).length >= Math.max(1, lines.length - 1) && lines[0].includes('|')) {
    return lines.filter(l => !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)).map(l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim()));
  }
  const delim = ['\t', ';', ','].map(d => [d, lines[0].split(d).length]).sort((a, b) => b[1] - a[1])[0];
  const d = delim[1] > 1 ? delim[0] : ',';
  return lines.map(line => { const cells = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === d && !q) { cells.push(cur.trim()); cur = ''; } else cur += ch; } cells.push(cur.trim()); return cells; });
}
export function run(data, input) {
  const notes = new Set();
  let rows = parseRows(input?.table);
  if (rows.length < 2) return fail(input, 'Paste a table with a header row and at least one row: Markdown with | or CSV.', notes);
  let head = rows[0].map((h, i) => clean(h, notes) || `Column ${i + 1}`);
  if (head.length > MAX_COLS) { notes.add(`Only the first ${MAX_COLS} columns are shown.`); head = head.slice(0, MAX_COLS); }
  rows = rows.slice(1).map(r => head.map((_, i) => String(r[i] ?? '')));
  if (rows.length > MAX_ROWS) { notes.add(`Only the first ${MAX_ROWS} rows are used (of ${rows.length}).`); rows = rows.slice(0, MAX_ROWS); }
  const numeric = head.map((_, c) => { const cells = rows.map(r => r[c]).filter(v => v.trim()); return cells.length > 0 && cells.every(v => Number.isFinite(toNumber(v))); });
  const total = rows.length;
  const find = ref => { const t = String(ref ?? '').trim(); if (!t) return -1; if (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= head.length) return Number(t) - 1; return head.findIndex(h => h.toLowerCase() === t.toLowerCase()); };
  const filter = String(input?.filter ?? '').trim().toLowerCase();
  if (filter) rows = rows.filter(r => r.some(c => c.toLowerCase().includes(filter)));
  let sort = null;
  const sortText = String(input?.sort ?? '').trim();
  if (sortText) {
    const desc = sortText.startsWith('-'), col = find(desc ? sortText.slice(1) : sortText);
    if (col < 0) notes.add(`There is no column "${sortText.replace(/^-/, '')}" to sort by.`);
    else { sort = { col, desc }; rows = [...rows].sort((a, b) => { const x = numeric[col] ? toNumber(a[col]) : a[col].toLowerCase(), y = numeric[col] ? toNumber(b[col]) : b[col].toLowerCase(); const c = numeric[col] ? (Number.isNaN(x) ? -Infinity : x) - (Number.isNaN(y) ? -Infinity : y) : x < y ? -1 : x > y ? 1 : 0; return desc ? -c : c; }); }
  }
  const totals = {};
  const totalText = String(input?.total ?? '').trim();
  if (totalText) {
    const wanted = totalText === '*' ? head.map((h, i) => (numeric[i] ? i : -1)).filter(i => i >= 0) : split(totalText).map(find);
    for (const c of wanted) { if (c < 0) { notes.add('A column to total was not found.'); continue; } if (!numeric[c]) { notes.add(`"${head[c]}" is not a number column, so it is not totalled.`); continue; } totals[head[c]] = Math.round(rows.reduce((s, r) => s + (toNumber(r[c]) || 0), 0) * 1e6) / 1e6; }
  }
  return {
    ok: true, input,
    summary: `${rows.length}${filter ? ` of ${total}` : ''} row${rows.length === 1 ? '' : 's'}, ${head.length} columns${sort ? `, sorted by ${head[sort.col]}${sort.desc ? ' (high to low)' : ''}` : ''}${Object.keys(totals).length ? `; totals: ${Object.entries(totals).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}`,
    matches: rows.map((r, i) => ({ id: String(i + 1), label: r[0] || `Row ${i + 1}`, detail: r.slice(1).join(' | ') })),
    notes: [...notes], slots: slots(input),
    view: { type: 'table', columns: head.map((name, i) => ({ name, numeric: numeric[i] })), rows, count: rows.length, of: total, sort, totals, sortable: true }
  };
}
