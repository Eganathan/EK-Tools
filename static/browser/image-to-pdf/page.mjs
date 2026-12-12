// Pictures to one PDF, in the order you choose. JPEGs go in as they are; other pictures are drawn once and saved as JPEG.
import { esc, kb, dropzone, makeUrl, dropUrl, toCanvas, canvasBlob, progress } from '../_shared/ui.mjs';
import { imagesToPdf, jpegInfo } from '../_shared/pdf.mjs';
import { clean } from '../remove-location-data/logic.mjs';

export function mount(root) {
  root.innerHTML = '';
  const items = []; // { file, url }
  const panel = document.createElement('div');
  panel.innerHTML = `
    <ul class="ft-list" data-list></ul>
    <fieldset class="ft-opts" data-opts hidden>
      <label>Page <select data-size><option value="a4">A4</option><option value="letter">US Letter</option><option value="a5">A5</option><option value="legal">US Legal</option><option value="fit">Same size as the picture</option></select></label>
      <label>Margin <select data-margin><option value="0">None</option><option value="12">Small</option><option value="24" selected>Normal</option><option value="48">Large</option></select></label>
      <label>Title <input type="text" data-title placeholder="optional" maxlength="100"></label>
    </fieldset>
    <p><button type="button" class="ek-btn" data-make hidden>Make PDF</button> <span class="ft-status" data-status role="status" aria-live="polite"></span></p>
    <div data-result></div>
    <p class="ft-note">Pictures stay on this device. A JPEG is put into the PDF exactly as it is, so there is no loss of quality; other types (PNG, WebP, GIF) are saved once as a high-quality JPEG, and transparent areas turn white. Photos that are turned by a rotation flag are turned the right way up first.</p>`;
  dropzone(root, { title: 'Choose pictures', hint: 'or drop them here. JPEG, PNG, WebP or GIF. They stay on this device.', accept: 'image/*', match: f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name), onFiles: add });
  root.append(panel);
  const q = s => panel.querySelector(s), list = q('[data-list]'), status = q('[data-status]'), result = q('[data-result]'), bar = progress(panel);
  function add(files) { for (const file of files) items.push({ file, url: makeUrl(file) }); draw(); }
  function draw() {
    list.innerHTML = items.map((it, i) => `<li class="ft-item" data-i="${i}"><img class="ft-thumb" alt="" src="${it.url}"><div class="ft-body"><strong>${i + 1}. ${esc(it.file.name)}</strong> <span class="ft-size">${kb(it.file.size)}</span><p class="ft-actions">
      <button type="button" class="ek-btn ek-btn-sm" data-up ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(it.file.name)} up">Up</button>
      <button type="button" class="ek-btn ek-btn-sm" data-down ${i === items.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(it.file.name)} down">Down</button>
      <button type="button" class="ek-btn ek-btn-sm" data-remove aria-label="Remove ${esc(it.file.name)}">Remove</button></p></div></li>`).join('');
    q('[data-opts]').hidden = q('[data-make]').hidden = !items.length;
    result.innerHTML = ''; status.textContent = '';
  }
  list.addEventListener('click', e => {
    const li = e.target.closest('[data-i]'); if (!li) return;
    const i = Number(li.dataset.i);
    if (e.target.closest('[data-up]') && i > 0) [items[i - 1], items[i]] = [items[i], items[i - 1]];
    else if (e.target.closest('[data-down]') && i < items.length - 1) [items[i + 1], items[i]] = [items[i], items[i + 1]];
    else if (e.target.closest('[data-remove]')) { dropUrl(items[i].url); items.splice(i, 1); }
    else return;
    draw();
  });
  // A JPEG goes in untouched unless it carries a rotation flag, which a PDF would ignore.
  async function prepare(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = jpegInfo(bytes);
    if (info) { const c = clean(bytes); if (!c.ok || c.found.orientation <= 1) return { jpeg: bytes, ...info }; }
    const canvas = await toCanvas(file), blob = await canvasBlob(canvas, 'image/jpeg', 0.92), out = new Uint8Array(await blob.arrayBuffer());
    return { jpeg: out, ...jpegInfo(out) };
  }
  q('[data-make]').addEventListener('click', async () => {
    const btn = q('[data-make]'); btn.disabled = true; result.innerHTML = '';
    try {
      const images = [];
      for (const [i, it] of items.entries()) { bar.show(`Reading picture ${i + 1} of ${items.length}…`, i / items.length); images.push(await prepare(it.file)); }
      bar.show('Building the PDF…');
      const r = imagesToPdf(images, { size: q('[data-size]').value, margin: Number(q('[data-margin]').value), title: q('[data-title]').value.trim() });
      const url = makeUrl(new Blob([r.bytes], { type: 'application/pdf' }));
      bar.hide(); status.textContent = '';
      result.innerHTML = `<p><strong>Done:</strong> ${r.pages} page${r.pages === 1 ? '' : 's'}, ${kb(r.bytes.length)}.</p><p><a class="ek-btn" href="${url}" download="pictures.pdf">Download pictures.pdf</a></p>`;
    } catch (err) { bar.hide(); status.textContent = ''; result.innerHTML = `<p class="ft-bad">${esc(err.message || 'Something went wrong.')} A picture the browser cannot read (for example HEIC outside Safari) cannot be used.</p>`; }
    btn.disabled = false;
  });
}
