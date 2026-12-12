// Small helpers for the text tools: a row with a value and a copy button, and a safe way to write results into the page. Nothing here sends anything anywhere.
import { esc } from './ui.mjs';
export const row = (label, value, { match = false, cls = '' } = {}) => `<div class="tt-row${match ? ' is-match' : ''}"><span>${esc(label)}</span><code class="${cls}">${esc(value)}</code><button type="button" class="ek-btn ek-btn-quiet tt-copy" data-copy="${esc(value)}" aria-label="Copy ${esc(label)}">Copy</button></div>`;
// One listener for every copy button inside root (so results can be redrawn freely).
export function copyButtons(root) {
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b || !root.contains(b)) return;
    const old = b.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Press Ctrl+C'; const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    setTimeout(() => { b.textContent = old; }, 1400);
  });
}
export const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
