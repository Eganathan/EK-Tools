// The maths of the image tools: plain functions, checked on known points and pixels (Browser Tool Spec B-21, B-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { orient, mapPoint } from '../static/browser/rotate-flip/logic.mjs';
import { cropBox } from '../static/browser/crop-image/logic.mjs';
import { adjustPixels } from '../static/browser/adjust-image/logic.mjs';
import { fontSize, place, tile } from '../static/browser/add-text-to-image/logic.mjs';

test('rotate: each corner of a 100 x 60 picture goes where a clockwise turn puts it', () => {
  const corners = { tl: [0, 0], tr: [100, 0], br: [100, 60], bl: [0, 60] };
  const at = (turns, k) => mapPoint(orient(100, 60, { rotate: turns * 90 }).matrix, ...corners[k]);
  assert.deepEqual(orient(100, 60, { rotate: 90 }).w, 60); assert.deepEqual(orient(100, 60, { rotate: 90 }).h, 100);
  assert.deepEqual(at(1, 'tl'), [60, 0]);      // top-left -> top-right of the new 60 x 100 picture
  assert.deepEqual(at(1, 'tr'), [60, 100]);    // top-right -> bottom-right
  assert.deepEqual(at(2, 'tl'), [100, 60]);    // upside down
  assert.deepEqual(at(3, 'tl'), [0, 100]);     // top-left -> bottom-left
  assert.deepEqual(at(0, 'br'), [100, 60]);
  assert.equal(orient(100, 60, { rotate: 360 }).turns, 0);
  assert.equal(orient(100, 60, { rotate: -90 }).turns, 3, 'a turn the other way is three clockwise turns');
});
test('flip: a horizontal flip mirrors left to right, a vertical flip top to bottom, and the flip comes before the turn', () => {
  assert.deepEqual(mapPoint(orient(100, 60, { flipH: true }).matrix, 0, 0), [100, 0]);
  assert.deepEqual(mapPoint(orient(100, 60, { flipV: true }).matrix, 0, 0), [0, 60]);
  const both = orient(100, 60, { flipH: true, rotate: 90 });
  assert.deepEqual(mapPoint(both.matrix, 0, 0), [60, 100], 'top-left flips to top-right, then turns to bottom-right');
});
test('crop by shape: the largest box of that shape, placed by the position sliders, always inside the picture', () => {
  assert.deepEqual(cropBox(640, 420, { ratio: '1:1' }), { sx: 110, sy: 0, sw: 420, sh: 420, notes: [] });
  assert.deepEqual(cropBox(640, 420, { ratio: '1:1', px: 0 }).sx, 0);
  assert.deepEqual(cropBox(640, 420, { ratio: '1:1', px: 1 }).sx, 220);
  assert.deepEqual(cropBox(420, 640, { ratio: '16:9' }), { sx: 0, sy: 202, sw: 420, sh: 236, notes: [] });
  const b = cropBox(333, 200, { ratio: '3:4', px: 5, py: -3 });   // positions outside 0..1 are held to the edges
  assert.ok(b.sx >= 0 && b.sy >= 0 && b.sx + b.sw <= 333 && b.sy + b.sh <= 200);
});
test('crop by a box: pixels or percent, cut to fit with a note when it goes past the picture', () => {
  assert.deepEqual(cropBox(640, 420, { mode: 'box', x: 10, y: 20, w: 100, h: 50 }), { sx: 10, sy: 20, sw: 100, sh: 50, notes: [] });
  assert.deepEqual(cropBox(640, 420, { mode: 'box', unit: '%', x: 50, y: 50, w: 50, h: 50 }), { sx: 320, sy: 210, sw: 320, sh: 210, notes: [] });
  const over = cropBox(640, 420, { mode: 'box', x: 600, y: 400, w: 500, h: 500 });
  assert.deepEqual([over.sx, over.sy, over.sw, over.sh], [600, 400, 40, 20]);
  assert.equal(over.notes.length, 1);
  assert.deepEqual(cropBox(640, 420, { mode: 'box', x: 5000, y: 5000, w: 10, h: 10 }).sw, 1, 'never smaller than one pixel');
});
test('colour: brightness, contrast, saturation, black and white, sepia and invert on known pixels', () => {
  const px = (o, ...rgba) => Array.from(adjustPixels(new Uint8ClampedArray(rgba), o));
  assert.deepEqual(px({}, 10, 20, 30, 255), [10, 20, 30, 255], 'no change');
  assert.deepEqual(px({ brightness: 100 }, 10, 20, 30, 255), [255, 255, 255, 255]);
  assert.deepEqual(px({ brightness: -100 }, 10, 20, 30, 255), [0, 0, 0, 255]);
  assert.deepEqual(px({ invert: true }, 10, 20, 30, 128), [245, 235, 225, 128], 'alpha is never touched');
  const [r, g, b] = px({ grey: true }, 200, 100, 50, 255); assert.ok(r === g && g === b && r > 100 && r < 140);
  assert.deepEqual(px({ saturation: -100 }, 200, 100, 50, 255).slice(0, 3).every((v, _, a) => v === a[0]), true, 'no saturation is grey');
  const [sr, sg, sb] = px({ sepia: true }, 100, 100, 100, 255); assert.ok(sr > sg && sg > sb, 'sepia is warm');
  assert.ok(px({ contrast: 100 }, 200, 200, 200, 255)[0] > 200 && px({ contrast: 100 }, 50, 50, 50, 255)[0] < 50, 'contrast pushes light up and dark down');
});
test('text: sizes scale with the picture, and every position lands inside it', () => {
  assert.equal(fontSize(1000, 800, 5), 50); assert.ok(fontSize(10, 10, 5) >= 8, 'never unreadably small');
  for (const p of ['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']) {
    const { x, y } = place(640, 420, 100, 30, p); assert.ok(x >= 0 && y >= 0 && x + 100 <= 640 && y + 30 <= 420, p);
  }
  assert.deepEqual(place(640, 420, 100, 30, 'center'), { x: 270, y: 195 });
  assert.deepEqual(place(640, 420, 100, 30, 'top-left', 10), { x: 10, y: 10 });
  const t = tile(640, 420, 100, 20); assert.ok(t.length > 20 && t.every(p => Number.isInteger(p.x) && Number.isInteger(p.y)));
});
