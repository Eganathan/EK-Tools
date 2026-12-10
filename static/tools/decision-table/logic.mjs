// Decision table: yes/no conditions and the outcome for each combination. First line names the conditions and the outcome;
// each next line is a rule: Y | N | - | Outcome ("-" means either). Finds combinations no rule covers and rules that disagree.
const MAX_CONDITIONS = 6, MAX_RULES = 80;
const MAX_LEN = 120;
const clean = (text, notes) => {
  let t = String(text ?? "").replace(/^"(.*)"$/, "$1").replace(/\s+/g, " ").trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened an item to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + "…"; }
  return t;
};
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? "").replace(/\s+/g, " ").trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + "…" : text;
  }
  return out;
}
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
function toNumber(text) {
  let t = String(text ?? "").trim().toLowerCase().replace(/[%$€£\s_]/g, "").replace(/,/g, "");
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}
const yes = /^(y|yes|true|t|1|✓)$/i, no = /^(n|no|false|f|0|✕|x)$/i, either = /^(-|\*|any|either|—|\?)$/i;
export function run(data, input) {
  const notes = new Set();
  const lines = String(input?.rows ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return fail(input, 'Write a header line and at least one rule: Paid | In stock | Outcome, then Y | Y | Ship.', notes);
  const head = lines[0].replace(/^\s*(?:[-*+](?!\s*\|)|\d+[.)])\s+/, '').split('|').map(c => clean(c, notes));
  if (head.length < 3 || head.some(h => !h)) return fail(input, 'The first line needs at least two conditions and an outcome, separated by |: Paid | In stock | Outcome.', notes);
  const n = head.length - 1;
  if (n > MAX_CONDITIONS) return fail(input, `Use at most ${MAX_CONDITIONS} conditions (that is ${2 ** MAX_CONDITIONS} combinations).`, notes);
  const conditions = head.slice(0, n), outcomeName = head[n];
  const rules = [];
  for (const raw of lines.slice(1)) {
    const cells = raw.replace(/^\s*(?:[-*+](?!\s*\|)|\d+[.)])\s+/, '').split('|').map(c => clean(c, notes));
    if (cells.length < n + 1) return fail(input, `"${raw}" needs ${n} answers and an outcome: ${conditions.map(() => 'Y').join(' | ')} | Outcome.`, notes);
    const marks = cells.slice(0, n).map(c => yes.test(c) ? 'Y' : no.test(c) ? 'N' : either.test(c) ? '-' : null);
    if (marks.includes(null)) return fail(input, `"${raw}": use Y, N or - (either) for each condition.`, notes);
    if (rules.length >= MAX_RULES) { notes.add(`Only the first ${MAX_RULES} rules are used.`); break; }
    rules.push({ marks, outcome: cells.slice(n).join(' | '), raw });
  }
  if (!rules.length) return fail(input, 'Add at least one rule: Y | Y | Ship.', notes);
  const combos = [];
  for (let i = 0; i < 2 ** n; i++) combos.push(Array.from({ length: n }, (_, k) => (i >> (n - 1 - k)) & 1 ? 'N' : 'Y'));
  const covers = (r, c) => r.marks.every((m, k) => m === '-' || m === c[k]);
  const missing = [], conflicting = [];
  for (const c of combos) {
    const hit = rules.filter(r => covers(r, c));
    if (!hit.length) missing.push(c);
    else if (new Set(hit.map(r => r.outcome.toLowerCase())).size > 1) conflicting.push({ c, outcomes: [...new Set(hit.map(r => r.outcome))] });
  }
  const key = c => c.join('');
  const conflictKeys = new Set(conflicting.map(x => key(x.c)));
  const rows = [], flags = [];
  for (const r of rules) { rows.push([...r.marks, r.outcome]); flags.push(combos.some(c => covers(r, c) && conflictKeys.has(key(c)))); }
  for (const c of missing) { rows.push([...c, '']); flags.push(true); }
  const describe = c => c.map((v, k) => `${conditions[k]} ${v === 'Y' ? 'yes' : 'no'}`).join(', ');
  const problems = [...missing.map(c => `no rule for ${describe(c)}`), ...conflicting.map(x => `rules disagree for ${describe(x.c)} (${x.outcomes.join(' or ')})`)];
  return {
    ok: true, input,
    summary: problems.length ? `${rules.length} rules over ${n} conditions (${2 ** n} combinations); ${problems.length} to fix: ${problems.slice(0, 6).join('; ')}${problems.length > 6 ? '; …' : ''}` : `${rules.length} rules over ${n} conditions: every one of the ${2 ** n} combinations has exactly one outcome`,
    matches: rows.map((r, i) => ({ id: r.slice(0, n).join('') + (i >= rules.length ? ' (missing)' : ''), label: r.slice(0, n).join(' '), detail: r[n] || 'no rule' })),
    notes: [...notes], slots: slots(input),
    view: { type: 'table', columns: [...conditions.map(name => ({ name })), { name: outcomeName }], rows, flags, flagText: 'Needs a decision', count: rows.length, of: rows.length, sort: null, totals: {} }
  };
}
