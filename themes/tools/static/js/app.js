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

// Runs each tool form. The page is complete without this: forms stay hidden and the article's own text is the fallback.
// A tool is /tools/<id>/logic.mjs (export run(data, input)) plus /tools/<id>/data.json; the same files an agent can run.
// Link-driven: every input can be set from the address (?name=value), so a person or a model can share a filled-in view.
const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COLORS = ['#6c8cff', '#4fd1a5', '#f5b84d', '#f0716f', '#b48cff', '#5ccbe0', '#e58fc7', '#9ccc65'];
let uid = 0;

// What the logic returns in result.view is drawn here. Plain SVG and HTML, no libraries.
function drawView(view) {
  if (!view) return '';
  if (view.type === 'checklist') {
    const items = view.items.map(i => `<li class="${i.done ? 'is-done' : 'is-pending'}"><span class="tool-box" aria-hidden="true">${i.done ? '✓' : ''}</span><span>${esc(i.label)}</span><em>${i.done ? 'done' : 'pending'}</em></li>`).join('');
    return `<div class="tool-view"><div class="tool-progress" role="img" aria-label="${view.percent}% done"><span style="width:${view.percent}%"></span></div><ul class="tool-checklist">${items}</ul></div>`;
  }
  if (view.type === 'pie') {
    let angle = -Math.PI / 2; const cx = 100, cy = 100, r = 90;
    const point = a => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
    const paths = view.slices.map((sl, i) => {
      const color = COLORS[i % COLORS.length];
      if (view.slices.length === 1) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`;
      const sweep = 2 * Math.PI * sl.value / view.total, start = angle; angle += sweep;
      return `<path d="M${cx} ${cy} L${point(start)} A${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(angle)} Z" fill="${color}" stroke="var(--ek-surface)" stroke-width="2"/>`;
    }).join('');
    const legend = view.slices.map((sl, i) => `<li><span class="tool-swatch" style="background:${COLORS[i % COLORS.length]}"></span>${esc(sl.label)}<em>${sl.value} · ${sl.percent}%</em></li>`).join('');
    return `<div class="tool-view tool-pie"><svg viewBox="0 0 200 200" role="img" aria-label="Pie chart: ${esc(view.slices.map(x => `${x.label} ${x.percent}%`).join(', '))}">${paths}</svg><ul class="tool-legend">${legend}</ul></div>`;
  }
  if (view.type === 'flow') {
    const nodes = view.steps.map((label, i) => `<li class="tool-step"><span class="tool-step-n">${i + 1}</span>${esc(label)}${view.loops.filter(l => l.from === i + 1).map(l => `<span class="tool-loop-tag">back to ${l.to}</span>`).join('')}</li>`).join('<li class="tool-arrow" aria-hidden="true">→</li>');
    return `<div class="tool-view"><ol class="tool-flow">${nodes}</ol></div>`;
  }
  return '';
}

// Optional text every tool accepts. Empty ones are left out of the page and out of the link.
const SLOTS = [
  { name: 'title', label: 'Title', hint: 'A heading above the result.' },
  { name: 'description', label: 'Description', hint: 'One or two sentences on what this shows.' },
  { name: 'summary', label: 'Summary', hint: 'A headline for the result. Left empty, the tool writes its own.' },
  { name: 'legend', label: 'Legend', hint: 'How to read it, for example "Blue is done".' },
  { name: 'note', label: 'Note', hint: 'A footnote: source, date or caveat.' }
];

async function start(form) {
  const [{ run }, data] = await Promise.all([import(form.dataset.logic), fetch(form.dataset.data).then(r => r.json())]);
  const id = `tool-${++uid}`, query = new URLSearchParams(location.search);
  const field = input => {
    const preset = query.get(input.name) ?? '', fid = `${id}-${esc(input.name)}`;
    if (input.type === 'choices') {
      const picked = new Set(preset.split(',').filter(Boolean));
      const boxes = data[input.from].map(o => `<label class="tool-choice"><input type="checkbox" name="${esc(input.name)}" value="${esc(o.id)}"${picked.has(o.id) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('');
      return `<fieldset class="tool-field"><legend>${esc(input.label)}</legend>${boxes}</fieldset>`;
    }
    const control = input.type === 'textarea'
      ? `<textarea id="${fid}" name="${esc(input.name)}" rows="${input.rows ?? 6}" aria-describedby="${fid}-hint">${esc(preset)}</textarea>`
      : `<input id="${fid}" name="${esc(input.name)}" type="text" value="${esc(preset)}" inputmode="${input.type === 'number' ? 'decimal' : 'text'}" autocomplete="off" aria-describedby="${fid}-hint">`;
    return `<div class="tool-field"><label for="${fid}">${esc(input.label)}</label>${control}${input.hint ? `<p class="tool-hint" id="${fid}-hint">${esc(input.hint)}</p>` : ''}</div>`;
  };
  const optionalOpen = SLOTS.some(slot => query.get(slot.name));
  const optional = `<details class="tool-optional"${optionalOpen ? ' open' : ''}><summary>Optional text</summary>${SLOTS.map(slot => field({ ...slot, type: slot.name === 'title' ? 'text' : 'textarea', rows: 2 })).join('')}</details>`;
  const names = [...data.inputs.map(i => i.name), ...SLOTS.map(slot => slot.name)];
  const example = data.example_link ? `<button type="button" class="article-action" data-example>Load an example</button>` : '';
  // The tool is two things side by side: the controls (small) and the stage (the result, large).
  form.innerHTML = `<div class="sim-controls">${data.inputs.map(field).join('')}${optional}<p class="sim-buttons">${example}<button type="button" class="article-action" data-clear>Clear</button></p></div>`
    + `<div class="sim-stage"><div class="sim-bar"><button type="button" class="article-action" data-copy-view>Copy link</button><button type="button" class="article-action" data-toggle-json aria-pressed="false">JSON</button><span class="tool-copied" role="status"></span></div><div class="tool-out" aria-live="polite"></div><pre class="sim-json" hidden></pre></div>`;
  const out = form.querySelector('.tool-out'), pre = form.querySelector('.sim-json'), copied = form.querySelector('.tool-copied');
  const read = () => Object.fromEntries(names.map(name => {
    const choices = form.querySelectorAll(`input[type=checkbox][name="${name}"]`);
    return [name, choices.length ? [...form.querySelectorAll(`input[name="${name}"]:checked`)].map(b => b.value) : form.elements[name].value];
  }));
  const write = values => {
    for (const name of names) {
      const el = form.elements[name], text = values.get(name) ?? '';
      if (el instanceof RadioNodeList || el?.type === 'checkbox') { const wanted = new Set(text.split(',')); form.querySelectorAll(`input[name="${name}"]`).forEach(b => { b.checked = wanted.has(b.value); }); }
      else if (el) el.value = text;
    }
  };
  const link = input => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(input)) { const text = Array.isArray(v) ? v.join(',') : v; if (text && String(text).trim()) params.set(k, text); }
    const text = params.toString(); return location.origin + location.pathname + (text ? `?${text}` : '');
  };
  // Every slot is optional: nothing is drawn for an empty one, so there is no blank heading or gap.
  const draw = result => {
    const slot = result.slots ?? {};
    const notes = (result.notes ?? []).map(n => `<li>${esc(n)}</li>`).join('');
    if (!result.ok) return `<p class="tool-summary tool-empty">${esc(result.summary)}</p>${notes ? `<ul class="tool-notes">${notes}</ul>` : ''}`;
    const matches = !result.view && result.matches.length ? `<ol class="tool-matches">${result.matches.map(m => `<li><strong>${esc(m.label)}</strong><span>${esc(m.detail)}</span></li>`).join('')}</ol>` : '';
    return `<figure class="tool-figure">`
      + (slot.title ? `<h3 class="tool-fig-title">${esc(slot.title)}</h3>` : '')
      + (slot.description ? `<p class="tool-fig-desc">${esc(slot.description)}</p>` : '')
      + `<p class="tool-summary">${esc(slot.summary ?? result.summary)}</p>`
      + drawView(result.view) + matches
      + (slot.legend ? `<p class="tool-fig-legend">${esc(slot.legend)}</p>` : '')
      + (notes ? `<ul class="tool-notes">${notes}</ul>` : '')
      + (slot.note ? `<figcaption class="tool-fig-note">${esc(slot.note)}</figcaption>` : '')
      + `</figure>`;
  };
  const update = () => {
    const input = read(), result = run(data, input), url = link(input);
    out.innerHTML = draw(result);
    pre.textContent = JSON.stringify(result, null, 2);
    history.replaceState(null, '', url);
    copied.textContent = url.length > 1800 ? 'This link is very long; some apps may cut it off.' : '';
  };
  form.addEventListener('input', update); form.addEventListener('change', update); form.addEventListener('submit', e => e.preventDefault());
  form.querySelector('[data-copy-view]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); copied.textContent = 'Link copied.'; } catch { copied.textContent = 'Copy the address from the browser bar.'; }
    setTimeout(update, 2500);
  });
  form.querySelector('[data-toggle-json]').addEventListener('click', event => { pre.hidden = !pre.hidden; event.currentTarget.setAttribute('aria-pressed', String(!pre.hidden)); });
  form.querySelector('[data-example]')?.addEventListener('click', () => { write(new URLSearchParams(data.example_link)); update(); });
  form.querySelector('[data-clear]').addEventListener('click', () => { write(new URLSearchParams()); update(); form.querySelector('input,textarea')?.focus(); });
  // With nothing in the address, start from the example so the stage is never empty on first open.
  if (data.example_link && ![...names].some(name => query.get(name))) write(new URLSearchParams(data.example_link));
  update(); form.hidden = false;
  document.querySelector('.sim-docs')?.removeAttribute('open');
}
for (const form of document.querySelectorAll('form[data-tool]')) start(form).catch(() => { form.innerHTML = '<p>The tool could not load. The text below has the same information.</p>'; form.hidden = false; });
