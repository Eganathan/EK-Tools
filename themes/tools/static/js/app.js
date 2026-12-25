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
let formatHelper = { esc, safeUrl: u => (/^(https?:\/\/|mailto:)/i.test(String(u ?? '').trim()) ? String(u).trim() : ''), renderMarkdown: t => `<p>${esc(t)}</p>`, toMarkdown: r => String(r?.summary ?? '') };
const COLORS = ['#6c8cff', '#4fd1a5', '#f5b84d', '#f0716f', '#b48cff', '#5ccbe0', '#e58fc7', '#9ccc65'];
const STATUS_MARK = { done: '✓', doing: '~', blocked: '!', pending: '' };
let uid = 0;

// The address: ?a=b first, then #a=b on top. The fragment is what the tool writes.
async function readAddress() {
  const params = new URLSearchParams(location.search);
  for (const [key, value] of new URLSearchParams(location.hash.slice(1))) params.set(key, value);
  const problems = [];
  if (params.has('z')) {
    const code = params.get('z'); params.delete('z');
    try { const { inflateText } = await compactCode(); for (const [k, v] of new URLSearchParams(await inflateText(code))) params.set(k, v); }
    catch (e) { problems.push(/compact link/.test(e?.message ?? '') ? e.message : 'This compact link could not be read. Ask for a new one.'); }
  }
  try { const { limitParams } = await compactCode(); const cut = limitParams(params); if (cut) problems.push(cut); } catch { /* the module could not load: carry on */ }
  params.problem = problems.join(' ');
  return params;
}

// What the logic returns in result.view is drawn here. Plain SVG and HTML, no libraries.
function drawView(view) {
  if (!view) return '';
  if (view.type === 'checklist') {
    const items = view.items.map(i => `<li class="is-${i.status}"><span class="tool-box" aria-hidden="true">${STATUS_MARK[i.status]}</span><span class="tool-item">${esc(i.label)}</span><em>${i.status === 'doing' ? 'in progress' : i.status}</em></li>`).join('');
    const legend = view.legend.length > 1 ? `<ul class="tool-key" aria-label="Legend">${view.legend.map(l => `<li class="is-${l.status}"><span class="tool-box" aria-hidden="true">${STATUS_MARK[l.status]}</span>${esc(l.label)}<em>${l.count}</em></li>`).join('')}</ul>` : '';
    return `<div class="tool-view"><p class="tool-count"><strong>${view.legend.find(l => l.status === 'done')?.count ?? 0} of ${view.items.length} done</strong><span>${view.percent}%</span></p><div class="tool-progress" role="img" aria-label="${view.percent}% done"><span style="width:${view.percent}%"></span></div>${legend}<ul class="tool-checklist">${items}</ul></div>`;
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
    const legend = view.slices.map((sl, i) => `<li data-i="${i}" tabindex="0"><span class="tool-swatch" style="background:${COLORS[i % COLORS.length]}"></span><span class="tool-legend-name">${esc(sl.label)}</span><span class="tool-legend-bar"><span style="width:${sl.percent}%;background:${COLORS[i % COLORS.length]}"></span></span><em>${sl.value} · ${sl.percent}%</em></li>`).join('') + `<li class="tool-legend-total"><span>Total</span><em>${Math.round(view.total * 100) / 100}</em></li>`;
    return `<div class="tool-view tool-pie"><div class="tool-pie-art"><svg viewBox="0 0 200 200" role="img" aria-label="Pie chart: ${esc(view.slices.map(x => `${x.label} ${x.percent}%`).join(', '))}">${paths}</svg><div class="tool-tip" role="tooltip" hidden></div></div><ul class="tool-legend">${legend}</ul></div>`;
  }
  if (view.type === 'journey') {
    const cur = view.steps[view.at - 1], n = view.steps.length;
    const isDone = view.done.includes(view.at), last = view.at === n;
    const circ = 2 * Math.PI * 24;
    const ring = `<svg class="jr-ring" viewBox="0 0 56 56" role="img" aria-label="${view.percent}% done"><circle class="jr-ring-bg" cx="28" cy="28" r="24"/><circle class="jr-ring-fg" cx="28" cy="28" r="24" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - view.percent / 100)).toFixed(1)}" transform="rotate(-90 28 28)"/><text x="28" y="33" text-anchor="middle">${view.percent}%</text></svg>`;
    const rail = view.steps.map(st => `<li><button type="button" class="jr-stop is-${st.status}${view.done.includes(st.n) ? ' is-passed' : ''}" data-jr="goto" data-n="${st.n}"${st.n === view.at ? ' aria-current="step"' : ''}><span class="jr-dot">${view.done.includes(st.n) ? '✓' : st.n}</span><span class="jr-stop-title">${esc(st.title)}</span></button></li>`).join('');
    const doList = cur?.do.length ? `<section class="jr-sec"><h4 class="jr-label">What to do</h4><ol class="jr-do">${cur.do.map(i => `<li>${esc(i)}</li>`).join('')}</ol></section>` : '';
    const guardText = cur?.guard ? esc(cur.guard) : 'This step is finished.';
    const card = view.finished
      ? `<article class="jr-card jr-finish"><span class="jr-finish-mark" aria-hidden="true">✓</span><h3>All ${n} steps are done.</h3><p>Copy your notes as Markdown from the toolbar, or open any step from the roadmap to look again.</p></article>`
      : `<article class="jr-card" aria-labelledby="jr-title">`
        + `<p class="jr-kicker"><span>Step ${cur.n} of ${n}</span><span class="jr-pill ${isDone ? 'is-passed' : ''}">${isDone ? 'Check passed' : 'In progress'}</span></p>`
        + `<h3 id="jr-title" tabindex="-1">${esc(cur.title)}</h3>`
        + (cur.ask ? `<p class="jr-ask">${esc(cur.ask)}</p>` : '')
        + (cur.why || cur.lead ? `<div class="jr-why">${cur.why ? `<p><strong>Why it matters.</strong> ${esc(cur.why)}</p>` : ''}${cur.lead ? `<p>${esc(cur.lead)}</p>` : ''}</div>` : '')
        + doList
        + (cur.words ? `<p class="jr-words"><strong>New words.</strong> ${esc(cur.words)}</p>` : '')
        + `<div class="jr-pair">`
        + (cur.output ? `<section class="jr-out"><h4 class="jr-label">You will produce</h4><p>${esc(cur.output)}</p></section>` : '')
        + `<label class="jr-check${isDone ? ' is-passed' : ''}"><input type="checkbox" data-jr="guard"${isDone ? ' checked' : ''}><span class="jr-tick" aria-hidden="true">✓</span><span class="jr-check-text"><span class="jr-label">${cur.guard ? 'Check before moving on' : 'Finished?'}</span><span>${guardText}</span><em>${isDone ? 'Passed. You can continue.' : 'Tick this when it is true.'}</em></span></label>`
        + `</div>`
        + `<details class="jr-note"><summary>Add a note for this step <em>(kept in this browser only)</em></summary><textarea class="ek-textarea" data-note data-note-key="${esc(`${view.key}:${cur.n}`)}" rows="3" placeholder="What you decided, found or still need to check."></textarea></details>`
        + `<div class="jr-nav"><button type="button" class="ek-btn" data-jr="back"${view.at === 1 ? ' disabled' : ''}>← Back</button><span class="jr-hint">${isDone ? '' : 'Pass the check to continue'}</span><button type="button" class="ek-btn ek-btn-primary ek-btn-lg" data-jr="next"${isDone ? '' : ' disabled'}>${last ? 'Finish' : 'Next step'} <span aria-hidden="true">→</span></button></div></article>`;
    const sourceUrl = formatHelper.safeUrl(view.source);
    return `<div class="tool-view jr"><header class="jr-head"><div><span class="jr-name">${esc(view.name)}</span><span class="jr-meta">${view.finished ? 'Finished' : `Step ${view.at} of ${n}`} · ${view.done.length} done${sourceUrl ? ` · <a href="${esc(sourceUrl)}" target="_blank" rel="noopener">full article ↗</a>` : ''}</span></div>${ring}</header><div class="jr-body"><ol class="jr-rail" aria-label="Roadmap">${rail}</ol><div class="jr-main">${card}</div></div></div>`;
  }
  if (['bars', 'table', 'matrix', 'timeline', 'reach', 'facts', 'report', 'stats', 'compare', 'lookup', 'sequence', 'diagram', 'palette', 'contrast', 'breakeven', 'slobudget', 'capacity', 'quadrant', 'diff', 'percent', 'lines', 'tree', 'json', 'findings', 'structogram'].includes(view.type)) return drawMore(view);
  // A QR code or barcode: the tool's own SVG (its text is already escaped there), black on white in either theme.
  if (view.type === 'code') return `<div class="tool-view bc bc-${esc(view.kind)}" role="img" aria-label="${esc(view.value)}">${view.svg}</div>`;
  if (view.type === 'flow') {
    const last = view.steps.length - 1;
    const nodes = view.steps.map((label, i) => `<li class="tool-step${i === 0 ? ' is-start' : i === last ? ' is-end' : ''}" data-n="${i + 1}"><span class="tool-step-n">${i + 1}</span><span class="tool-step-label">${esc(label)}</span>${last > 0 && (i === 0 || i === last) ? `<span class="tool-step-tag">${i === 0 ? 'Start' : 'End'}</span>` : ''}</li>`).join('');
    return `<div class="tool-view"><div class="tool-flowmap" data-loops="${esc(JSON.stringify(view.loops))}"><ol class="tool-flow">${nodes}</ol><svg class="tool-flow-lines" aria-hidden="true"></svg></div></div>`;
  }
  return '';
}

