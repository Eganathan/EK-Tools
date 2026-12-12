import { esc } from '../_shared/ui.mjs';
import { row, copyButtons } from '../_shared/text-ui.mjs';
import { generate, pool, entropyBits, strength } from './logic.mjs';
const PRESETS = { password: {}, token: { symbols: false }, hex: { custom: '0123456789abcdef' }, pin: { custom: '0123456789' }, words: { symbols: false, upper: false } };
export function mount(root) {
  root.innerHTML = `<fieldset class="ft-opts">
      <label>Kind <select name="preset"><option value="password">Password</option><option value="token">Token (letters and digits)</option><option value="hex">Hex token</option><option value="pin">PIN (digits)</option></select></label>
      <label>Length <input type="number" name="length" min="1" max="256" value="20"></label><label>How many <input type="number" name="count" min="1" max="20" value="5"></label>
      <label class="ft-check"><input type="checkbox" name="lower" checked> a–z</label><label class="ft-check"><input type="checkbox" name="upper" checked> A–Z</label><label class="ft-check"><input type="checkbox" name="digits" checked> 0–9</label><label class="ft-check"><input type="checkbox" name="symbols" checked> Symbols</label>
      <label class="ft-check"><input type="checkbox" name="ambiguous"> Keep look-alikes (l, 1, I, O, 0)</label><label>Leave out these characters <input type="text" name="exclude" autocomplete="off" spellcheck="false" placeholder="for example &quot; ' \\"></label></fieldset>
    <p><button type="button" class="ek-btn" data-go>Make new ones</button> <span class="ft-status" data-meta role="status" aria-live="polite"></span></p>
    <div class="tt-meter" aria-hidden="true"><span data-bar style="width:0"></span></div><div class="tt-rows" data-rows></div>
    <p class="ft-note">Made on this device with the browser's secure random generator, and never sent, saved or put in the address. Every character is equally likely, and each kind you choose appears at least once. The strength is worked out from the length and the number of characters to choose from, so it assumes the password is random: do not use it to judge a password you made up yourself.</p>`;
  const q = s => root.querySelector(s), f = n => root.querySelector(`[name="${n}"]`);
  const opts = () => { const p = f('preset').value, base = { length: Number(f('length').value), lower: f('lower').checked, upper: f('upper').checked, digits: f('digits').checked, symbols: f('symbols').checked, ambiguous: f('ambiguous').checked, exclude: f('exclude').value }; return { ...base, ...(p === 'hex' || p === 'pin' ? { custom: PRESETS[p].custom, ambiguous: true } : {}) }; };
  function draw() {
    const o = opts(), n = Math.min(20, Math.max(1, Number(f('count').value) || 1));
    try {
      const list = Array.from({ length: n }, () => generate(o)), size = pool(o).length, bits = entropyBits(o.length, size), s = strength(bits);
      q('[data-rows]').innerHTML = list.map((p, i) => row(`#${i + 1}`, p, { cls: 'tt-pass' })).join('');
      q('[data-meta]').textContent = `${s.label}: about ${Math.floor(bits)} bits, from ${size} possible characters.`; q('[data-bar]').style.width = `${Math.min(100, Math.round(bits / 1.28))}%`;
    } catch (e) { q('[data-rows]').innerHTML = `<p class="ft-bad">${esc(e.message)}</p>`; q('[data-meta]').textContent = ''; q('[data-bar]').style.width = '0'; }
  }
  f('preset').addEventListener('change', () => { const p = f('preset').value, hexy = p === 'hex' || p === 'pin'; for (const k of ['lower', 'upper', 'digits', 'symbols', 'ambiguous']) { f(k).disabled = hexy; } if (!hexy) { f('symbols').checked = p === 'password'; f('lower').checked = f('upper').checked = f('digits').checked = true; } f('length').value = p === 'pin' ? 6 : p === 'hex' ? 32 : p === 'token' ? 32 : 20; draw(); });
  root.querySelector('fieldset').addEventListener('input', draw); q('[data-go]').addEventListener('click', draw); copyButtons(root); draw();
}
