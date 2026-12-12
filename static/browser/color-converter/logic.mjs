// A colour in hex, RGB or HSL, converted between them, with how well black and white text read on it (WCAG contrast).
// Understands #rgb, #rrggbb, #rrggbbaa, rgb(), hsl(), and the 17 basic colour names.
export const meta = { id: 'color-converter', access: 'open', sample: { input: '#3b82f6' }, inputs: [
  { name: 'input', label: 'Colour', type: 'text', placeholder: '#3b82f6, rgb(59 130 246), hsl(217 91% 60%) or a name like teal' }] };
const NAMES = { black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff', maroon: '#800000', red: '#ff0000', purple: '#800080', fuchsia: '#ff00ff', green: '#008000', lime: '#00ff00', olive: '#808000', yellow: '#ffff00', navy: '#000080', blue: '#0000ff', teal: '#008080', aqua: '#00ffff', orange: '#ffa500' };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function parseColor(text) {
  let t = String(text).trim().toLowerCase();
  if (NAMES[t]) t = NAMES[t];
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t);
  if (m) { let h = m[1]; if (h.length <= 4) h = [...h].map(c => c + c).join(''); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 }; }
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(t);
  if (m) { const ch = v => clamp(Math.round(v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v)), 0, 255); return { r: ch(m[1]), g: ch(m[2]), b: ch(m[3]), a: m[4] === undefined ? 1 : clamp(m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]), 0, 1) }; }
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(t);
  if (m) { const { r, g, b } = hslToRgb(parseFloat(m[1]), clamp(parseFloat(m[2]), 0, 100), clamp(parseFloat(m[3]), 0, 100)); return { r, g, b, a: m[4] === undefined ? 1 : clamp(m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]), 0, 1) }; }
  throw new Error('This is not a colour I can read. Try #3b82f6, rgb(59, 130, 246), hsl(217, 91%, 60%) or one of the 17 basic names (red, teal, navy …).');
}
export function hslToRgb(h, s, l) { h = (((h % 360) + 360) % 360) / 360; s /= 100; l /= 100; const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) }; }
export function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255; const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min; let h = 0, s = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return { h: Math.round(h * 10) / 10, s: Math.round(s * 1000) / 10, l: Math.round(l * 1000) / 10 };
}
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const h2 = n => n.toString(16).padStart(2, '0');
export function run({ input = '' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Write a colour to convert.', outputs: [] };
  let c; try { c = parseColor(input); } catch (e) { return { ok: false, summary: e.message }; }
  const hsl = rgbToHsl(c), a = c.a < 1 ? Math.round(c.a * 1000) / 1000 : null, onW = contrast(c, { r: 255, g: 255, b: 255 }), onB = contrast(c, { r: 0, g: 0, b: 0 });
  const verdict = x => (x >= 7 ? 'passes AAA' : x >= 4.5 ? 'passes AA' : x >= 3 ? 'large text only' : 'fails');
  return { ok: true, summary: `#${h2(c.r)}${h2(c.g)}${h2(c.b)}`, outputs: [
    { label: 'Hex', value: `#${h2(c.r)}${h2(c.g)}${h2(c.b)}${a === null ? '' : h2(Math.round(c.a * 255))}` },
    { label: 'RGB', value: a === null ? `rgb(${c.r}, ${c.g}, ${c.b})` : `rgba(${c.r}, ${c.g}, ${c.b}, ${a})` },
    { label: 'HSL', value: a === null ? `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` : `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${a})` },
    { label: 'White text', value: `${onW.toFixed(2)} : 1, ${verdict(onW)}` }, { label: 'Black text', value: `${onB.toFixed(2)} : 1, ${verdict(onB)}` }] };
}
