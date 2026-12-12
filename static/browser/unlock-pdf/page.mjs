import { mountPdfTool } from '../_shared/pdf-tool.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Unlocking', button: 'Unlock the PDF', zipName: 'unlocked',
    async open(L, bytes) {
      const { lockInfo } = await import('../_shared/pdf-crypto.mjs'), { PdfProblem } = await import('../_shared/pdf-ops.mjs'), i = await lockInfo(L, bytes);
      if (!i) throw new PdfProblem('This PDF is not locked, so there is nothing to unlock.');
      if (!i.supported) throw new PdfProblem('This PDF uses an older kind of lock, which this tool does not support. Only the modern locks (AES 128-bit and AES 256-bit) are supported.');
      return null;   // the pages are counted once it is open
    },
    optionsHtml: `<label>Its password <input type="password" name="pw" autocomplete="current-password" spellcheck="false" placeholder="leave empty if it opens without one"></label>`,
    read: q => ({ password: q('pw').value }),
    async run(L, bytes, o) { const { unlockPdf } = await import('../_shared/pdf-crypto.mjs'); const r = await unlockPdf(L, bytes, o.password); return [{ ...r, suffix: 'unlocked', summary: `${r.pages} page${r.pages === 1 ? '' : 's'}, no lock` }]; },
    note: 'PDFs stay on this device, and so does the password. This tool needs the password: it opens a file you can already open and saves a copy without the lock. It does not guess or crack passwords. A PDF that opens without a password but cannot be printed or copied (a restriction) can be unlocked with the password box left empty.',
  });
}
