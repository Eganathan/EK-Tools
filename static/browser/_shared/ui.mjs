// Small helpers the browser tools share: escaping, sizes, a drop zone, and a download link. Nothing here sends anything anywhere.
export const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const kb = n => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

// A drop zone that also opens the file chooser. onFiles gets the chosen files, already filtered by `match`.
export function dropzone(root, { title = 'Choose files', hint = 'or drop them here. They stay on this device.', accept = '', multiple = true, match = () => true, onFiles }) {
  root.insertAdjacentHTML('beforeend', `<label class="ft-drop"><input type="file" ${accept ? `accept="${esc(accept)}"` : ''} ${multiple ? 'multiple' : ''} class="sr-only"><strong>${esc(title)}</strong><span>${esc(hint)}</span></label>`);
  const zone = root.lastElementChild, input = zone.querySelector('input');
  const take = files => { const ok = [...files].filter(match); if (ok.length) onFiles(ok); };
  input.addEventListener('change', () => { take(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.remove('is-over'); }));
  zone.addEventListener('drop', e => take(e.dataTransfer?.files ?? []));
  return zone;
}

// Object URLs that are let go when the page closes.
const urls = new Set();
export const makeUrl = blob => { const u = URL.createObjectURL(blob); urls.add(u); return u; };
export const dropUrl = u => { URL.revokeObjectURL(u); urls.delete(u); };
addEventListener('pagehide', () => urls.forEach(u => URL.revokeObjectURL(u)));

// Decode any picture the browser can show into a canvas, turned the right way up. Transparent areas become white.
export async function toCanvas(file, { maxSide = 0, background = '#fff' } = {}) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  let w = bmp.width, h = bmp.height;
  if (maxSide && Math.max(w, h) > maxSide) { const s = maxSide / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return canvas;
}
export const canvasBlob = (canvas, type, quality) => new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('The browser could not make that file type.'))), type, quality));

// A progress bar with a sentence, for a step that takes time. show(text, fraction) fills the bar (fraction 0 to 1); show(text) with no
// fraction shows a moving bar. The sentence is announced to screen readers. hide() removes it.
export function progress(parent) {
  const el = document.createElement('div');
  el.className = 'ft-progress'; el.hidden = true;
  el.innerHTML = '<span class="ft-progress-track" aria-hidden="true"><span class="ft-progress-bar"></span></span><span class="ft-progress-text" role="status" aria-live="polite"></span>';
  parent.append(el);
  const bar = el.querySelector('.ft-progress-bar'), text = el.querySelector('.ft-progress-text');
  return {
    el,
    show(message, fraction) { el.hidden = false; text.textContent = message; el.classList.toggle('is-indeterminate', fraction == null); bar.style.width = fraction == null ? '' : `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`; },
    hide() { el.hidden = true; text.textContent = ''; },
  };
}
