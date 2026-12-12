// Where text goes on a picture. The text box is textW x textH; positions are the top-left corners to draw at. A margin keeps it off the edge.
export const POSITIONS = ['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'];
export const fontSize = (w, h, percent) => Math.max(8, Math.round(Math.min(w, h * 1.5) * (Math.max(1, Math.min(40, Number(percent) || 5)) / 100)));
export function place(w, h, textW, textH, position = 'bottom-right', margin = Math.round(Math.min(w, h) * 0.03)) {
  const col = position.endsWith('left') ? 0 : position.endsWith('right') ? 2 : 1, row = position.startsWith('top') ? 0 : position.startsWith('bottom') ? 2 : 1;
  const x = col === 0 ? margin : col === 2 ? w - textW - margin : (w - textW) / 2, y = row === 0 ? margin : row === 2 ? h - textH - margin : (h - textH) / 2;
  return { x: Math.round(Math.max(0, x)), y: Math.round(Math.max(0, y)) };
}
// Repeated text across the whole picture, turned by an angle: positions in the turned space, covering a square that holds the picture.
export function tile(w, h, textW, textH, gapX = textW * 0.6, gapY = textH * 2) {
  const d = Math.ceil(Math.hypot(w, h)), out = [];
  for (let y = -d; y <= d; y += textH + gapY) for (let x = -d; x <= d; x += textW + gapX) out.push({ x: Math.round(x + ((Math.round(y / (textH + gapY)) % 2) ? (textW + gapX) / 2 : 0)), y: Math.round(y) });
  return out;
}
