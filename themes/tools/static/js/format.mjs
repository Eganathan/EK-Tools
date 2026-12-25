// Pure formatting and Markdown helpers shared by app.js and unit tests.
export const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function safeUrl(url) {
  const s = String(url ?? '').trim();
  return /^(https?:\/\/|mailto:)/i.test(s) ? s : '';
}

// A small, safe Markdown renderer for text in reports: headings, paragraphs, lists, quotes, code, tables, links.
export function renderMarkdown(md) {
  const inline = raw => {
    const codeSpans = [];
    let t = esc(raw).replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeSpans.push(`<code>${code}</code>`) - 1;
      return `\u0000CODE${idx}\u0000`;
    });
    t = t
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/(^|[\s(])_([^_\s][^_]*)_/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return t.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)]);
  };
  const lines = String(md ?? '').replace(/\r/g, '').split('\n'), out = []; let i = 0;
  const isTableStart = idx => lines[idx]?.includes('|') && idx + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[idx + 1]);
  const isBlockStart = idx => /^(#{1,6}\s|```|>|\s*([-*+]|\d+[.)])\s|(-{3,}|\*{3,})\s*$)/.test(lines[idx]) || isTableStart(idx);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = /^```\s*(\S*)\s*$/.exec(line))) { const code = []; i++; while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]); i++; out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { const n = Math.min(6, m[1].length + 1); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
    if (/^>\s?/.test(line)) { const q = []; while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${q.map(inline).join('<br>')}</blockquote>`); continue; }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) { const ordered = /^\s*\d/.test(line), items = []; while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, '')); out.push(`<${ordered ? 'ol' : 'ul'}>${items.map(x => { const t = /^\[( |x|X)\]\s+(.*)$/.exec(x); return `<li>${t ? `<span class="tool-box md-box ${t[1] === ' ' ? '' : 'is-done'}" aria-hidden="true">${t[1] === ' ' ? '' : '✓'}</span>${inline(t[2])}` : inline(x)}</li>`; }).join('')}</${ordered ? 'ol' : 'ul'}>`); continue; }
    if (isTableStart(i)) {
      const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()); const head = cells(line); i += 2; const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push(`<div class="tb-wrap"><table class="tb"><thead><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    const para = []; while (i < lines.length && lines[i].trim() && !isBlockStart(i)) para.push(lines[i++]);
    out.push(`<p>${para.map(inline).join('<br>')}</p>`);
  }
  return out.join('');
}

