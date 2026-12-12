// Resize, convert and compress pictures on your device. Each picture is drawn on a canvas and saved again, so the hidden details
// (location, camera, time) are gone from the copy. Nothing is uploaded.
import { esc, kb, dropzone, makeUrl, toCanvas, canvasBlob, progress } from '../_shared/ui.mjs';
import { fitSize, outputType, searchQuality, outName } from './logic.mjs';

export function mount(root) {
  root.innerHTML = `
    <fieldset class="ft-opts" data-opts>
      <label>Size <select data-mode><option value="keep">Keep the size</option><option value="longest">Longest side (pixels)</option><option value="percent">Percent</option><option value="exact">Width and height</option></select></label>
      <label data-for="longest" hidden>Longest side <input type="number" min="16" max="16000" value="1600" data-side></label>
      <label data-for="percent" hidden>Percent <input type="number" min="1" max="100" value="50" data-percent></label>
      <label data-for="exact" hidden>Width <input type="number" min="1" max="16000" data-width placeholder="auto"></label>
      <label data-for="exact" hidden>Height <input type="number" min="1" max="16000" data-height placeholder="auto"></label>
      <label>Save as <select data-type><option value="same">Same type (JPEG, PNG or WebP)</option><option value="jpeg">JPEG</option><option value="webp">WebP</option><option value="png">PNG</option></select></label>
      <label>Quality <select data-qmode><option value="q">Set the quality</option><option value="t">Aim for a file size</option></select></label>
      <label data-for="q">Quality <input type="range" min="30" max="100" value="82" data-quality> <output data-qout>82</output></label>
      <label data-for="t" hidden>Largest size (KB) <input type="number" min="5" max="50000" value="300" data-target></label>
    </fieldset>
    <ul class="ft-list" data-list aria-live="polite"></ul>
    <p class="ft-note">Pictures stay on this device. Saving again removes the hidden details (location, camera, time). PNG is lossless, so quality settings only apply to JPEG and WebP. Transparent areas turn white when saving as JPEG.</p>`;
  const q = s => root.querySelector(s), list = q('[data-list]');
  const sync = () => {
    const mode = q('[data-mode]').value, qm = q('[data-qmode]').value;
    root.querySelectorAll('[data-for]').forEach(el => { const k = el.dataset.for; el.hidden = !(k === mode || k === qm); });
    q('[data-qout]').textContent = q('[data-quality]').value;
  };
  root.querySelector('[data-opts]').addEventListener('input', sync); sync();
  const zone = dropzone(root, { title: 'Choose pictures', hint: 'or drop them here. JPEG, PNG, WebP or GIF. They stay on this device.', accept: 'image/*', match: f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name), onFiles: files => files.forEach(process) });
  root.insertBefore(zone, list);

  async function process(file) {
    const li = document.createElement('li'); li.className = 'ft-item'; list.prepend(li);
    li.innerHTML = `<div class="ft-body"><strong>${esc(file.name)}</strong> <span class="ft-size">${kb(file.size)}</span></div>`;
    const bar = progress(li.querySelector('.ft-body')); bar.show('Working…');
    try {
      const opts = { mode: q('[data-mode]').value, side: Number(q('[data-side]').value), percent: Number(q('[data-percent]').value), width: Number(q('[data-width]').value) || 0, height: Number(q('[data-height]').value) || 0 };
      const full = await toCanvas(file, { background: null });
      const size = fitSize(full.width, full.height, opts);
      const type = outputType(file.type, q('[data-type]').value);
      const canvas = document.createElement('canvas'); canvas.width = size.w; canvas.height = size.h;
      const ctx = canvas.getContext('2d'); ctx.imageSmoothingQuality = 'high';
      if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size.w, size.h); }
      ctx.drawImage(full, 0, 0, size.w, size.h);
      let blob, note = '';
      if (type === 'image/png') blob = await canvasBlob(canvas, type);
      else if (q('[data-qmode]').value === 't') {
        const target = Number(q('[data-target]').value) * 1024, cache = new Map();
        const enc = async qv => { const b = await canvasBlob(canvas, type, qv); cache.set(qv, b); return b.size; };
        const r = await searchQuality(enc, target);
        blob = cache.get(r.quality);
        note = r.reached ? ` Quality ${Math.round(r.quality * 100)} to fit ${kb(target)}.` : ` Could not reach ${kb(target)}: try a smaller size too.`;
      } else blob = await canvasBlob(canvas, type, Number(q('[data-quality]').value) / 100);
      const url = makeUrl(blob), name = outName(file.name, type), saved = Math.round((1 - blob.size / file.size) * 100);
      li.innerHTML = `<img class="ft-thumb" alt="" src="${url}"><div class="ft-body"><strong>${esc(file.name)}</strong>
        <p>${full.width} × ${full.height} → <b>${size.w} × ${size.h}</b>, ${kb(file.size)} → <b>${kb(blob.size)}</b> ${saved > 0 ? `(${saved}% smaller)` : '<span class="ft-warn">(not smaller: keep the original)</span>'}.${esc(note)}</p>
        <a class="ek-btn" href="${url}" download="${esc(name)}">Download ${esc(name)}</a></div>`;
    } catch (err) { li.innerHTML = `<div class="ft-body"><strong>${esc(file.name)}</strong><p class="ft-bad">This picture could not be read. A format the browser cannot show (for example HEIC outside Safari) cannot be used.</p></div>`; }
  }
}
