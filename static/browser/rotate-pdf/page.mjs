import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { rotatePages, pickPages } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Turning', button: 'Rotate', zipName: 'rotated',
    optionsHtml: `<label>Turn <select name="angle"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° counter-clockwise</option></select></label>
      <label>Pages <input type="text" name="pages" value="all" placeholder="all, odd, even, or like 1-3, 5"></label>`,
    read: q => ({ angle: Number(q('angle').value), pages: q('pages').value }),
    async run(L, bytes, o, { pages }) { const r = await rotatePages(L, bytes, o.angle, pickPages(o.pages, pages)); return [{ ...r, suffix: 'rotated' }]; },
    note: 'PDFs stay on this device. Pages are turned by setting their turn, so nothing on them is redrawn or lost. A page that is already turned keeps going from where it is.',
  });
}
