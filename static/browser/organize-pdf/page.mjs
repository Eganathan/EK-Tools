import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { selectPages, removePages, pickPages } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Changing', button: 'Make the PDF', zipName: 'pages',
    optionsHtml: `<label>What to do <select name="what"><option value="keep">Keep only these pages (extract)</option><option value="remove">Remove these pages</option><option value="order">Put the pages in this order</option></select></label>
      <label>Pages <input type="text" name="pages" value="1-2" placeholder="like 1-3, 5, 8- , odd, last"></label>`,
    read: q => ({ what: q('what').value, pages: q('pages').value }),
    async run(L, bytes, o, { pages }) {
      const idx = pickPages(o.pages, pages);
      const r = o.what === 'remove' ? await removePages(L, bytes, idx) : await selectPages(L, bytes, idx);
      return [{ ...r, suffix: o.what === 'remove' ? 'removed' : o.what === 'order' ? 'reordered' : 'extracted', summary: `${r.pages} page${r.pages === 1 ? '' : 's'} kept` }];
    },
    note: 'PDFs stay on this device. Write pages in the order you want them: "3, 1, 2" puts page 3 first, "5-1" reverses those pages, and a page written twice appears twice.',
  });
}
