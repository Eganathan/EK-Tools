// Palette from one colour. Input: a colour (hex, rgb() or hsl()). Output: a Material-style set of tonal ramps (primary, secondary,
// tertiary, neutral), the colour harmonies, and the light and dark role colours with their contrast ratios.
// The tones follow Material 3's idea: a "tone" is lightness (CIE L*, 0 black to 100 white) at a fixed hue and chroma. Material's own
// generator measures hue and chroma with CAM16 (called HCT); this uses OKLCH for hue and chroma, which is close but not identical, so
// a hex value can differ a little from Material Theme Builder. Contrast is WCAG 2 (white or black text on the colour).
const TONES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99, 100];
const NAMES = { red: '#F44336', pink: '#E91E63', purple: '#9C27B0', indigo: '#3F51B5', blue: '#2196F3', teal: '#009688', green: '#4CAF50', lime: '#CDDC39', yellow: '#FFEB3B', orange: '#FF9800', brown: '#795548', gray: '#9E9E9E', grey: '#9E9E9E', black: '#000000', white: '#FFFFFF' };

const toLinear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
const clamp01 = v => Math.min(1, Math.max(0, v));
const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const linAt = v => v.map(x => toLinear(x / 255));
const lumY = lin => 0.2126729 * lin[0] + 0.7151522 * lin[1] + 0.072175 * lin[2];
const lstar = lin => 116 * f(Math.min(1, Math.max(0, lumY(lin)))) - 16;
// OKLab (Björn Ottosson): hue and chroma that stay steady across lightness, so a blue stays blue and does not drift to purple.
function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const inGamut = lin => lin.every(v => v >= -0.0005 && v <= 1.0005);
const linearToRgb = lin => lin.map(v => Math.round(clamp01(fromLinear(clamp01(v))) * 255));
const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
// A colour's tone (CIE lightness, 0 to 100), OKLCH chroma and hue.
const lch = rgb => { const lin = linAt(rgb), [L, a, b] = linearToOklab(lin); return { L: lstar(lin), C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 }; };
// The colour with a given tone, hue and chroma. If that chroma does not exist at that tone, the most chroma that does.
function at(tone, C, h) {
  if (tone <= 0) return [0, 0, 0];
  if (tone >= 100) return [255, 255, 255];
  const rad = h * Math.PI / 180;
  const clipped = Lok => {
    const mk = c => oklabToLinear([Lok, c * Math.cos(rad), c * Math.sin(rad)]);
    if (inGamut(mk(C))) return mk(C);
    let lo = 0, hi = C;
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (inGamut(mk(mid))) lo = mid; else hi = mid; }
    return mk(lo);
  };
  let lo = 0, hi = 1;
  for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; if (lstar(clipped(mid).map(clamp01)) < tone) lo = mid; else hi = mid; }
  return linearToRgb(clipped((lo + hi) / 2));
}
const luminance = ([r, g, b]) => 0.2126 * toLinear(r / 255) + 0.7152 * toLinear(g / 255) + 0.0722 * toLinear(b / 255);
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const grade = r => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large text only' : 'fails');
const round1 = n => Math.round(n * 10) / 10;
const fromHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

function hslToRgb(h, s, l) {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), g = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [g(0), g(8), g(4)].map(v => Math.round(v * 255));
}
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1)), h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
}
// Read a colour: #RGB, #RRGGBB (an alpha part is ignored), rgb(r, g, b), hsl(h, s%, l%), "r g b", or a common colour name.
function parseColor(text, notes) {
  let t = String(text ?? '').trim().toLowerCase();
  if (!t) return null;
  if (NAMES[t]) t = NAMES[t].toLowerCase();
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length === 8) { notes.add('Ignored the transparency part of the colour.'); h = h.slice(0, 6); }
    return fromHex('#' + h);
  }
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(t) ?? /^(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/.exec(t);
  if (m) { const v = [m[1], m[2], m[3]].map(Number); return v.every(n => n <= 255) ? v : null; }
  m = /^hsla?\(\s*(-?\d+(?:\.\d+)?)(?:deg)?[\s,]+(\d+(?:\.\d+)?)%[\s,]+(\d+(?:\.\d+)?)%/.exec(t);
  if (m) return Number(m[2]) <= 100 && Number(m[3]) <= 100 ? hslToRgb(((Number(m[1]) % 360) + 360) % 360, Number(m[2]) / 100, Number(m[3]) / 100) : null;
  return null;
}

const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}

