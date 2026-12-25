// Break-even calculator. Input: fixed costs for a period, the price of one unit, and what one more unit costs to
// make or deliver. Output: the contribution each unit makes, the units that must be sold to cover the fixed costs,
// and the revenue at that point, with the working shown.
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
// A number from text: commas, spaces and a currency sign are ignored; k, m and b mean thousand, million, billion.
function parseNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[,_\s]/g, '').replace(/^[₹$€£]/, '');
  const unit = /^([+-]?\d+(?:\.\d+)?)([kmb])$/.exec(t);
  if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : NaN;
}
const fmt = n => (Object.is(Math.round(n * 100) / 100, -0) ? 0 : Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const FIELDS = [
  { name: 'fixed_cost', label: 'fixed costs', example: '10000' },
  { name: 'price', label: 'price per unit', example: '500' },
  { name: 'variable_cost', label: 'variable cost per unit', example: '300' }
];
export function run(data, input) {
  const notes = new Set(), v = {};
  for (const f of FIELDS) {
    const raw = String(input?.[f.name] ?? '').trim();
    if (!raw) return fail(input, `Give the ${f.label} (${f.name}), for example ${f.example}.`, notes);
    const n = parseNumber(raw);
    if (Number.isNaN(n) || Math.abs(n) > 1e15) return fail(input, `The ${f.label} ("${raw.slice(0, 40)}") is not a number. Use digits, for example ${f.example} or 10k.`, notes);
    v[f.name] = n;
  }
  if (v.fixed_cost < 0) return fail(input, 'Fixed costs cannot be below 0. If they are 0, the first sale is already profit.');
  if (v.price <= 0) return fail(input, 'The price per unit must be above 0.');
  if (v.variable_cost < 0) return fail(input, 'The variable cost per unit cannot be below 0.');
  const margin = v.price - v.variable_cost;
  if (margin <= 0) return fail(input, `There is no break-even point: each unit sells for ${fmt(v.price)} and costs ${fmt(v.variable_cost)} to make, so every sale ${margin === 0 ? 'adds nothing towards' : 'loses money before it can cover'} the fixed costs of ${fmt(v.fixed_cost)}. Raise the price above ${fmt(v.variable_cost)}, or lower the variable cost below ${fmt(v.price)}.`);
  const exact = v.fixed_cost / margin;
  const units = Math.ceil(exact);
  const revenue = units * v.price, totalCost = v.fixed_cost + units * v.variable_cost;
  const rows = [
    { id: 'contribution-margin', label: 'Contribution margin per unit', value: fmt(margin), raw: margin, formula: `${fmt(v.price)} price − ${fmt(v.variable_cost)} variable cost` },
    { id: 'contribution-margin-percent', label: 'Contribution margin as a share of price', value: `${fmt(margin / v.price * 100)}%`, raw: margin / v.price * 100, formula: `${fmt(margin)} ÷ ${fmt(v.price)} × 100` },
    { id: 'break-even-units', label: 'Units to break even', value: fmt(units), raw: units, formula: `${fmt(v.fixed_cost)} fixed costs ÷ ${fmt(margin)} margin${exact === units ? '' : ` = ${fmt(exact)}, rounded up to whole units`}` },
    { id: 'revenue-at-break-even', label: 'Revenue at break-even', value: fmt(revenue), raw: revenue, formula: `${fmt(units)} units × ${fmt(v.price)} price` },
    { id: 'total-cost-at-break-even', label: 'Total cost at break-even', value: fmt(totalCost), raw: totalCost, formula: `${fmt(v.fixed_cost)} fixed + ${fmt(units)} × ${fmt(v.variable_cost)} variable` },
    { id: 'profit-at-break-even', label: 'Profit at break-even', value: fmt(revenue - totalCost), raw: revenue - totalCost, formula: `${fmt(revenue)} revenue − ${fmt(totalCost)} total cost` }
  ];
  if (v.fixed_cost === 0) notes.add('With no fixed costs, break-even is the first unit: every sale contributes its whole margin.');
  return {
    ok: true, input,
    summary: `Sell ${fmt(units)} units to break even: ${fmt(revenue)} of revenue covers ${fmt(v.fixed_cost)} of fixed costs at ${fmt(margin)} margin a unit`,
    matches: rows.map(r => ({ id: r.id, label: r.label, detail: `${r.value} (${r.formula})` })),
    notes: [...notes], slots: slots(input), view: { type: 'breakeven', fixed: v.fixed_cost, price: v.price, variable: v.variable_cost, units, revenue, rows }
  };
}
