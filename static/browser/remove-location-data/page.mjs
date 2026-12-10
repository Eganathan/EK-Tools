// The page for "Remove location data": choose pictures, see what is hidden in them, download clean copies.
// Everything happens here in the browser: the picture is read, cleaned and offered for download without being sent anywhere.
import { clean } from './logic.mjs';
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const kb = n => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function mount(root) {
  root.innerHTML = `
    <label class="ft-drop" data-drop>
      <input type="file" accept="image/jpeg,image/png" multiple class="sr-only" data-input>
      <strong>Choose pictures</strong>
      <span>or drop them here. JPEG and PNG. They stay on this device.</span>
    </label>
    <ul class="ft-list" data-list aria-live="polite"></ul>
    <p class="ft-note">This removes details stored <em>inside the file</em>: where it was taken, the camera, the time, notes and editing history. It does not change the picture itself, so anything you can see in it (a street sign, a face) is still there.</p>`;
  const list = root.querySelector('[data-list]'), drop = root.querySelector('[data-drop]'), input = root.querySelector('[data-input]');
  const urls = [];
  async function take(files) {
    for (const file of files) {
      const li = document.createElement('li');
      li.className = 'ft-item';
      list.prepend(li);
      let bytes;
      try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { li.innerHTML = `<strong>${esc(file.name)}</strong><p class="ft-bad">This file could not be read.</p>`; continue; }
      const r = clean(bytes);
      if (!r.ok) { li.innerHTML = `<strong>${esc(file.name)}</strong><p class="ft-bad">${esc(r.error)}</p>`; continue; }
      const f = r.found, facts = [];
      facts.push(f.location ? `<li class="ft-warn"><b>Where it was taken:</b> ${f.location.lat}, ${f.location.lon}</li>` : '<li><b>Where it was taken:</b> no location found</li>');
      if (f.make || f.model) facts.push(`<li><b>Camera:</b> ${esc([f.make, f.model].filter(Boolean).join(' '))}</li>`);
      if (f.date) facts.push(`<li><b>Taken:</b> ${esc(f.date)}</li>`);
      if (f.software) facts.push(`<li><b>Made with:</b> ${esc(f.software)}</li>`);
      const gone = r.removed.length ? r.removed.map(x => `${esc(x.what)} (${kb(x.bytes)})`).join(', ') : 'nothing: this file had no hidden details';
      const blob = new Blob([r.bytes], { type: r.kind === 'jpeg' ? 'image/jpeg' : 'image/png' }), url = URL.createObjectURL(blob);
      urls.push(url);
      const dot = file.name.lastIndexOf('.'), name = `${dot > 0 ? file.name.slice(0, dot) : file.name}-clean${dot > 0 ? file.name.slice(dot) : ''}`;
      li.innerHTML = `<img class="ft-thumb" alt="" src="${url}"><div class="ft-body"><strong>${esc(file.name)}</strong> <span class="ft-size">${kb(bytes.length)} → ${kb(r.bytes.length)}</span>
        <ul class="ft-facts">${facts.join('')}</ul><p><b>Removed:</b> ${gone}.${r.keptRotation ? ' The rotation was kept so the picture still stands the right way up.' : ''}</p>
        <a class="ek-btn" href="${url}" download="${esc(name)}">Download clean copy</a></div>`;
    }
  }
  input.addEventListener('change', () => { take([...input.files]); input.value = ''; });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', e => take([...(e.dataTransfer?.files ?? [])].filter(f => /^image\/(jpeg|png)$/.test(f.type) || /\.(jpe?g|png)$/i.test(f.name))));
  addEventListener('pagehide', () => urls.forEach(u => URL.revokeObjectURL(u)));
}
