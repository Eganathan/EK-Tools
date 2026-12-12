import { esc } from '../_shared/ui.mjs';
import { debounce } from '../_shared/text-ui.mjs';
import { identify } from './logic.mjs';
export function mount(root) {
  root.innerHTML = `<label class="ft-field">Hashes, one on each line <textarea data-in rows="5" spellcheck="false" placeholder="Paste one or more hashes. Nothing is sent anywhere."></textarea></label>
    <p><button type="button" class="ek-btn ek-btn-quiet" data-sample>Try examples</button></p><div data-out aria-live="polite"></div>
    <p class="ft-note">A hash cannot be named for certain, and it cannot be reversed. This only looks at the length, the characters and any prefix, and lists what it could be, the likeliest first. The text stays on this device.</p>`;
  const q = s => root.querySelector(s);
  const draw = () => {
    const lines = q('[data-in]').value.split(/\r?\n/).map(identify).filter(Boolean);
    q('[data-out]').innerHTML = lines.map(r => `<div class="ft-item"><div class="ft-body"><code class="tt-json" style="display:block">${esc(r.text.length > 90 ? r.text.slice(0, 90) + '…' : r.text)}</code>
      <p><strong>${r.kind === 'unknown' ? 'No match' : r.kind === 'hash' ? 'Could be' : `This is a ${esc(r.kind)}`}</strong></p>
      ${r.candidates.length ? `<ul class="ft-facts">${r.candidates.map(c => `<li><b>${esc(c.name)}</b>${c.note ? `: ${esc(c.note)}` : ''}</li>`).join('')}</ul>` : ''}<p class="ft-note">${esc(r.note)}</p></div></div>`).join('');
  };
  q('[data-in]').addEventListener('input', debounce(draw, 100));
  q('[data-sample]').addEventListener('click', () => { q('[data-in]').value = '5d41402abc4b2a76b9719d911017c592\n2aae6c35c94fcfb415dbe95f408b9ce91ee846ed\n$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy\neyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.abcdef'; draw(); });
}
