import { esc, progress } from '../_shared/ui.mjs';
import { row, copyButtons } from '../_shared/text-ui.mjs';
import { bcryptHash, bcryptCheck, truncates, MAX_COST } from './logic.mjs';
export function mount(root) {
  root.innerHTML = `
    <div class="tt-tabs" role="group" aria-label="What to do"><button type="button" class="ek-btn ek-btn-quiet" data-tab="make" aria-pressed="true">Make a hash</button><button type="button" class="ek-btn ek-btn-quiet" data-tab="check" aria-pressed="false">Check a password</button></div>
    <form data-form novalidate><fieldset class="ft-opts" style="margin-top:12px">
      <label>Password <input type="password" name="pw" autocomplete="off" spellcheck="false"></label>
      <label class="ft-check"><input type="checkbox" name="show"> Show it</label>
      <label data-for="make">Cost (work factor) <select name="cost">${Array.from({ length: MAX_COST - 3 }, (_, i) => i + 4).map(c => `<option${c === 10 ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label data-for="make">Form <select name="version"><option value="2b">$2b$ (standard)</option><option value="2y">$2y$ (Apache htpasswd, PHP)</option><option value="2a">$2a$ (older)</option></select></label>
      <label data-for="check" hidden>Hash to check against <input type="text" name="hash" autocomplete="off" spellcheck="false" placeholder="$2b$10$…"></label></fieldset>
    <p><button type="submit" class="ek-btn" data-go>Make the hash</button> <span class="ft-status" data-status role="status" aria-live="polite"></span></p></form>
    <div class="tt-rows" data-out aria-live="polite"></div>
    <p class="ft-note">The password and the hash stay on this device: they are not sent, saved or put in the address. Each step up in cost doubles the time, which is the point: it makes guessing slow. A cost of 10 to 12 is usual today; higher costs can take many seconds in a browser. bcrypt only reads the first 72 bytes of a password, and each hash has its own random salt, so the same password gives a different hash each time and the check reads the salt from the hash.</p>`;
  const q = s => root.querySelector(s), f = n => root.querySelector(`[name="${n}"]`), bar = progress(q('[data-out]').parentElement);
  let mode = 'make', busy = false;
  const setMode = m => { mode = m; root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.tab === m))); root.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== m; }); q('[data-go]').textContent = m === 'make' ? 'Make the hash' : 'Check the password'; q('[data-out]').innerHTML = ''; q('[data-status]').textContent = ''; };
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.tab)));
  f('show').addEventListener('change', () => { f('pw').type = f('show').checked ? 'text' : 'password'; });
  q('[data-form]').addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return; busy = true; const out = q('[data-out]'); out.innerHTML = ''; q('[data-go]').disabled = true;
    try {
      const pw = f('pw').value, warn = truncates(pw) ? '<p class="tt-warn">⚠ This password is longer than 72 bytes. bcrypt ignores everything after the first 72.</p>' : '';
      const start = performance.now(), tick = fr => bar.show(mode === 'make' ? 'Working out the hash…' : 'Checking…', fr);
      if (mode === 'make') { const h = await bcryptHash(pw, { cost: Number(f('cost').value), version: f('version').value }, tick); out.innerHTML = row('Hash', h, { cls: 'tt-pass' }) + warn; q('[data-status]').textContent = `Done in ${((performance.now() - start) / 1000).toFixed(1)} s.`; }
      else { const ok = await bcryptCheck(pw, f('hash').value, tick); out.innerHTML = (ok ? '<p class="tt-good"><strong>✓ The password matches the hash.</strong></p>' : '<p class="tt-bad"><strong>✗ The password does not match this hash.</strong></p>') + warn; q('[data-status]').textContent = `Done in ${((performance.now() - start) / 1000).toFixed(1)} s.`; }
    } catch (err) { out.innerHTML = `<p class="ft-bad">${esc(err.message)}</p>`; q('[data-status]').textContent = ''; }
    bar.hide(); busy = false; q('[data-go]').disabled = false;
  });
  copyButtons(root);
}