export function run(data, input) {
  const notes = new Set();
  const raw = String(input?.color ?? '').trim();
  if (!raw) return { ok: false, input, summary: 'Give one colour, for example #3F51B5, rgb(63, 81, 181) or blue.', matches: [], notes: [] };
  if (raw.length > 60) return { ok: false, input, summary: 'That does not look like a colour. Use #RRGGBB, rgb(…), hsl(…) or a name such as blue.', matches: [], notes: [] };
  const rgb = parseColor(raw, notes);
  if (!rgb) return { ok: false, input, summary: `"${raw}" is not a colour I can read. Use #RRGGBB, rgb(63, 81, 181), hsl(231, 48%, 48%) or a name such as blue.`, matches: [], notes: [] };

  const src = lch(rgb), sourceHex = hex(rgb);
  // Chroma for each family, relative to the source (a muted source gives muted partners; a grey source stays grey).
  const families = [
    { key: 'primary', name: 'Primary', h: src.h, C: Math.min(src.C, 0.2) },
    { key: 'secondary', name: 'Secondary', h: src.h, C: Math.min(src.C / 3, 0.06) },
    { key: 'tertiary', name: 'Tertiary', h: (src.h + 60) % 360, C: Math.min(Math.max(src.C / 2, 0.03), 0.09) },
    { key: 'neutral', name: 'Neutral', h: src.h, C: Math.min(src.C / 12, 0.02) },
    { key: 'neutralVariant', name: 'Neutral variant', h: src.h, C: Math.min(src.C / 6, 0.035) }
  ];
  const ramp = {};
  const ramps = families.map(fam => {
    const tones = TONES.map(tone => { const c = at(tone, fam.C, fam.h); return { tone, hex: hex(c), onWhite: round1(ratio(c, [255, 255, 255])), onBlack: round1(ratio(c, [0, 0, 0])) }; });
    ramp[fam.key] = Object.fromEntries(tones.map(t => [t.tone, t.hex]));
    return { name: fam.name, key: fam.key, hue: Math.round(fam.h), chroma: Math.round(fam.C * 100), tones };
  });

  const harmonies = [['Complementary', [180]], ['Analogous', [-30, 30]], ['Triadic', [120, 240]], ['Split complementary', [150, 210]]].map(([name, shifts]) => ({
    name, colors: [sourceHex, ...shifts.map(s => hex(at(src.L, src.C, (src.h + s + 360) % 360)))]
  }));

  const pairs = [['primary', 'Primary', 'primary', 40, 80, 100, 20], ['secondary', 'Secondary', 'secondary', 40, 80, 100, 20], ['tertiary', 'Tertiary', 'tertiary', 40, 80, 100, 20]];
  const roleSet = mode => {
    const light = mode === 'light', out = [];
    for (const [key, name, fam] of pairs) {
      const base = ramp[fam][light ? 40 : 80], onBase = ramp[fam][light ? 100 : 20], cont = ramp[fam][light ? 90 : 30], onCont = ramp[fam][light ? 10 : 90];
      out.push({ role: key, name, hex: base, on: onBase }, { role: `${key}Container`, name: `${name} container`, hex: cont, on: onCont });
    }
    out.push({ role: 'surface', name: 'Surface', hex: ramp.neutral[light ? 99 : 10], on: ramp.neutral[light ? 10 : 90] },
      { role: 'surfaceVariant', name: 'Surface variant', hex: ramp.neutralVariant[light ? 90 : 30], on: ramp.neutralVariant[light ? 30 : 80] });
    return out.map(r => ({ ...r, ratio: round1(ratio(fromHex(r.hex), fromHex(r.on))), grade: grade(ratio(fromHex(r.hex), fromHex(r.on))) }));
  };
  const roles = { light: roleSet('light'), dark: roleSet('dark') };
  const kebab = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  const css = (mode, selector) => [`${selector} {`, ...roles[mode].flatMap(r => [`  --${kebab(r.role)}: ${r.hex};`, `  --on-${kebab(r.role)}: ${r.on};`]), '}'].join('\n');
  const cssText = `${css('light', ':root')}\n${css('dark', '[data-theme="dark"]')}`;

  const hsl = rgbToHsl(rgb), tone = Math.round(src.L);
  const matches = ['light', 'dark'].flatMap(mode => roles[mode].map(r => ({
    id: `${mode}-${r.role}`, label: `${r.name} (${mode})`, detail: `${r.hex}, text ${r.on}, contrast ${r.ratio}:1 ${r.grade}`
  })));
  if (src.C < 0.02) notes.add('This colour is a grey, so the tonal palettes are greys too; pick a colour with some saturation for a richer palette.');
  return {
    ok: true, input,
    summary: `Palette from ${sourceHex}: hue ${Math.round(src.h)}°, tone ${tone}. Five tonal ramps, four harmonies, and light and dark role colours.`,
    matches, notes: [...notes], slots: slots(input),
    view: {
      type: 'palette', source: { hex: sourceHex, rgb, hsl, hue: Math.round(src.h), chroma: Math.round(src.C * 100), tone },
      ramps, harmonies, roles, css: cssText, tones: TONES
    }
  };
}
