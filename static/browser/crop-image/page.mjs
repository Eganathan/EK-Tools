import { mountImageTool } from '../_shared/image-tool.mjs';
import { cropBox } from './logic.mjs';
export function mount(root) {
  mountImageTool(root, {
    suffix: 'cropped', verb: 'Cropping',
    optionsHtml: `<label>How <select name="mode"><option value="ratio">To a shape</option><option value="box">An exact box</option></select></label>
      <label data-for="ratio">Shape <select name="ratio"><option>1:1</option><option>4:3</option><option>3:2</option><option>16:9</option><option>3:4</option><option>2:3</option><option>9:16</option></select></label>
      <label data-for="ratio">From left to right <input type="range" name="px" min="0" max="100" value="50"></label>
      <label data-for="ratio">From top to bottom <input type="range" name="py" min="0" max="100" value="50"></label>
      <label data-for="box" hidden>Left <input type="number" name="x" min="0" value="0"></label><label data-for="box" hidden>Top <input type="number" name="y" min="0" value="0"></label>
      <label data-for="box" hidden>Width <input type="number" name="w" min="0" value="200"></label><label data-for="box" hidden>Height <input type="number" name="h" min="0" value="200"></label>
      <label data-for="box" hidden>Unit <select name="unit"><option value="px">Pixels</option><option value="%">Percent</option></select></label>`,
    read(q, fs) { const mode = q('mode').value; fs.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== mode; }); return { mode, ratio: q('ratio').value, px: q('px').value / 100, py: q('py').value / 100, x: q('x').value, y: q('y').value, w: q('w').value, h: q('h').value, unit: q('unit').value }; },
    apply(canvas, o) {
      const b = cropBox(canvas.width, canvas.height, o), out = document.createElement('canvas'); out.width = b.sw; out.height = b.sh;
      out.getContext('2d').drawImage(canvas, b.sx, b.sy, b.sw, b.sh, 0, 0, b.sw, b.sh); return out;
    },
    note: 'Pictures stay on this device. In a batch, the same shape or box is applied to every picture, and a box that goes past a picture is cut to fit. A GIF is saved as PNG.',
  });
}
