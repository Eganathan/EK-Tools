// Timeline. One event per line: date | title | note (the note is optional). Dates are YYYY-MM-DD, YYYY-MM or YYYY. A leading [x]
// marks an event as done. With today (a date) given, events are marked past or coming up. The same input always gives the same result.
const MAX_EVENTS = 60;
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
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function parseDate(text) {
  const m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(String(text).trim());
  if (!m) return null;
  const y = Number(m[1]), mo = m[2] ? Number(m[2]) : 1, d = m[3] ? Number(m[3]) : 1;
  const t = Date.UTC(y, mo - 1, d); const back = new Date(t);
  if (mo < 1 || mo > 12 || d < 1 || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return { t, label: m[3] ? `${d} ${MONTHS[mo - 1]} ${y}` : m[2] ? `${MONTHS[mo - 1]} ${y}` : String(y), iso: String(text).trim() };
}
export function run(data, input) {
  const notes = new Set(), events = [];
  const today = input?.today ? parseDate(input.today) : null;
  if (input?.today && !today) notes.add('Ignored "today": it is not a date like 2026-12-06.');
  for (const raw of String(input?.events ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const done = /^\[\s*[xX✓]\s*\]\s*/.test(raw), line = raw.replace(/^\[\s*[xX✓ ]?\s*\]\s*/, '').replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '');
    const [dateText, titleText = '', noteText = ''] = line.split('|').map(p => p.trim());
    const date = parseDate(dateText);
    if (!date) return fail(input, `"${dateText}" is not a date. Use 2026-12-06, 2026-12 or 2026, then | and the title.`, notes);
    const title = clean(titleText, notes); if (!title) return fail(input, `The event on ${dateText} has no title. Write: ${dateText} | Title | optional note.`, notes);
    events.push({ ...date, title, note: clean(noteText, notes), done });
  }
  if (!events.length) return fail(input, 'Add at least one event: 2026-12-06 | Title | optional note.', notes);
  if (events.length > MAX_EVENTS) { notes.add(`Only the first ${MAX_EVENTS} events are shown.`); events.length = MAX_EVENTS; }
  events.sort((a, b) => a.t - b.t);
  events.forEach((e, i) => { e.gapDays = i ? Math.round((e.t - events[i - 1].t) / 864e5) : 0; e.state = e.done ? 'done' : today ? (e.t < today.t ? 'overdue' : e.t === today.t ? 'today' : 'ahead') : 'open'; });
  const span = Math.round((events[events.length - 1].t - events[0].t) / 864e5), doneCount = events.filter(e => e.done).length;
  const next = today ? events.find(e => !e.done && e.t >= today.t) : events.find(e => !e.done);
  return {
    ok: true, input,
    summary: `${events.length} event${events.length === 1 ? '' : 's'} over ${span} day${span === 1 ? '' : 's'}, ${doneCount} done${next ? `; next: ${next.title} (${next.label})` : ''}${events.some(e => e.state === 'overdue') ? `; ${events.filter(e => e.state === 'overdue').length} overdue` : ''}`,
    matches: events.map(e => ({ id: e.title, label: e.title, detail: `${e.label}, ${e.state}` })),
    notes: [...notes], slots: slots(input), view: { type: 'timeline', today: today?.label ?? '', span, events }
  };
}
