import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { numberPages, pickPages } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Numbering', button: 'Add page numbers', zipName: 'numbered',
    optionsHtml: `<label>Looks like <select name="format"><option value="{n}">3</option><option value="Page {n}">Page 3</option><option value="{n} / {total}">3 / 10</option><option value="Page {n} of {total}">Page 3 of 10</option><option value="- {n} -">- 3 -</option></select></label>
      <label>Where <select name="position"><option value="bottom-center">Bottom middle</option><option value="bottom-right">Bottom right</option><option value="bottom-left">Bottom left</option><option value="top-center">Top middle</option><option value="top-right">Top right</option><option value="top-left">Top left</option></select></label>
      <label>First number <input type="number" name="start" value="1" min="0"></label>
      <label>Size <input type="number" name="size" value="10" min="6" max="48"></label>
      <label>Pages <input type="text" name="pages" value="all" placeholder="all, or like 2-"></label>`,
    read: q => ({ format: q('format').value, position: q('position').value, start: Math.round(Number(q('start').value) || 0), size: Math.min(48, Math.max(6, Number(q('size').value) || 10)), pages: q('pages').value }),
    async run(L, bytes, o, { pages }) { const r = await numberPages(L, bytes, { ...o, pages: pickPages(o.pages, pages) }); return [{ ...r, suffix: 'numbered' }]; },
    note: 'PDFs stay on this device. The numbers are drawn on the pages in a standard font, on top of what is there. With "First number" you can start at 0, or at the number after a cover you added separately.',
  });
}
