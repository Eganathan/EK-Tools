// Percentage calculator. Input: two numbers, A and B, and optionally which question to put first.
// Output: the answer to every common percentage question about those two numbers, each with the working shown.
// Numbers may have commas, a percent sign, or a k, m or b suffix: "1,200", "15%", "2.5k".
const MODES = [
  { key: 'of', title: 'What is A% of B?' },
  { key: 'whatpercent', title: 'A is what % of B?' },
  { key: 'ofwhat', title: 'A is B% of what number?' },
  { key: 'change', title: 'Percentage change from A to B' },
  { key: 'increase', title: 'A increased by B%' },
  { key: 'decrease', title: 'A decreased by B%' },
  { key: 'difference', title: 'Percentage difference between A and B' }
];
const ALIASES = { of: 'of', percentof: 'of', whatis: 'of', whatpercent: 'whatpercent', isofwhatpercent: 'whatpercent', percentage: 'whatpercent', ofwhat: 'ofwhat', change: 'change', changefrom: 'change', increase: 'increase', up: 'increase', decrease: 'decrease', down: 'decrease', difference: 'difference', diff: 'difference' };

// A number from text: commas and spaces are ignored, a trailing % is allowed, k, m and b mean thousand, million and billion.
function parseNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[,\s_]/g, '').replace(/%$/, '');
  if (!t) return NaN;
  const unit = /^([+-]?\d+(?:\.\d+)?)([kmb])$/.exec(t);
  if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : NaN;
}
const MAX = 1e15;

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

export function run(data, input) {
  const notes = new Set();
  const rawA = String(input?.a ?? '').trim(), rawB = String(input?.b ?? '').trim();
  if (!rawA && !rawB) return fail(input, 'Give two numbers, A and B. For "What is 20% of 150?", A is 20 and B is 150.');
  if (!rawA || !rawB) return fail(input, `Give both numbers: ${!rawA ? 'A is missing' : 'B is missing'}.`);
  const a = parseNumber(rawA), b = parseNumber(rawB);
  if (Number.isNaN(a)) return fail(input, `A ("${rawA.slice(0, 40)}") is not a number. Use digits, for example 20, 1,200, 15% or 2.5k.`);
  if (Number.isNaN(b)) return fail(input, `B ("${rawB.slice(0, 40)}") is not a number. Use digits, for example 150, 1,200, 15% or 2.5k.`);
  if (Math.abs(a) > MAX || Math.abs(b) > MAX) return fail(input, 'Those numbers are too large. Keep them under a quadrillion (1e15).');

  let decimals = 2;
  const rawDecimals = String(input?.decimals ?? '').trim();
  if (rawDecimals) {
    const d = Number(rawDecimals);
    if (Number.isInteger(d) && d >= 0 && d <= 8) decimals = d; else notes.add('Decimals must be a whole number from 0 to 8; using 2.');
  }
  const wanted = String(input?.mode ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const mode = !wanted ? 'of' : (ALIASES[wanted] ?? null);
  if (wanted && !mode) notes.add(`Unknown question "${String(input.mode).slice(0, 30)}"; showing "${MODES[0].title}" first.`);
  const first = mode ?? 'of';

  const fmt = n => { const r = Number(n.toFixed(decimals)); return (Object.is(r, -0) ? 0 : r).toLocaleString('en-US', { maximumFractionDigits: decimals }); };
  const A = fmt(a), B = fmt(b);
  const pct = n => `${fmt(n)}%`;
  const none = why => ({ value: 'not defined', formula: why });
  const calc = {
    of: () => ({ value: fmt(a / 100 * b), formula: `${A} ÷ 100 × ${B}` }),
    whatpercent: () => (b === 0 ? none('B is 0, and nothing can be a share of 0') : { value: pct(a / b * 100), formula: `${A} ÷ ${B} × 100` }),
    ofwhat: () => (b === 0 ? none('B is 0%, and no number has 0% equal to something else') : { value: fmt(a * 100 / b), formula: `${A} ÷ (${B} ÷ 100)` }),
    change: () => (a === 0 ? none('A is 0, so there is no starting value to compare with') : { value: `${(b - a) / Math.abs(a) >= 0 ? '+' : '−'}${pct(Math.abs((b - a) / Math.abs(a) * 100))}`, formula: `(${B} − ${A}) ÷ |${A}| × 100` }),
    increase: () => ({ value: fmt(a * (1 + b / 100)), formula: `${A} × (1 + ${B} ÷ 100)` }),
    decrease: () => ({ value: fmt(a * (1 - b / 100)), formula: `${A} × (1 − ${B} ÷ 100)` }),
    difference: () => (a + b === 0 ? none('A and B add up to 0, so there is no average to compare with') : { value: pct(Math.abs(a - b) / (Math.abs(a + b) / 2) * 100), formula: `|${A} − ${B}| ÷ ((${A} + ${B}) ÷ 2) × 100` })
  };
  const question = m => m.title.replace(/\bA\b/g, A).replace(/\bB\b/g, B);
  const rows = MODES.map(m => ({ key: m.key, question: question(m), ...calc[m.key](), main: m.key === first }));
  const main = rows.find(r => r.main);
  return {
    ok: true, input,
    summary: `${main.question}: ${main.value}`,
    matches: rows.map(r => ({ id: r.key, label: r.question, detail: `${r.value} (${r.formula})` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'percent', a: A, b: B, main: { key: main.key, question: main.question, value: main.value, formula: main.formula }, rows }
  };
}
