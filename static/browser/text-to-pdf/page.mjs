// Text or Markdown to a PDF, in standard fonts. Headings and bullets are recognised when Markdown is on.
import { esc, kb, dropzone, makeUrl } from '../_shared/ui.mjs';
import { textToPdf } from '../_shared/pdf.mjs';

export function mount(root) {
  root.innerHTML = `
    <label class="ft-field">Your text <textarea data-text rows="12" spellcheck="true" placeholder="Type or paste here, or choose a .txt or .md file below."></textarea></label>
    <fieldset class="ft-opts">
      <label>Page <select data-size><option value="a4">A4</option><option value="letter">US Letter</option><option value="a5">A5</option><option value="legal">US Legal</option></select></label>
      <label>Font <select data-font><option value="helvetica">Sans (Helvetica)</option><option value="courier">Monospace (Courier)</option></select></label>
      <label>Size <select data-fs><option>10</option><option selected>11</option><option>12</option><option>14</option></select></label>
      <label>Margin <select data-margin><option value="40">Small</option><option value="56" selected>Normal</option><option value="80">Large</option></select></label>
      <label class="ft-check"><input type="checkbox" data-md checked> Headings (#) and bullets (-)</label>
      <label class="ft-check"><input type="checkbox" data-num checked> Page numbers</label>
      <label>Title <input type="text" data-title placeholder="optional" maxlength="100"></label>
    </fieldset>
    <p><button type="button" class="ek-btn" data-make>Make PDF</button> <span class="ft-status" data-status role="status" aria-live="polite"></span></p>
    <div data-result></div>
    <p class="ft-note">Your text stays on this device. The PDF uses the standard fonts, which cover English and Western European languages. Other scripts and emoji cannot be drawn and show as “?”; the tool tells you how many.</p>`;
  const q = s => root.querySelector(s), box = q('[data-text]'), result = q('[data-result]'), status = q('[data-status]');
  const zone = dropzone(root, { title: 'Or choose a text file', hint: 'a .txt or .md file fills the box above.', accept: '.txt,.md,.markdown,text/plain,text/markdown', multiple: false, onFiles: async ([f]) => { box.value = await f.text(); if (/\.(md|markdown)$/i.test(f.name)) q('[data-md]').checked = true; const t = q('[data-title]'); if (!t.value) t.value = f.name.replace(/\.[^.]+$/, ''); } });
  root.insertBefore(zone, q('[data-make]').parentElement);
  q('[data-make]').addEventListener('click', () => {
    result.innerHTML = '';
    if (!box.value.trim()) { result.innerHTML = '<p class="ft-bad">Write or choose some text first.</p>'; return; }
    try {
      const r = textToPdf(box.value, { size: q('[data-size]').value, font: q('[data-font]').value, fontSize: Number(q('[data-fs]').value), margin: Number(q('[data-margin]').value), markdown: q('[data-md]').checked, numbers: q('[data-num]').checked, title: q('[data-title]').value.trim() });
      const url = makeUrl(new Blob([r.bytes], { type: 'application/pdf' }));
      result.innerHTML = `<p><strong>Done:</strong> ${r.pages} page${r.pages === 1 ? '' : 's'}, ${kb(r.bytes.length)}.${r.replaced ? ` <span class="ft-warn">${r.replaced} character${r.replaced === 1 ? '' : 's'} could not be drawn and show as “?”.</span>` : ''}</p><p><a class="ek-btn" href="${url}" download="document.pdf">Download document.pdf</a></p>`;
    } catch (err) { result.innerHTML = `<p class="ft-bad">${esc(err.message || 'Something went wrong.')}</p>`; }
  });
}
