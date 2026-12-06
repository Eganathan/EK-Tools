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
// Link-driven: every input can be set from the address. The data goes after # (it never reaches a server); ?name=value also works.
// mode=present shows only the result, large: for reports, screenshots and links a model hands you.
const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COLORS = ['#6c8cff', '#4fd1a5', '#f5b84d', '#f0716f', '#b48cff', '#5ccbe0', '#e58fc7', '#9ccc65'];
const STATUS_MARK = { done: '✓', doing: '~', blocked: '!', pending: '' };
let uid = 0;

// The address: ?a=b first, then #a=b on top. The fragment is what the tool writes.
function readAddress() {
  const params = new URLSearchParams(location.search);
  for (const [key, value] of new URLSearchParams(location.hash.slice(1))) params.set(key, value);
  return params;
}

// What the logic returns in result.view is drawn here. Plain SVG and HTML, no libraries.
function drawView(view) {
  if (!view) return '';
  if (view.type === 'checklist') {
    const items = view.items.map(i => `<li class="is-${i.status}"><span class="tool-box" aria-hidden="true">${STATUS_MARK[i.status]}</span><span class="tool-item">${esc(i.label)}</span><em>${i.status === 'doing' ? 'in progress' : i.status}</em></li>`).join('');
    const legend = view.legend.length > 1 ? `<ul class="tool-key" aria-label="Legend">${view.legend.map(l => `<li class="is-${l.status}"><span class="tool-box" aria-hidden="true">${STATUS_MARK[l.status]}</span>${esc(l.label)}<em>${l.count}</em></li>`).join('')}</ul>` : '';
    return `<div class="tool-view"><div class="tool-progress" role="img" aria-label="${view.percent}% done"><span style="width:${view.percent}%"></span></div>${legend}<ul class="tool-checklist">${items}</ul></div>`;
  }
  if (view.type === 'pie') {
    let angle = -Math.PI / 2; const cx = 100, cy = 100, r = 90;
    const point = a => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
    const paths = view.slices.map((sl, i) => {
      const color = COLORS[i % COLORS.length], tip = `${sl.label}: ${sl.value} (${sl.percent}%)`;
      const attrs = `class="tool-slice" data-i="${i}" tabindex="0" fill="${color}" stroke="var(--ek-surface)" stroke-width="2" aria-label="${esc(tip)}"`;
      if (view.slices.length === 1) return `<circle cx="${cx}" cy="${cy}" r="${r}" data-mx="100" data-my="100" ${attrs}/>`;
      const sweep = 2 * Math.PI * sl.value / view.total, start = angle; angle += sweep;
      const mid = start + sweep / 2, at = `data-mx="${(cx + 0.55 * r * Math.cos(mid)).toFixed(1)}" data-my="${(cy + 0.55 * r * Math.sin(mid)).toFixed(1)}"`;
      return `<path d="M${cx} ${cy} L${point(start)} A${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(angle)} Z" ${at} ${attrs}/>`;
    }).join('');
    const legend = view.slices.map((sl, i) => `<li data-i="${i}" tabindex="0"><span class="tool-swatch" style="background:${COLORS[i % COLORS.length]}"></span><span class="tool-legend-name">${esc(sl.label)}</span><span class="tool-legend-bar"><span style="width:${sl.percent}%;background:${COLORS[i % COLORS.length]}"></span></span><em>${sl.value} · ${sl.percent}%</em></li>`).join('');
    return `<div class="tool-view tool-pie"><div class="tool-pie-art"><svg viewBox="0 0 200 200" role="img" aria-label="Pie chart: ${esc(view.slices.map(x => `${x.label} ${x.percent}%`).join(', '))}">${paths}</svg><div class="tool-tip" role="tooltip" hidden></div></div><ul class="tool-legend">${legend}</ul></div>`;
  }
  if (view.type === 'flow') {
    const nodes = view.steps.map((label, i) => `<li class="tool-step"><span class="tool-step-n">${i + 1}</span>${esc(label)}${view.loops.filter(l => l.from === i + 1).map(l => `<span class="tool-loop-tag">back to ${l.to}</span>`).join('')}</li>`).join('<li class="tool-arrow" aria-hidden="true">→</li>');
    return `<div class="tool-view"><ol class="tool-flow">${nodes}</ol></div>`;
  }
  return '';
}

