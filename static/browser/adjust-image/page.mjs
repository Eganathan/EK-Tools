import { mountImageTool } from '../_shared/image-tool.mjs';
import { adjustPixels } from './logic.mjs';
export function mount(root) {
  mountImageTool(root, {
    suffix: 'adjusted', verb: 'Adjusting',
    optionsHtml: `<label>Brightness <input type="range" name="brightness" min="-100" max="100" value="0"></label>
      <label>Contrast <input type="range" name="contrast" min="-100" max="100" value="0"></label>
      <label>Colour <input type="range" name="saturation" min="-100" max="100" value="0"></label>
      <label>Look <select name="look"><option value="">Natural colour</option><option value="grey">Black and white</option><option value="sepia">Sepia</option><option value="invert">Inverted</option></select></label>`,
    read: q => ({ brightness: Number(q('brightness').value), contrast: Number(q('contrast').value), saturation: Number(q('saturation').value), grey: q('look').value === 'grey', sepia: q('look').value === 'sepia', invert: q('look').value === 'invert' }),
    apply(canvas, o) {
      const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height;
      const x = out.getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0);
      const img = x.getImageData(0, 0, out.width, out.height); adjustPixels(img.data, o); x.putImageData(img, 0, 0); return out;
    },
    note: 'Pictures stay on this device. The change is worked out pixel by pixel in the page, so it looks the same in every browser. Transparent areas stay transparent.',
  });
}