// The same result as plain Markdown, to paste into a chat or a document.
export function toMarkdown(result, readNote) {
  const slot = result.slots ?? {}, view = result.view, lines = [];
  if (view?.type === 'report' && result.input?.report) {
    if (slot.title) lines.push(`# ${slot.title}`, '');
    if (slot.description) lines.push(slot.description, '');
    lines.push(String(result.input.report).trim());
    if (slot.legend) lines.push('', `_${slot.legend}_`);
    if (slot.note) lines.push('', `> ${slot.note}`);
    return lines.join('\n').trim() + '\n';
  }
  const mdCell = v => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const mdTable = (head, rows) => {
    lines.push(`| ${head.map(mdCell).join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`);
    rows.forEach(r => lines.push(`| ${r.map(mdCell).join(' | ')} |`));
  };
  if (slot.title) lines.push(`## ${slot.title}`, '');
  if (slot.description) lines.push(slot.description, '');
  lines.push(`**${slot.summary ?? result.summary}**`, '');
  if (view?.type === 'checklist') view.items.forEach(i => lines.push(`- [${{ done: 'x', doing: '~', blocked: '!', pending: ' ' }[i.status]}] ${i.label}`));
  else if (view?.type === 'pie') mdTable(['Name', 'Value', 'Share'], view.slices.map(x => [x.label, x.value, `${x.percent}%`]));
  else if (view?.type === 'bars') mdTable(['Item', view.unit ? `Value (${view.unit})` : 'Value', 'Share'], view.bars.map(b => [b.label, b.value, `${b.percent}%`]));
  else if (view?.type === 'table') mdTable(view.columns.map(c => c.name), view.rows);
  else if (['facts', 'breakeven', 'slobudget', 'capacity'].includes(view?.type)) mdTable(['What', 'Value', 'How it is worked out'], view.rows.map(r => [r.label, r.value, r.formula]));
  else if (view?.type === 'matrix') mdTable(['Rank', 'Option', ...view.criteria.map(c => c.name), 'Score'], view.options.map(o => [o.rank, o.name, ...o.scores, `${o.percent}%`]));
  else if (view?.type === 'timeline') view.events.forEach(e => lines.push(`- ${e.done ? '[x] ' : ''}**${e.label}** — ${e.title}${e.note ? ` (${e.note})` : ''}${e.state === 'overdue' ? ' [overdue]' : e.state === 'today' ? ' [today]' : ''}`));
  else if (view?.type === 'reach') {
    const find = (a, b) => view.cells.find(c => c.from === a && c.to === b);
    mdTable(['caller \\ callee', ...view.parts], view.parts.map(a => [a, ...view.parts.map(b => a === b ? '—' : (() => { const c = find(a, b); return c ? `${c.state}${c.how ? ` (${c.how})` : ''}` : '–'; })())]));
  }
  else if (view?.type === 'stats') mdTable(['Metric', 'Value', 'Status', 'Note'], view.items.map(i => [i.label, i.value, i.status === 'neutral' ? '' : i.status, i.note || '']));
  else if (view?.type === 'compare') mdTable([view.aspectLabel, ...view.options.map((o, i) => i === view.highlight ? `${o} (preferred)` : o)], view.rows.map(r => [r.label, ...r.cells]));
  else if (view?.type === 'lookup') mdTable(['Up to', 'Answer', 'Note'], view.rows.map(r => [r.hit ? `${r.maxLabel} (match)` : r.maxLabel, r.answer, r.note || '']));
  else if (view?.type === 'sequence') view.steps.forEach(s => lines.push(`${s.n}. **${s.from} ${s.dashed ? '-->' : '->'} ${s.to}**: ${s.label}`));
  else if (view?.type === 'diagram') {
    const byGroup = new Map();
    view.nodes.forEach(n => { const g = n.group || 'Nodes'; byGroup.set(g, [...(byGroup.get(g) ?? []), n.label]); });
    if (view.groups.length) byGroup.forEach((items, g) => lines.push(`- **${g}**: ${items.join(', ')}`));
    view.edges.forEach((e, i) => lines.push(`${i + 1}. **${e.fromLabel} ${e.bidir ? '<->' : e.dashed ? '-->' : '->'} ${e.toLabel}**${e.label ? `: ${e.label}` : ''}`));
  }
  else if (view?.type === 'quadrant') mdTable(['#', 'Point', view.xLabel || 'x', view.yLabel || 'y', 'Area', 'Note'], view.points.map(p => [p.n, p.label, p.x, p.y, view.names[p.quadrant], p.note]));
  else if (view?.type === 'diff') {
    if (view.same) lines.push('No differences.');
    else { lines.push('```diff'); for (const h of view.hunks) { lines.push(h.header); for (const op of h.ops) lines.push(`${{ add: '+', del: '-', ctx: ' ' }[op.t]}${op.text}`); } lines.push('```'); }
  }
  else if (view?.type === 'code') lines.push('```', view.value, '```');
  else if (view?.type === 'structogram') lines.push('```text', view.code, '```');
  else if (view?.type === 'lines') mdTable(['', ...view.series.map(s => s.name)], view.labels.map((l, i) => [l, ...view.series.map(s => s.values[i] ?? '')]));
  else if (view?.type === 'tree') view.rows.forEach(r => lines.push(`${'  '.repeat(r.level)}- ${r.label}${r.note ? ` (${r.note})` : ''}`));
  else if (view?.type === 'findings') {
    view.findings.forEach(x => lines.push(`- ${x.state === 'warn' ? '**Check:** ' : ''}${x.title}: ${x.detail}`));
    view.sections.forEach(s => { lines.push('', `### ${s.title}`, ''); mdTable(['', ''], s.rows); });
  }
  else if (view?.type === 'json') lines.push('```json', view.pretty, '```');
  else if (view?.type === 'percent') mdTable(['Question', 'Answer', 'How it is worked out'], view.rows.map(r => [r.question, r.value, r.formula]));
  else if (view?.type === 'contrast') {
    lines.push(`Text ${view.foreground} on background ${view.background}: contrast ${view.ratio}:1${view.nearest ? `; nearest text shade passing AA is ${view.nearest}` : ''}.`, '');
    mdTable(['What', 'Value', 'How it is worked out'], view.rows.map(r => [r.label, r.value, r.formula]));
  }
  else if (view?.type === 'palette') {
    lines.push(`Source colour ${view.source.hex}: hue ${view.source.hue}°, tone ${view.source.tone}.`, '');
    mdTable(['Tone', ...view.ramps.map(r => r.name)], view.tones.map((t, i) => [t, ...view.ramps.map(r => r.tones[i].hex)]));
    lines.push('');
    mdTable(['Harmony', 'Colours'], view.harmonies.map(h => [h.name, h.colors.join(', ')]));
    lines.push('');
    mdTable(['Role', 'Light', 'Dark', 'Text on it (light / dark)', 'Contrast (light / dark)'], view.roles.light.map((r, i) => [r.name, r.hex, view.roles.dark[i].hex, `${r.on} / ${view.roles.dark[i].on}`, `${r.ratio} / ${view.roles.dark[i].ratio}`]));
    lines.push('', '```css', view.css, '```');
  }
  else if (view?.type === 'journey') view.steps.forEach(st => { const note = readNote ? readNote(view.key, st.n) : ''; lines.push(`### ${st.n}. ${st.title} ${st.status === 'done' ? '(done)' : st.status === 'current' ? '(current)' : ''}`.trim(), ''); if (st.output) lines.push(`**Output:** ${st.output}`); if (st.guard) lines.push(`**Check:** ${st.guard}`); if (note.trim()) lines.push('', `Notes: ${note.trim()}`); lines.push(''); });
  else if (view?.type === 'flow') view.steps.forEach((t, i) => lines.push(`${i + 1}. ${t}${view.loops.filter(l => l.from === i + 1).map(l => ` (back to step ${l.to})`).join('')}`));
  else result.matches.forEach((m, i) => lines.push(`${i + 1}. **${m.label}**: ${m.detail}`));
  if (slot.legend) lines.push('', `_${slot.legend}_`);
  if (slot.note) lines.push('', `> ${slot.note}`);
  return lines.join('\n').trim() + '\n';
}

