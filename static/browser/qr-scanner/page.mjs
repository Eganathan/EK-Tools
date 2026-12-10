// Read a QR code or barcode from a picture or from the camera, on your device. Uses the browser's own detector; nothing is uploaded.
import { esc, dropzone } from '../_shared/ui.mjs';
import { classify } from './logic.mjs';

export function mount(root) {
  if (!('BarcodeDetector' in window)) {
    root.innerHTML = '<p class="ft-bad">This browser cannot read codes yet. Chrome, Edge and Samsung Internet on a phone or computer can; so can Safari on recent versions. Try one of those.</p>';
    return;
  }
  root.innerHTML = `
    <div class="ft-cam" data-cam hidden><video playsinline muted data-video></video><p><button type="button" class="ek-btn" data-stop>Stop the camera</button></p></div>
    <p data-camrow><button type="button" class="ek-btn" data-start>Use the camera</button></p>
    <ul class="ft-list" data-list aria-live="polite"></ul>
    <p class="ft-note">Everything stays on this device: the picture or camera view is read here and never sent anywhere. Links are never opened for you. Check where a link goes before you tap “Open link”.</p>`;
  const q = s => root.querySelector(s), list = q('[data-list]'), video = q('[data-video]');
  const detector = new BarcodeDetector();
  const zone = dropzone(root, { title: 'Choose a picture with a code', hint: 'or drop it here. A screenshot or a photo works.', accept: 'image/*', match: f => /^image\//.test(f.type), onFiles: files => files.forEach(scanFile) });
  root.insertBefore(zone, q('[data-camrow]'));
  const shown = new Set();
  function show(code, source) {
    const key = code.rawValue; if (shown.has(key) && source === 'camera') return; shown.add(key);
    const c = classify(code.rawValue), li = document.createElement('li'); li.className = 'ft-item'; list.prepend(li);
    const wifi = c.wifi ? `<ul class="ft-facts"><li><b>Network:</b> ${esc(c.wifi.network)}</li><li><b>Security:</b> ${esc(c.wifi.security)}</li>${c.wifi.password ? `<li><b>Password:</b> <span data-pw hidden>${esc(c.wifi.password)}</span> <button type="button" class="ek-btn ek-btn-sm" data-show>Show</button></li>` : ''}</ul>` : '';
    li.innerHTML = `<div class="ft-body"><strong>${esc(c.label)}</strong> <span class="ft-size">${esc(code.format.replace('_', ' '))}${c.detail ? ' · ' + esc(c.detail) : ''}</span>
      ${c.wifi ? '' : `<pre class="ft-code">${esc(code.rawValue)}</pre>`}${wifi}
      <p class="ft-actions"><button type="button" class="ek-btn ek-btn-sm" data-copy>Copy</button>${c.kind === 'link' ? ` <a class="ek-btn ek-btn-sm" href="${esc(c.href)}" target="_blank" rel="noopener noreferrer">Open link ↗</a>` : ''}</p></div>`;
    li.querySelector('[data-copy]').addEventListener('click', e => navigator.clipboard?.writeText(code.rawValue).then(() => { e.target.textContent = 'Copied'; }, () => { e.target.textContent = 'Could not copy'; }));
    li.querySelector('[data-show]')?.addEventListener('click', e => { const pw = li.querySelector('[data-pw]'); pw.hidden = !pw.hidden; e.target.textContent = pw.hidden ? 'Show' : 'Hide'; });
  }
  async function scanFile(file) {
    try {
      const bmp = await createImageBitmap(file), codes = await detector.detect(bmp); bmp.close?.();
      if (!codes.length) { const li = document.createElement('li'); li.className = 'ft-item'; li.innerHTML = `<div class="ft-body"><strong>${esc(file.name)}</strong><p class="ft-bad">No code found. Try a sharper picture with the whole code in view.</p></div>`; list.prepend(li); return; }
      codes.forEach(c => show(c, 'file'));
    } catch { const li = document.createElement('li'); li.className = 'ft-item'; li.innerHTML = `<div class="ft-body"><strong>${esc(file.name)}</strong><p class="ft-bad">This picture could not be read.</p></div>`; list.prepend(li); }
  }
  let stream = null, timer = 0;
  const stop = () => { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; q('[data-cam]').hidden = true; q('[data-camrow]').hidden = false; };
  q('[data-stop]').addEventListener('click', stop);
  q('[data-start]').addEventListener('click', async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; await video.play();
      q('[data-cam]').hidden = false; q('[data-camrow]').hidden = true;
      timer = setInterval(async () => { try { const codes = await detector.detect(video); codes.forEach(c => show(c, 'camera')); } catch { /* a frame that cannot be read: try the next */ } }, 250);
    } catch { const li = document.createElement('li'); li.className = 'ft-item'; li.innerHTML = '<div class="ft-body"><p class="ft-bad">The camera could not be used. Allow camera access for this page, or choose a picture instead.</p></div>'; list.prepend(li); }
  });
  addEventListener('pagehide', stop);
}
