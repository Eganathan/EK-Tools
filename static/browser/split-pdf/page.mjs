import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { splitPdf, everyN, pickPages, PdfProblem } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Splitting', button: 'Split', zipName: 'split',
    optionsHtml: `<label>Split <select name="how"><option value="each">Into single pages</option><option value="every">Every number of pages</option><option value="ranges">By page ranges</option></select></label>
      <label data-for="every" hidden>Pages in each part <input type="number" name="n" min="1" value="2"></label>
      <label data-for="ranges" hidden>Ranges, one file for each, like 1-3, 4, 5-8 <input type="text" name="ranges" value="1-2, 3-"></label>`,
    onFile: (q, good) => { const how = q('how').value; root.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== how; }); },
    read: q => ({ how: q('how').value, n: Math.max(1, Number(q('n').value) || 1), ranges: q('ranges').value }),
    async run(L, bytes, o, { pages }) {
      const groups = o.how === 'each' ? everyN(pages, 1) : o.how === 'every' ? everyN(pages, o.n) : o.ranges.split(/[,;]+/).map(t => t.trim()).filter(Boolean).map(t => pickPages(t, pages));
      if (!groups.length) throw new PdfProblem('Write at least one range, like 1-3.');
      return (await splitPdf(L, bytes, groups)).map((p, i) => ({ ...p, suffix: p.count === 1 ? `page-${p.from}` : `pages-${p.from}-${p.to}`, summary: `Part ${i + 1}: ${p.count === 1 ? `page ${p.from}` : `pages ${p.from}-${p.to}`}` }));
    },
    note: 'PDFs stay on this device. Each part is a new file; the original is not changed. A range written backwards (like 5-2) puts the pages in reverse order in that part.',
  });
  root.addEventListener('change', e => { if (e.target.name === 'how') root.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== e.target.value; }); });
}
