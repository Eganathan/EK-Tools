import { mountPdfTool } from '../_shared/pdf-tool.mjs';
export function mount(root) {
  mountPdfTool(root, {
    verb: 'Locking', button: 'Lock the PDF', zipName: 'locked',
    optionsHtml: `<label>Password to open it <input type="password" name="pw" autocomplete="new-password" spellcheck="false"></label>
      <label>Write it again <input type="password" name="pw2" autocomplete="new-password" spellcheck="false"></label>
      <label>A different owner password (optional) <input type="password" name="owner" autocomplete="new-password" spellcheck="false" placeholder="leave empty to use the same"></label>`,
    read(q) { const pw = q('pw').value; if (!pw) throw new Error('Write the password to lock the PDF with.'); if (pw !== q('pw2').value) throw new Error('The two passwords are not the same. Write them again.'); return { password: pw, ownerPassword: q('owner').value }; },
    async run(L, bytes, o) { const { lockPdf } = await import('../_shared/pdf-crypto.mjs'); const r = await lockPdf(L, bytes, o); return [{ ...r, suffix: 'locked', summary: `${r.pages} page${r.pages === 1 ? '' : 's'}, locked (AES 256-bit)` }]; },
    note: 'PDFs stay on this device, and so does the password: it is never sent anywhere, saved or put in the address. If you forget it, nobody can open the file, not even us, so keep it somewhere safe. The lock is AES 256-bit, the modern standard; a weak password is still a weak lock.',
  });
}
