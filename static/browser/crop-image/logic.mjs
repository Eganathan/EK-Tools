// Which part of a picture to keep. Two ways: the largest box of a chosen shape (ratio) placed anywhere from the start to the end of the
// picture, or an exact box in pixels or percent. The box is always inside the picture and at least 1 pixel; `notes` says what was adjusted.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const RATIOS = { '1:1': 1, '4:3': 4 / 3, '3:2': 3 / 2, '16:9': 16 / 9, '3:4': 3 / 4, '2:3': 2 / 3, '9:16': 9 / 16 };
export function cropBox(w, h, o = {}) {
  const notes = [];
  if (o.mode === 'box') {
    const unit = o.unit === '%' ? v => v / 100 : null;
    let x = Number(o.x) || 0, y = Number(o.y) || 0, bw = Number(o.w) || 0, bh = Number(o.h) || 0;
    if (unit) { x = unit(x) * w; y = unit(y) * h; bw = unit(bw) * w; bh = unit(bh) * h; }
    if (bw <= 0) bw = w - x; if (bh <= 0) bh = h - y;
    const sx = clamp(Math.round(x), 0, w - 1), sy = clamp(Math.round(y), 0, h - 1);
    const sw = clamp(Math.round(bw), 1, w - sx), sh = clamp(Math.round(bh), 1, h - sy);
    if (sx !== Math.round(x) || sy !== Math.round(y) || sw !== Math.round(bw) || sh !== Math.round(bh)) notes.push('The box went past the picture, so it was cut to fit.');
    return { sx, sy, sw, sh, notes };
  }
  const r = RATIOS[o.ratio] ?? Number(o.ratio) ?? 1;
  const ratio = r > 0 ? r : 1;
  let sw, sh;
  if (w / h > ratio) { sh = h; sw = Math.round(h * ratio); } else { sw = w; sh = Math.round(w / ratio); }
  sw = clamp(sw, 1, w); sh = clamp(sh, 1, h);
  const fx = clamp(Number(o.px ?? 0.5), 0, 1), fy = clamp(Number(o.py ?? 0.5), 0, 1);
  return { sx: Math.round((w - sw) * fx), sy: Math.round((h - sh) * fy), sw, sh, notes };
}