// The same result as plain Markdown, to paste into a chat or a document.
function toMarkdown(result) {
  const slot = result.slots ?? {}, view = result.view, lines = [];
  if (slot.title) lines.push(`## ${slot.title}`, '');
  if (slot.description) lines.push(slot.description, '');
  lines.push(`**${slot.summary ?? result.summary}**`, '');
  if (view?.type === 'checklist') view.items.forEach(i => lines.push(`- [${{ done: 'x', doing: '~', blocked: '!', pending: ' ' }[i.status]}] ${i.label}`));
  else if (view?.type === 'pie') { lines.push('| Name | Value | Share |', '|---|---|---|'); view.slices.forEach(x => lines.push(`| ${x.label} | ${x.value} | ${x.percent}% |`)); }
  else if (view?.type === 'flow') view.steps.forEach((t, i) => lines.push(`${i + 1}. ${t}${view.loops.filter(l => l.from === i + 1).map(l => ` (back to step ${l.to})`).join('')}`));
  else result.matches.forEach((m, i) => lines.push(`${i + 1}. **${m.label}**: ${m.detail}`));
  if (slot.legend) lines.push('', `_${slot.legend}_`);
  if (slot.note) lines.push('', `> ${slot.note}`);
  return lines.join('\n').trim() + '\n';
}

