// Scorecard / KPI strip: key metrics with optional status (ok, warn, danger) and short notes.
const MAX_ITEMS = 24, MAX_LEN = 120;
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
function normStatus(raw, notes) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s === 'neutral' || s === 'info' || s === 'none') return 'neutral';
  if (['ok', 'pass', 'passed', 'good', 'green', 'up'].includes(s)) return 'ok';
  if (['warn', 'warning', 'amber', 'yellow', 'slow'].includes(s)) return 'warn';
  if (['danger', 'fail', 'failed', 'error', 'err', 'red', 'bad', 'down'].includes(s)) return 'danger';
  notes.add(`Ignored unknown status "${raw}"; use ok, warn, or danger.`);
  return 'neutral';
}

export function run(data, input) {
  const notes = new Set();
  const rawLines = split(input?.metrics);
  if (!rawLines.length) {
    return { ok: false, input, summary: 'Give one metric per line, like "Tests | 178/178 | ok" or "Build = 45 ms [ok]".', matches: [], notes: [...notes] };
  }
  const items = [];
  for (const raw0 of rawLines) {
    let raw = raw0.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim();
    let tagStatus = '';
    const tag = /\s*\[([a-zA-Z]+)\]\s*$/.exec(raw);
    if (tag) { tagStatus = tag[1]; raw = raw.slice(0, tag.index).trim(); }
    let label = '', value = '', statusRaw = tagStatus, note = '';
    if (raw.includes('|')) {
      const parts = raw.split('|').map(p => p.trim());
      label = clean(parts[0], notes);
      value = clean(parts[1] ?? '', notes);
      if (parts[2]) statusRaw = parts[2];
      if (parts[3]) note = clean(parts.slice(3).join(' | '), notes);
    } else {
      const eq = /^([^:=]+?)\s*[:=]\s*(.+)$/.exec(raw);
      if (!eq) { notes.add(`Skipped "${clean(raw0, notes)}": write "Label | Value" or "Label = Value".`); continue; }
      label = clean(eq[1], notes);
      value = clean(eq[2], notes);
    }
    if (!label || !value) { notes.add(`Skipped "${clean(raw0, notes)}": needs both a label and a value.`); continue; }
    items.push({ label, value, status: normStatus(statusRaw, notes), note });
  }
  if (!items.length) {
    return { ok: false, input, summary: 'No metrics could be read. Write one per line as "Tests | 178/178 | ok" or "Build = 45 ms".', matches: [], notes: [...notes] };
  }
  if (items.length > MAX_ITEMS) { notes.add(`Only the first ${MAX_ITEMS} metrics are shown.`); items.length = MAX_ITEMS; }
  const counts = { ok: 0, warn: 0, danger: 0 };
  items.forEach(i => { if (i.status in counts) counts[i.status]++; });
  const parts = [`${items.length} metric${items.length === 1 ? '' : 's'}`];
  if (counts.ok) parts.push(`${counts.ok} ok`);
  if (counts.warn) parts.push(`${counts.warn} warning`);
  if (counts.danger) parts.push(`${counts.danger} danger`);
  return {
    ok: true, input,
    summary: parts.join(', '),
    matches: items.map(i => ({ id: i.label, label: i.label, detail: `${i.value}${i.status !== 'neutral' ? ` (${i.status})` : ''}${i.note ? ` — ${i.note}` : ''}` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'stats', items }
  };
}
