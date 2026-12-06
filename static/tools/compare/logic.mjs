// Side-by-side comparison: compare 2 to 5 options (or Before vs After) across named rows.
const MAX_ROWS = 30, MAX_COLS = 6, MAX_LEN = 120;
const clean = (text, notes) => {
  let t = String(text ?? '').replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened a cell to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + '…'; }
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
function splitRow(line, sep) {
  if (sep === '|') {
    const t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(c => c.trim());
  }
  if (sep === '\t') return line.split('\t').map(c => c.trim());
  const out = []; let cur = '', quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === sep) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function run(data, input) {
  const notes = new Set();
  const raw = String(input?.rows ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (raw.length < 2) {
    return { ok: false, input, summary: 'Give a header line and at least one comparison row, like "Aspect | Before | After" then "Setup | Manual | One link".', matches: [], notes: [...notes] };
  }
  const headLine = raw[0];
  const sep = headLine.includes('|') ? '|' : headLine.includes('\t') ? '\t' : headLine.includes(';') ? ';' : ',';
  let headers = splitRow(headLine, sep).map(h => clean(h, notes));
  if (headers.length < 3 || headers.some(h => !h)) {
    return { ok: false, input, summary: 'The first line needs an aspect column and at least two things to compare, separated by | or commas.', matches: [], notes: [...notes] };
  }
  if (headers.length > MAX_COLS) { notes.add(`Only the first ${MAX_COLS - 1} options are compared.`); headers = headers.slice(0, MAX_COLS); }
  const options = headers.slice(1);
  const bodyLines = raw.slice(1).filter(l => !/^\|?\s*:?-{2,}/.test(l));
  const rows = [];
  for (const line of bodyLines) {
    const cells = splitRow(line, sep);
    const label = clean(cells[0] ?? '', notes);
    if (!label) continue;
    const vals = options.map((_, i) => clean(cells[i + 1] ?? '', notes) || '—');
    if (cells.length > headers.length) notes.add(`Ignored extra columns on "${label}".`);
    rows.push({ label, cells: vals });
  }
  if (!rows.length) {
    return { ok: false, input, summary: 'Add at least one row below the header.', matches: [], notes: [...notes] };
  }
  if (rows.length > MAX_ROWS) { notes.add(`Only the first ${MAX_ROWS} rows are shown.`); rows.length = MAX_ROWS; }

  let highlight = -1;
  const want = String(input?.highlight ?? '').trim();
  if (want) {
    const byName = options.findIndex(o => o.toLowerCase() === want.toLowerCase());
    if (byName >= 0) highlight = byName;
    else if (/^\d+$/.test(want) && Number(want) >= 1 && Number(want) <= options.length) highlight = Number(want) - 1;
    else notes.add(`Ignored highlight "${want}": choose one of ${options.join(', ')}.`);
  }

  return {
    ok: true, input,
    summary: `Comparing ${options.join(' vs ')} across ${rows.length} aspect${rows.length === 1 ? '' : 's'}${highlight >= 0 ? ` (${options[highlight]} highlighted)` : ''}`,
    matches: options.map((opt, idx) => ({
      id: opt,
      label: opt,
      detail: `${idx === highlight ? 'highlighted · ' : ''}${rows.map(r => `${r.label}: ${r.cells[idx]}`).join('; ')}`
    })),
    notes: [...notes], slots: slots(input),
    view: { type: 'compare', aspectLabel: headers[0], options, rows, highlight }
  };
}
