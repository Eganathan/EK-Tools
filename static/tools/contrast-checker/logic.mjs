// Contrast checker. Input: a text (foreground) colour and a background colour as hex, #rgb or #rrggbb.
// Output: the WCAG contrast ratio, AA and AAA pass or fail for normal and large text, and which way to move
// the text colour to fix a failure, with the nearest shade that passes AA for normal text.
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
// A hex colour: #rgb, #rrggbb, or the same without the #. Returns [r, g, b] 0-255, or null.
function parseHex(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/.test(t)) return [...t].map(c => parseInt(c + c, 16));
  if (/^[0-9a-f]{6}$/.test(t)) return [0, 2, 4].map(i => parseInt(t.slice(i, i + 2), 16));
  return null;
}
const hexOf = rgb => '#' + rgb.map(c => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('');
// WCAG relative luminance: linearise each channel, then weight green most, blue least.
function luminance([r, g, b]) {
  const lin = c => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
const ratioOf = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const fmt = n => (Math.round(n * 100) / 100).toFixed(2);
export function run(data, input) {
  const notes = new Set();
  const rawFg = String(input?.foreground ?? '').trim(), rawBg = String(input?.background ?? '').trim();
  if (!rawFg && !rawBg) return fail(input, 'Give two colours as hex: foreground (the text) and background, for example foreground=#1a1a1a background=#ffffff.');
  if (!rawFg || !rawBg) return fail(input, `Give both colours: ${!rawFg ? 'foreground' : 'background'} is missing.`);
  const fg = parseHex(rawFg), bg = parseHex(rawBg);
  if (!fg) return fail(input, `The foreground ("${rawFg.slice(0, 40)}") is not a hex colour. Use #rgb or #rrggbb, for example #1a1a1a.`);
  if (!bg) return fail(input, `The background ("${rawBg.slice(0, 40)}") is not a hex colour. Use #rgb or #rrggbb, for example #ffffff.`);
  const ratio = ratioOf(fg, bg);
  const check = (id, label, need) => ({ id, label, value: ratio >= need ? 'Pass' : 'Fail', raw: ratio, formula: `${fmt(ratio)}:1 against the ${need}:1 needed` });
  // Fix direction: move the text away from the background in lightness, and find the nearest shade that passes AA.
  let fix;
  if (ratio >= 7) fix = { value: 'No change needed', formula: 'it already passes AAA for normal text' };
  else {
    const darken = luminance(fg) <= luminance(bg);
    let nearest = null;
    for (let step = 1; step <= 100 && !nearest; step++) {
      const t = step / 100, moved = fg.map(c => darken ? c * (1 - t) : c + (255 - c) * t);
      if (ratioOf(moved, bg) >= 4.5) nearest = hexOf(moved);
    }
    fix = {
      value: `${darken ? 'Darken' : 'Lighten'} the text (or ${darken ? 'lighten' : 'darken'} the background)`,
      formula: nearest ? `the nearest text shade passing AA for normal text is ${nearest}` : 'no shade of this text colour reaches AA on this background; change the background too',
      nearest
    };
  }
  const rows = [
    { id: 'contrast-ratio', label: `Contrast ratio, ${hexOf(fg)} on ${hexOf(bg)}`, value: `${fmt(ratio)}:1`, raw: ratio, formula: '(lighter luminance + 0.05) ÷ (darker luminance + 0.05)' },
    check('aa-normal', 'AA, normal text', 4.5),
    check('aa-large', 'AA, large text (18pt, or 14pt bold)', 3),
    check('aaa-normal', 'AAA, normal text', 7),
    check('aaa-large', 'AAA, large text (18pt, or 14pt bold)', 4.5),
    { id: 'fix-direction', label: 'Which way to fix it', ...fix, raw: ratio }
  ];
  if (ratio < 4.5) notes.add('Below 4.5:1, normal text fails WCAG AA: many readers will struggle, especially in sunlight or on a cheap screen.');
  return {
    ok: true, input,
    summary: `${hexOf(fg)} on ${hexOf(bg)} has a contrast ratio of ${fmt(ratio)}:1: AA normal text ${ratio >= 4.5 ? 'passes' : 'fails'}, AAA normal text ${ratio >= 7 ? 'passes' : 'fails'}`,
    matches: rows.map(r => ({ id: r.id, label: r.label, detail: `${r.value} (${r.formula})` })),
    notes: [...notes], slots: slots(input),
    view: { type: 'contrast', foreground: hexOf(fg), background: hexOf(bg), ratio: fmt(ratio), nearest: fix.nearest ?? null, rows }
  };
}