// Serialize a diagram view to an Excalidraw v2 JSON document so users can open and edit it freehand.
export function toExcalidraw(view) {
  if (view?.type !== 'diagram') return null;
  const elements = [];
  let seq = 1;
  const nextId = p => `${p}-${seq++}`;
  const baseProps = (id, type, x, y, width, height, extra = {}) => ({
    id, type, x, y, width, height, angle: 0,
    strokeColor: '#1e293b', backgroundColor: 'transparent', fillStyle: 'solid',
    strokeWidth: 2, strokeStyle: 'solid', roughness: view.style === 'sketch' ? 1 : 0, opacity: 100,
    groupIds: [], frameId: null, roundness: null, seed: seq * 97, version: 1, versionNonce: seq * 131,
    isDeleted: false, boundElements: null, updated: 1, link: null, locked: false,
    ...extra
  });
  const textEl = (id, x, y, width, height, text, fontSize = 15, containerId = null) => baseProps(id, 'text', x, y, width, height, {
    text, fontSize, fontFamily: view.style === 'sketch' ? 1 : 2,
    textAlign: containerId ? 'center' : 'left', verticalAlign: containerId ? 'middle' : 'top',
    containerId, originalText: text, autoResize: true, lineHeight: 1.25, strokeWidth: 1
  });

  (view.groups ?? []).forEach(g => {
    elements.push(baseProps(nextId('grp'), 'rectangle', g.x, g.y, g.w, g.h, {
      strokeColor: '#64748b', backgroundColor: '#f1f5f9', strokeStyle: 'dashed', strokeWidth: 1, roundness: { type: 3 }
    }));
    elements.push(textEl(nextId('glbl'), g.x + 12, g.y + 8, Math.max(80, g.name.length * 8), 20, g.name, 13));
  });

  const nodeById = new Map();
  (view.nodes ?? []).forEach(n => {
    const rectId = nextId('node'), txtId = nextId('ntxt');
    nodeById.set(n.id, { ...n, rectId });
    // Only Excalidraw's basic shapes: a slanted box, a cylinder and an open data store come out as rectangles.
    const mark = ['initial', 'final', 'bar'].includes(n.shape);
    const type = n.shape === 'decision' ? 'diamond' : ['terminal', 'initial', 'final'].includes(n.shape) ? 'ellipse' : 'rectangle';
    const square = view.style === 'flowchart' || n.shape === 'bar' || (view.style === 'dfd' && (n.shape === 'entity' || n.shape === 'store'));
    elements.push(baseProps(rectId, type, n.x, n.y, n.w, n.h, {
      strokeColor: '#315efb', backgroundColor: n.shape === 'initial' || n.shape === 'bar' ? '#315efb' : '#ffffff', roundness: type === 'rectangle' && !square ? { type: 3 } : null,
      boundElements: mark ? null : [{ id: txtId, type: 'text' }]
    }));
    if (n.shape === 'final') elements.push(baseProps(nextId('dot'), 'ellipse', n.x + 7, n.y + 7, n.w - 14, n.h - 14, { strokeColor: '#315efb', backgroundColor: '#315efb' }));
    if (!mark) elements.push(textEl(txtId, n.x + 8, n.y + (n.h - 22) / 2, n.w - 16, 22, n.label, 15, rectId));
  });

  (view.edges ?? []).forEach(e => {
    const a = nodeById.get(e.from), b = nodeById.get(e.to);
    if (!a || !b) return;
    if (e.points) {
      // Right-angle wires: keep every corner.
      const [sx, sy] = e.points[0], xs = e.points.map(p => p[0]), ys = e.points.map(p => p[1]);
      elements.push(baseProps(nextId('arr'), 'arrow', sx, sy, Math.max(...xs) - Math.min(...xs) || 1, Math.max(...ys) - Math.min(...ys) || 1, {
        strokeStyle: e.dashed ? 'dashed' : 'solid',
        points: e.points.map(([x, y]) => [x - sx, y - sy]),
        startBinding: { elementId: a.rectId, focus: 0, gap: 4 },
        endBinding: { elementId: b.rectId, focus: 0, gap: 4 },
        startArrowhead: e.bidir ? 'arrow' : null,
        endArrowhead: 'arrow'
      }));
      if (e.label) {
        const i = e.points.length >= 5 ? 2 : e.points.length - 2, [p, q] = [e.points[i], e.points[i + 1]], lw = Math.max(40, e.label.length * 7.5);
        elements.push(textEl(nextId('elbl'), Math.round((p[0] + q[0]) / 2 - lw / 2), Math.round((p[1] + q[1]) / 2 - 20), lw, 18, e.label, 13));
      }
      return;
    }
    const x1 = a.x + (view.direction === 'td' ? a.w / 2 : a.w), y1 = a.y + (view.direction === 'td' ? a.h : a.h / 2);
    const x2 = b.x + (view.direction === 'td' ? b.w / 2 : 0), y2 = b.y + (view.direction === 'td' ? 0 : b.h / 2);
    const dx = x2 - x1, dy = y2 - y1, arrId = nextId('arr');
    elements.push(baseProps(arrId, 'arrow', x1, y1, Math.abs(dx) || 1, Math.abs(dy) || 1, {
      strokeStyle: e.dashed ? 'dashed' : 'solid', roundness: { type: 2 },
      points: [[0, 0], [dx, dy]],
      startBinding: { elementId: a.rectId, focus: 0, gap: 4 },
      endBinding: { elementId: b.rectId, focus: 0, gap: 4 },
      startArrowhead: e.bidir ? 'arrow' : null,
      endArrowhead: 'arrow'
    }));
    if (e.label) {
      const lw = Math.max(40, e.label.length * 7.5);
      elements.push(textEl(nextId('elbl'), Math.round(x1 + dx / 2 - lw / 2), Math.round(y1 + dy / 2 - 20), lw, 18, e.label, 13));
    }
  });

  (view.junctions ?? []).forEach(([x, y]) => {
    elements.push(baseProps(nextId('dot'), 'ellipse', x - 4, y - 4, 8, 8, { backgroundColor: '#1e293b' }));
  });

  return {
    type: 'excalidraw',
    version: 2,
    source: 'https://tools.eknath.dev/diagram/',
    elements,
    appState: { gridSize: null, viewBackgroundColor: '#ffffff' },
    files: {}
  };
}
