import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { cropPages, pickPages } from '../_shared/pdf-ops.mjs';
const MM = 72 / 25.4;
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Cropping', button: 'Crop', zipName: 'cropped',
    optionsHtml: `<label>Cut off the top (mm) <input type="number" name="top" min="0" value="10"></label><label>Right <input type="number" name="right" min="0" value="10"></label>
      <label>Bottom <input type="number" name="bottom" min="0" value="10"></label><label>Left <input type="number" name="left" min="0" value="10"></label>
      <label>Pages <input type="text" name="pages" value="all" placeholder="all, or like 1-3"></label>`,
    read: q => ({ top: (Number(q('top').value) || 0) * MM, right: (Number(q('right').value) || 0) * MM, bottom: (Number(q('bottom').value) || 0) * MM, left: (Number(q('left').value) || 0) * MM, pages: q('pages').value }),
    async run(L, bytes, o, { pages }) { const r = await cropPages(L, bytes, { ...o, pages: pickPages(o.pages, pages) }); return [{ ...r, suffix: 'cropped' }]; },
    note: 'PDFs stay on this device. The margins are measured on the page as you see it. Cropping hides what is outside the new edge; it does not delete it, so a PDF editor can show it again. To remove something private, use a tool that redacts.',
  });
}
