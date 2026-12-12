// Hashes of text or of a file, all at once, with a box to check a value you were given. Everything is worked out on this device.
import { esc, kb, dropzone, progress } from '../_shared/ui.mjs';
import { row, copyButtons, debounce } from '../_shared/text-ui.mjs';
import { ALGORITHMS, hmac, ntlm, crc32, toHex, utf8 } from '../_shared/hashes.mjs';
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
  let mode = 'text', file = null, results = [], token = 0;
  const show = () => {
    const upper = f('upper').checked, want = f('check').value.trim().toLowerCase().replace(/[\s:]/g, ''), fix = v => (upper ? v.toUpperCase() : v);
    q('[data-rows]').innerHTML = results.map(r => row(r.label, fix(r.hex), { match: !!want && r.hex === want })).join('');
    const hit = want ? results.filter(r => r.hex === want).map(r => r.label) : [];
    q('[data-verdict]').innerHTML = !want ? '' : hit.length ? `<span class="tt-good">Matches ${esc(hit.join(', '))}.</span>` : '<span class="tt-bad">It does not match any value shown. Check for a missing character, a space or a line break at the end of the text.</span>';
  };
  async function compute() {
    const mine = ++token, key = f('key').value;
    let bytes; if (mode === 'text') { const t = q('[data-text]').value; if (!t) { results = []; show(); return; } bytes = utf8(t); } else { if (!file) { results = []; show(); return; } if (file.size > MAX_BYTES) { results = []; q('[data-rows]').innerHTML = `<p class="ft-bad">This file is ${kb(file.size)}. The limit is ${kb(MAX_BYTES)}.</p>`; return; } bar.show(`Reading ${file.name}…`); bytes = new Uint8Array(await file.arrayBuffer()); }
    const out = [];
    for (const [i, a] of ALGORITHMS.entries()) {
      if (mode === 'file') { bar.show(`${a.label}…`, i / (ALGORITHMS.length + 1)); await new Promise(r => setTimeout(r, 0)); }
      if (mine !== token) return;
      out.push({ label: key ? `HMAC-${a.label}` : a.label, hex: toHex(key ? await hmac(a.id, utf8(key), bytes) : await a.fn(bytes)) });
    }
    if (!key) { out.push({ label: 'CRC-32', hex: crc32(bytes).toString(16).padStart(8, '0') }); if (mode === 'text') out.push({ label: 'NTLM', hex: toHex(ntlm(q('[data-text]').value)) }); }
    if (mine !== token) return;
    bar.hide(); results = out; show();
  }
  const later = debounce(compute, 120);
  q('[data-text]').addEventListener('input', later); root.querySelector('[name=key]').addEventListener('input', later);
  f('upper').addEventListener('change', show); f('check').addEventListener('input', show);
  q('[data-sample]').addEventListener('click', () => { q('[data-text]').value = 'hello world'; compute(); });
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== mode; }); compute(); }));
  dropzone(q('[data-drop]'), { title: 'Choose a file', hint: 'or drop it here. It is read on this device and never uploaded.', multiple: false, onFiles: fs => { file = fs[0]; compute(); } });
  copyButtons(root);
}
