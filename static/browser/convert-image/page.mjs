import { mountImageTool } from '../_shared/image-tool.mjs';
export function mount(root) {
  mountImageTool(root, {
    suffix: 'converted', verb: 'Converting',
    optionsHtml: `<label>Convert to <select name="to"><option value="image/jpeg">JPEG (photos, small)</option><option value="image/png">PNG (sharp edges, transparency)</option><option value="image/webp">WebP (small, modern)</option></select></label>
      <label>Quality <input type="range" name="quality" min="30" max="100" value="90"> <output name="qout">90</output></label>`,
    read(q) { q('qout').textContent = q('quality').value; return { to: q('to').value, quality: Number(q('quality').value) / 100 }; },
    apply: canvas => canvas, type: (_, o) => o.to, quality: o => o.quality,
    note: 'Pictures stay on this device. Quality applies to JPEG and WebP; PNG is always lossless. Transparent areas turn white when the picture is saved as JPEG. The hidden details (location, camera, time) are not carried over.',
  });
}
