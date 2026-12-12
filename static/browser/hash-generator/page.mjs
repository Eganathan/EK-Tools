// Hashes of text or of a file, all at once, with a box to check a value you were given. Everything is worked out on this device.
import { esc, kb, dropzone, progress } from '../_shared/ui.mjs';
import { row, copyButtons, debounce } from '../_shared/text-ui.mjs';
import { utf8 } from '../_shared/hashes.mjs';
import { runInWorker } from '../_shared/worker-call.mjs';
import { hashAll } from './work.mjs';
const MAX_BYTES = 100 * 1024 * 1024;   // the written limit for a file (B-17)
export function mount(root) {
  root.innerHTML = `
    <div class="tt-tabs" role="group" aria-label="What to hash"><button type="button" class="ek-btn ek-btn-quiet" data-tab="text" aria-pressed="true">Text</button><button type="button" class="ek-btn ek-btn-quiet" data-tab="file" aria-pressed="false">A file</button></div>
    <div data-pane="text"><label class="ft-field" style="margin-top:12px">Your text <textarea data-text rows="5" spellcheck="false" placeholder="Type or paste text. Every hash below updates as you type."></textarea></label>
      <p><button type="button" class="ek-btn ek-btn-quiet" data-sample>Try an example</button></p></div>
    <div data-pane="file" hidden><div data-drop></div></div>
    <fieldset class="ft-opts"><label>Key for HMAC (optional) <input type="text" name="key" autocomplete="off" spellcheck="false" placeholder="leave empty for a plain hash"></label>
      <label class="ft-check"><input type="checkbox" name="upper"> Capital letters</label></fieldset>
    <label class="ft-field">Check a hash you were given <input type="text" name="check" autocomplete="off" spellcheck="false" placeholder="paste a hash here to see which one it matches"></label>
    <p class="ft-status" data-verdict role="status" aria-live="polite"></p>
    <div class="tt-rows" data-rows aria-live="polite"></div>
    <p class="ft-note">Text and files stay on this device. A hash cannot be turned back into the text it came from: sites that "decrypt" a hash only look it up in a list of known texts, which cannot be done here without sending the hash away. To check a guess, type it above and compare. MD5 and SHA-1 are broken for security and are shown for comparing files and for old systems.</p>`;
  const q = s => root.querySelector(s), f = n => root.querySelector(`[name="${n}"]`), bar = progress(q('[data-rows]').parentElement);
  let mode = 'text', file = null, results = [], token = 0, job = null;
  const show = () => {
    const upper = f('upper').checked, want = f('check').value.trim().toLowerCase().replace(/[\s:]/g, ''), fix = v => (upper ? v.toUpperCase() : v);
    q('[data-rows]').innerHTML = results.map(r => row(r.label, fix(r.hex), { match: !!want && r.hex === want })).join('');
    const hit = want ? results.filter(r => r.hex === want).map(r => r.label) : [];
    q('[data-verdict]').innerHTML = !want ? '' : hit.length ? `<span class="tt-good">Matches ${esc(hit.join(', '))}.</span>` : '<span class="tt-bad">It does not match any value shown. Check for a missing character, a space or a line break at the end of the text.</span>';
  };
  async function compute() {
    const mine = ++token, key = f('key').value; job?.cancel();   // a new choice stops the job that is still running
    if (mode === 'text') {   // text is short: work it out here, no worker needed
      const t = q('[data-text]').value; if (!t) { results = []; show(); return; }
      const r = await hashAll({ bytes: utf8(t), key, ntlmOf: t }); if (mine !== token) return; results = r.rows; show(); return;
    }
    if (!file) { results = []; show(); return; }
    if (file.size > MAX_BYTES) { results = []; q('[data-rows]').innerHTML = `<p class="ft-bad">This file is ${kb(file.size)}. The limit is ${kb(MAX_BYTES)}.</p>`; return; }
    bar.show(`Reading ${file.name}…`); q('[data-rows]').innerHTML = '';
    const buffer = await file.arrayBuffer(); if (mine !== token) return;
    job = runInWorker(new URL('./worker.mjs', import.meta.url), { bytes: buffer, key }, { transfer: [buffer], onProgress: p => { if (mine === token) bar.show(`${p.label}…`, p.fraction); }, fallback: (m, onProgress) => hashAll(m, onProgress) });
    try { const r = await job; if (mine !== token) return; results = r.rows; bar.hide(); show(); }
    catch (e) { if (mine === token) { bar.hide(); q('[data-rows]').innerHTML = `<p class="ft-bad">${esc(e.message)}</p>`; } }
  }
  const later = debounce(compute, 120);
  q('[data-text]').addEventListener('input', later); root.querySelector('[name=key]').addEventListener('input', later);
  f('upper').addEventListener('change', show); f('check').addEventListener('input', show);
  q('[data-sample]').addEventListener('click', () => { q('[data-text]').value = 'hello world'; compute(); });
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== mode; }); compute(); }));
  dropzone(q('[data-drop]'), { title: 'Choose a file', hint: 'or drop it here. It is read on this device and never uploaded.', multiple: false, onFiles: fs => { file = fs[0]; compute(); } });
  copyButtons(root);
}
