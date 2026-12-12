// The shell every PDF tool uses (Browser Tool Spec B-8 to B-18): a drop zone that is also a file chooser, a sample PDF the page makes itself,
// one row for each file with its page count and size, progress, limits, what each result is, a zip of everything, and clean-up.
// A tool gives it only its options and what to do to one PDF. The library is loaded when the first PDF is chosen, not before (B-5).
import { esc, kb, dropzone, makeUrl, dropUrl, progress } from './ui.mjs';
import { zipStore } from './zip.mjs';
import { makeSamplePdf } from './sample.mjs';
import { loadPdfLib, openPdf, PdfProblem } from './pdf-ops.mjs';
export const MAX_BYTES = 100 * 1024 * 1024, MAX_PAGES = 2000;   // the written limits (B-17)
export const baseName = name => { const dot = name.lastIndexOf('.'); return (dot > 0 ? name.slice(0, dot) : name).replace(/[\\/:*?"<>|]+/g, '_'); };

// spec: { open(L, bytes) -> page count or null (for tools that take locked files), optionsHtml, read(q) -> options, run(L, bytes, options, { name, pages, doc }) -> [{ bytes, suffix, note }], verb, button, note, onFile(q, info) }
export function mountPdfTool(root, spec) {
  root.innerHTML = `
    <form data-form novalidate><fieldset class="ft-opts" data-opts>${spec.optionsHtml ?? ''}</fieldset></form>
    <div data-drop></div>
    <p><button type="button" class="ek-btn ek-btn-quiet" data-sample>Try with a sample PDF</button></p>
    <ul class="ft-list" data-list aria-live="polite"></ul>
    <p data-go hidden><button type="button" class="ek-btn" data-make>${spec.button ?? 'Make the PDF'}</button> <span class="ft-status" data-status role="status" aria-live="polite"></span></p>
    <ul class="ft-list" data-results aria-live="polite"></ul>
    <p data-all hidden><button type="button" class="ek-btn" data-zip>Download all (.zip)</button> <span class="ft-status" data-zipnote></span></p>
    <p class="ft-note">${spec.note ?? ''}</p>`;
  const q = s => root.querySelector(s), field = name => root.querySelector(`[name="${name}"]`);
  const list = q('[data-list]'), results = q('[data-results]'), bar = progress(q('[data-drop]').parentElement);
  const files = [];     // { file, bytes, pages, error }: the originals are never changed (B-14)
  let outputs = [], urls = [], token = 0;

  const rowFor = f => `<li class="ft-item"><div class="ft-body"><strong>${esc(f.file.name)}</strong>${f.error ? `<p class="ft-bad">${esc(f.error)}</p>` : `<p>${f.pages == null ? 'Locked PDF' : `${f.pages} page${f.pages === 1 ? '' : 's'}`}, ${kb(f.file.size)}</p>`}${f.error ? '' : `${spec.combine ? '<button type="button" class="ek-btn ek-btn-quiet" data-up aria-label="Move up">↑ Up</button> <button type="button" class="ek-btn ek-btn-quiet" data-down aria-label="Move down">↓ Down</button> ' : ''}<button type="button" class="ek-btn ek-btn-quiet" data-remove>Remove</button>`}</div></li>`;
  const draw = () => {
    list.innerHTML = files.map(rowFor).join('');
    const good = () => files.filter(f => !f.error);
    list.querySelectorAll('[data-remove]').forEach((b, i) => b.addEventListener('click', () => { files.splice(files.indexOf(good()[i]), 1); draw(); }));
    const move = (i, d) => { const g = good(), j = i + d; if (j < 0 || j >= g.length) return; const a = files.indexOf(g[i]), b = files.indexOf(g[j]); [files[a], files[b]] = [files[b], files[a]]; draw(); };
    list.querySelectorAll('[data-up]').forEach((b, i) => b.addEventListener('click', () => move(i, -1)));
    list.querySelectorAll('[data-down]').forEach((b, i) => b.addEventListener('click', () => move(i, 1)));
    q('[data-go]').hidden = !files.some(f => !f.error);
    root.dispatchEvent(new CustomEvent('pdf-files', { detail: files.filter(f => !f.error).length }));
    spec.onFile?.(field, files.filter(f => !f.error));
  };
  async function add(picked) {
    bar.show('Reading the PDF…');
    let L; try { L = await loadPdfLib(); } catch { bar.hide(); list.innerHTML = '<li class="ft-item"><div class="ft-body"><p class="ft-bad">The PDF engine could not be loaded. Reload the page and try again.</p></div></li>'; return; }
    for (const file of picked) {
      const f = { file };
      try {
        if (file.size > MAX_BYTES) throw new PdfProblem(`This file is ${kb(file.size)}. The limit is ${kb(MAX_BYTES)}.`);
        f.bytes = new Uint8Array(await file.arrayBuffer());
        f.pages = spec.open ? await spec.open(L, f.bytes) : (await openPdf(L, f.bytes)).getPageCount();   // a tool for locked files supplies its own check and may not know the pages yet
        if (f.pages > MAX_PAGES) throw new PdfProblem(`This PDF has ${f.pages} pages. The limit is ${MAX_PAGES}.`);
      } catch (e) { f.error = e instanceof PdfProblem ? e.message : 'This file could not be read.'; }
      files.push(f);
    }
    bar.hide(); draw();
  }

  async function make() {
    const mine = ++token; urls.forEach(dropUrl); urls = []; outputs = []; results.innerHTML = ''; q('[data-all]').hidden = true;
    const L = await loadPdfLib(), good = files.filter(f => !f.error); let opts;
    try { opts = spec.read ? spec.read(field) : {}; } catch (e) { results.innerHTML = `<li class="ft-item"><div class="ft-body"><p class="ft-bad">${esc(e.message)}</p></div></li>`; return; }
    if (spec.combine) {   // several files become one, in the order shown
      if (good.length < (spec.min ?? 2)) { results.innerHTML = `<li class="ft-item"><div class="ft-body"><p class="ft-bad">Choose at least ${spec.min ?? 2} PDFs to join.</p></div></li>`; return; }
      bar.show('Joining the PDFs…'); await new Promise(r => setTimeout(r, 0));
      const li = document.createElement('li'); li.className = 'ft-item'; results.append(li);
      try {
        const [o] = await spec.run(L, good.map(f => ({ name: f.file.name, bytes: f.bytes })), opts, {});
        const name = `${spec.outName ?? 'merged'}.pdf`, url = makeUrl(new Blob([o.bytes], { type: 'application/pdf' })); urls.push(url); outputs.push({ name, bytes: o.bytes });
        li.innerHTML = `<div class="ft-body"><p>${good.length} files → <b>${o.pages} pages</b>, ${kb(good.reduce((n, f) => n + f.file.size, 0))} → <b>${kb(o.bytes.length)}</b>. <a class="ek-btn" href="${url}" download="${esc(name)}">Download ${esc(name)}</a></p></div>`;
      } catch (err) { li.innerHTML = `<div class="ft-body"><p class="ft-bad">${esc(err instanceof PdfProblem ? err.message : 'The PDFs could not be joined.')}</p></div>`; }
      bar.hide(); return;
    }
    for (const [i, f] of good.entries()) {
      if (mine !== token) return;
      bar.show(`${spec.verb ?? 'Working on'} PDF ${i + 1} of ${good.length}…`, i / good.length);
      await new Promise(r => setTimeout(r, 0));   // let the bar paint before the work starts
      const li = document.createElement('li'); li.className = 'ft-item'; results.append(li);
      try {
        const outs = await spec.run(L, f.bytes, opts, { name: f.file.name, pages: f.pages });
        if (mine !== token) return;
        li.innerHTML = `<div class="ft-body"><strong>${esc(f.file.name)}</strong>` + outs.map(o => {
          const name = `${baseName(f.file.name)}-${o.suffix}.pdf`, url = makeUrl(new Blob([o.bytes], { type: 'application/pdf' })); urls.push(url); outputs.push({ name, bytes: o.bytes });
          return `<p>${esc(o.summary ?? `${o.pages} page${o.pages === 1 ? '' : 's'}`)}, ${kb(f.file.size)} → <b>${kb(o.bytes.length)}</b>. <a class="ek-btn" href="${url}" download="${esc(name)}">Download ${esc(name)}</a></p>${(o.notes ?? []).map(n => `<p class="ft-note">${esc(n)}</p>`).join('')}`;
        }).join('') + '</div>';
      } catch (err) { li.innerHTML = `<div class="ft-body"><strong>${esc(f.file.name)}</strong><p class="ft-bad">${esc(err instanceof PdfProblem ? err.message : 'This PDF could not be changed.')}</p></div>`; }   // one bad file never stops the rest (B-12)
    }
    if (mine === token) { bar.hide(); q('[data-all]').hidden = outputs.length < 2; }
  }

  dropzone(q('[data-drop]'), { title: 'Choose PDFs', hint: 'or drop them here. They stay on this device.', accept: 'application/pdf,.pdf', match: f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name), onFiles: add });
  q('[data-sample]').addEventListener('click', async () => add([await makeSamplePdf(await loadPdfLib())]));
  q('[data-make]').addEventListener('click', make);
  q('[data-form]').addEventListener('submit', e => { e.preventDefault(); if (!q('[data-go]').hidden) make(); });   // Enter in a box does the work
  q('[data-zip]').addEventListener('click', () => {
    const note = q('[data-zipnote]'), url = makeUrl(new Blob([zipStore(outputs)], { type: 'application/zip' })), a = document.createElement('a');
    a.href = url; a.download = `pdfs-${spec.zipName ?? 'result'}.zip`; document.body.append(a); a.click(); a.remove(); note.textContent = `${outputs.length} files in one zip.`;
  });
}