// Flow connectors, drawn from the real positions of the boxes (and again when the width changes).
// One row: straight arrows between neighbours, loops as arcs over the top, each at its own height with its label at the top.
// If the row would wrap, the flow becomes one column: straight arrows down, loops routed down the right side.
function drawFlowLines(map) {
  const svg = map.querySelector('.tool-flow-lines'), nodes = [...map.querySelectorAll('.tool-step')];
  if (!svg || !nodes.length) return;
  const loops = JSON.parse(map.dataset.loops || '[]'), maxSpan = Math.max(0, ...loops.map(l => l.from - l.to));
  const place = () => {
    map.style.paddingTop = map.classList.contains('is-vertical') ? '6px' : `${loops.length ? 34 + maxSpan * 12 + loops.length * 4 : 6}px`;
    map.style.paddingRight = map.classList.contains('is-vertical') && loops.length ? `${48 + loops.length * 22}px` : '0px';
    const base = map.getBoundingClientRect();
    return { base, box: nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }; }) };
  };
  map.classList.remove('is-vertical');
  let { base, box } = place();
  // Several rows are fine for a flow with no loops (arrows turn the corner between rows). A flow with loops that does not fit one row becomes one column.
  const wrapped = box.some(b => Math.abs(b.y - box[0].y) > box[0].h / 2);
  if (wrapped && loops.length) { map.classList.add('is-vertical'); ({ base, box } = place()); }
  const vertical = map.classList.contains('is-vertical');
  svg.setAttribute('width', base.width); svg.setAttribute('height', base.height); svg.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
  const head = (x, y, dx, dy) => { const a = Math.atan2(dy, dx), l = 9; return `<path d="M${x - l * Math.cos(a - .5)} ${y - l * Math.sin(a - .5)} L${x} ${y} L${x - l * Math.cos(a + .5)} ${y - l * Math.sin(a + .5)}" class="tool-line"/>`; };
  const label = (x, y, text, anchor, extra = '') => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="tool-loop-label${extra}">${text}</text>`;
  let out = '';
  for (let i = 0; i < box.length - 1; i++) {
    const a = box[i], b = box[i + 1];
    if (!vertical && b.y - a.y > a.h / 2) {
      // The next step is on the next row: down from this step, across the gap between the rows, down into the next step.
      const gap = (a.y + a.h + b.y) / 2, ax = a.x + a.w / 2, bx = b.x + b.w / 2;
      out += `<path d="M${ax} ${a.y + a.h + 3} V${gap} H${bx} V${b.y - 4}" class="tool-line"/>${head(bx, b.y - 3, 0, 1)}`;
    } else if (!vertical) { const y = a.y + a.h / 2; out += `<path d="M${a.x + a.w + 3} ${y} H${b.x - 4}" class="tool-line"/>${head(b.x - 3, y, 1, 0)}`; }
    else { const x = a.x + a.w / 2; out += `<path d="M${x} ${a.y + a.h + 3} V${b.y - 4}" class="tool-line"/>${head(x, b.y - 3, 0, 1)}`; }
  }
  loops.forEach((l, k) => {
    const a = box[l.from - 1], b = box[l.to - 1]; if (!a || !b) return;
    if (!vertical) {
      const x1 = a.x + a.w / 2, x2 = b.x + b.w / 2, lift = 18 + (l.from - l.to) * 12 + k * 4, top = b.y - lift;
      out += `<path d="M${x1} ${a.y - 3} C${x1} ${top} ${x2} ${top} ${x2} ${b.y - 5}" class="tool-line tool-loopline"/>${head(x2, b.y - 4, 0, 1)}`;
      out += label((x1 + x2) / 2, 0.75 * top + 0.25 * (b.y - 5) - 6, `back to ${l.to}`, 'middle');
    } else {
      const right = Math.max(a.x + a.w, b.x + b.w), off = 34 + k * 22, ay = a.y + a.h / 2, by = b.y + b.h / 2;
      out += `<path d="M${a.x + a.w + 3} ${ay} C${right + off} ${ay} ${right + off} ${by} ${b.x + b.w + 5} ${by}" class="tool-line tool-loopline"/>${head(b.x + b.w + 4, by, -1, 0)}`;
      out += label(a.x + a.w - 12, a.y + a.h - 9, `back to ${l.to}`, 'end', ' in-node');
    }
  });
  svg.innerHTML = out;
}
const flowObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => entries.forEach(e => drawFlowLines(e.target))) : null;
function wireFlows(scope) {
  scope.querySelectorAll('.tool-flowmap').forEach(map => { drawFlowLines(map); flowObserver?.observe(map); });
}

// ---- more views ----
const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
function drawLines(view) {
  const width = 640, height = 300, left = 56, right = 16, top = 12, bottom = 34;
  const n = view.labels.length, low = view.ticks[0], high = view.ticks[view.ticks.length - 1];
  const x = i => left + (n === 1 ? 0.5 : i / (n - 1)) * (width - left - right);
  const y = v => top + (1 - (v - low) / (high - low)) * (height - top - bottom);
  const compactNumber = v => (Math.abs(v) >= 10000 ? new Intl.NumberFormat('en', { notation: 'compact' }).format(v) : String(v));
  const grid = view.ticks.map(t => `<line class="lc-grid${t === 0 ? ' is-zero' : ''}" x1="${left}" x2="${width - right}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text class="lc-tick" x="${left - 8}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${esc(compactNumber(t))}</text>`).join('');
  // As many labels as fit without touching, always spread from the first.
  const every = Math.max(1, Math.ceil(n / 8));
  const names = view.labels.map((l, i) => (i % every ? '' : `<text class="lc-tick${(i / every) % 2 && n > 4 ? ' lc-minor' : ''}" x="${x(i).toFixed(1)}" y="${height - 10}" text-anchor="${n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${esc(short(l, 12))}</text>`)).join('');
  const lines = view.series.map((s, k) => {
    const color = COLORS[k % COLORS.length];
    let path = '', pen = false;
    s.values.forEach((v, i) => { if (v === null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; });
    const dots = n > 40 ? '' : s.values.map((v, i) => (v === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5" fill="${color}"><title>${esc(`${s.name}, ${view.labels[i]}: ${v}${view.unit ? ` ${view.unit}` : ''}`)}</title></circle>`)).join('');
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  }).join('');
  const key = view.series.length > 1 ? `<ul class="lc-key" aria-label="Legend">${view.series.map((s, k) => `<li><span style="background:${COLORS[k % COLORS.length]}"></span>${esc(s.name)}</li>`).join('')}</ul>` : '';
  const label = `Line chart: ${view.series.map(s => `${s.name} ${s.values.filter(v => v !== null).join(', ')}`).join('; ')}`;
  return `<div class="tool-view lc">${key}${view.unit ? `<p class="lc-unit">${esc(view.unit)}</p>` : ''}<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">${grid}${names}${lines}</svg></div>`;
}
function drawTreeList(view) {
  const rows = view.rows.map(r => {
    const guides = r.guides.map(on => `<span class="tr-guide${on ? ' is-on' : ''}"></span>`).join('');
    const branch = r.level ? `<span class="tr-branch${r.last ? ' is-last' : ''}"></span>` : '';
    return `<li aria-level="${r.level + 1}">${guides}${branch}<span class="tr-name${r.children ? ' has-children' : ''}">${esc(r.label)}</span>${r.note ? `<span class="tr-note">${esc(r.note)}</span>` : ''}</li>`;
  }).join('');
  return `<div class="tool-view tr"><ul role="tree">${rows}</ul></div>`;
}
// Boxes grow to the right: one column per level, one line per item with nothing inside, a parent level with the middle of its children.
function drawTreeBoxes(view) {
  const w = 168, gap = 36, h = 44, space = 10, at = [], parents = [], open = [];
  view.rows.forEach((r, i) => { open.length = r.level; parents[i] = r.level ? open[r.level - 1] : -1; open[r.level] = i; });
  let line = 0;
  view.rows.forEach((r, i) => { if (!r.children) at[i] = line++ * (h + space); });
  for (let i = view.rows.length - 1; i >= 0; i--) {
    if (!view.rows[i].children) continue;
    const kids = parents.map((p, k) => (p === i ? at[k] : null)).filter(v => v !== null);
    at[i] = (Math.min(...kids) + Math.max(...kids)) / 2;
  }
  const columns = Math.max(...view.rows.map(r => r.level)) + 1, width = columns * (w + gap) - gap + 2, height = line * (h + space) - space + 2;
  const parts = view.rows.map((r, i) => {
    const x = r.level * (w + gap) + 1, y = at[i] + 1, p = parents[i];
    const join = p < 0 ? '' : `<path class="tr-line" d="M${x - gap} ${at[p] + 1 + h / 2}H${x - gap / 2}V${y + h / 2}H${x}"/>`;
    const text = r.note
      ? `<text class="tr-label" x="${x + w / 2}" y="${y + 19}">${esc(short(r.label, 22))}</text><text class="tr-sub" x="${x + w / 2}" y="${y + 34}">${esc(short(r.note, 26))}</text>`
      : `<text class="tr-label" x="${x + w / 2}" y="${y + h / 2 + 5}">${esc(short(r.label, 22))}</text>`;
    return `${join}<rect class="tr-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="9"><title>${esc(r.note ? `${r.label}: ${r.note}` : r.label)}</title></rect>${text}`;
  }).join('');
  return `<div class="tool-view tr-boxes"><svg viewBox="0 0 ${width} ${height}" style="width:100%;max-width:${width}px;min-width:${Math.min(width, 520)}px" role="img" aria-label="${esc(`Tree: ${view.rows.map(r => r.label).join(', ')}`)}">${parts}</svg></div>`;
}
function jsonNode(node) {
  const key = node.key === '' ? '' : `<span class="jv-key">${esc(node.key)}</span>`;
  if (!node.children) return `<div class="jv-row">${key}<span class="jv-${node.kind}">${esc(node.text)}</span></div>`;
  const mark = node.kind === 'array' ? '[ ]' : '{ }';
  if (!node.children.length) return `<div class="jv-row">${key}<span class="jv-size">${mark} empty</span></div>`;
  return `<details class="jv-node"${node.open ? ' open' : ''}><summary>${key}<span class="jv-size">${mark} ${esc(node.text)}</span></summary><div class="jv-in">${node.children.map(jsonNode).join('')}</div></details>`;
}

function drawFindings(view) {
  const mark = { ok: '✓', warn: '!', '': '·' };
  // A tool that has to look things up shows this button first: opening a link sends nothing.
  const ask = view.ask ? `<p class="fd-ask"><button type="button" class="ek-btn${view.findings.length ? ' ek-btn-sm' : ' ek-btn-primary'}" data-lookup="${esc(view.ask)}">${view.findings.length ? 'Look up again' : 'Look up'}</button><span>${view.findings.length ? `Checked ${esc(String(view.checked).slice(0, 16).replace('T', ' '))} UTC` : `Asks Google, Cloudflare, rdap.org and the registry about ${esc(view.ask)}`}</span></p>` : '';
  const list = view.findings.length ? `<ul class="fd-list">${view.findings.map(f => `<li class="is-${f.state || 'info'}"><span class="fd-mark" aria-label="${f.state === 'ok' ? 'good' : f.state === 'warn' ? 'look at this' : 'note'}">${mark[f.state]}</span><div><strong>${esc(f.title)}</strong><span>${esc(f.detail)}</span></div></li>`).join('')}</ul>` : '';
  const sections = view.sections.map(s => `<section class="fd-sec"><h4>${esc(s.title)}</h4><dl>${s.rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl></section>`).join('');
  return `<div class="tool-view fd">${ask}${list}${sections}</div>`;
}

function drawMore(view) {
  if (view.type === 'findings') return drawFindings(view);
  if (view.type === 'lines') return drawLines(view);
  if (view.type === 'tree') return view.style === 'boxes' ? drawTreeBoxes(view) : drawTreeList(view);
  if (view.type === 'json') return `<div class="tool-view jv">${jsonNode(view.root)}</div>`;
  if (view.type === 'bars') {
    const rows = view.bars.map(b => `<li><span class="bar-label">${esc(b.label)}</span><span class="bar-track"><span class="bar-fill" style="width:${b.percent}%"></span></span><span class="bar-value">${esc(b.value)}${view.unit ? ` ${esc(view.unit)}` : ''}</span></li>`).join('');
    return `<div class="tool-view"><ul class="bars" aria-label="Bar chart">${rows}</ul><p class="tool-hintline">Total ${Math.round(view.total * 100) / 100}${view.unit ? ` ${esc(view.unit)}` : ''}</p></div>`;
  }
  if (view.type === 'table') {
    const head = view.columns.map((c, i) => `<th scope="col"${c.numeric ? ' class="is-num"' : ''}>${view.sortable ? `<button type="button" class="tb-sort" data-sort="${esc(c.name)}">${esc(c.name)}${view.sort?.col === i ? (view.sort.desc ? ' ▼' : ' ▲') : ''}</button>` : esc(c.name)}</th>`).join('') + (view.flagText ? '<th scope="col"><span class="sr-only">Check</span></th>' : '');
    const body = view.rows.map((r, k) => `<tr${view.flags?.[k] ? ' class="is-flag"' : ''}>${r.map((v, i) => `<td${view.columns[i]?.numeric ? ' class="is-num"' : ''}>${esc(v) || (view.flags?.[k] && i === r.length - 1 ? '<em>none</em>' : '')}</td>`).join('')}${view.flagText ? `<td>${view.flags?.[k] ? `<span class="tb-flag">${esc(view.flagText)}</span>` : ''}</td>` : ''}</tr>`).join('');
    const totals = Object.keys(view.totals ?? {}).length ? `<tfoot><tr>${view.columns.map((c, i) => `<td${c.numeric ? ' class="is-num"' : ''}>${i === 0 && !(c.name in view.totals) ? 'Total' : c.name in view.totals ? esc(view.totals[c.name]) : ''}</td>`).join('')}</tr></tfoot>` : '';
    return `<div class="tool-view tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${totals}</table>${view.count !== view.of ? `<p class="tool-hintline">Showing ${view.count} of ${view.of} rows</p>` : ''}</div>`;
  }
  if (view.type === 'matrix') {
    const head = view.criteria.map(c => `<th scope="col" class="is-num">${esc(c.name)}<small>weight ${c.weight}${c.invert ? ' · lower is better' : ''}</small></th>`).join('');
    const rows = view.options.map(o => `<tr class="${o.rank === 1 ? 'is-top' : ''}"><th scope="row"><span class="dm-rank">${o.rank}</span>${esc(o.name)}</th>${o.scores.map((sc, i) => `<td class="is-num">${esc(sc)}<small>${esc(o.points[i])}</small></td>`).join('')}<td class="dm-total"><strong>${o.percent}%</strong><span class="bar-track"><span class="bar-fill" style="width:${o.percent}%"></span></span></td></tr>`).join('');
    return `<div class="tool-view tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb dm"><thead><tr><th scope="col">Option</th>${head}<th scope="col">Score</th></tr></thead><tbody>${rows}</tbody></table><p class="tool-hintline">Each cell shows the score and, small, its points (weight × score; for lower-is-better criteria the score is turned around first). Score = total points ÷ ${esc(view.scale * view.weightSum)} (the best possible).</p></div>`;
  }
  if (view.type === 'timeline') {
    const items = view.events.map(e => `<li class="tl-${e.state}">${e.gapDays ? `<span class="tl-gap">+${e.gapDays} day${e.gapDays === 1 ? '' : 's'}</span>` : ''}<span class="tl-date">${esc(e.label)}</span><span class="tl-dot" aria-hidden="true">${e.done ? '✓' : ''}</span><span class="tl-body"><strong>${esc(e.title)}</strong>${e.note ? `<em>${esc(e.note)}</em>` : ''}${e.state === 'overdue' ? '<span class="tl-tag">overdue</span>' : e.state === 'today' ? '<span class="tl-tag is-now">today</span>' : ''}</span></li>`).join('');
    return `<div class="tool-view"><ol class="tl" aria-label="Timeline">${items}</ol></div>`;
  }
  if (view.type === 'reach') {
    const find = (a, b) => view.cells.find(c => c.from === a && c.to === b);
    const mark = { yes: '✓', no: '✕', unproven: '?' };
    const head = view.parts.map(p => `<th scope="col">${esc(p)}</th>`).join('');
    const rows = view.parts.map(a => `<tr><th scope="row">${esc(a)}</th>${view.parts.map(b => { if (a === b) return '<td class="rm-self"></td>'; const c = find(a, b); return c ? `<td class="rm-${c.state}" title="${esc(`${a} → ${b}: ${c.state}${c.how ? ` (${c.how})` : ''}`)}"><span aria-label="${c.state}">${mark[c.state]}</span>${c.how ? `<small>${esc(c.how)}</small>` : ''}</td>` : '<td class="rm-none"></td>'; }).join('')}</tr>`).join('');
    return `<div class="tool-view tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb rm"><thead><tr><th scope="col"><span class="rm-corner">caller ↓ · callee →</span></th>${head}</tr></thead><tbody>${rows}</tbody></table><ul class="tool-key" aria-label="Legend"><li class="rm-yes">✓ proven</li><li class="rm-no">✕ impossible</li><li class="rm-unproven">? unproven</li><li class="rm-none-key">– not written down</li></ul></div>`;
  }
  if (view.type === 'breakeven' || view.type === 'slobudget' || view.type === 'capacity') {
    const num = n => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const facts = drawMore({ type: 'facts', rows: view.rows });
    if (view.type === 'breakeven') {
      const xmax = Math.max(view.units * 1.6, 1), ymax = Math.max(view.price * xmax, view.fixed + view.variable * xmax, 1);
      const X = u => 46 + (u / xmax) * 560, Y = m => 300 - (m / ymax) * 262;
      const cx = X(view.units), cy = Y(view.revenue);
      return `<div class="tool-view hv"><p class="hv-big">${num(view.units)} units</p><p class="hv-sub">to break even — revenue crosses total cost here</p><svg class="hv-svg" viewBox="0 0 640 340" role="img" aria-label="Revenue and total cost lines crossing at ${num(view.units)} units"><line x1="46" y1="300" x2="606" y2="300" class="hv-axis"/><line x1="46" y1="38" x2="46" y2="300" class="hv-axis"/><line x1="${X(0)}" y1="${Y(0)}" x2="${X(xmax)}" y2="${Y(view.price * xmax)}" class="hv-line hv-rev"/><line x1="${X(0)}" y1="${Y(view.fixed)}" x2="${X(xmax)}" y2="${Y(view.fixed + view.variable * xmax)}" class="hv-line hv-cost"/><line x1="${cx}" y1="${cy}" x2="${cx}" y2="300" class="hv-guide"/><circle cx="${cx}" cy="${cy}" r="6" class="hv-dot"/><text x="${Math.max(cx - 150, 52)}" y="${Math.max(cy - 14, 24)}" class="hv-label">${num(view.units)} units · ${num(view.revenue)}</text><text x="520" y="${Math.max(Y(view.price * xmax) - 10, 20)}" class="hv-label hv-rev-t">Revenue</text><text x="500" y="${Math.min(Y(view.fixed + view.variable * xmax) + 26, 296)}" class="hv-label hv-cost-t">Total cost</text><text x="606" y="322" text-anchor="end" class="hv-label">units sold</text></svg>${facts}</div>`;
    }
    if (view.type === 'slobudget') {
      const dur = m => m < 1 ? `${num(m * 60)} seconds` : m < 90 ? `${num(m)} minutes` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
      const over = view.remaining < 0, total = Math.max(view.budget, view.spent, 0.0001);
      const spentPct = Math.min(view.spent / total * 100, 100), budgetPct = view.budget / total * 100;
      return `<div class="tool-view hv"><p class="hv-big">${over ? `${dur(-view.remaining)} over budget` : `${dur(view.remaining)} left`}</p><p class="hv-sub">of a ${dur(view.budget)} error budget — ${num(view.target)}% over ${num(view.windowDays)} days</p><div class="hv-budget" role="img" aria-label="Error budget: ${dur(view.spent)} spent of ${dur(view.budget)}"><span class="hv-spent${over ? ' is-over' : ''}" style="width:${spentPct}%"></span>${over ? `<span class="hv-budget-mark" style="left:${budgetPct}%"></span>` : ''}</div><p class="hv-legend"><span>Spent ${dur(view.spent)}</span><span>${over ? `Budget ${dur(view.budget)}` : `Left ${dur(view.remaining)}`}</span></p>${facts}</div>`;
    }
    const bar = (label, value, max, cls) => `<div class="hv-bar-row"><span class="hv-bar-label">${label}</span><span class="hv-bar"><span class="hv-bar-fill ${cls}" style="width:${max ? Math.max(value / max * 100, 1.5) : 0}%"></span></span><strong>${num(value)}/s</strong></div>`;
    return `<div class="tool-view hv"><p class="hv-big">${num(view.peak)} requests/s at peak</p><p class="hv-sub">${num(view.avg)}/s on average, peak factor ${num(view.peakFactor)} · ${num(view.gbTotal)} GB stored for ${num(view.retention)} days${view.replicas > 1 ? ` × ${num(view.replicas)} copies` : ''}</p>${bar('Average', view.avg, view.peak, 'is-avg')}${bar('Peak', view.peak, view.peak, 'is-peak')}${facts}</div>`;
  }
  if (view.type === 'facts') {
    const rows = view.rows.map(r => `<tr><th scope="row">${esc(r.label)}</th><td class="is-num"><strong>${esc(r.value)}</strong></td><td class="tb-formula">${esc(r.formula)}</td></tr>`).join('');
    return `<div class="tool-view tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb"><thead><tr><th scope="col">What</th><th scope="col" class="is-num">Value</th><th scope="col">How it is worked out</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  if (view.type === 'stats') {
    const cards = view.items.map(i => `<li class="st-card is-${i.status}"><span class="st-label">${esc(i.label)}</span><strong class="st-val">${esc(i.value)}</strong>${i.note ? `<span class="st-note">${esc(i.note)}</span>` : ''}</li>`).join('');
    return `<div class="tool-view"><ul class="st-grid" aria-label="Scorecard">${cards}</ul></div>`;
  }
  if (view.type === 'compare') {
    const head = view.options.map((opt, idx) => `<th scope="col" class="${idx === view.highlight ? 'cm-best' : ''}">${esc(opt)}${idx === view.highlight ? ' <span class="cm-badge">preferred</span>' : ''}</th>`).join('');
    const body = view.rows.map(r => `<tr><th scope="row">${esc(r.label)}</th>${r.cells.map((c, idx) => `<td class="${idx === view.highlight ? 'cm-best' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('');
    return `<div class="tool-view tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb cm"><thead><tr><th scope="col">${esc(view.aspectLabel)}</th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  if (view.type === 'quadrant') {
    // A square plot, x to the right and y upward. Dots carry a number; the list under the plot has the names, so dots that sit close do not hide each other.
    const X0 = 62, Y0 = 16, W = 420, H = 380, px = x => X0 + (x / view.max) * W, py = y => Y0 + H - (y / view.max) * H;
    const corner = [[X0 + 10, Y0 + 20, 'start'], [X0 + W - 10, Y0 + 20, 'end'], [X0 + 10, Y0 + H - 12, 'start'], [X0 + W - 10, Y0 + H - 12, 'end']];
    const names = view.names.map((n, i) => `<text class="qd-name${view.hasNames ? '' : ' is-dim'}" x="${corner[i][0]}" y="${corner[i][1]}" text-anchor="${corner[i][2]}">${esc(n)}</text>`).join('');
    const dots = view.points.map(p => `<g class="qd-dot q${p.quadrant}"><circle cx="${px(p.x)}" cy="${py(p.y)}" r="12"><title>${esc(`${p.label} (${p.x}, ${p.y})`)}</title></circle><text x="${px(p.x)}" y="${py(p.y) + 4}" text-anchor="middle">${p.n}</text></g>`).join('');
    const list = view.points.map(p => `<li><span class="qd-n q${p.quadrant}">${p.n}</span><span><strong>${esc(p.label)}</strong>${p.note ? ` <span class="qd-note">${esc(p.note)}</span>` : ''}<span class="qd-where">${esc(view.names[p.quadrant])} · ${p.x}, ${p.y}</span></span></li>`).join('');
    const svg = `<svg class="qd-svg" viewBox="0 0 ${X0 + W + 14} ${Y0 + H + 50}" role="img" aria-label="${esc(`Quadrant of ${view.points.length} points${view.xLabel ? `, ${view.xLabel} across` : ''}${view.yLabel ? `, ${view.yLabel} upward` : ''}`)}">`
      + `<rect class="qd-plot" x="${X0}" y="${Y0}" width="${W}" height="${H}"/><line class="qd-mid" x1="${X0 + W / 2}" y1="${Y0}" x2="${X0 + W / 2}" y2="${Y0 + H}"/><line class="qd-mid" x1="${X0}" y1="${Y0 + H / 2}" x2="${X0 + W}" y2="${Y0 + H / 2}"/>`
      + names + dots
      + `<text class="qd-axis" x="${X0 + W / 2}" y="${Y0 + H + 36}" text-anchor="middle">${esc(view.xLabel)}${view.xLabel ? ' →' : ''}</text>`
      + `<text class="qd-end" x="${X0}" y="${Y0 + H + 16}" text-anchor="start">0</text><text class="qd-end" x="${X0 + W}" y="${Y0 + H + 16}" text-anchor="end">${view.max}</text>`
      + `<text class="qd-axis" transform="translate(16 ${Y0 + H / 2}) rotate(-90)" text-anchor="middle">${esc(view.yLabel)}${view.yLabel ? ' →' : ''}</text>`
      + `<text class="qd-end" x="${X0 - 8}" y="${Y0 + H}" text-anchor="end">0</text><text class="qd-end" x="${X0 - 8}" y="${Y0 + 10}" text-anchor="end">${view.max}</text></svg>`;
    return `<div class="tool-view qd">${svg}<ol class="qd-list">${list}</ol></div>`;
  }
  if (view.type === 'diff') {
    // Changed places, with line numbers. One column (+ and - lines) or two (old and new side by side).
    if (view.same) return `<div class="tool-view"><p class="df-same">No differences${view.lines ? ` (${view.lines} line${view.lines === 1 ? '' : 's'})` : ''}.</p></div>`;
    const cell = (cls, n, sign, text) => `<td class="df-n ${cls}">${n ?? ''}</td><td class="df-t ${cls}"><span class="df-sign" aria-hidden="true">${sign}</span>${esc(text) || '&nbsp;'}</td>`;
    const word = { add: 'added', del: 'removed', ctx: 'unchanged' };
    let body = '';
    for (const h of view.hunks) {
      if (view.layout === 'split') {
        body += `<tr class="df-h"><td colspan="4">${esc(h.header)}</td></tr>`;
        for (let i = 0; i < h.ops.length;) {
          const op = h.ops[i];
          if (op.t === 'ctx') { body += `<tr>${cell('df-ctx', op.o, '', op.text)}${cell('df-ctx', op.n, '', op.text)}</tr>`; i++; continue; }
          const dels = [], adds = []; while (i < h.ops.length && h.ops[i].t === 'del') dels.push(h.ops[i++]); while (i < h.ops.length && h.ops[i].t === 'add') adds.push(h.ops[i++]);
          for (let k = 0; k < Math.max(dels.length, adds.length); k++) body += `<tr>${dels[k] ? cell('df-del', dels[k].o, '−', dels[k].text) : '<td class="df-n df-gap"></td><td class="df-t df-gap"></td>'}${adds[k] ? cell('df-add', adds[k].n, '+', adds[k].text) : '<td class="df-n df-gap"></td><td class="df-t df-gap"></td>'}</tr>`;
        }
      } else {
        body += `<tr class="df-h"><td colspan="4">${esc(h.header)}</td></tr>`;
        for (const op of h.ops) body += `<tr class="df-${op.t}"><td class="df-n">${op.o ?? ''}</td><td class="df-n">${op.n ?? ''}</td><td class="df-sign" aria-label="${word[op.t]}">${{ add: '+', del: '−', ctx: ' ' }[op.t]}</td><td class="df-t">${esc(op.text) || '&nbsp;'}</td></tr>`;
      }
    }
    const head = view.layout === 'split' ? '<thead><tr><th colspan="2">Before</th><th colspan="2">After</th></tr></thead>' : '';
    return `<div class="tool-view df-wrap"><p class="df-stat"><span class="df-plus">+${view.added}</span> <span class="df-minus">−${view.removed}</span> in ${view.hunks.length} place${view.hunks.length === 1 ? '' : 's'}</p><div class="tb-wrap"><table class="df df-${view.layout}">${head}<tbody>${body}</tbody></table></div></div>`;
  }
  if (view.type === 'lookup') {
    const rows = view.rows.map(r => `<tr class="${r.hit ? 'lk-hit' : ''}"><th scope="row">${esc(r.maxLabel)}${r.hit ? ' <span class="lk-badge">match</span>' : ''}</th><td><strong>${esc(r.answer)}</strong></td><td class="tb-formula">${esc(r.note || '')}</td></tr>`).join('');
    return `<div class="tool-view tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb lk"><thead><tr><th scope="col">Up to</th><th scope="col">Answer</th><th scope="col">Note</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  if (view.type === 'percent') {
    const rows = view.rows.map(r => `<tr${r.main ? ' class="is-main"' : ''}><th scope="row">${esc(r.question)}</th><td class="is-num"><strong>${esc(r.value)}</strong></td><td class="tb-formula">${esc(r.formula)}</td></tr>`).join('');
    return `<div class="tool-view pc"><div class="pc-main"><p class="pc-q">${esc(view.main.question)}</p><p class="pc-a">${esc(view.main.value)}</p><p class="pc-f">${esc(view.main.formula)}</p></div><h3 class="pc-h">Every question about ${esc(view.a)} and ${esc(view.b)}</h3><div class="tb-wrap"><table class="tb"><thead><tr><th scope="col">Question</th><th scope="col" class="is-num">Answer</th><th scope="col">How it is worked out</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  if (view.type === 'contrast') {
    // The answer you can see: the text colour on the background colour, at the sizes WCAG judges,
    // the ratio and the verdicts in words, and the nearest passing shade beside the original.
    const badge = r => `<li class="cc-badge ${r.value === 'Pass' ? 'is-pass' : 'is-fail'}"><span>${esc(r.label)}</span><strong>${r.value === 'Pass' ? '✓ Pass' : '✕ Fail'}</strong></li>`;
    const swatch = (label, hexv) => `<button type="button" class="cc-sw" data-hex="${hexv}" aria-label="Copy ${hexv}, ${label}"><span class="cc-chip" style="background:${hexv}"></span><span class="cc-sw-text"><span class="cc-sw-label">${label}</span><span class="cc-sw-hex">${hexv}</span></span></button>`;
    const preview = (fg, caption) => `<div class="cc-preview" style="background:${view.background};color:${fg}"><p class="cc-preview-large">Large text, 18pt</p><p class="cc-preview-body">Normal text is where contrast earns its keep: a paragraph like this one, read in sunlight, on a cheap screen, by tired eyes.</p><p class="cc-preview-small">Small text, 12px — captions, footnotes, timestamps.</p><p class="cc-preview-caption">${esc(caption)}</p></div>`;
    const rows = view.rows.map(r => `<tr><th scope="row">${esc(r.label)}</th><td class="is-num"><strong>${esc(r.value)}</strong></td><td class="tb-formula">${esc(r.formula)}</td></tr>`).join('');
    return `<div class="tool-view cc">`
      + `<div class="cc-head"><p class="cc-ratio">${esc(view.ratio)}<small>:1</small></p><ul class="cc-badges" aria-label="WCAG verdicts">${view.rows.slice(1, 5).map(badge).join('')}</ul></div>`
      + preview(view.foreground, `${view.foreground} on ${view.background}`)
      + `<div class="cc-swatches">${swatch('Text', view.foreground)}${swatch('Background', view.background)}${view.nearest ? swatch('Nearest passing text', view.nearest) : ''}</div>`
      + (view.nearest ? `<h3 class="cc-h">The nearest shade that passes AA</h3>${preview(view.nearest, `${view.nearest} on ${view.background} — same background, text moved just enough`)}` : '')
      + `<div class="tb-wrap" tabindex="0" role="region" aria-label="Result table. It scrolls sideways when it is wider than the screen."><table class="tb"><thead><tr><th scope="col">What</th><th scope="col" class="is-num">Value</th><th scope="col">How it is worked out</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  if (view.type === 'palette') {
    // Text on a swatch: the darker or the lighter of black and white, whichever reads better.
    const ink = t => (t.onBlack >= t.onWhite ? '#000' : '#fff');
    const sw = (hexv, label, inkv, extra = '') => `<button type="button" class="pl-sw" data-hex="${hexv}" style="background:${hexv};color:${inkv}" aria-label="Copy ${hexv}${extra ? ', ' + esc(extra) : ''}"><span class="pl-label">${label}</span><span class="pl-hex">${hexv}</span></button>`;
    const src = view.source;
    // Black or white text for a colour given as #RRGGBB, whichever has the higher contrast.
    const inkFor = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); const y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; return (y + 0.05) / 0.05 >= 1.05 / (y + 0.05) ? '#000' : '#fff'; };
    const ramps = view.ramps.map(r => `<section class="pl-ramp"><h4>${esc(r.name)} <small>hue ${r.hue}°, chroma ${r.chroma}</small></h4><div class="pl-tones">${r.tones.map(t => sw(t.hex, t.tone, ink(t), `tone ${t.tone}, contrast ${t.onWhite}:1 on white, ${t.onBlack}:1 on black`)).join('')}</div></section>`).join('');
    const harmonies = view.harmonies.map(h => `<div class="pl-harmony"><span class="pl-hname">${esc(h.name)}</span><div class="pl-tones pl-few">${h.colors.map(c => sw(c, '', inkFor(c))).join('')}</div></div>`).join('');
    const roleCol = (mode, list) => `<div class="pl-roles-col"><h4>${mode === 'light' ? 'Light' : 'Dark'} theme</h4>${list.map(r => `<button type="button" class="pl-role" data-hex="${r.hex}" style="background:${r.hex};color:${r.on}" aria-label="Copy ${r.hex}, ${esc(r.name)}, text ${r.on}, contrast ${r.ratio}:1"><span class="pl-rname">${esc(r.name)}</span><span class="pl-rhex">${r.hex}</span><span class="pl-rratio">${r.ratio}:1 ${esc(r.grade)}</span></button>`).join('')}</div>`;
    return `<div class="tool-view pl"><div class="pl-source"><span class="pl-chip" style="background:${src.hex}"></span><div><strong>${src.hex}</strong><span>rgb(${src.rgb.join(', ')}) · hsl(${src.hsl[0]}, ${src.hsl[1]}%, ${src.hsl[2]}%) · hue ${src.hue}° · tone ${src.tone}</span></div></div>`
      + `<h3 class="pl-h">Tonal palettes</h3>${ramps}<h3 class="pl-h">Harmonies</h3><div class="pl-harmonies">${harmonies}</div>`
      + `<h3 class="pl-h">Roles for a screen</h3><div class="pl-roles">${roleCol('light', view.roles.light)}${roleCol('dark', view.roles.dark)}</div>`
      + `<details class="pl-css"><summary>CSS variables</summary><pre><code>${esc(view.css)}</code></pre><p><button type="button" class="ek-btn ek-btn-sm" data-copy-css>Copy CSS</button></p></details></div>`;
  }
  if (view.type === 'sequence') {
    const n = view.actors.length, maxLbl = Math.max(0, ...view.steps.map(s => s.label.length * 7.2 + 34));
    const colW = n <= 1 ? 160 : Math.max(136, Math.min(240, Math.max(Math.floor(620 / (n - 1)), Math.ceil(maxLbl))));
    const padX = n <= 1 ? 80 : 78, topY = 58, rowH = 50;
    const width = n <= 1 ? Math.max(340, Math.ceil(maxLbl + 140)) : Math.max(400, padX * 2 + (n - 1) * colW), height = topY + view.steps.length * rowH + 22;
    const ax = i => n <= 1 ? padX : padX + i * colW;
    const head = view.actors.map((a, i) => {
      const x = ax(i), boxW = Math.min(132, Math.max(76, a.length * 8 + 22)), show = a.length > 16 ? a.slice(0, 15) + '…' : a;
      return `<g class="hl" data-k="a:${i}" tabindex="0"><line x1="${x}" y1="42" x2="${x}" y2="${height - 12}" class="sq-life"/><rect x="${x - boxW / 2}" y="8" width="${boxW}" height="32" rx="8" class="sq-actor"/><text x="${x}" y="28" text-anchor="middle" class="sq-actor-name"><title>${esc(a)}</title>${esc(show)}</text></g>`;
    }).join('');
    const msgs = view.steps.map((s, idx) => {
      const x1 = ax(s.fromIndex), x2 = ax(s.toIndex), y = topY + idx * rowH + 24;
      const lbl = `${s.n}. ${s.label}`;
      if (s.fromIndex === s.toIndex) {
        return `<g class="hl" data-k="m:${idx} a:${s.fromIndex}"><path d="M${x1} ${y - 6} H${x1 + 38} V${y + 14} H${x1 + 5}" class="hl-hit"/><path d="M${x1} ${y - 6} H${x1 + 38} V${y + 14} H${x1 + 5}" class="sq-line${s.dashed ? ' is-dashed' : ''}"/><path d="M${x1 + 11} ${y + 9} L${x1 + 3} ${y + 14} L${x1 + 11} ${y + 19}" class="sq-head"/><text x="${x1 + 44}" y="${y + 7}" text-anchor="start" class="sq-msg">${esc(lbl)}</text></g>`;
      }
      const dir = x2 > x1 ? 1 : -1, tip = x2 - dir * 3;
      return `<g class="hl" data-k="m:${idx} a:${s.fromIndex} a:${s.toIndex}"><line x1="${x1}" y1="${y}" x2="${tip}" y2="${y}" class="hl-hit"/><line x1="${x1}" y1="${y}" x2="${tip}" y2="${y}" class="sq-line${s.dashed ? ' is-dashed' : ''}"/><path d="M${tip - dir * 8} ${y - 5} L${tip} ${y} L${tip - dir * 8} ${y + 5}" class="sq-head"/><text x="${(x1 + x2) / 2}" y="${y - 9}" text-anchor="middle" class="sq-msg">${esc(lbl)}</text></g>`;
    }).join('');
    return `<div class="tool-view sq-wrap"><svg class="sq-svg" style="--sq-min:${Math.round(width * 0.8)}px" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Sequence diagram: ${esc(view.steps.map(s => `${s.from} to ${s.to}: ${s.label}`).join('; '))}">${head}${msgs}</svg></div>`;
  }
  if (view.type === 'diagram') {
    const sketch = view.style === 'sketch', dfd = view.style === 'dfd', byId = new Map(view.nodes.map(n => [n.id, n]));
    const j = (seed, amp = 1.4) => (sketch ? Math.sin(seed * 12.9898 + 78.233) * amp : 0);
    const sketchBox = (x, y, w, h, seed, cls) => {
      // Square in a program flowchart; rounded for a UML action and a DFD process.
      const corner = view.style === 'flowchart' ? 0 : view.style === 'activity' || dfd ? 16 : 10;
      if (!sketch) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${corner}" class="${cls}"/>`;
      const p1 = `M${(x + j(seed + 1)).toFixed(1)} ${(y + j(seed + 2)).toFixed(1)} Q${(x + w / 2).toFixed(1)} ${(y + j(seed + 3, 1.0)).toFixed(1)} ${(x + w + j(seed + 4)).toFixed(1)} ${(y + j(seed + 5)).toFixed(1)} Q${(x + w + j(seed + 6, 1.0)).toFixed(1)} ${(y + h / 2).toFixed(1)} ${(x + w + j(seed + 7)).toFixed(1)} ${(y + h + j(seed + 8)).toFixed(1)} Q${(x + w / 2).toFixed(1)} ${(y + h + j(seed + 9, 1.0)).toFixed(1)} ${(x + j(seed + 10)).toFixed(1)} ${(y + h + j(seed + 11)).toFixed(1)} Q${(x + j(seed + 12, 1.0)).toFixed(1)} ${(y + h / 2).toFixed(1)} ${(x + j(seed + 1)).toFixed(1)} ${(y + j(seed + 2)).toFixed(1)}`;
      return `<path d="${p1}" class="${cls}"/>`;
    };
    // Flowchart symbols. A node without a shape is the plain box above.
    const lean = 12; // half of IO_SKEW in the tool's logic: where a slanted side is at mid-height
    const symbol = (n, seed) => {
      const { x, y, w, h } = n, cls = 'dg-node';
      const poly = pts => `<path d="M${pts.map(([px, py], i) => `${(px + j(seed + i * 2)).toFixed(1)} ${(py + j(seed + i * 2 + 1)).toFixed(1)}`).join(' L')} Z" class="${cls}"/>`;
      if (n.shape === 'terminal') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" class="${cls}"/>`;
      if (n.shape === 'decision') return poly([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]]);
      if (n.shape === 'io') return poly([[x + lean * 2, y], [x + w, y], [x + w - lean * 2, y + h], [x, y + h]]);
      const circle = (r, c) => `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${r}" class="${c}"/>`;
      if (n.shape === 'initial') return circle(w / 2, 'dg-node dg-solid');
      if (n.shape === 'final') return circle(w / 2, cls) + circle(w / 2 - 7, 'dg-solid');
      if (n.shape === 'bar') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" class="dg-node dg-solid"/>`;
      if (dfd && n.shape === 'entity') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" class="${cls}"/>`;
      // A DFD data store is open on one side; elsewhere stored data is a cylinder.
      if (dfd && n.shape === 'store') return `<path d="M${x + w} ${y} H${x} V${y + h} H${x + w}" class="${cls}"/>`;
      if (n.shape === 'store') {
        const r = 8, rx = w / 2;
        return `<path d="M${x} ${y + r} A${rx} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} A${rx} ${r} 0 0 1 ${x} ${y + h - r} Z M${x} ${y + r} A${rx} ${r} 0 0 0 ${x + w} ${y + r}" class="${cls}"/>`;
      }
      return sketchBox(x, y, w, h, seed, cls);
    };
    const groupsSvg = (view.groups ?? []).map((g, gi) => `${sketchBox(g.x, g.y, g.w, g.h, gi * 17 + 3, 'dg-group')}<text x="${g.x + 12}" y="${g.y + 18}" class="dg-group-name">${esc(g.name)}</text>`).join('');
    const head = (x, y, dx, dy, cls) => {
      const a = Math.atan2(dy, dx), l = 9;
      return `<path d="M${(x - l * Math.cos(a - 0.48)).toFixed(1)} ${(y - l * Math.sin(a - 0.48)).toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} L${(x - l * Math.cos(a + 0.48)).toFixed(1)} ${(y - l * Math.sin(a + 0.48)).toFixed(1)}" class="${cls}"/>`;
    };
    const qPoint = (x1, y1, cx, cy, x2, y2, t) => {
      const mt = 1 - t;
      return [mt * mt * x1 + 2 * mt * t * cx + t * t * x2, mt * mt * y1 + 2 * mt * t * cy + t * t * y2];
    };
    const td = view.direction === 'td';
    const placedLabels = [];
    const overlaps = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    // A label may not sit on another label, on a box, or on a group's title.
    const titleBoxes = (view.groups ?? []).map(g => ({ x: g.x + 6, y: g.y + 4, w: g.name.length * 8 + 16, h: 20 }));
    const clashes = box => placedLabels.filter(p => overlaps(box, p)).length + view.nodes.filter(n => overlaps(box, { x: n.x - 4, y: n.y - 4, w: n.w + 8, h: n.h + 8 })).length + titleBoxes.filter(t => overlaps(box, t)).length;
    const labelFits = box => clashes(box) === 0;
    let skipSlot = 0, backSlot = 0;
    const labelItems = [];
    const edgesSvg = (view.edges ?? []).map((e, ei) => {
      const a = byId.get(e.from), b = byId.get(e.to); if (!a || !b) return '';
      const cls = `dg-edge${e.dashed ? ' is-dashed' : ''}`, hcls = `dg-head${e.dashed ? ' is-dashed' : ''}`;
      if (e.points) {
        const pts = e.points, last = pts.length - 1;
        const d = `M${pts.map(p => p.join(' ')).join(' L')}`;
        const arrow = (tip, from) => head(tip[0], tip[1], tip[0] - from[0], tip[1] - from[1], hcls);
        if (e.label) {
          // Put the label on a run that only this wire uses: the long run outside the boxes, else the last one into the target.
          const order = last >= 4 ? [2, 3, 1, 0] : [...Array(last).keys()].reverse();
          const along = (i, t) => [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
          const spots = order.flatMap(i => [0.5, 0.35, 0.65].map(t => along(i, t)));
          if (last < 4) {
            // Close to the target, where the gap leaves room for it: the start of a straight wire is shared with its siblings.
            const [p, q] = [pts[last - 1], pts[last]], run = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]);
            const back = Math.abs(q[1] - p[1]) < 1.5 ? e.label.length * 3.45 + 19 : 22;
            spots.unshift(along(last - 1, Math.max(0.5, 1 - back / run)));
          }
          labelItems.push({ pts: spots, text: e.label, e: ei });
        }
        return `<g class="hl" data-k="e:${ei} n:${a.id} n:${b.id}"><path d="${d}" class="hl-hit"/><path d="${d}" class="${cls}"/>${arrow(pts[last], pts[last - 1])}${e.bidir ? arrow(pts[0], pts[1]) : ''}</g>`;
      }
      if (a.id === b.id) {
        const cx = a.x + a.w / 2, top = a.y - 30;
        const d = `M${cx - 16} ${a.y} C${cx - 18} ${top} ${cx + 18} ${top} ${cx + 16} ${a.y - 2}`;
        if (e.label) labelItems.push({ pts: [[cx, top - 8]], text: e.label, e: ei });
        return `<g class="hl" data-k="e:${ei} n:${a.id}"><path d="${d}" class="hl-hit"/><path d="${d}" class="${cls}"/>${head(cx + 16, a.y - 1, 0, 1, hcls)}</g>`;
      }
      let x1, y1, x2, y2, cx, cy;
      const rA = a.rank ?? 0, rB = b.rank ?? 0;
      if (!td) {
        if (rB - rA === 1) {
          x1 = a.x + a.w; y1 = a.y + a.h / 2; x2 = b.x; y2 = b.y + b.h / 2;
          cx = (x1 + x2) / 2; cy = (y1 + y2) / 2 + j(ei * 7 + 2, 4);
        } else if (rB - rA > 1) {
          const between = view.nodes.filter(n => (n.rank ?? 0) > rA && (n.rank ?? 0) < rB);
          const minTop = Math.min(a.y, b.y, ...between.map(n => n.y));
          const lift = minTop - 36 - (skipSlot++ % 4) * 20;
          x1 = a.x + a.w / 2; y1 = a.y; x2 = b.x + b.w / 2; y2 = b.y;
          cx = (x1 + x2) / 2; cy = lift;
        } else {
          const between = view.nodes.filter(n => (n.rank ?? 0) >= Math.min(rA, rB) && (n.rank ?? 0) <= Math.max(rA, rB));
          const minTop = Math.min(a.y, b.y, ...between.map(n => n.y));
          const lift = minTop - 38 - (backSlot++ % 4) * 20;
          x1 = a.x + a.w / 2; y1 = a.y; x2 = b.x + b.w / 2; y2 = b.y;
          cx = (x1 + x2) / 2; cy = lift;
        }
      } else {
        if (rB - rA === 1) {
          x1 = a.x + a.w / 2; y1 = a.y + a.h; x2 = b.x + b.w / 2; y2 = b.y;
          cx = (x1 + x2) / 2 + j(ei * 7 + 2, 4); cy = (y1 + y2) / 2;
        } else {
          const between = view.nodes.filter(n => (n.rank ?? 0) >= Math.min(rA, rB) && (n.rank ?? 0) <= Math.max(rA, rB));
          const maxRight = Math.max(a.x + a.w, b.x + b.w, ...between.map(n => n.x + n.w));
          const right = maxRight + 44 + ((rB > rA ? skipSlot++ : backSlot++) % 4) * 22;
          x1 = a.x + a.w; y1 = a.y + a.h / 2; x2 = b.x + b.w; y2 = b.y + b.h / 2;
          cx = right; cy = (y1 + y2) / 2;
        }
      }
      // A slanted box is narrower than its rectangle at mid-height: bring side arrows in to meet it.
      const tuck = (n, px, py) => (n.shape === 'io' && Math.abs(py - (n.y + n.h / 2)) < 1 ? px + (px <= n.x ? lean : -lean) : px);
      x1 = tuck(a, x1, y1); x2 = tuck(b, x2, y2);
      const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      const endHead = head(x2, y2, x2 - cx, y2 - cy, hcls);
      const startHead = e.bidir ? head(x1, y1, x1 - cx, y1 - cy, hcls) : '';
      if (e.label) {
        const ts = [0.5, 0.36, 0.64, 0.28, 0.72, 0.2, 0.8];
        labelItems.push({ pts: ts.map(t => qPoint(x1, y1, cx, cy, x2, y2, t)), text: e.label, e: ei });
      }
      return `<g class="hl" data-k="e:${ei} n:${a.id} n:${b.id}"><path d="${d}" class="hl-hit"/><path d="${d}" class="${cls}"/>${endHead}${startHead}</g>`;
    }).join('');
    const labelsSvg = labelItems.map(({ pts, text, e }) => {
      const pw = Math.ceil(text.length * 6.9 + 14), ph = 20;
      // Try places along the arrow, then a little off it; if none is clear, take the one that clashes least.
      let chosen = pts[0], found = false, best = Infinity, bestBox = null;
      const offsets = [[0, 0], [0, -14], [0, 14], [0, -26], [0, 26], [0, -40], [0, 40]];
      outer: for (const [px, py] of pts) {
        for (const [dx, dy] of offsets) {
          const cand = { x: px + dx - pw / 2, y: py + dy - ph / 2, w: pw, h: ph };
          const c = clashes(cand);
          if (c === 0) { chosen = [px + dx, py + dy]; placedLabels.push(cand); found = true; break outer; }
          if (c < best) { best = c; bestBox = { cand, at: [px + dx, py + dy] }; }
        }
      }
      if (!found && bestBox) { chosen = bestBox.at; placedLabels.push(bestBox.cand); }
      const [lx, ly] = chosen;
      return `<g class="hl" data-k="e:${e}"><rect x="${(lx - pw / 2).toFixed(1)}" y="${(ly - ph / 2).toFixed(1)}" width="${pw}" height="${ph}" rx="6" class="dg-pill"/><text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" class="dg-elabel">${esc(text)}</text></g>`;
    }).join('');
    // A cylinder's text sits a little lower, below its lid.
    // The UML start, end and bar are marks: their name is only a tooltip.
    const name = n => ['initial', 'final', 'bar'].includes(n.shape) ? `<title>${esc(n.label)}</title>` : `<text x="${n.x + n.w / 2}" y="${n.y + n.h / 2 + (n.shape === 'store' && !dfd ? 10 : 5)}" text-anchor="middle" class="dg-nlabel">${esc(n.label)}</text>`;
    const nodesSvg = view.nodes.map((n, ni) => `<g class="hl" data-k="n:${n.id}" tabindex="0">${symbol(n, ni * 23 + 5)}${name(n)}</g>`).join('');
    const dotsSvg = (view.junctions ?? []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" class="dg-dot"/>`).join('');
    const minY = Math.min(0, ...view.nodes.map(n => n.y), ...view.groups.map(g => g.y), ...placedLabels.map(p => p.y - 8));
    const maxX = Math.max(view.width, ...view.nodes.map(n => n.x + n.w + 24), ...placedLabels.map(p => p.x + p.w + 16));
    const maxY = Math.max(view.height, ...view.nodes.map(n => n.y + n.h + 24), ...placedLabels.map(p => p.y + p.h + 16));
    const vbY = Math.floor(minY - 8), vbW = Math.ceil(maxX), vbH = Math.ceil(maxY - vbY);
    return `<div class="tool-view dg-wrap"><svg class="dg-svg${sketch ? ' is-sketch' : ''}" style="--dg-min:${Math.round(vbW * 0.75)}px;max-width:${Math.min(vbW, 1100)}px" viewBox="0 ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}" role="img" aria-label="Diagram: ${esc(view.nodes.map(n => n.label).join(', '))}">${groupsSvg}${edgesSvg}${dotsSvg}${nodesSvg}${labelsSvg}</svg></div>`;
  }
  if (view.type === 'structogram') {
    // Nested boxes, so it stays readable as text: each choice and loop is a labelled group.
    const rows = list => list.length ? list.map(block).join('') : '<div class="ns-step ns-none" aria-label="nothing">∅</div>';
    const wide = list => Math.max(1, ...list.map(b => b.kind === 'if' ? wide(b.yes) + wide(b.no) : b.kind === 'step' ? 1 : wide(b.body)));
    const block = b => {
      if (b.kind === 'step') return `<div class="ns-step">${esc(b.text)}</div>`;
      if (b.kind === 'if') {
        // The point of the triangle sits where the two sides divide, so its lines lead into them.
        const yes = wide(b.yes), no = wide(b.no), at = Math.round(yes / (yes + no) * 1000) / 10;
        const side = (name, list, share) => `<div class="ns-branch" style="flex-grow:${share}" role="group" aria-label="${name}">${rows(list)}</div>`;
        return `<div class="ns-if" role="group" aria-label="If ${esc(b.cond)}"><div class="ns-cond"><svg class="ns-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 L${at} 100 L100 0"/></svg><span class="ns-q">${esc(b.cond)}</span><span class="ns-yes" aria-hidden="true">Yes</span><span class="ns-no" aria-hidden="true">No</span></div><div class="ns-branches">${side('Yes', b.yes, yes)}${side('No', b.no, no)}</div></div>`;
      }
      const head = `<div class="ns-head">${esc(b.kind === 'loop' ? b.head : b.foot)}</div>`, body = `<div class="ns-body">${rows(b.body)}</div>`;
      return `<div class="ns-loop" role="group" aria-label="${esc(b.kind === 'loop' ? b.head : `Repeat, ${b.foot}`)}">${b.kind === 'loop' ? head + body : body + head}</div>`;
    };
    return `<div class="tool-view ns-wrap" tabindex="0" role="region" aria-label="Nassi–Shneiderman diagram. It scrolls sideways when it is wider than the screen."><div class="ns-box" style="--ns-min:${view.columns * 130}px">${rows(view.blocks)}</div></div>`;
  }
  if (view.type === 'report') {
    return `<div class="tool-view rp">${view.blocks.map(b => b.kind === 'text' ? `<div class="rp-text">${formatHelper.renderMarkdown(b.md)}</div>` : `<section class="rp-block" data-tool="${esc(b.tool)}">${b.result?.ok ? drawResult(b.result, true) : `<p class="tool-summary tool-empty">${esc(b.tool)} needs fixing: ${esc(b.result?.summary ?? '')}</p>`}</section>`).join('')}</div>`;
  }
  return '';
}

// ---- compact links: long data is compressed (deflate) and put after #z= so it still fits in a chat message or an email ----
// The compact-link code (with its size limits and its tests) is in compact.mjs; load it once, from next to this script.
const SCRIPT_URL = document.currentScript?.src || new URL('js/app.js', document.baseURI).href;
let compactModule = null, formatModule = null, actionsModule = null;
const compactCode = () => (compactModule ??= import(new URL('compact.mjs', SCRIPT_URL).href));
const formatCode = () => (formatModule ??= import(new URL('format.mjs', SCRIPT_URL).href));
const actionsCode = () => (actionsModule ??= import(new URL('actions.mjs', SCRIPT_URL).href));

// A small line saying where the result was made. It is part of the figure, so images, the saved web page and Present carry it; the
// normal page hides it. credit=off in the address leaves it out. A tool inside a report does not repeat it: the report has one.
let creditOff = false;
function drawResult(result, nested = false) {
  const slot = result.slots ?? {};
  const notes = (result.notes ?? []).map(n => `<li>${esc(n)}</li>`).join('');
  if (!result.ok) return `<p class="tool-summary tool-empty">${esc(result.summary)}</p>${notes ? `<ul class="tool-notes">${notes}</ul>` : ''}`;
  const matches = !result.view && result.matches.length ? `<ol class="tool-matches">${result.matches.map(m => `<li><strong>${esc(m.label)}</strong><span>${esc(m.detail)}</span></li>`).join('')}</ol>` : '';
  // A summary the author wrote is a lead sentence. The tool's own summary repeats what the view shows, so it is read aloud but not drawn,
  // except for views where it is the answer (the decision matrix, the reach matrix, the timeline): there it follows the view as a plain caption.
  const quiet = ['pie', 'bars', 'table', 'facts', 'flow', 'journey', 'report', 'checklist', 'stats', 'compare', 'sequence', 'diagram', 'palette', 'contrast', 'breakeven', 'slobudget', 'capacity', 'quadrant', 'diff', 'percent', 'code', 'lines', 'tree', 'json', 'findings', 'structogram'].includes(result.view?.type);
  const meta = `<p class="tool-summary tool-meta${quiet ? ' sr-only' : ''}">${esc(result.summary)}</p>`;
  return `<figure class="tool-figure">`
    + (slot.title || slot.description ? `<header class="tool-fig-head">${slot.title ? `<h3 class="tool-fig-title">${esc(slot.title)}</h3>` : ''}${slot.description ? `<p class="tool-fig-desc">${esc(slot.description)}</p>` : ''}</header>` : '')
    + (slot.summary ? `<p class="tool-summary tool-lead is-custom">${esc(slot.summary)}</p>` : quiet ? meta : '')
    + drawView(result.view) + matches
    + (!slot.summary && !quiet ? meta : '')
    + (slot.legend ? `<p class="tool-fig-legend">${esc(slot.legend)}</p>` : '')
    + (notes ? `<ul class="tool-notes">${notes}</ul>` : '')
    + (slot.note ? `<figcaption class="tool-fig-note">${esc(slot.note)}</figcaption>` : '')
    + (creditOff || nested ? '' : `<p class="tool-credit">Made with <a href="https://tools.eknath.dev/" rel="noopener">tools.eknath.dev</a></p>`)
    + `</figure>`;
}

// The same result as plain Markdown, to paste into a chat or a document.
const toMarkdown = result => formatHelper.toMarkdown(result, (key, n) => { try { return localStorage.getItem(`ek-tools:journey:${key}:${n}`) ?? ''; } catch { return ''; } });

// The styles an image of a result needs: one entry for each family of class names a result is drawn with.
// A family left out loses its styling in the PNG or SVG only (hidden hover lines turned into black shapes), and a test checks this list.
const RESULT_STYLES = /(\.tool-|\.bars|\.bar-|\.tb|\.dm|\.tl|\.rm|\.jr|\.rp|\.st-|\.cm-|\.lk-|\.sq-|\.dg-|\.hl|\.pc-|\.pl-|\.cc-|\.hv-|\.qd|\.df|\.bc|\.lc|\.tr|\.jv|\.fd|\.ns-|\.sr-only)/;

// The figure as an image. The figure is serialised into an SVG, drawn on a canvas and saved as PNG; if the browser
// refuses the canvas, the SVG itself is saved instead.
async function figureSvg(figure, stage) {
  const box = figure.getBoundingClientRect(), pad = 24;
  // A structogram wider than the card scrolls on screen; the picture is made wide enough to hold all of it.
  const hidden = Math.max(0, ...[...figure.querySelectorAll('.ns-wrap')].map(el => el.scrollWidth - el.clientWidth));
  const width = Math.ceil(Math.max(box.width + hidden, 420)) + pad * 2;
  const style = getComputedStyle(stage ?? figure), pick = name => style.getPropertyValue(name).trim();
  const surface = style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)' ? style.backgroundColor : (pick('--ek-surface') || pick('--ek-panel') || '#151e2f'), ink = style.color || pick('--ek-text');
  const css = [...document.styleSheets].flatMap(sheet => { try { return [...sheet.cssRules]; } catch { return []; } }).filter(rule => RESULT_STYLES.test(rule.cssText)).map(rule => rule.cssText).join('\n');
  // Colours, and whatever spacing, type and corner sizes those rules use: without them the picture loses its padding.
  const vars = ['--ek-bg', '--ek-panel', '--ek-surface', '--ek-text', '--ek-muted', '--ek-border', '--ek-accent', '--ek-ok', '--ek-warn', '--ek-danger', ...new Set(css.match(/--ek-(?:space|fs|radius)-[a-z0-9-]+/g))].map(name => `${name}:${pick(name)}`).join(';');
  const copy = figure.cloneNode(true); copy.querySelector('.tool-credit')?.setAttribute('style', 'display:block');
  const inner = new XMLSerializer().serializeToString(copy);
  const sheet = `<div xmlns="http://www.w3.org/1999/xhtml" style="${vars};box-sizing:border-box;width:${width}px;padding:${pad}px;background:${surface};color:${ink};font:16px/1.5 system-ui,sans-serif"><style>${css}
.ns-wrap{overflow:visible}</style>${inner}</div>`;
  // The image has only these styles, so it is not as tall as the figure on screen. Lay it out alone, out of sight, to get its height.
  const probe = document.body.appendChild(document.createElement('div'));
  probe.style.cssText = 'all:initial;position:absolute;left:-99999px;top:0';
  probe.attachShadow({ mode: 'open' }).innerHTML = sheet;
  const height = Math.ceil(probe.shadowRoot.firstElementChild.offsetHeight) || Math.ceil(box.height) + pad * 2;
  probe.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${sheet}</foreignObject></svg>`;
  return { svg, width, height };
}
// A view that brings its own image (view.svg, a barcode) is saved as it is, so a scanner reads the file; others are drawn from the page.
async function figureImage(figure, stage, own) {
  const { svg, width, height } = own ?? await figureSvg(figure, stage);
  try {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = width * 2; canvas.height = height * 2;
    const g = canvas.getContext('2d'); g.scale(2, 2); g.drawImage(img, 0, 0);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    if (blob) return { blob, name: 'tool.png' };
  } catch { /* fall through to SVG */ }
  return { blob: new Blob([svg], { type: 'image/svg+xml' }), name: 'tool.svg' };
}
// The result as one HTML file that opens anywhere: the page's own styles are copied in, nothing is fetched.
function standaloneHtml(figure, title) {
  const css = [...document.styleSheets].flatMap(sheet => { try { return [...sheet.cssRules]; } catch { return []; } }).map(rule => rule.cssText).join('\n').slice(0, 400000);
  const theme = document.documentElement.getAttribute('data-theme') || 'dark';
  return `<!doctype html>\n<html lang="en" data-theme="${esc(theme)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${css}\nbody{margin:0;padding:32px 20px;background:var(--ek-bg);color:var(--ek-text);font:16px/1.55 system-ui,sans-serif}main{max-width:820px;margin:0 auto}footer{margin:32px auto 0;max-width:820px;font-size:12px;color:var(--ek-muted)}</style></head><body><main>${new XMLSerializer().serializeToString(figure).replace(/ xmlns="[^"]*"/, '')}</main><footer>Made with tools.eknath.dev</footer></body></html>`;
}
const slug = text => String(text || 'tool').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'tool';
const save = ({ blob, name }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

// Optional text every tool accepts. Empty ones are left out of the page and out of the link.
const SLOTS = [
  { name: 'title', label: 'Title', hint: 'A heading above the result.' },
  { name: 'description', label: 'Description', hint: 'One or two sentences on what this shows.' },
  { name: 'summary', label: 'Summary', hint: 'A headline for the result. Left empty, the tool writes its own.' },
  { name: 'legend', label: 'Legend', hint: 'How to read it, for example "Blue is done".' },
  { name: 'note', label: 'Note', hint: 'A footnote: source, date or caveat.' }
];

// What an insert button makes of the text v, with the selection from a to z, and where the cursor goes.
function insertInto(v, a, z, spec) {
  const lineStart = v.lastIndexOf('\n', a - 1) + 1, lineEnd = (i => i < 0 ? v.length : i)(v.indexOf('\n', a));
  if (spec.at === 'newline') {
    // A whole line of its own, after the one the cursor is on (or in its place, when that one is empty).
    const before = v.slice(lineStart, lineEnd).trim() ? `${v.slice(0, lineEnd)}\n` : v.slice(0, lineStart);
    return { text: before + spec.text + v.slice(lineEnd), caret: before.length + spec.text.length };
  }
  if (spec.at === 'line') {
    const lineText = v.slice(lineStart, lineEnd).replace(/^\s*(?:\[[^\]]*\]\s*)?/, '');
    if (!v) return { text: spec.text, caret: spec.text.length };
    return { text: v.slice(0, lineStart) + spec.text + lineText + v.slice(lineEnd), caret: lineStart + spec.text.length + lineText.length };
  }
  if (spec.at === 'end') {
    const lineText = v.slice(lineStart, lineEnd).replace(/\s*\[[a-zA-Z]+\]\s*$/, '').replace(/\s*\|\s*(?:yes|no|unproven)\s*$/i, '');
    return { text: v.slice(0, lineStart) + lineText + spec.text + v.slice(lineEnd), caret: lineStart + lineText.length + spec.text.length };
  }
  return { text: v.slice(0, a) + spec.text + v.slice(z), caret: a + spec.text.length };
}

async function start(form) {
  const [{ run, gather, domainOf }, data, fmt] = await Promise.all([import(form.dataset.logic), fetch(form.dataset.data).then(r => r.json()), formatCode().catch(() => null)]);
  if (fmt) formatHelper = fmt;
  // Two ways to show less than the whole page. mode=present: only the result, large, for viewing. mode=edit: only the tool (the result and its inputs, none of the article), for changing the values.
  const modeOf = q => (['present', 'edit'].includes(q.get('mode')) ? q.get('mode') : '');
  const id = `tool-${++uid}`; let query = await readAddress(), mode = modeOf(query);
  function setMode(m) { mode = m; document.documentElement.classList.toggle('sim-present', m === 'present'); document.documentElement.classList.toggle('sim-tool-only', m === 'edit'); const c = form.querySelector('.sim-controls'); if (c && m === 'edit') c.open = true; }
  setMode(mode);
  creditOff = query.get('credit') === 'off';
  let fitPage = query.get('fit') === 'page';
  // The host: lets a tool (the report) run other tools by name. Their code is loaded once, up front.
  const loaded = {};
  const toolUrl = (tool, file) => form.dataset.logic.replace(/\/tools\/[^/]+\/logic\.mjs$/, `/tools/${tool}/${file}`);
  await Promise.all(Object.keys(data.embeds ?? {}).map(async tool => { try { const [mod, d] = await Promise.all([import(toolUrl(tool, 'logic.mjs')), fetch(toolUrl(tool, 'data.json')).then(r => r.json())]); loaded[tool] = { run: mod.run, data: d }; } catch { /* that tool will show as unavailable */ } }));
  const host = { run: (tool, input) => { if (!loaded[tool]) throw new Error('it could not be loaded'); return loaded[tool].run(loaded[tool].data, input, host); } };
  const field = input => {
    let preset = query.get(input.name) ?? '', fid = `${id}-${esc(input.name)}`;
    if (input.type === 'choices') {
      const picked = new Set(preset.split(',').filter(Boolean));
      const boxes = data[input.from].map(o => `<label class="ek-choice"><input type="checkbox" name="${esc(input.name)}" value="${esc(o.id)}"${picked.has(o.id) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('');
      return `<fieldset class="ek-field"><legend>${esc(input.label)}</legend>${boxes}</fieldset>`;
    }
    if (input.type === 'select') {
      if (input.default && preset === input.default) preset = '';
      let list = input.options ? input.options.map(o => [o.value, o.label]) : Object.entries(data[input.from]).map(([key, v]) => [key, v.title]);
      // A value that came in through the address but is not in the list (for example "tb") stays selectable, so opening the link changes nothing.
      if (preset && !list.some(([key]) => key === preset)) list = [...list, [preset, preset]];
      const opts = list.map(([key, label]) => `<option value="${esc(key)}"${preset === key ? ' selected' : ''}>${esc(label)}</option>`).join('');
      return `<div class="ek-field"><label for="${fid}">${esc(input.label)}</label><select class="ek-select" id="${fid}" name="${esc(input.name)}"><option value=""${preset ? '' : ' selected'}>${esc(input.empty ?? '(my own steps)')}</option>${opts}</select>${input.hint ? `<p class="ek-hint">${esc(input.hint)}</p>` : ''}</div>`;
    }
    const hintAttr = input.hint ? ` aria-describedby="${fid}-hint"` : '';
    const textControl = `<input class="ek-input" id="${fid}" name="${esc(input.name)}" type="text" value="${esc(preset)}" inputmode="${input.type === 'number' ? 'decimal' : 'text'}" autocomplete="off"${hintAttr}>`;
    // A colour input keeps the hex field (the link still carries text) and adds the system picker beside it.
    const control = input.type === 'textarea'
      ? `<textarea class="ek-textarea" id="${fid}" name="${esc(input.name)}" rows="${input.rows ?? 4}"${hintAttr}>${esc(preset)}</textarea>`
      : input.type === 'color'
        ? `<span class="ek-color-row">${textControl}<input class="ek-color-pick" type="color" data-color-for="${esc(input.name)}" value="${/^#[0-9a-f]{6}$/i.test(preset.trim()) ? esc(preset.trim()) : '#000000'}" aria-label="Pick the ${esc(input.label.toLowerCase())}"></span>`
        : input.type === 'date'
          ? `<span class="ek-color-row">${textControl}<input class="ek-date-pick" type="date" data-date-for="${esc(input.name)}" value="${/^\d{4}-\d{2}-\d{2}$/.test(preset.trim()) ? esc(preset.trim()) : ''}" aria-label="Pick the ${esc(input.label.toLowerCase())}"></span>`
          : textControl;
    const rowsUi = input.editor ? `<div class="ek-modes" role="group" aria-label="How to edit ${esc(input.label)}"><button type="button" class="ek-btn ek-btn-sm" data-rowmode="rows" aria-pressed="true">Rows</button><button type="button" class="ek-btn ek-btn-sm" data-rowmode="text" aria-pressed="false">Text</button></div><div class="ek-rows" data-rows="${esc(input.name)}"></div>` : '';
    const insert = input.insert ? `<div class="ek-insert" role="group" aria-label="Insert into ${esc(input.label)}">${input.insert.map((b, i) => `<button type="button" class="ek-btn ek-btn-sm" data-insert="${esc(input.name)}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>` : '';
    const problems = input.check ? `<p class="ek-problem" data-problems="${esc(input.name)}" role="status" hidden></p>` : '';
    const slider = input.slider ? `<input class="ek-slider" type="range" data-slider-for="${esc(input.name)}" min="${input.slider.min}" max="${input.slider.max}" step="${input.slider.step}" value="${esc(preset || input.slider.min)}" aria-label="Slide the ${esc(input.label.toLowerCase())}">` : '';
    return `<div class="ek-field"><label for="${fid}">${esc(input.label)}</label>${rowsUi}${insert}${control}${slider}${problems}${input.hint ? `<p class="ek-hint" id="${fid}-hint">${esc(input.hint)}</p>` : ''}</div>`;
  };
  const optionalOpen = SLOTS.some(slot => query.get(slot.name));
  const optional = `<details class="ek-more"${optionalOpen ? ' open' : ''}><summary>Optional text</summary>${SLOTS.map(slot => field({ ...slot, type: slot.name === 'title' ? 'text' : 'textarea', rows: 2 })).join('')}</details>`;
  const names = [...data.inputs.map(i => i.name), ...SLOTS.map(slot => slot.name)];
  const example = data.example_link ? `<button type="button" class="ek-btn ek-btn-sm" data-example>Reset to example</button>` : '';
  const btn = (attr, text, title) => `<button type="button" class="ek-btn ek-btn-sm" ${attr} title="${esc(title)}">${text}</button>`;
  const item = (attr, text) => `<button type="button" class="ek-menu-item" ${attr}>${text}</button>`;
  const MENU_TITLES = { Download: 'Save the result as a picture, a web page or a file', More: 'Links to this result, the text version and the data' };
  const menu = (label, items, keep) => `<details class="ek-menu"${keep ? ' data-keep' : ''}><summary class="ek-btn ek-btn-sm" title="${esc(MENU_TITLES[label] ?? label)}"><span>${label}</span><span class="ek-caret" aria-hidden="true"></span></summary><div class="ek-menu-list" aria-label="${esc(label)}">${items}</div></details>`;
  // The tool is two things: the stage (the result, large) and the controls (small).
  const wide = !!form.closest('.sim.is-wide');
  // Four outlined controls. Download: every file you can save. Embed: copies an iframe for another page (one action, no menu). Preview: only the result, large. More: the two links and the rarely used things.
  const downloadItems = item('data-dl="png"', 'Image (PNG)') + item('data-dl="svg"', 'Image (SVG)') + (data.tool === 'diagram' ? item('data-dl="excalidraw"', 'Excalidraw (.excalidraw)') : '') + item('data-dl="html"', 'Web page (HTML)') + item('data-dl="md"', 'Markdown file') + item('data-dl="json"', 'Data (JSON)') + item('data-dl="print"', 'Print or save as PDF') + item('data-fit', 'Fit PDF on one page: off');
  const moreItems = item('data-copy-present', 'View-only link') + item('data-copy-edit', 'Editable link') + item('data-copy-md', 'Text as Markdown') + item('data-toggle-json aria-pressed="false"', 'Show the data a model receives') + item('data-credit', 'Credit line: on');
  const editFirst = !!form.closest('.sim.is-edit');
  form.innerHTML = `<details class="sim-controls"${editFirst ? ' open' : ''}><summary>${editFirst ? 'Your input' : 'Edit this view'}</summary><div class="sim-fields">${data.inputs.map(field).join('')}${optional}<p class="sim-buttons ek-btns">${example}<button type="button" class="ek-btn ek-btn-quiet ek-btn-sm" data-undo disabled title="Put back what was there a moment ago">Undo</button><button type="button" class="ek-btn ek-btn-quiet ek-btn-sm" data-clear>Clear</button></p></div></details>`
    + `<div class="sim-stage"><div class="sim-bar" role="toolbar" aria-label="Result actions">${menu('Download', downloadItems, true)}${btn('data-dl="embed"', 'Embed', 'Copy an iframe that shows this result on another page')}${btn('data-present aria-pressed="false"', 'Result only', 'Show only the result, large, with nothing else on the page')}${menu('More', moreItems)}<span class="tool-copied" role="status"></span><button type="button" class="ek-btn ek-btn-sm" data-edit hidden>Edit</button></div><div class="tool-out" aria-live="polite"></div><pre class="sim-json" hidden></pre></div><p class="sim-fullpage"><a data-fullpage href="#">Open the full page, with the article</a></p>`;
  const out = form.querySelector('.tool-out'), pre = form.querySelector('.sim-json'), copied = form.querySelector('.tool-copied');
  setMode(mode);
  let last = null, lastAt = null;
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
    if (creditOff) params.set('credit', 'off');
    if (fitPage) params.set('fit', 'page');
    const text = params.toString(); return location.origin + location.pathname + (text ? `#${text}` : '');
  };
  // Every slot is optional: nothing is drawn for an empty one, so there is no blank heading or gap.
  const draw = drawResult;
  // The address follows what you do. Typing replaces the current entry; a journey step adds one, so Back goes to the step before.
  // A long address stays compact (#z=) and is never rewritten into the long form.
  let addressToken = 0, pushNext = false;
  const writeAddress = async (plain, input, mode, push) => {
    const token = ++addressToken; let url = plain;
    if (plain.length >= 1500) { try { url = await compact(input, mode); } catch { /* keep the long form */ } }
    if (token !== addressToken || url === location.href) return;
    (push ? history.pushState : history.replaceState).call(history, null, '', url);
  };
  // Row editor: a table-like input as real rows and cells. The text box stays the truth (and is one click away), so the address does not change.
  const STATE_WORDS = { ok: ['ok', 'pass', 'passed', 'good', 'green', 'up'], warn: ['warn', 'warning', 'amber', 'yellow', 'slow'], danger: ['danger', 'fail', 'failed', 'error', 'err', 'red', 'bad', 'down'] };
  const stateOf = word => Object.keys(STATE_WORDS).find(k => STATE_WORDS[k].includes(String(word ?? '').trim().toLowerCase())) ?? '';
  const bullet = line => line.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim();
  const ROW_FORMATS = {
    stats: {
      add: 'Add a number',
      columns: [{ key: 'label', label: 'Label', hint: 'Build' }, { key: 'value', label: 'Value', hint: '45 ms' }, { key: 'status', label: 'Status', options: [['', 'No status'], ['ok', 'ok'], ['warn', 'warn'], ['danger', 'danger']] }, { key: 'note', label: 'Note (optional)', hint: 'p95, last run', wide: true }],
      parse(line) {
        let raw = bullet(line), tag = '';
        const t = /\s*\[([a-zA-Z]+)\]\s*$/.exec(raw); if (t) { tag = t[1]; raw = raw.slice(0, t.index).trim(); }
        if (raw.includes('|')) { const c = raw.split('|').map(x => x.trim()); return { label: c[0], value: c[1] ?? '', status: stateOf(c[2] || tag), note: c.slice(3).join(' | ') }; }
        const eq = /^([^:=]+?)\s*[:=]\s*(.+)$/.exec(raw); return eq ? { label: eq[1], value: eq[2], status: stateOf(tag), note: '' } : { label: raw, value: '', status: stateOf(tag), note: '' };
      },
      format: r => (r.label || r.value) ? [r.label, r.value, ...(r.status || r.note ? [r.status] : []), ...(r.note ? [r.note] : [])].join(' | ') : ''
    },
    checklist: {
      add: 'Add an item',
      columns: [{ key: 'state', label: 'State', options: [['', 'To do'], ['x', 'Done'], ['~', 'In progress'], ['!', 'Blocked']] }, { key: 'text', label: 'Item', hint: 'Write the tests', grow: true }],
      parse(line) { const m = /^\[\s*([^\]]*?)\s*\]\s*(.*)$/.exec(bullet(line)); const mark = m ? m[1] : ''; return { state: ({ x: 'x', X: 'x', '✓': 'x', '✔': 'x', '~': '~', '!': '!' })[mark] ?? '', text: m ? m[2] : bullet(line) }; },
      format: r => r.text ? `[${r.state || ' '}] ${r.text}` : ''
    },
    quadrant: {
      add: 'Add a point',
      columns: [{ key: 'label', label: 'Label', hint: 'Search box', half: true }, { key: 'x', label: 'x', hint: '2' }, { key: 'y', label: 'y', hint: '8' }, { key: 'note', label: 'Note (optional)', hint: 'people ask for it daily', wide: true }],
      parse(line) { const c = bullet(line).split('|').map(x => x.trim()); return { label: c[0] ?? '', x: c[1] ?? '', y: c[2] ?? '', note: c.slice(3).join(' | ') }; },
      format: r => (r.label || r.x || r.y) ? [r.label, r.x, r.y, ...(r.note ? [r.note] : [])].join(' | ') : ''
    },
    'failure-table': {
      add: 'Add a failure',
      columns: [{ key: 'part', label: 'Part', hint: 'Chat webhook', half: true }, { key: 'fails', label: 'What fails', hint: 'times out', half: true }, { key: 'effect', label: 'Effect', hint: 'message is lost', half: true }, { key: 'handling', label: 'Handling', hint: 'retry, then log', half: true }],
      parse(line) { const c = bullet(line).split('|').map(x => x.trim()); return { part: c[0] ?? '', fails: c[1] ?? '', effect: c[2] ?? '', handling: c.slice(3).join(' | ') }; },
      format: r => (r.part || r.fails) ? [r.part, r.fails, r.effect, r.handling].join(' | ').replace(/(\s\|\s)+$/, '') : ''
    },
    estimate: {
      add: 'Add a task',
      columns: [{ key: 'task', label: 'Task', hint: 'Login screen', grow: true }, { key: 'best', label: 'Best', hint: '2' }, { key: 'likely', label: 'Likely', hint: '3' }, { key: 'worst', label: 'Worst', hint: '6' }],
      parse(line) { const c = bullet(line).split('|').map(x => x.trim()); return { task: c[0] ?? '', best: c[1] ?? '', likely: c[2] ?? '', worst: c[3] ?? '' }; },
      format: r => (r.task || r.best || r.likely || r.worst) ? [r.task, r.best, r.likely, r.worst].join(' | ') : ''
    },
    'state-machine': {
      add: 'Add a move',
      columns: [{ key: 'from', label: 'From state', hint: 'Draft' }, { key: 'event', label: 'Event', hint: 'submit' }, { key: 'to', label: 'To state', hint: 'Review' }],
      parse(line) { const m = /^(.+?)\s*(?:->|→)\s*(.+?)\s*(?::|\|)\s*(.*)$/.exec(bullet(line)) || /^(.+?)\s*(?:->|→)\s*(.+)$/.exec(bullet(line)); return m ? { from: m[1].trim(), event: (m[3] ?? '').trim(), to: m[2].trim() } : { from: bullet(line), event: '', to: '' }; },
      format: r => (r.from || r.to) ? `${r.from} -> ${r.to}${r.event ? `: ${r.event}` : ''}` : ''
    },
    'bar-chart': {
      add: 'Add a bar',
      columns: [{ key: 'name', label: 'Name', hint: 'Core', grow: true }, { key: 'value', label: 'Value', hint: '12' }],
      split: t => (t.includes('\n') ? t.split('\n') : t.split(/\s*[,;]\s*(?=[^=,;]*=)/)),
      parse(line) { const m = /^(.*?)\s*[=:]\s*(.+)$/.exec(bullet(line)); return m ? { name: m[1].trim(), value: m[2].trim() } : { name: bullet(line), value: '' }; },
      format: r => (r.name || r.value) ? `${r.name}=${r.value}` : ''
    },
    'line-chart': {
      add: 'Add a point',
      columns: [{ key: 'name', label: 'Name', hint: 'Jan', grow: true }, { key: 'value', label: 'Value', hint: '12' }],
      setup(text) {
        const first = String(text).split('\n').map(l => l.trim()).find(Boolean) ?? '';
        if (first.includes('|')) { const names = first.split('|').map(x => x.trim()); this.header = true; this.columns = names.map((name, i) => ({ key: `c${i}`, label: name || `Column ${i + 1}`, showLabel: i > 0, hint: i ? '12' : 'Jan', grow: i === 0 })); }
        else { this.header = false; this.columns = [{ key: 'name', label: 'Name', hint: 'Jan', grow: true }, { key: 'value', label: 'Value', hint: '12' }]; }
      },
      split: t => (t.includes('\n') ? t.split('\n') : t.split(/\s*[,;]\s*(?=[^=,;]*=)/)),
      parse(line) {
        if (this.header) { const c = bullet(line).split('|').map(x => x.trim()), row = {}; this.columns.forEach((col, k) => { row[col.key] = c[k] ?? ''; }); return row; }
        const m = /^(.*?)\s*[=:]\s*(.+)$/.exec(bullet(line)); return m ? { name: m[1].trim(), value: m[2].trim() } : { name: bullet(line), value: '' };
      },
      format(r) {
        if (this.header) { const cells = this.columns.map(c => r[c.key] ?? ''); return cells.some(Boolean) ? cells.join(' | ') : ''; }
        return (r.name || r.value) ? `${r.name}=${r.value}` : '';
      }
    },
    tree: {
      add: 'Add a branch',
      columns: [{ key: 'level', label: 'Level', options: [['0', 'Top'], ['1', 'Under top'], ['2', 'Level 3'], ['3', 'Level 4'], ['4', 'Level 5']], half: true }, { key: 'label', label: 'Name', hint: 'src', grow: true }],
      parse(line) { const indent = line.match(/^\s*/)[0].replace(/\t/g, '  ').length; return { level: String(Math.min(Math.floor(indent / 2), 4)), label: line.trim() }; },
      format: r => r.label ? '  '.repeat(Number(r.level) || 0) + r.label : ''
    },
    'table-viewer': {
      add: 'Add a row',
      header: true,
      columns: [{ key: 'c0', label: 'Column 1', hint: 'Name', grow: true }, { key: 'c1', label: 'Column 2', hint: 'Value' }],
      setup(text) {
        const first = String(text).split('\n').map(l => l.trim()).find(Boolean) ?? '';
        const names = first.split('|').map(x => x.trim()).filter(Boolean);
        const n = Math.max(2, names.length);
        this.columns = Array.from({ length: n }, (_, i) => ({ key: `c${i}`, label: names[i] || `Column ${i + 1}`, showLabel: true, hint: names[i] || `Column ${i + 1}`, grow: i === 0 }));
      },
      parse(line) { const c = bullet(line).replace(/^\||\|$/g, '').split('|').map(x => x.trim()), row = {}; this.columns.forEach((col, k) => { row[col.key] = c[k] ?? ''; }); return row; },
      format(r) { const cells = this.columns.map(c => r[c.key] ?? ''); return cells.some(Boolean) ? cells.join(' | ') : ''; }
    },
    flow: {
      add: 'Add a step',
      columns: [{ key: 'step', label: 'Step', hint: 'Build', wide: true }],
      split: t => (t.includes('\n') ? t.split('\n') : t.split(/\s*(?:->|→|,|;)\s*/)),
      parse(line) { return { step: bullet(line) }; },
      format: r => r.step ?? ''
    },
    timeline: {
      add: 'Add an event',
      columns: [{ key: 'state', label: 'State', options: [['', 'Open'], ['x', 'Done']] }, { key: 'date', label: 'Date', hint: '2026-12-20' }, { key: 'title', label: 'Event', hint: 'Report tool', grow: true }, { key: 'note', label: 'Note (optional)', hint: 'for the automation', wide: true }],
      parse(line) { let raw = bullet(line), state = ''; const m = /^\[\s*([^\]]*?)\s*\]\s*(.*)$/.exec(raw); if (m) { state = /^[xX✓✔]$/.test(m[1]) ? 'x' : ''; raw = m[2]; } const c = raw.split('|').map(x => x.trim()); return { state, date: c[0] ?? '', title: c[1] ?? '', note: c.slice(2).join(' | ') }; },
      format: r => (r.date || r.title) ? `${r.state === 'x' ? '[x] ' : ''}${[r.date, r.title, ...(r.note ? [r.note] : [])].join(' | ')}` : ''
    },
    'reach-matrix': {
      add: 'Add a link',
      columns: [{ key: 'from', label: 'From', hint: 'Build server', half: true }, { key: 'to', label: 'To', hint: 'Chat', half: true }, { key: 'state', label: 'Proven?', options: [['unproven', 'Unproven'], ['yes', 'Yes'], ['no', 'No']] }, { key: 'how', label: 'How (optional)', hint: 'HTTPS call tested', grow: true }],
      parse(line) { const m = /^(.+?)\s*(?:->|→)\s*(.+?)\s*(?:\|\s*(.*))?$/.exec(bullet(line)); if (!m) return { from: bullet(line), to: '', state: 'unproven', how: '' }; const c = (m[3] ?? '').split('|').map(x => x.trim()); return { from: m[1].trim(), to: m[2].trim(), state: ['yes', 'no', 'unproven'].includes((c[0] ?? '').toLowerCase()) ? c[0].toLowerCase() : 'unproven', how: c.slice(1).join(' | ') }; },
      format: r => (r.from || r.to) ? `${r.from} -> ${r.to} | ${r.state || 'unproven'}${r.how ? ` | ${r.how}` : ''}` : ''
    },
    sequence: {
      add: 'Add a message',
      columns: [{ key: 'from', label: 'From', hint: 'Browser', half: true }, { key: 'kind', label: 'Kind', options: [['->', 'Call'], ['-->', 'Reply']] }, { key: 'to', label: 'To', hint: 'API', half: true }, { key: 'text', label: 'Message', hint: 'GET /profile', wide: true }],
      parse(line) { const m = /^(.+?)\s*(-->|->)\s*(.+?)\s*(?::\s*(.*))?$/.exec(bullet(line)); return m ? { from: m[1].trim(), kind: m[2], to: m[3].trim(), text: (m[4] ?? '').trim() } : { from: bullet(line), kind: '->', to: '', text: '' }; },
      format: r => (r.from || r.to) ? `${r.from} ${r.kind || '->'} ${r.to}${r.text ? `: ${r.text}` : ''}` : ''
    },
    lookup: {
      add: 'Add a range',
      columns: [{ key: 'max', label: 'Up to', hint: '10^5' }, { key: 'answer', label: 'Answer', hint: 'O(n log n)', grow: true }, { key: 'note', label: 'Note (optional)', hint: 'sorting, heap or sweep', wide: true }],
      parse(line) { const c = bullet(line).split('|').map(x => x.trim()); return { max: c[0] ?? '', answer: c[1] ?? '', note: c.slice(2).join(' | ') }; },
      format: r => (r.max || r.answer) ? [r.max, r.answer, ...(r.note ? [r.note] : [])].join(' | ') : ''
    },
    journey: {
      add: 'Add a step',
      columns: [{ key: 'title', label: 'Step', hint: 'Frame', wide: true }, { key: 'do', label: 'What to do', hint: 'Write the goal in one sentence', wide: true }, { key: 'output', label: 'What it produces', hint: 'The sentence', half: true }, { key: 'guard', label: 'Check before moving on', hint: 'No trigger: ask', half: true }],
      parse(line) { const c = bullet(line).split('|').map(x => x.trim()); return { title: c[0] ?? '', do: c[1] ?? '', output: c[2] ?? '', guard: c.slice(3).join(' | ') }; },
      format: r => r.title ? [r.title, r.do, r.output, r.guard].join(' | ').replace(/(\s\|\s)+$/, '') : ''
    },
    diagram: {
      add: 'Add an arrow',
      // A group or shape line is one piece of text, so its row is one box.
      whole: { test: r => !r.to && /^(group|shape)\s+[^:=]+[:=]/i.test(r.from ?? ''), label: 'Group or shape line' },
      columns: [{ key: 'from', label: 'From', hint: 'Browser', half: true }, { key: 'arrow', label: 'Arrow', options: [['->', 'Arrow'], ['-->', 'Dashed'], ['<->', 'Both ways']] }, { key: 'to', label: 'To', hint: 'API', half: true }, { key: 'label', label: 'Label (optional)', hint: 'HTTPS', wide: true }],
      parse(line) { const m = /^(.+?)\s*(<->|-->|->)\s*(.+?)\s*(?::\s*(.*))?$/.exec(bullet(line)); return m ? { from: m[1].trim(), arrow: m[2], to: m[3].trim(), label: (m[4] ?? '').trim() } : { from: bullet(line), arrow: '->', to: '', label: '' }; },
      format: r => !(r.from || r.to) ? '' : (!r.to ? r.from : `${r.from} ${r.arrow || '->'} ${r.to}${r.label ? `: ${r.label}` : ''}`)
    },
    // Criteria, one per line: a name and a weight; a leading "-" means lower is better.
    'decision-criteria': {
      add: 'Add a criterion',
      columns: [{ key: 'name', label: 'Criterion', hint: 'Setup speed', grow: true }, { key: 'weight', label: 'Weight', hint: '3' }, { key: 'dir', label: 'Better when', options: [['', 'Higher'], ['-', 'Lower']] }],
      split: t => (t.includes('\n') ? t.split('\n') : t.split(/\s*[,;]\s*/)),
      parse(line) { const m = /^(-?)\s*(.*?)\s+(\d+(?:\.\d+)?)$/.exec(bullet(line)); return m ? { name: m[2].trim(), weight: m[3], dir: m[1] } : { name: bullet(line).replace(/^-/, '').trim(), weight: '', dir: bullet(line).startsWith('-') ? '-' : '' }; },
      format: r => r.name ? `${r.dir === '-' ? '-' : ''}${r.name}${r.weight ? ` ${r.weight}` : ''}` : ''
    },
    // Options: a name and one score for each criterion above. The columns follow the criteria.
    'decision-options': {
      add: 'Add an option',
      columns: [],
      setup(text, form) {
        const names = (String(form.elements.criteria?.value ?? '').includes('\n') ? String(form.elements.criteria.value).split('\n') : String(form.elements.criteria?.value ?? '').split(/\s*[,;]\s*/)).map(x => x.trim().replace(/^-/, '').replace(/\s+\d+(?:\.\d+)?$/, '').trim()).filter(Boolean);
        this.names = names.length ? names : ['Criterion 1'];
        this.columns = [{ key: 'name', label: 'Option', hint: 'Telegram bot', grow: true }, ...this.names.map((n, i) => ({ key: `s${i}`, label: n, showLabel: true, hint: '0 to 10' }))];
      },
      blank() { return Object.fromEntries(this.columns.map(c => [c.key, ''])); },
      parse(line) { const m = /^(.*?)\s*:\s*(.*)$/.exec(bullet(line)); const name = m ? m[1].trim() : bullet(line), scores = m ? m[2].split(',').map(x => x.trim()) : []; return { name, ...Object.fromEntries(this.columns.slice(1).map((c, i) => [c.key, scores[i] ?? ''])) }; },
      format(r) { const keys = Object.keys(r).filter(k => /^s\d+$/.test(k)).sort((a, b) => a.slice(1) - b.slice(1)); return r.name ? `${r.name}: ${keys.map(k => r[k] ?? '').join(', ')}` : ''; }
    },
    // The first line names the aspect and the options; every other line is a row of text.
    compare: {
      add: 'Add a row', header: true,
      extra: [{ label: '+ Add an option', focusFromEnd: 0, run: lines => lines.map((l, i) => [...l.split('|').map(x => x.trim()), i === 0 ? `Option ${l.split('|').length}` : ''].join(' | ')) }],
      columns: [],
      setup(text) {
        const first = String(text).split('\n').map(l => l.trim()).find(Boolean) ?? '', names = first.split('|').map(x => x.trim()), n = Math.max(3, names.length);
        this.columns = Array.from({ length: n }, (_, i) => ({ key: `c${i}`, label: names[i] || (i ? `Option ${i}` : 'Aspect'), hint: i ? 'text' : 'Setup', showLabel: true, half: true }));
      },
      blank() { return Object.fromEntries(this.columns.map(c => [c.key, ''])); },
      parse(line) { const c = bullet(line).split('|').map(x => x.trim()); return Object.fromEntries(this.columns.map((col, k) => [col.key, c[k] ?? ''])); },
      format: r => { const cells = Object.keys(r).filter(k => /^c\d+$/.test(k)).sort((a, b) => a.slice(1) - b.slice(1)).map(k => r[k] ?? ''); return cells.some(Boolean) ? cells.join(' | ') : ''; }
    },
    // The first line names the conditions and the outcome; every other line is a rule with Yes, No or Either for each condition.
    'decision-table': {
      add: 'Add a rule', header: true,
      extra: [{ label: '+ Add a condition', focusFromEnd: 1, run: lines => lines.map((l, i) => { const c = l.split('|').map(x => x.trim()); const out = c.pop(); return [...c, i === 0 ? `Condition ${c.length + 1}` : '-', out].join(' | '); }) }],
      columns: [],
      setup(text) {
        const first = String(text).split('\n').map(l => l.trim()).find(Boolean) ?? '';
        const n = Math.max(2, first.split('|').length - 1), YN = [['Y', 'Yes'], ['N', 'No'], ['-', 'Either']];
        const names = first.split('|').map(x => x.trim());
        this.columns = [...Array.from({ length: n }, (_, i) => ({ key: `c${i}`, label: names[i] || `Condition ${i + 1}`, showLabel: true, hint: ['Paid', 'In stock', 'Address known'][i] ?? `Condition ${i + 1}`, options: YN, half: true })), { key: 'out', label: 'Outcome', hint: 'Ship', grow: true }];
      },
      blank() { return Object.fromEntries(this.columns.map(c => [c.key, c.options ? '-' : ''])); },
      parse(line, i) {
        const c = bullet(line).split('|').map(x => x.trim()), row = {};
        this.columns.forEach((col, k) => { const v = k === this.columns.length - 1 ? c.slice(k).join(' | ') : (c[k] ?? ''); row[col.key] = i === 0 || !col.options ? v : (/^(y|yes|true|1|✓)$/i.test(v) ? 'Y' : /^(n|no|false|0|✕)$/i.test(v) ? 'N' : /^(-|\*|any|either)$/i.test(v) ? '-' : v); });
        return row;
      },
      format: r => { const cells = Object.keys(r).filter(k => /^c\d+$|^out$/.test(k)).sort((a, b) => (a === 'out') - (b === 'out') || a.slice(1) - b.slice(1)).map(k => r[k] ?? ''); return cells.some(v => v && v !== '-') || cells.length ? cells.join(' | ') : ''; }
    }
  };
  ROW_FORMATS['pie-chart'] = ROW_FORMATS['bar-chart'];
  const rowEditors = data.inputs.filter(i => i.editor && ROW_FORMATS[i.editor]).map(i => ({ input: i, fmt: ROW_FORMATS[i.editor], el: () => form.elements[i.name], box: form.querySelector(`[data-rows="${i.name}"]`) }));
  const rowHtml = (fmt, row, n) => { const whole = fmt.whole?.test(row); return `<div class="ek-row${fmt.header && n === 0 ? ' is-head' : ''}" data-n="${n}" data-head="${fmt.header && n === 0 ? '1' : ''}" data-raw="${esc(row.__raw ?? '')}">${(fmt.header && n === 0 ? fmt.columns.map(c => ({ ...c, options: null, hint: c.key === 'out' ? 'Outcome' : c.hint })) : fmt.columns).map((c, k) => {
    const label = `${esc(whole && !k ? fmt.whole.label : c.label)}, row ${n + 1}`, v = row[c.key] ?? '';
    const control = c.options
      ? `<select class="ek-select" data-key="${c.key}" aria-label="${label}">${c.options.map(([val, text]) => `<option value="${esc(val)}"${v === val ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`
      : `<input class="ek-input" data-key="${c.key}" type="text" value="${esc(v)}" placeholder="${esc(c.hint ?? '')}" title="${esc(v)}" aria-label="${label}" autocomplete="off">`;
    const vis = c.showLabel && !(fmt.header && n === 0) ? `<small class="ek-cell-l">${esc(c.label)}</small>` : '';
    return `<span class="ek-cell${c.wide || (whole && !k) ? ' is-wide' : ''}${c.grow ? ' is-grow' : ''}${c.half && !whole ? ' is-half' : ''}"${whole && k ? ' hidden' : ''}>${vis}${control}</span>`;
  }).join('')}${fmt.header && n === 0 ? '' : `<button type="button" class="ek-btn ek-btn-sm ek-btn-quiet ek-row-x" data-rowdel="${n}" aria-label="Remove row ${n + 1}">×</button>`}</div>`; };
  const rowsFromDom = ed => [...ed.box.querySelectorAll('.ek-row')].map(r => ({ ...Object.fromEntries([...r.querySelectorAll('[data-key]')].map(c => [c.dataset.key, c.value])), __raw: r.dataset.raw, __head: r.dataset.head }));
  // A row you have not changed keeps the line exactly as it was written, so opening Rows never rewrites your text.
  const sameRow = (ed, row) => row.__raw && ed.fmt.columns.every(c => (ed.fmt.parse(row.__raw, row.__head ? 0 : undefined)[c.key] ?? '') === (row[c.key] ?? ''));
  const lineOf = (ed, row) => sameRow(ed, row) ? row.__raw.trim() : ed.fmt.format(row);
  const rowsToText = (ed, rows) => rows.map(r => lineOf(ed, r)).filter(Boolean).join('\n');
  const drawRows = (ed, rows) => {
    ed.box.innerHTML = `${rows.map((r, n) => rowHtml(ed.fmt, r, n)).join('')}<p class="ek-rows-add"><button type="button" class="ek-btn ek-btn-sm" data-rowadd>+ ${esc(ed.fmt.add)}</button>${(ed.fmt.extra ?? []).map((x, i) => ` <button type="button" class="ek-btn ek-btn-sm" data-extra="${i}">${esc(x.label)}</button>`).join('')}</p>`;
  };
  // Show the rows for what the text says now. Skipped while you are typing in a row, so the cursor stays where it is.
  const syncRows = () => {
    for (const ed of rowEditors) {
      if (ed.box.hidden || ed.box.contains(document.activeElement)) continue;
      const text = String(ed.el().value ?? '');
      ed.fmt.setup?.(text, form);
      const sig = JSON.stringify(ed.fmt.columns.map(c => `${c.key}:${c.label}`)), lines = ed.fmt.split ? ed.fmt.split(text) : text.split('\n');
      if (ed.box.childElementCount && ed.sig === sig && rowsToText(ed, rowsFromDom(ed)) === lines.map(l => l.trim()).filter(Boolean).join('\n')) continue;
      ed.sig = sig;
      const rows = lines.filter(l => l.trim()).map((l, i) => ({ ...ed.fmt.parse(l, i), __raw: l, __head: ed.fmt.header && i === 0 ? '1' : '' }));
      drawRows(ed, rows.length ? rows : [ed.fmt.blank ? ed.fmt.blank() : Object.fromEntries(ed.fmt.columns.map(c => [c.key, '']))]);
    }
  };
  const setRowMode = (ed, mode, remember) => {
    const rows = mode === 'rows', field = ed.box.closest('.ek-field');
    ed.box.hidden = !rows; ed.el().hidden = rows;
    field.querySelector('.ek-insert')?.toggleAttribute('hidden', rows);
    field.querySelector('.ek-hint')?.toggleAttribute('hidden', rows);
    field.querySelectorAll('[data-rowmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rowmode === mode)));
    if (rows) syncRows();
    if (remember) { try { localStorage.setItem(`ek-tools:editor:${data.tool}`, mode); } catch { /* storage blocked */ } }
  };
  const pushRows = ed => { ed.el().value = rowsToText(ed, rowsFromDom(ed)); };
  for (const ed of rowEditors) {
    const field = ed.box.closest('.ek-field');
    field.addEventListener('click', event => {
      const m = event.target.closest?.('[data-rowmode]'); if (m) { setRowMode(ed, m.dataset.rowmode, true); return; }
      if (!ed.box.contains(event.target)) return;
      const extra = event.target.closest('[data-extra]');
      if (extra) {
        // A button the format brings with it (for example a new condition, a column in every row).
        const spec = ed.fmt.extra[Number(extra.dataset.extra)], lines = String(ed.el().value ?? '').split('\n').map(l => l.trim()).filter(Boolean);
        ed.el().value = spec.run(lines).join('\n'); ed.el().dispatchEvent(new Event('input', { bubbles: true })); syncRows();
        const heads = ed.box.querySelectorAll('.ek-row.is-head [data-key]'); heads[heads.length - 1 - (spec.focusFromEnd ?? 0)]?.focus();
        return;
      }
      const del = event.target.closest('[data-rowdel]'), add = event.target.closest('[data-rowadd]'); if (!del && !add) return;
      const rows = rowsFromDom(ed); if (del) rows.splice(Number(del.dataset.rowdel), 1); else rows.push(ed.fmt.blank ? ed.fmt.blank() : Object.fromEntries(ed.fmt.columns.map(c => [c.key, ''])));
      drawRows(ed, rows.length ? rows : [ed.fmt.blank ? ed.fmt.blank() : Object.fromEntries(ed.fmt.columns.map(c => [c.key, '']))]); pushRows(ed);
      ed.el().dispatchEvent(new Event('input', { bubbles: true }));
      ed.box.querySelector(add ? '.ek-row:last-of-type [data-key]' : '[data-key]')?.focus();
    });
    const edit = event => {
      if (!event.target.matches?.('[data-key]')) return;
      if (event.target.tagName === 'INPUT') event.target.title = event.target.value;
      const head = event.target.closest('.ek-row.is-head');
      if (head) { const at = [...head.querySelectorAll('[data-key]')].indexOf(event.target); ed.box.querySelectorAll('.ek-row:not(.is-head)').forEach(r => { const l = r.querySelectorAll('.ek-cell-l')[at]; if (l) l.textContent = event.target.value || `Condition ${at + 1}`; }); }
      pushRows(ed);
    };
    ed.box.addEventListener('input', edit); ed.box.addEventListener('change', edit);
    let saved = ''; try { saved = localStorage.getItem(`ek-tools:editor:${data.tool}`) ?? ''; } catch { /* storage blocked */ }
    setRowMode(ed, saved === 'text' ? 'text' : 'rows', false);
  }
  // Line by line help under a text box: which line is wrong, and what is allowed there.
  const lineProblems = (rules, text) => {
    const found = [];
    text.replace(/\r/g, '').split('\n').forEach((raw, i) => {
      const line = raw.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim(), n = i + 1; if (!line) return;
      for (const r of rules) {
        let bad = null;
        if (r.kind === 'needs' && !r.any.some(t => line.includes(t)) && !/^group\s/i.test(line)) bad = `Line ${n} ${r.use}.`;
        else if (r.kind === 'cells' && line.split(r.sep).filter(c => c.trim()).length < r.min) bad = `Line ${n} ${r.use}.`;
        else if (r.kind === 'marker') { const m = /^\[\s*([^\]]*?)\s*\]/.exec(line); if (m && !r.allowed.includes(m[1])) bad = `Line ${n}: “[${m[1]}]” is not ${r.say}. Use ${r.use}.`; }
        else if (r.kind === 'tag') { const m = /\[([a-zA-Z]+)\]\s*$/.exec(line); if (m && !r.allowed.includes(m[1].toLowerCase())) bad = `Line ${n}: “${m[1]}” is not ${r.say}. Use ${r.use}.`; }
        else if (r.kind === 'cell' && line.includes(r.sep)) { const raw = (line.split(r.sep)[r.index] ?? '').trim(); if (!r.allowed.includes(raw.toLowerCase())) bad = `Line ${n}: “${raw}” is not ${r.say}. Use ${r.use}.`; }
        if (bad) { found.push(bad); break; }
      }
    });
    return found;
  };
  const checkLines = () => {
    for (const input of data.inputs) {
      if (!input.check) continue;
      const box = form.querySelector(`[data-problems="${input.name}"]`); if (!box) continue;
      const found = lineProblems(input.check, String(form.elements[input.name]?.value ?? '')).slice(0, 3);
      box.hidden = !found.length; box.textContent = found.join(' ');
    }
  };
  // The buttons under a text box write the syntax for you: at the cursor, at the start of the line, or at its end.
  form.addEventListener('click', event => {
    const b = event.target.closest?.('[data-insert]'); if (!b) return;
    const input = data.inputs.find(i => i.name === b.dataset.insert), spec = input.insert[Number(b.dataset.i)], el = form.elements[input.name];
    const v = el.value, a = el.selectionStart ?? v.length, z = el.selectionEnd ?? a;
    const { text: next, caret } = insertInto(v, a, z, spec);
    el.value = next; el.focus(); el.setSelectionRange(caret, caret);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // What was looked up, for a tool that goes to the network. It is used only while the domain still matches.
  let looked = null;
  const undo = { stack: [], now: null, at: 0, busy: false };
  const syncPickers = () => {
    form.querySelectorAll('[data-color-for]').forEach(pick => { const v = form.elements[pick.dataset.colorFor]?.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) pick.value = v; else if (/^#[0-9a-f]{3}$/i.test(v)) pick.value = '#' + [...v.slice(1)].map(c => c + c).join(''); });
    form.querySelectorAll('[data-date-for]').forEach(pick => { const v = form.elements[pick.dataset.dateFor]?.value.trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(v)) pick.value = v; });
    form.querySelectorAll('[data-slider-for]').forEach(s => { const v = Number(form.elements[s.dataset.sliderFor]?.value); if (Number.isFinite(v)) s.value = Math.min(Math.max(v, Number(s.min)), Number(s.max)); });
  };
  const update = () => {
    checkLines(); syncRows();
    const input = read(), hasValues = names.some(name => query.get(name));
    last = (query.problem && !hasValues) ? { ok: false, input, summary: query.problem, matches: [], notes: [] } : run(data, looked ? { ...input, found: looked } : input, host);
    if (query.problem && hasValues) last = { ...last, notes: [query.problem, ...(last.notes ?? [])] };
    flowObserver?.disconnect();
    out.innerHTML = draw(last);
    wireFlows(out); restoreNotes();
    { const card = out.querySelector('.jr-card'), at = last.view?.type === 'journey' ? last.view.at : null; if (card && lastAt !== null && at !== lastAt) card.classList.add('is-enter'); lastAt = at; }
    pre.textContent = JSON.stringify(last, null, 2);
    writeAddress(link(input, mode), input, mode, pushNext); pushNext = false;
    { const snap = JSON.stringify(input), btn = form.querySelector('[data-undo]');
      if (!undo.busy && undo.now !== null && snap !== undo.now) { if (Date.now() - undo.at > 700) undo.stack.push(undo.now); undo.at = Date.now(); }
      undo.now = snap; if (btn) btn.disabled = !undo.stack.length; }
    form.querySelector('[data-edit]').hidden = mode !== 'present';
    form.querySelector('[data-present]').setAttribute('aria-pressed', String(mode === 'present'));
    form.querySelector('[data-fullpage]').href = link(input, '');
    copied.textContent = '';
    syncPickers();
    fitToPage();
  };
  // fit=page in the link: print (or save as PDF) on one A4 page, by making a long result smaller. It is worked out as the result is
  // drawn, so it also applies to Ctrl+P. Sizes are CSS pixels inside the 14 mm print margin, with room for the credit line.
  const A4 = { width: 688, height: 960, smallest: 0.5 };
  let fitStyle = null;
  const fitToPage = () => {
    fitStyle?.remove(); fitStyle = null;
    const figure = out.querySelector('.tool-figure');
    if (!fitPage || !figure) return;
    // On paper a report uses the whole width, so it is measured that way too.
    const column = figure.querySelector('.rp');
    if (column) column.style.maxWidth = 'none';
    let zoom = 1;
    for (let tries = 0; tries < 5; tries++) {
      figure.style.width = `${A4.width / zoom}px`;
      const height = figure.offsetHeight;
      if (height * zoom <= A4.height || zoom === A4.smallest) break;
      zoom = Math.max(A4.smallest, Math.min(zoom - 0.02, A4.height / height));
    }
    figure.style.width = '';
    if (column) column.style.maxWidth = '';
    fitStyle = document.head.appendChild(document.createElement('style'));
    fitStyle.textContent = `@page { size:A4; } @media print { .tool-out > .tool-figure { width:${A4.width / zoom}px;zoom:${zoom};margin:0; } .tool-out > .tool-figure .rp { max-width:none; } }`;
  };
  document.fonts?.ready.then(() => fitToPage());
  // Look up: the only moment such a tool sends anything.
  form.addEventListener('click', async event => {
    const b = event.target.closest?.('[data-lookup]'); if (!b || !gather) return;
    event.preventDefault(); b.disabled = true; b.textContent = 'Looking up…';
    const input = read();
    looked = await gather(domainOf(input.domain).domain, { selector: String(input.selector ?? '').trim() });
    update();
  });
  // Feedback comes from the shared component: a message at the bottom of the screen, and the pressed button says "Copied".
  let lastButton = null;
  form.addEventListener('click', event => { lastButton = event.target.closest('button'); }, true);
  const say = (text, kind) => window.ekToast(text, kind ?? (/could not|failed|blocked|nothing|not ok/i.test(text) ? 'error' : 'ok'));
  const copy = (text, done) => window.ekCopy(text, { done, button: lastButton });
  // Notes and the journey's own buttons handle themselves; every other input redraws the result.
  const own = event => event.target.matches?.('[data-note], [data-jr]');
  form.addEventListener('input', event => { const pick = event.target.closest?.('[data-color-for], [data-date-for], [data-slider-for]'); if (pick) form.elements[pick.dataset.colorFor ?? pick.dataset.dateFor ?? pick.dataset.sliderFor].value = pick.value; if (!own(event)) { query.problem = ''; update(); syncPickers(); } });
  form.addEventListener('change', event => { if (!own(event)) { query.problem = ''; update(); syncPickers(); } }); form.addEventListener('submit', e => e.preventDefault());
  const compact = async (input, mode) => { const plain = link(input, mode); if (plain.length < 1500) return plain; const params = new URLSearchParams(); for (const [k, v] of Object.entries(input)) { const t = Array.isArray(v) ? v.join(',') : v; if (t && String(t).trim()) params.set(k, t); } if (creditOff) params.set('credit', 'off'); if (fitPage) params.set('fit', 'page'); return `${location.origin}${location.pathname}#z=${await (await compactCode()).deflateText(params.toString())}${mode ? `&mode=${mode}` : ''}`; };
  form.querySelector('[data-copy-present]').addEventListener('click', async () => copy(await compact(read(), 'present'), 'View-only link copied.'));
  form.querySelector('[data-copy-edit]').addEventListener('click', async () => copy(await compact(read(), 'edit'), 'Editable link copied.'));
  form.querySelector('[data-present]').addEventListener('click', () => { setMode('present'); update(); window.scrollTo(0, 0); });
  form.querySelector('[data-edit]').addEventListener('click', () => { setMode('edit'); update(); window.scrollTo(0, 0); });
  // Editing the address and pressing Enter, or the back button, changes only the fragment: no reload, so follow it here.
  window.addEventListener('hashchange', async () => {
    query = await readAddress();
    write(query); creditOff = query.get('credit') === 'off'; fitPage = query.get('fit') === 'page'; showFit(); setMode(modeOf(query)); update(); runLinkAction();
  });
  form.querySelector('[data-copy-md]').addEventListener('click', () => last?.ok ? copy(toMarkdown(last), 'Markdown copied.') : say('Nothing to copy yet.'));
  // Download: every option works on what is on the screen now.
  const download = async kind => {
    const figure = out.querySelector('.tool-figure'), stage = form.querySelector('.sim-stage');
    if (!figure || !last?.ok) return say('Nothing to save yet.');
    const name = slug(last.slots?.title || data.title);
    const own = last.view?.svg ? last.view : undefined;
    if (kind === 'png') { const file = await figureImage(figure, stage, own); save({ blob: file.blob, name: `${name}.${file.name.endsWith('png') ? 'png' : 'svg'}` }); return say(file.name.endsWith('png') ? 'Image saved.' : 'Saved as SVG (your browser blocked PNG).'); }
    if (kind === 'svg') { const { svg } = own ?? await figureSvg(figure, stage); save({ blob: new Blob([svg], { type: 'image/svg+xml' }), name: `${name}.svg` }); return say('SVG saved.'); }
    if (kind === 'excalidraw') { const doc = formatHelper.toExcalidraw?.(last.view); if (!doc) return say('Nothing to export.'); save({ blob: new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), name: `${name}.excalidraw` }); return say('Excalidraw file saved.'); }
    if (kind === 'md') { save({ blob: new Blob([toMarkdown(last)], { type: 'text/markdown' }), name: `${name}.md` }); return say('Markdown saved.'); }
    if (kind === 'json') { save({ blob: new Blob([JSON.stringify(last, null, 2)], { type: 'application/json' }), name: `${name}.json` }); return say('Data saved.'); }
    if (kind === 'html') { save({ blob: new Blob([standaloneHtml(figure, last.slots?.title || data.title)], { type: 'text/html' }), name: `${name}.html` }); return say('Web page saved.'); }
    if (kind === 'embed') {
      // An iframe that shows this result on its own (present mode), for a page or a document that allows embeds. The data stays in the address after #.
      const url = await compact(read(), 'present'), height = Math.max(260, Math.ceil(figure.getBoundingClientRect().height) + 56);
      return copy(`<iframe src="${esc(url)}" title="${esc(last.slots?.title || data.title)}" width="100%" height="${height}" style="border:1px solid #2a3344;border-radius:12px" loading="lazy"></iframe>`, 'Embed code copied.');
    }
    if (kind === 'print') window.print();
  };
  form.addEventListener('click', event => { const b = event.target.closest?.('[data-dl]'); if (b) download(b.dataset.dl); });
  // do=download / do=print in the link (actions.mjs). It uses the same code as the buttons, after the result has been drawn.
  // The buttons stay on screen, for browsers that block a download nobody clicked for.
  async function runLinkAction() {
    const asked = query;
    let action = null;
    try { action = (await actionsCode()).linkAction(asked, { framed: window.parent !== window }); } catch { return; }
    asked.delete('do'); asked.delete('as');
    if (!action) return;
    await document.fonts?.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    await download(action.do === 'print' ? 'print' : action.as);
  }
  const creditButton = form.querySelector('[data-credit]');
  const showCredit = () => { if (creditButton) creditButton.textContent = `Credit line: ${creditOff ? 'off' : 'on'}`; };
  creditButton?.addEventListener('click', () => { creditOff = !creditOff; showCredit(); update(); });
  showCredit();
  // The menu's way to set fit=page, so nobody has to edit the link.
  const fitButton = form.querySelector('[data-fit]');
  const showFit = () => { fitButton.textContent = `Fit PDF on one page: ${fitPage ? 'on' : 'off'}`; };
  fitButton.addEventListener('click', () => { fitPage = !fitPage; showFit(); update(); say(fitPage ? 'The PDF will be one A4 page.' : 'The PDF can run over several pages.', 'ok'); });
  showFit();
  // Menus: one open at a time; a choice, a click elsewhere or Escape closes them; Escape puts focus back on the menu button.
  const menus = () => [...form.querySelectorAll('.ek-menu')];
  form.addEventListener('toggle', event => { if (event.target.open) menus().filter(m => m !== event.target).forEach(m => { m.open = false; }); }, true);
  form.addEventListener('click', event => { if (event.target.closest?.('.ek-menu-item')) menus().forEach(m => { m.open = false; }); });
  // Escape and a click outside are handled for every menu by the shared ek-theme.js.
  form.querySelector('[data-toggle-json]').addEventListener('click', event => { pre.hidden = !pre.hidden; event.currentTarget.setAttribute('aria-pressed', String(!pre.hidden)); event.currentTarget.textContent = pre.hidden ? 'Show the data a model receives' : 'Hide the data a model receives'; });
  form.querySelector('[data-example]')?.addEventListener('click', () => { query.problem = ''; write(new URLSearchParams(data.example_link)); update(); });
  form.querySelector('[data-clear]').addEventListener('click', () => { query.problem = ''; write(new URLSearchParams()); update(); form.querySelector('input,textarea')?.focus(); });
  // Undo: put back the values from before the last change. Changes typed within a moment of each other count as one.
  form.querySelector('[data-undo]')?.addEventListener('click', () => {
    const before = undo.stack.pop(); if (!before) return;
    const values = new Map(Object.entries(JSON.parse(before)).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v]));
    undo.busy = true; query.problem = ''; write(values); update(); undo.busy = false; undo.at = 0;
    const btn = form.querySelector('[data-undo]'); if (btn) btn.disabled = !undo.stack.length;
  });
  // Guided journey: the buttons only change the "at" and "done" inputs, so the address always says where you are.
  const numberList = text => String(text ?? '').split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isInteger);
  const field2 = name => form.elements[name];
  const setStep = n => { field2('at').value = String(n); };
  out.addEventListener('click', event => {
    const b = event.target.closest?.('[data-jr]'); if (!b || b.tagName === 'INPUT' || b.disabled || !last?.view || last.view.type !== 'journey') return;
    const v = last.view, action = b.dataset.jr;
    if (action === 'goto') setStep(Number(b.dataset.n));
    else if (action === 'back') setStep(Math.max(1, v.at - 1));
    else if (action === 'next') { setStep(Math.min(v.steps.length, v.at + 1)); if (v.at === v.steps.length) setStep(v.at); }
    pushNext = true; update(); const card = out.querySelector('.jr-card'); card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); card?.querySelector('h3')?.focus({ preventScroll: true });
  });
  out.addEventListener('change', event => {
    if (!event.target.matches?.('[data-jr="guard"]') || !last?.view) return;
    const v = last.view, done = new Set(numberList(field2('done').value));
    event.target.checked ? done.add(v.at) : done.delete(v.at);
    field2('done').value = [...done].sort((a, b) => a - b).join(','); field2('at').value = String(v.at);
    update();
  });
  // Notes are typed into the result: keep them per step in this browser, and do not redraw while typing.
  out.addEventListener('input', event => { const t = event.target; if (t.matches?.('[data-note]')) { try { localStorage.setItem(`ek-tools:journey:${t.dataset.noteKey}`, t.value); } catch { /* storage blocked */ } } });
  const restoreNotes = () => out.querySelectorAll('[data-note]').forEach(t => { try { t.value = localStorage.getItem(`ek-tools:journey:${t.dataset.noteKey}`) ?? ''; if (t.value.trim()) t.closest('details')?.setAttribute('open', ''); } catch { /* storage blocked */ } });
  out.addEventListener('click', event => { const b = event.target.closest?.('[data-sort]'); if (!b || !form.elements.sort) return; const name = b.dataset.sort, cur = String(form.elements.sort.value || ''); form.elements.sort.value = cur.replace(/^-/, '') === name && !cur.startsWith('-') ? `-${name}` : name; update(); });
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
  runLinkAction();
  // Shown inside another page (the "tool" shortcode): tell that page how tall the result is, so the frame fits it.
  if (window.parent !== window && mode === 'present') {
    document.documentElement.classList.add('sim-framed');
    document.documentElement.classList.add('is-embedded');
    let sent = 0;
    const tell = () => { const height = Math.ceil(document.body.getBoundingClientRect().height) + 2; if (height !== sent) { sent = height; window.parent.postMessage({ type: 'ek-tool-size', height }, '*'); } };
    new ResizeObserver(tell).observe(document.body); tell();
  }
}
for (const form of document.querySelectorAll('form[data-tool]')) start(form).catch(() => { form.innerHTML = '<p>The tool could not load. The text beside it has the same information.</p>'; form.hidden = false; });

