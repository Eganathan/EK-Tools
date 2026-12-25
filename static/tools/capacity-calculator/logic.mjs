// Capacity calculator (HLD step 4). From users and what each does, it works out requests per second (average and peak), bandwidth
// and storage, and shows the formula for every line so it can be checked. 2k means 2000, 1.5m means 1,500,000, 10^5 works too.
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
const FIELDS = [
  { name: 'users', label: 'users', required: true, min: 0 },
  { name: 'per_user_day', label: 'requests per user per day', required: true, min: 0 },
  { name: 'peak', label: 'peak factor', def: 3, min: 1 },
  { name: 'payload_kb', label: 'KB per request', def: 2, min: 0 },
  { name: 'retention_days', label: 'days kept', def: 30, min: 0 },
  { name: 'replicas', label: 'copies kept', def: 1, min: 1 }
];
const pretty = n => { if (!Number.isFinite(n)) return String(n); const a = Math.abs(n); if (a >= 1e12) return (n / 1e12).toFixed(2) + ' T'; if (a >= 1e9) return (n / 1e9).toFixed(2) + ' B'; if (a >= 1e6) return (n / 1e6).toFixed(2) + ' M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + ' k'; return String(Math.round(n * 100) / 100); };
export function run(data, input) {
  const notes = new Set(), v = {};
  for (const f of FIELDS) {
    const raw = String(input?.[f.name] ?? '').trim();
    if (!raw) { if (f.required) return fail(input, `Give ${f.label} (${f.name}), for example ${f.name === 'users' ? '50k' : '20'}.`, notes); v[f.name] = f.def; notes.add(`${f.label} was left out; ${f.def} is assumed.`); continue; }
    const n = toNumber(raw); if (!Number.isFinite(n) || n < f.min) return fail(input, `"${raw}" is not a valid value for ${f.label}: use a number${f.min ? ` of at least ${f.min}` : ''}, like 2k or 10^5.`, notes);
    v[f.name] = n;
  }
  const perDay = v.users * v.per_user_day, avg = perDay / 86400, peak = avg * v.peak;
  const kbPerSec = peak * v.payload_kb, mbit = kbPerSec * 8 / 1000;
  const gbDay = perDay * v.payload_kb / 1e6, gbTotal = gbDay * v.retention_days * v.replicas;
  const rows = [
    { label: 'Requests per day', value: pretty(perDay), raw: perDay, formula: `${pretty(v.users)} users × ${pretty(v.per_user_day)} per day` },
    { label: 'Average requests per second', value: pretty(avg), raw: avg, formula: `${pretty(perDay)} ÷ 86,400 seconds` },
    { label: 'Peak requests per second', value: pretty(peak), raw: peak, formula: `${pretty(avg)} × peak factor ${v.peak}` },
    { label: 'Peak bandwidth', value: `${pretty(mbit)} Mbit/s`, raw: mbit, formula: `${pretty(peak)} per second × ${v.payload_kb} KB × 8 ÷ 1000` },
    { label: 'New data per day', value: `${pretty(gbDay)} GB`, raw: gbDay, formula: `${pretty(perDay)} requests × ${v.payload_kb} KB ÷ 1,000,000` },
    { label: `Stored for ${v.retention_days} days`, value: `${pretty(gbTotal)} GB`, raw: gbTotal, formula: `${pretty(gbDay)} GB × ${v.retention_days} days × ${v.replicas} cop${v.replicas === 1 ? 'y' : 'ies'}` }
  ];
  if (peak > 1000) notes.add('Above about 1,000 requests per second a single small server is not enough: plan for several, or a queue.');
  return {
    ok: true, input,
    summary: `${pretty(avg)} requests/s on average, ${pretty(peak)} at peak, ${pretty(gbTotal)} GB stored`,
    matches: rows.map(r => ({ id: r.label, label: r.label, detail: `${r.value} (${r.formula})` })),
    notes: [...notes], slots: slots(input), view: { type: 'capacity', avg, peak, peakFactor: v.peak, gbDay, gbTotal, retention: v.retention_days, replicas: v.replicas, rows }
  };
}