// The figure as an image. The figure is serialised into an SVG, drawn on a canvas and saved as PNG; if the browser
// refuses the canvas, the SVG itself is saved instead.
async function figureImage(figure, stage) {
  const box = figure.getBoundingClientRect(), pad = 24, width = Math.ceil(Math.max(box.width, 420)) + pad * 2, height = Math.ceil(box.height) + pad * 2;
  const style = getComputedStyle(stage ?? figure), pick = name => style.getPropertyValue(name).trim();
  const surface = style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)' ? style.backgroundColor : (pick('--ek-surface') || '#151e2f'), ink = style.color || pick('--ek-text');
  const css = [...document.styleSheets].flatMap(sheet => { try { return [...sheet.cssRules]; } catch { return []; } }).filter(rule => /\.tool-/.test(rule.cssText)).map(rule => rule.cssText).join('\n');
  const vars = ['--ek-bg', '--ek-surface', '--ek-text', '--ek-muted', '--ek-border', '--ek-accent'].map(name => `${name}:${pick(name)}`).join(';');
  const inner = new XMLSerializer().serializeToString(figure);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="${vars};box-sizing:border-box;width:${width}px;padding:${pad}px;background:${surface};color:${ink};font:16px/1.5 system-ui,sans-serif"><style>${css}</style>${inner}</div></foreignObject></svg>`;
  try {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = width * 2; canvas.height = height * 2;
    const g = canvas.getContext('2d'); g.scale(2, 2); g.drawImage(img, 0, 0);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    if (blob) return { blob, name: 'tool.png' };
  } catch { /* fall through to SVG */ }
  return { blob: new Blob([svg], { type: 'image/svg+xml' }), name: 'tool.svg' };
}
const save = ({ blob, name }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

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
  const id = `tool-${++uid}`, query = readAddress(), present = query.get('mode') === 'present';
  document.documentElement.classList.toggle('sim-present', present);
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
  const btn = (attr, text, title) => `<button type="button" class="article-action" ${attr} title="${esc(title)}">${text}</button>`;
  // The tool is two things: the stage (the result, large) and the controls (small).
  form.innerHTML = `<div class="sim-controls">${data.inputs.map(field).join('')}${optional}<p class="sim-buttons">${example}<button type="button" class="article-action" data-clear>Clear</button></p></div>`
    + `<div class="sim-stage"><div class="sim-bar">${btn('data-copy-view', 'Link', 'Copy a link to this editable view')}${btn('data-copy-present', 'Present', 'Copy a link that shows only the result')}${btn('data-copy-md', 'Markdown', 'Copy the result as Markdown')}${btn('data-png', 'Image', 'Save the result as a PNG image')}${btn('data-toggle-json aria-pressed="false"', 'JSON', 'Show what a model receives')}<span class="tool-copied" role="status"></span><a class="sim-open" href="#" data-open-full hidden>Open the full tool ↗</a></div><div class="tool-out" aria-live="polite"></div><pre class="sim-json" hidden></pre></div>`;
  const out = form.querySelector('.tool-out'), pre = form.querySelector('.sim-json'), copied = form.querySelector('.tool-copied');
  let last = null;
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
  // The data goes after # so it stays in the browser. mode=present is kept as it is.
  const link = (input, withMode) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(input)) { const text = Array.isArray(v) ? v.join(',') : v; if (text && String(text).trim()) params.set(k, text); }
    if (withMode) params.set('mode', withMode);
    const text = params.toString(); return location.origin + location.pathname + (text ? `#${text}` : '');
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
    const input = read(); last = run(data, input);
    out.innerHTML = draw(last);
    pre.textContent = JSON.stringify(last, null, 2);
    history.replaceState(null, '', link(input, present ? 'present' : ''));
    form.querySelector('[data-open-full]').href = link(input);
    copied.textContent = link(input).length > 1800 ? 'This link is very long; some apps may cut it off.' : '';
  };
  const say = (text) => { copied.textContent = text; setTimeout(update, 2500); };
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say('Copy failed: your browser blocked the clipboard.'); } };
  form.addEventListener('input', update); form.addEventListener('change', update); form.addEventListener('submit', e => e.preventDefault());
  form.querySelector('[data-copy-view]').addEventListener('click', () => copy(link(read()), 'Link copied.'));
  form.querySelector('[data-copy-present]').addEventListener('click', () => copy(link(read(), 'present'), 'Present link copied.'));
  form.querySelector('[data-copy-md]').addEventListener('click', () => last?.ok ? copy(toMarkdown(last), 'Markdown copied.') : say('Nothing to copy yet.'));
  form.querySelector('[data-png]').addEventListener('click', async () => { const figure = out.querySelector('.tool-figure'); if (!figure) return say('Nothing to save yet.'); const file = await figureImage(figure, form.querySelector('.sim-stage')); save(file); say(file.name === 'tool.png' ? 'Image saved.' : 'Saved as SVG (your browser blocked PNG).'); });
  form.querySelector('[data-toggle-json]').addEventListener('click', event => { pre.hidden = !pre.hidden; event.currentTarget.setAttribute('aria-pressed', String(!pre.hidden)); });
  form.querySelector('[data-example]')?.addEventListener('click', () => { write(new URLSearchParams(data.example_link)); update(); });
  form.querySelector('[data-clear]').addEventListener('click', () => { write(new URLSearchParams()); update(); form.querySelector('input,textarea')?.focus(); });
  // Pie: hovering or focusing a slice or a legend row lights up both and shows the detail.
  const lightUp = index => {
    const art = out.querySelector('.tool-pie'); if (!art) return;
    art.classList.toggle('is-lit', index !== null);
    art.querySelectorAll('[data-i]').forEach(el => el.classList.toggle('is-active', index !== null && Number(el.dataset.i) === index));
    const tip = art.querySelector('.tool-tip');
    if (index === null) { tip.hidden = true; return; }
    const slice = art.querySelector(`.tool-slice[data-i="${index}"]`), svg = art.querySelector('svg'), box = svg.getBoundingClientRect();
    tip.textContent = slice?.getAttribute('aria-label') ?? '';
    tip.style.left = `${(Number(slice.dataset.mx) / 200) * box.width}px`; tip.style.top = `${(Number(slice.dataset.my) / 200) * box.height}px`;
    tip.hidden = false;
  };
  const target = event => { const el = event.target.closest?.('[data-i]'); return el ? Number(el.dataset.i) : null; };
  for (const type of ['pointerover', 'focusin']) out.addEventListener(type, event => { const i = target(event); if (i !== null) lightUp(i); });
  for (const type of ['pointerout', 'focusout']) out.addEventListener(type, event => { if (target(event) !== null) lightUp(null); });
  // With nothing in the address, start from the example so the stage is never empty on first open.
  if (data.example_link && !names.some(name => query.get(name))) write(new URLSearchParams(data.example_link));
  update(); form.hidden = false;
  form.querySelector('[data-open-full]').hidden = !present;
}
for (const form of document.querySelectorAll('form[data-tool]')) start(form).catch(() => { form.innerHTML = '<p>The tool could not load. The text beside it has the same information.</p>'; form.hidden = false; });

// Copy-icon buttons in the article: copy the full address of a link, built from this page's own origin.
document.addEventListener('click', async event => {
  const button = event.target.closest?.('[data-copy-url]'); if (!button) return;
  try { await navigator.clipboard.writeText(new URL(button.dataset.copyUrl, location.origin).href); button.classList.add('is-copied'); button.title = 'Copied'; }
  catch { button.title = 'Copy failed: your browser blocked the clipboard'; }
  setTimeout(() => { button.classList.remove('is-copied'); button.title = 'Copy link'; }, 1800);
});
