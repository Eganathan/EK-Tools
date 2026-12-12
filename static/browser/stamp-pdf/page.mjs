import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { stampText, pickPages } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Stamping', button: 'Add the text', zipName: 'stamped',
    optionsHtml: `<label>Text <input type="text" name="text" value="DRAFT" maxlength="80"></label>
      <label>Size <input type="range" name="size" min="12" max="160" value="72"></label>
      <label>Strength <input type="range" name="opacity" min="5" max="100" value="25"></label>
      <label>Angle <select name="angle"><option value="45">Rising (45°)</option><option value="0">Flat</option><option value="-45">Falling</option><option value="90">Upright</option></select></label>
      <label>Colour <input type="color" name="color" value="#c0392b"></label>
      <label class="ft-check"><input type="checkbox" name="tile"> Repeat across the whole page</label>
      <label>Pages <input type="text" name="pages" value="all" placeholder="all, or like 1-3"></label>`,
    read: q => ({ text: q('text').value, size: Number(q('size').value), opacity: Number(q('opacity').value) / 100, angle: Number(q('angle').value), color: q('color').value, tile: q('tile').checked, pages: q('pages').value }),
    async run(L, bytes, o, { pages }) { const r = await stampText(L, bytes, { ...o, pages: pickPages(o.pages, pages) }); return [{ ...r, suffix: 'stamped' }]; },
    note: 'PDFs stay on this device. The text is drawn on top of the page, faint by default, in a standard font (letters, numbers and common symbols). It is a mark, not a lock: anyone can remove it with a PDF editor, so keep your original.',
  });
}
