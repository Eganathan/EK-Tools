// SLO calculator. Input: an availability target (99.9), a window in days (30), and optionally the downtime already
// seen in the window, in minutes. Output: the downtime the target allows per day, week, month and window, and how
// much of the error budget is left, with the working shown.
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
// A number from text: commas and spaces are ignored, a trailing % is allowed.
function parseNumber(text) {
  const t = String(text ?? '').trim().replace(/[,_\s]/g, '').replace(/%$/, '');
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : NaN;
}
const trim = n => String(Math.round(n * 100) / 100);
// Minutes as a length of time a person can feel: seconds under a minute, then minutes, then hours and minutes.
function duration(minutes) {
  if (minutes === 0) return 'none';
  if (minutes < 1) return `${trim(minutes * 60)} seconds`;
  if (minutes < 90) return `${trim(minutes)} minutes`;
  const h = Math.floor(minutes / 60), m = Math.round(minutes - h * 60);
  return m ? `${h} h ${m} min` : `${h} hours`;
}
export function run(data, input) {
  const notes = new Set();
  const rawTarget = String(input?.target ?? '').trim();
  if (!rawTarget) return fail(input, 'Give the SLO target as a percent, for example 99.9 for three nines.');
  const target = parseNumber(rawTarget);
  if (Number.isNaN(target) || target <= 0 || target > 100) return fail(input, `The target ("${rawTarget.slice(0, 40)}") must be a percent above 0 and at most 100, for example 99.9.`);
  const rawWindow = String(input?.window_days ?? '').trim();
  const windowDays = rawWindow ? parseNumber(rawWindow) : 30;
  if (!rawWindow) notes.add('Window was left out; 30 days is assumed.');
  if (Number.isNaN(windowDays) || windowDays <= 0 || windowDays > 3660) return fail(input, 'The window must be a number of days above 0, for example 30.', notes);
  const rawObserved = String(input?.observed_downtime_minutes ?? '').trim();
  const observed = rawObserved ? parseNumber(rawObserved) : 0;
  if (!rawObserved) notes.add('Downtime already seen was left out; 0 is assumed, so the whole budget is left.');
  if (Number.isNaN(observed) || observed < 0) return fail(input, 'Downtime already seen must be minutes, 0 or more, for example 12.', notes);

  const allowed = 1 - target / 100; // the share of the time that may be down
  const perDay = allowed * 24 * 60, perWeek = perDay * 7, perMonth = perDay * 30, perWindow = perDay * windowDays;
  const remaining = perWindow - observed;
  const usedPercent = perWindow === 0 ? (observed > 0 ? Infinity : 0) : observed / perWindow * 100;
  const rows = [
    { id: 'allowed-per-day', label: 'Allowed downtime per day', value: duration(perDay), raw: perDay, formula: `${trim(100 - target)}% of 1,440 minutes` },
    { id: 'allowed-per-week', label: 'Allowed downtime per week', value: duration(perWeek), raw: perWeek, formula: `${duration(perDay)} × 7 days` },
    { id: 'allowed-per-month', label: 'Allowed downtime per month (30 days)', value: duration(perMonth), raw: perMonth, formula: `${duration(perDay)} × 30 days` },
    { id: 'allowed-per-window', label: `Allowed downtime in ${trim(windowDays)} days (the error budget)`, value: duration(perWindow), raw: perWindow, formula: `${trim(100 - target)}% of ${(windowDays * 24 * 60).toLocaleString('en-US')} minutes` },
    { id: 'budget-remaining', label: 'Error budget remaining', value: remaining < 0 ? `${duration(-remaining)} over budget` : duration(remaining), raw: remaining, formula: `${duration(perWindow)} budget − ${duration(observed)} already down` },
    { id: 'budget-used', label: 'Error budget used', value: usedPercent === Infinity ? 'over budget (the budget is none)' : `${trim(usedPercent)}%`, raw: usedPercent, formula: `${duration(observed)} ÷ ${duration(perWindow)} × 100` }
  ];
  if (target === 100) notes.add('A 100% target allows no downtime at all; most teams pick 99.9 or 99.95 so the budget can be spent on releases.');
  if (remaining < 0) notes.add('The budget is spent: by the usual rule, feature releases pause until it refills or the target is renegotiated.');
  return {
    ok: true, input,
    summary: `${trim(target)}% over ${trim(windowDays)} days allows ${duration(perWindow)} of downtime (${duration(perDay)} a day); ${remaining < 0 ? `${duration(-remaining)} over budget` : `${duration(remaining)} of budget left`}`,
    matches: rows.map(r => ({ id: r.id, label: r.label, detail: `${r.value} (${r.formula})` })),
    notes: [...notes], slots: slots(input), view: { type: 'slobudget', target, windowDays, budget: perWindow, spent: observed, remaining, rows }
  };
}
