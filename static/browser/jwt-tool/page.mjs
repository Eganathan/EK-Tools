import { esc } from '../_shared/ui.mjs';
import { row, copyButtons, debounce } from '../_shared/text-ui.mjs';
import { decodeJwt, verifyJwt, signJwt, ALGS } from './logic.mjs';
const SAMPLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
export function mount(root) {
  root.innerHTML = `
    <div class="tt-tabs" role="group" aria-label="What to do"><button type="button" class="ek-btn ek-btn-quiet" data-tab="read" aria-pressed="true">Read and check a token</button><button type="button" class="ek-btn ek-btn-quiet" data-tab="make" aria-pressed="false">Make a token</button></div>
    <div data-pane="read"><label class="ft-field" style="margin-top:12px">Token <textarea data-token rows="4" spellcheck="false" placeholder="Paste a token: three parts separated by dots, such as eyJhbGci…"></textarea></label>
      <p><button type="button" class="ek-btn ek-btn-quiet" data-sample>Try an example</button></p><div data-decoded aria-live="polite"></div>
      <div data-verify hidden><label class="ft-field"><span data-keylabel>Secret</span> <textarea data-key rows="3" spellcheck="false" autocomplete="off"></textarea></label>
        <label class="ft-check" style="display:flex;gap:8px;margin:6px 0" data-b64row><input type="checkbox" data-b64> The secret is written in base64</label><p data-verdict role="status" aria-live="polite"></p></div></div>
    <div data-pane="make" hidden><fieldset class="ft-opts"><label>Algorithm <select data-alg><option>HS256</option><option>HS384</option><option>HS512</option></select></label>
      <label>Secret <input type="password" data-secret autocomplete="off" spellcheck="false"></label></fieldset>
      <label class="ft-field">Payload (JSON) <textarea data-payload rows="6" spellcheck="false"></textarea></label>
      <p><button type="button" class="ek-btn" data-sign>Make the token</button></p><p class="ft-bad" data-err></p><div class="tt-rows" data-made></div></div>
    <p class="ft-note">The token and the secret stay on this device: they are not sent, saved or put in the address. Reading a token does not check it: anyone can write a token that says anything, so only a valid signature from a key you trust means something. This tool makes tokens with a shared secret (HS256, HS384, HS512) and checks all of HS, RS, PS and ES.</p>`;
  const q = s => root.querySelector(s); let tab = 'read';
  q('[data-payload]').value = JSON.stringify({ sub: '1234567890', name: 'Example', iat: Math.floor(Date.now() / 1000) }, null, 2);
  const json = o => `<pre class="tt-json">${esc(JSON.stringify(o, null, 2))}</pre>`;
  async function read() {
    const t = decodeJwt(q('[data-token]').value), out = q('[data-decoded]');
    if (!q('[data-token]').value.trim()) { out.innerHTML = ''; q('[data-verify]').hidden = true; return; }
    if (!t.ok) { out.innerHTML = `<p class="ft-bad">${esc(t.errors[0])}</p>`; q('[data-verify]').hidden = true; return; }
    out.innerHTML = `<h3>Header</h3>${json(t.header)}<h3>Payload</h3>${json(t.payload)}${t.times.length ? `<dl class="tt-kv">${t.times.map(x => `<dt>${esc(x.label)}</dt><dd>${esc(x.iso || String(x.value))}, ${esc(x.relative)}</dd>`).join('')}</dl>` : ''}${t.warnings.map(w => `<p class="tt-warn">⚠ ${esc(w)}</p>`).join('')}`;
    const kind = ALGS[t.alg]?.kind, v = q('[data-verify]'); v.hidden = !kind;
    q('[data-keylabel]').textContent = kind === 'hmac' ? 'Secret (the shared secret this token was signed with)' : 'Public key (PEM "BEGIN PUBLIC KEY", or JWK)'; q('[data-b64row]').hidden = kind !== 'hmac';
    if (kind) await check();
  }
  async function check() {
    const r = await verifyJwt(q('[data-token]').value, q('[data-key]').value, { secretIsBase64: q('[data-b64]').checked });
    q('[data-verdict]').innerHTML = (r.valid === true ? `<strong class="tt-good">✓ ${esc(r.reason)}</strong>` : r.valid === false ? `<strong class="tt-bad">✗ ${esc(r.reason)}</strong>` : `<span class="ft-status">${esc(r.reason)}</span>`) + (r.warning ? `<br><span class="tt-warn">⚠ ${esc(r.warning)}</span>` : '');
  }
  q('[data-token]').addEventListener('input', debounce(read, 150)); q('[data-key]').addEventListener('input', debounce(check, 150)); q('[data-b64]').addEventListener('change', check);
  q('[data-sample]').addEventListener('click', () => { q('[data-token]').value = SAMPLE; q('[data-key]').value = 'your-256-bit-secret'; read(); });
  q('[data-sign]').addEventListener('click', async () => {
    q('[data-err]').textContent = ''; q('[data-made]').innerHTML = '';
    try { const token = await signJwt({ alg: q('[data-alg]').value, typ: 'JWT' }, q('[data-payload]').value, q('[data-secret]').value); q('[data-made]').innerHTML = row('Token', token, { cls: 'tt-pass' }); }
    catch (e) { q('[data-err]').textContent = e.message; }
  });
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== tab; }); }));
  copyButtons(root);
}