// Copy-icon buttons in the article: copy the full address of a link, built from this page's own origin.
document.addEventListener('click', async event => {
  const button = event.target.closest?.('[data-copy-url]'); if (!button) return;
  await window.ekCopy(new URL(button.dataset.copyUrl, location.origin).href, { button, done: 'Link copied' });
});

// Diagrams and sequence charts: point at (or tab to) a box, actor, arrow or label and the connected parts stay bright while the rest fades.
// Every part names its keys in data-k ("n:3" a node, "e:1" an arrow, "a:0" an actor, "m:2" a message).
{
  const keysOf = el => (el.dataset.k || '').split(' ');
  const focusOn = target => {
    const svg = target.closest('svg'); if (!svg) return;
    const parts = [...svg.querySelectorAll('.hl')], first = keysOf(target)[0];
    const on = new Set(parts.filter(el => keysOf(el).includes(first)));
    // An arrow brings its own label and both ends along; a box or actor brings the arrows at it, with their labels and far ends.
    for (const arrow of [...on].filter(el => /^[em]:/.test(keysOf(el)[0]))) for (const k of keysOf(arrow)) parts.filter(o => k === keysOf(arrow)[0] ? keysOf(o).includes(k) : keysOf(o)[0] === k).forEach(o => on.add(o));
    parts.forEach(el => el.classList.toggle('is-on', on.has(el))); svg.classList.add('has-focus');
  };
  const focusOff = svg => { svg?.classList.remove('has-focus'); svg?.querySelectorAll('.is-on').forEach(el => el.classList.remove('is-on')); };
  const part = event => event.target.closest?.('.hl');
  document.addEventListener('pointerover', event => { const el = part(event); if (el) focusOn(el); });
  document.addEventListener('pointerout', event => { const el = part(event); if (el && !el.contains(event.relatedTarget)) focusOff(el.closest('svg')); });
  document.addEventListener('focusin', event => { const el = part(event); if (el) focusOn(el); });
  document.addEventListener('focusout', event => { const el = part(event); if (el) focusOff(el.closest('svg')); });
}

// Palette: click a swatch to copy its hex; "Copy CSS" copies the variables.
document.addEventListener('click', async event => {
  const sw = event.target.closest?.('.pl-sw, .pl-role, .cc-sw'), css = event.target.closest?.('[data-copy-css]');
  const text = sw ? sw.dataset.hex : css ? css.closest('.pl-css')?.querySelector('code')?.textContent : null;
  if (!text) return;
  await window.ekCopy(text, { button: sw || css, done: sw ? `Copied ${text}` : 'CSS copied' });
});
