import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { setMetadata, readMetadata } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Saving', button: 'Save the details', zipName: 'details',
    optionsHtml: `<label>Title <input type="text" name="title" placeholder="leave empty to keep"></label><label>Author <input type="text" name="author" placeholder="leave empty to keep"></label>
      <label>Subject <input type="text" name="subject" placeholder="leave empty to keep"></label><label>Keywords, separated by commas <input type="text" name="keywords" placeholder="leave empty to keep"></label>
      <label class="ft-check"><input type="checkbox" name="clear"> Remove all the details first (title, author, subject, keywords, program, dates)</label>`,
    read: q => ({ title: q('title').value, author: q('author').value, subject: q('subject').value, keywords: q('keywords').value, clear: q('clear').checked }),
    async run(L, bytes, o) {
      const before = await readMetadata(L, bytes), r = await setMetadata(L, bytes, o, { clear: o.clear });
      const found = ['title', 'author', 'subject', 'keywords', 'creator', 'producer'].filter(k => before[k]).map(k => `${k}: ${before[k]}`);
      return [{ ...r, suffix: 'details', notes: [found.length ? `Before: ${found.join('; ')}.` : 'Before: the file had no details stored.'] }];
    },
    note: 'PDFs stay on this device. These are the details stored inside the file, shown in a reader\'s document properties. They are not printed on the pages. A program that edits a PDF may add its own name as the producer.',
  });
}
