// The page every text converter uses. A tool gives it `meta` (what to ask for, and whether the input is open or secret) and `run(input)`; the page builds the form,
// runs the tool as you type, and shows each result with a copy button. Nothing is sent anywhere, and nothing goes in the address (Browser Tool Spec B-1, B-19).
//
//   meta = { id, access: 'open' | 'secret', inputs: [{ name, label, type: 'textarea'|'text'|'select'|'number'|'checkbox', options?, default?, rows?, placeholder?, secret? }], sample: { name: value, ... } }
//   an input may have `when: { otherInput: [values] }` to show only when that other input has one of those values; an output may have `svg` (a picture the tool itself drew).
//   meta.manual: true runs only when the button (meta.action) is pressed, not on every change.
//   meta.regenerate: true adds a "Make new ones" button, for tools whose answer is random.
//   run(input) -> { ok, summary?, outputs: [{ label, value, note? }], notes?: [] }   (it may be async)
import { esc } from './ui.mjs';
import { row, copyButtons, debounce } from './text-ui.mjs';

export function mountConverter(root, { meta, run }) {
  const big = meta.inputs.filter(i => i.type === 'textarea'), small = meta.inputs.filter(i => i.type !== 'textarea');
  const when = i => (i.when ? ` data-when='${esc(JSON.stringify(i.when))}'` : '');
  const field = i => {
    const id = `${meta.id}-${i.name}`;
    if (i.type === 'textarea') return `<label class="ft-field" for="${id}"${when(i)}>${esc(i.label)}<textarea id="${id}" name="${i.name}" rows="${i.rows ?? 5}" spellcheck="false" autocomplete="off" placeholder="${esc(i.placeholder ?? '')}">${esc(i.default ?? '')}</textarea></label>`;
    if (i.type === 'select') return `<label${when(i)}>${esc(i.label)} <select name="${i.name}">${i.options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(i.default) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></label>`;
    if (i.type === 'checkbox') return `<label class="ft-check"${when(i)}><input type="checkbox" name="${i.name}"${i.default ? ' checked' : ''}> ${esc(i.label)}</label>`;
    return `<label${when(i)}>${esc(i.label)} <input type="${i.secret ? 'password' : i.type === 'number' ? 'number' : 'text'}" name="${i.name}" value="${esc(i.default ?? '')}" autocomplete="off" spellcheck="false" placeholder="${esc(i.placeholder ?? '')}"></label>`;
  };
  root.innerHTML = `<form data-form novalidate>${big.map(field).join('')}${small.length ? `<fieldset class="ft-opts">${small.map(field).join('')}</fieldset>` : ''}</form>
    <p>${meta.regenerate || meta.manual ? `<button type="button" class="ek-btn" data-again>${esc(meta.action ?? 'Make new ones')}</button> ` : ''}${meta.sample ? '<button type="button" class="ek-btn ek-btn-quiet" data-sample>Try an example</button>' : ''}</p>
    <p class="ft-status" data-status role="status" aria-live="polite"></p><div class="tt-rows" data-out aria-live="polite"></div>`;
  const q = s => root.querySelector(s), form = q('[data-form]');
  const read = () => Object.fromEntries(meta.inputs.map(i => { const el = form.elements[i.name]; return [i.name, i.type === 'checkbox' ? el.checked : i.type === 'number' ? el.value : el.value]; }));
  const sync = () => { const v = read(); form.querySelectorAll('[data-when]').forEach(l => { const w = JSON.parse(l.dataset.when); l.hidden = !Object.entries(w).every(([k, ok]) => ok.includes(v[k])); }); };
  let token = 0;
  async function go() {
    sync();
    const mine = ++token; let r;
    try { r = await run(read()); } catch (e) { r = { ok: false, summary: e?.message || 'Something went wrong.' }; }
    if (mine !== token) return;
    q('[data-status]').innerHTML = r.ok ? `<span class="tt-good">${esc(r.summary ?? '')}</span>` : r.summary ? `<span class="tt-bad">${esc(r.summary)}</span>` : '';
    q('[data-out]').innerHTML = r.ok ? (r.outputs ?? []).map(o => (o.svg ? `<figure class="tt-figure"><div role="img" aria-label="${esc(o.label)}: ${esc(o.value)}">${o.svg}</div></figure>` : '') + row(o.label, o.value) + (o.note ? `<p class="ft-note" style="margin:-4px 0 4px">${esc(o.note)}</p>` : '')).join('') + (r.notes ?? []).map(n => `<p class="ft-note">${esc(n)}</p>`).join('') : '';
  }
  const later = debounce(go, 120);
  if (!meta.manual) { form.addEventListener('input', later); form.addEventListener('change', later); }   // a slow or random job (a key pair, password-based encryption) runs only when the button is pressed
  form.addEventListener('submit', e => { e.preventDefault(); go(); });
  q('[data-again]')?.addEventListener('click', go);
  q('[data-sample]')?.addEventListener('click', () => { for (const [k, v] of Object.entries(meta.sample)) { const el = form.elements[k]; if (el) { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; } } go(); });
  copyButtons(root); if (meta.manual) q('[data-status]').textContent = `Press "${meta.action ?? 'Make new ones'}" when you are ready.`; else go();
}
