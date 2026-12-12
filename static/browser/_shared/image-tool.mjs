// The shell every image tool uses (Browser Tool Spec B-8 to B-18): a drop zone that is also a file chooser, a button for a sample picture the page
// makes itself, one row for each file with what changed and sizes before and after, progress, limits, a zip of everything, and clean-up.
// A tool gives it only its options, how to read them, and what to do to one picture.
import { esc, kb, dropzone, makeUrl, dropUrl, toCanvas, canvasBlob, progress } from './ui.mjs';
import { zipStore } from './zip.mjs';
import { makeSamplePicture } from './sample.mjs';
export const MAX_BYTES = 40 * 1024 * 1024, MAX_PIXELS = 60e6;   // the written limits (B-17)
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// spec: { optionsHtml, read(q) -> options, apply(canvas, options) -> canvas, suffix, type(originalType, options) -> mime, quality(options) -> 0..1, note, verb }
export function mountImageTool(root, spec) {
  root.innerHTML = `
    <fieldset class="ft-opts" data-opts>${spec.optionsHtml ?? ''}</fieldset>
    <div data-drop></div>
    <p><button type="button" class="ek-btn ek-btn-quiet" data-sample>Try with a sample picture</button></p>
    <ul class="ft-list" data-list aria-live="polite"></ul>
    <p data-all hidden><button type="button" class="ek-btn" data-zip>Download all (.zip)</button> <span class="ft-status" data-zipnote></span></p>
    <p class="ft-note">${spec.note ?? ''}</p>`;
  const q = s => root.querySelector(s), list = q('[data-list]'), all = q('[data-all]');
  const bar = progress(root.querySelector('[data-drop]').parentElement);
  const files = [];                 // the files chosen; the originals are never changed (B-14)
  let results = [], token = 0, urls = [];
  const field = name => root.querySelector(`[name="${name}"]`);
  const options = () => spec.read(field, q('[data-opts]'));

  async function one(file, opts) {
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)) throw new Error('This is not a picture. Choose a JPEG, PNG, WebP or GIF.');
    if (file.size > MAX_BYTES) throw new Error(`This file is ${kb(file.size)}. The limit is ${kb(MAX_BYTES)}.`);
    let source;
    try { source = await toCanvas(file, { background: null }); }
    catch { throw new Error('This picture could not be read. A format the browser cannot show (HEIC outside Safari) cannot be used: convert it to JPEG first.'); }
    if (source.width * source.height > MAX_PIXELS) throw new Error(`This picture is ${source.width} × ${source.height} pixels. The limit is ${Math.round(MAX_PIXELS / 1e6)} megapixels.`);
    const out = await spec.apply(source, opts, { file });
    const mime = spec.type ? spec.type(file.type, opts) : (EXT[file.type] ? file.type : 'image/png');
    let draw = out;
    if (mime === 'image/jpeg') { draw = document.createElement('canvas'); draw.width = out.width; draw.height = out.height; const x = draw.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, draw.width, draw.height); x.drawImage(out, 0, 0); }
    const blob = await canvasBlob(draw, mime, spec.quality ? spec.quality(opts) : 0.92);
    return { blob, mime, from: [source.width, source.height], to: [out.width, out.height] };
  }
  const nameFor = (file, mime) => { const dot = file.name.lastIndexOf('.'), base = dot > 0 ? file.name.slice(0, dot) : file.name; return `${base}-${spec.suffix}.${EXT[mime] ?? 'png'}`; };

  async function run() {
    const mine = ++token;
    urls.forEach(dropUrl); urls = []; results = []; list.innerHTML = ''; all.hidden = true;
    if (!files.length) return;
    let opts; try { opts = options(); } catch (e) { list.innerHTML = `<li class="ft-item"><div class="ft-body"><p class="ft-bad">${esc(e.message)}</p></div></li>`; return; }
    for (const [i, file] of files.entries()) {
      if (mine !== token) return;
      bar.show(`${spec.verb ?? 'Working on'} picture ${i + 1} of ${files.length}…`, i / files.length);
      const li = document.createElement('li'); li.className = 'ft-item'; list.append(li);
      try {
        const r = await one(file, opts);
        if (mine !== token) return;
        const url = makeUrl(r.blob), name = nameFor(file, r.mime); urls.push(url); results.push({ name, blob: r.blob });
        li.innerHTML = `<img class="ft-thumb" alt="" src="${url}"><div class="ft-body"><strong>${esc(file.name)}</strong>
          <p>${r.from[0]} × ${r.from[1]} → <b>${r.to[0]} × ${r.to[1]}</b>, ${kb(file.size)} → <b>${kb(r.blob.size)}</b>.</p>
          <a class="ek-btn" href="${url}" download="${esc(name)}">Download ${esc(name)}</a></div>`;
      } catch (err) { li.innerHTML = `<div class="ft-body"><strong>${esc(file.name)}</strong><p class="ft-bad">${esc(err.message || 'This picture could not be changed.')}</p></div>`; }   // one bad file never stops the rest (B-12)
    }
    if (mine === token) { bar.hide(); all.hidden = results.length < 2; }
  }

  dropzone(q('[data-drop]'), { title: 'Choose pictures', hint: 'or drop them here. JPEG, PNG, WebP or GIF. They stay on this device.', accept: 'image/*', onFiles: picked => { files.push(...picked); run(); } });
  q('[data-sample]').addEventListener('click', async () => { files.push(await makeSamplePicture()); run(); });
  let timer = 0;
  q('[data-opts]').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  q('[data-zip]').addEventListener('click', async () => {
    const note = q('[data-zipnote]'); note.textContent = 'Making the zip…';
    const zip = zipStore(await Promise.all(results.map(async r => ({ name: r.name, bytes: new Uint8Array(await r.blob.arrayBuffer()) }))));
    const url = makeUrl(new Blob([zip], { type: 'application/zip' })), a = document.createElement('a');
    a.href = url; a.download = `pictures-${spec.suffix}.zip`; document.body.append(a); a.click(); a.remove(); note.textContent = `${results.length} pictures in one zip.`;
  });
}
