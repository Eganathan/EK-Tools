// Rotate (clockwise, in quarter turns) and flip a picture. The flip is applied first, then the rotation. Returns the new size and the
// canvas matrix [a, b, c, d, e, f] that maps a point of the original to the new picture: x' = a x + c y + e, y' = b x + d y + f.
const compose = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export function orient(w, h, { rotate = 0, flipH = false, flipV = false } = {}) {
  const turns = (((Math.round(rotate / 90) % 4) + 4) % 4);
  const flip = [flipH ? -1 : 1, 0, 0, flipV ? -1 : 1, flipH ? w : 0, flipV ? h : 0];
  const turn = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, h, 0], [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, w]][turns];
  return { w: turns % 2 ? h : w, h: turns % 2 ? w : h, matrix: compose(turn, flip), turns };
}
export const mapPoint = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
