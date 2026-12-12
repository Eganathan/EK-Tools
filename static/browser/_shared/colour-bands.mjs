// The colours of the bands on resistors and capacitors, and small drawings of them. The drawings are made only from the fixed tables here, never from what a visitor types, so they are safe to put in the page.
export const COLORS = {
  black: '#141414', brown: '#7b4a1e', red: '#d7302a', orange: '#f28a1d', yellow: '#f4d60b', green: '#2f9e4f', blue: '#2e5fd0', violet: '#8c3fc8', grey: '#8d8d8d', white: '#f4f4f4', gold: '#c9a227', silver: '#c4c4c4',
};
export const DIGITS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];   // the colour of 0 to 9
export const NAMES = Object.keys(COLORS);
export const cap = c => c[0].toUpperCase() + c.slice(1);
export const isColor = c => Object.hasOwn(COLORS, c);
export const colorList = bands => bands.map(cap).join(', ');

const esc = n => String(n).replace(/[^\w#.\- ]/g, '');
// An axial part (a resistor or a capacitor) lying down, with its bands. `gap` is the band after which a wider space is left (the tolerance band).
export function axialSvg(bands, { body = '#d8b98a', ends = '#c9a574', gapAfter = -1, round = true } = {}) {
  const n = bands.length, left = 52, right = 168, step = (right - left - 14) / Math.max(n, 1);
  let x = left + 10; const rects = bands.map((b, i) => { if (i === gapAfter + 1 && gapAfter >= 0) x += 8; const r = `<rect x="${(x).toFixed(1)}" y="14" width="9" height="42" fill="${COLORS[b] ?? '#888'}" stroke="rgba(0,0,0,.35)" stroke-width=".6"/>`; x += step; return r; }).join('');
  return `<svg viewBox="0 0 220 70" width="260" role="presentation" focusable="false"><line x1="4" y1="35" x2="${left}" y2="35" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round"/><line x1="${right}" y1="35" x2="216" y2="35" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round"/>`
    + `<rect x="${left - 6}" y="12" width="${right - left + 12}" height="46" rx="${round ? 14 : 4}" fill="${ends}"/><rect x="${left}" y="14" width="${right - left}" height="42" rx="${round ? 10 : 3}" fill="${body}"/>${rects}</svg>`;
}
// A chip resistor seen from above, with its printed code.
export function smdSvg(code) {
  const t = esc(code).slice(0, 5);
  return `<svg viewBox="0 0 160 80" width="200" role="presentation" focusable="false"><rect x="14" y="14" width="132" height="52" rx="3" fill="#cfd3d8"/><rect x="34" y="14" width="92" height="52" fill="#1b1b1b"/><rect x="14" y="14" width="20" height="52" rx="3" fill="#b8bcc2"/><rect x="126" y="14" width="20" height="52" rx="3" fill="#b8bcc2"/><text x="80" y="49" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="24" font-weight="700" fill="#f2f2f2">${t}</text></svg>`;
}
