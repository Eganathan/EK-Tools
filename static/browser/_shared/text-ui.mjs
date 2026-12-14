// Small helpers for the text tools: a row with a value and a copy button, and a safe way to write results into the page. Nothing here sends anything anywhere.
import { esc } from './ui.mjs';
export const row = (label, value, { match = false, cls = '' } = {}) => `<div class="tt-row${match ? ' is-match' : ''}"><span>${esc(label)}</span><code class="${cls}">${esc(value)}</code><button type="button" class="ek-btn ek-btn-quiet tt-copy" data-copy="${esc(value)}" aria-label="Copy ${esc(label)}">Copy</button></div>`;
// A whole document as a result: the name and buttons on top, the text under them at full width.
export const blockRow = ({ label, value, download }) => `<div class="tt-row is-block"><span>${esc(label)}</span><code>${esc(value)}</code><div class="tt-actions">${download ? `<button type="button" class="ek-btn ek-btn-quiet" data-download="${esc(download)}">Download</button>` : ''}<button type="button" class="ek-btn ek-btn-quiet tt-copy" data-copy="${esc(value)}" aria-label="Copy ${esc(label)}">Copy</button></div></div>`;
// Saves the text shown in the same row as a file made here, on the device.
export function downloadButtons(root) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-download]'); if (!b || !root.contains(b)) return;
    const address = URL.createObjectURL(new Blob([b.closest('.tt-row').querySelector('code').textContent], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = address; link.download = b.dataset.download; link.click();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  });
}
// One listener for every copy button inside root (so results can be redrawn freely).
export function copyButtons(root) {
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b || !root.contains(b)) return;
    const old = b.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Press Ctrl+C'; const r = document.createRange(); r.selectNodeContents(b.closest('.tt-row').querySelector('code')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    setTimeout(() => { b.textContent = old; }, 1400);
  });
}
export const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
