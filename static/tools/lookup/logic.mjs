// Range lookup: enter a number (50k, 10^5, 1,000) and match its upper-bound bracket in a table.
const MAX_ROWS = 40, MAX_LEN = 120;
const clean = (text, notes) => {
  let t = String(text ?? '').replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened an item to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + '…'; }
  return t;
};
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}
function toNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[%$€£\s_]/g, '').replace(/,/g, '');
  const power = /^(-?\d+(?:\.\d+)?)\^(-?\d+)$/.exec(t); if (power) return Math.pow(Number(power[1]), Number(power[2]));
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}

export function run(data, input) {
  const notes = new Set();
  const lines = String(input?.ranges ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) {
    return { ok: false, input, summary: 'Give one range per line as "Limit | Answer | Note", for example "100 | O(n^2)" and "> | O(n log n)".', matches: [], notes: [...notes] };
  }
  const finite = []; let above = null;
  for (const raw0 of lines) {
    const raw = raw0.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim();
    const parts = raw.split('|').map(p => p.trim());
    if (parts.length < 2 || !parts[0] || !parts[1]) {
      notes.add(`Skipped "${clean(raw0, notes)}": write "Limit | Answer | Note".`);
      continue;
    }
    const maxRaw = clean(parts[0], notes), answer = clean(parts[1], notes), note = clean(parts.slice(2).join(' | '), notes);
    const isAbove = /^(>|>=|\*|above|more|else|other|inf|infinity|∞)$/i.test(maxRaw) || /^above\s+/i.test(maxRaw);
    if (isAbove) {
      if (above) notes.add('Only the first catch-all ">" row is kept.');
      else above = { max: Infinity, maxLabel: maxRaw === '*' ? 'Above' : maxRaw, answer, note };
      continue;
    }
    const max = toNumber(maxRaw);
    if (!Number.isFinite(max)) {
      notes.add(`Skipped "${maxRaw}": limit must be a number (like 100, 50k, 10^5) or ">".`);
      continue;
    }
    finite.push({ max, maxLabel: maxRaw, answer, note });
  }
  if (!finite.length && !above) {
    return { ok: false, input, summary: 'No ranges could be read. Write one per line as "100 | O(n^2) | brute force".', matches: [], notes: [...notes] };
  }
  finite.sort((a, b) => a.max - b.max);
  const rows = [...finite, ...(above ? [above] : [])];
  if (rows.length > MAX_ROWS) { notes.add(`Only the first ${MAX_ROWS} ranges are shown.`); rows.length = MAX_ROWS; }

  const rawVal = String(input?.value ?? '').trim();
  let val = null, matchedIndex = -1;
  if (rawVal) {
    val = toNumber(rawVal);
    if (!Number.isFinite(val)) {
      return { ok: false, input, summary: `Could not read "${rawVal}" as a number. Try 500, 50k, or 10^5.`, matches: [], notes: [...notes] };
    }
    matchedIndex = rows.findIndex(r => val <= r.max);
  }

  const outRows = rows.map((r, i) => ({ maxLabel: r.maxLabel, answer: r.answer, note: r.note, hit: i === matchedIndex }));
  const hit = matchedIndex >= 0 ? outRows[matchedIndex] : null;
  let summary;
  if (!rawVal) summary = `${outRows.length} range${outRows.length === 1 ? '' : 's'} — enter a value to match`;
  else if (hit) summary = `For ${rawVal} (≤ ${hit.maxLabel}): ${hit.answer}${hit.note ? ` — ${hit.note}` : ''}`;
  else summary = `No range covers ${rawVal} (highest limit is ${outRows[outRows.length - 1].maxLabel})`;

  const matches = hit
    ? [{ id: hit.answer, label: `${rawVal} -> ${hit.maxLabel}`, detail: `${hit.answer}${hit.note ? ` (${hit.note})` : ''}` }]
    : outRows.map(r => ({ id: r.answer, label: r.maxLabel, detail: `${r.answer}${r.note ? ` (${r.note})` : ''}` }));

  return {
    ok: true, input, summary, matches,
    notes: [...notes], slots: slots(input),
    view: { type: 'lookup', value: val, rawValue: rawVal, matchedIndex, rows: outRows }
  };
}
