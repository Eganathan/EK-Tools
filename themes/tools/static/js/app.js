(() => {
  document.querySelectorAll('[data-enhanced]').forEach(element => { element.hidden = false; });
  const panels = [...document.querySelectorAll('[data-area-panel]')];

  // Search works inside one scope: an area panel on the landing page, or the whole page on a collection page.
  const initSearch = root => {
    const input = root.querySelector('[data-search]');
    if (!input) return;
    const cards = [...root.querySelectorAll('[data-reference]')];
    const groups = [...root.querySelectorAll('.reference-group')];
    const bar = root.querySelector('.library-toolbar');
    const word = n => (n === 1 ? (bar?.dataset.nounOne || 'reference') : (bar?.dataset.noun || 'references'));
    const update = () => {
      const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      let count = 0;
      cards.forEach(card => {
        card.hidden = !terms.every(term => card.dataset.searchText.toLowerCase().includes(term));
        if (!card.hidden) count++;
      });
      groups.forEach(group => {
        const visible = [...group.querySelectorAll('[data-reference]')].filter(card => !card.hidden).length;
        group.hidden = visible === 0;
        const label = group.querySelector('[data-group-count]');
        if (label) label.textContent = `${visible} ${word(visible)}`;
      });
      const result = root.querySelector('[data-results]');
      if (result) result.textContent = `${count} ${word(count)}${terms.length ? ' found' : ''}`;
      const empty = root.querySelector('[data-empty]');
      if (empty) empty.hidden = count > 0;
    };
    input.addEventListener('input', update);
    root.querySelector('[data-reset]')?.addEventListener('click', () => { input.value = ''; update(); input.focus(); });
    update();
  };
  (panels.length ? panels : [document]).forEach(initSearch);
})();

// Runs each tool form. The page is complete without this: forms stay hidden and the article's own table is the fallback.
// A tool is /tools/<id>/logic.mjs (export run(data, input)) plus /tools/<id>/data.json; the same files an agent can run.
const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let uid = 0;
async function start(form) {
  const [{ run }, data] = await Promise.all([import(form.dataset.logic), fetch(form.dataset.data).then(r => r.json())]);
  const id = `tool-${++uid}`;
  const fields = data.inputs.map(input => {
    if (input.type === 'choices') {
      const boxes = data[input.from].map(o => `<label class="tool-choice"><input type="checkbox" name="${esc(input.name)}" value="${esc(o.id)}"><span>${esc(o.label)}</span></label>`).join('');
      return `<fieldset class="tool-field"><legend>${esc(input.label)}</legend>${boxes}</fieldset>`;
    }
    return `<div class="tool-field"><label for="${id}-${esc(input.name)}">${esc(input.label)}</label><input id="${id}-${esc(input.name)}" name="${esc(input.name)}" type="text" inputmode="${input.type === 'number' ? 'decimal' : 'text'}" autocomplete="off" aria-describedby="${id}-hint">${input.hint ? `<p class="tool-hint" id="${id}-hint">${esc(input.hint)}</p>` : ''}</div>`;
  }).join('');
  form.innerHTML = `<h3 class="tool-title">${esc(data.title)}</h3>${fields}<div class="tool-out" aria-live="polite"></div><details class="tool-json"><summary>Result as JSON (what an agent receives)</summary><pre></pre></details>`;
  const out = form.querySelector('.tool-out'), pre = form.querySelector('pre');
  const read = () => Object.fromEntries(data.inputs.map(i => [i.name, i.type === 'choices'
    ? [...form.querySelectorAll(`input[name="${i.name}"]:checked`)].map(b => b.value) : form.elements[i.name].value]));
  const update = () => {
    const result = run(data, read());
    out.innerHTML = `<p class="tool-summary${result.ok ? '' : ' tool-empty'}">${esc(result.summary)}</p>` + (result.matches.length ? `<ol class="tool-matches">${result.matches.map(m => `<li><strong>${esc(m.label)}</strong><span>${esc(m.detail)}</span></li>`).join('')}</ol>` : '');
    pre.textContent = JSON.stringify(result, null, 2);
  };
  form.addEventListener('input', update); form.addEventListener('change', update); form.addEventListener('submit', e => e.preventDefault());
  update(); form.hidden = false;
}
for (const form of document.querySelectorAll('form[data-tool]')) start(form).catch(() => { form.innerHTML = '<p>The tool could not load. The table in the article has the same answers.</p>'; form.hidden = false; });
