import { mountImageTool } from '../_shared/image-tool.mjs';
import { orient } from './logic.mjs';
export function mount(root) {
  mountImageTool(root, {
    suffix: 'rotated', verb: 'Turning',
    optionsHtml: `<label>Rotate <select name="rotate"><option value="0">Do not rotate</option><option value="90" selected>90° clockwise</option><option value="180">180°</option><option value="270">90° counter-clockwise</option></select></label>
      <label class="ft-check"><input type="checkbox" name="flipH"> Flip left to right</label>
      <label class="ft-check"><input type="checkbox" name="flipV"> Flip top to bottom</label>`,
    read: q => ({ rotate: Number(q('rotate').value), flipH: q('flipH').checked, flipV: q('flipV').checked }),
    apply(canvas, o) {
      const g = orient(canvas.width, canvas.height, o), out = document.createElement('canvas'); out.width = g.w; out.height = g.h;
      const x = out.getContext('2d'); x.setTransform(...g.matrix); x.drawImage(canvas, 0, 0); return out;
    },
    note: 'Pictures stay on this device. The picture is turned and saved again in the same type; a phone photo that is only marked as turned is turned for real first. A GIF is saved as PNG (an animation keeps only its first frame).',
  });
}
