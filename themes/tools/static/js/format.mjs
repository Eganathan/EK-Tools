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
  else if (view?.type === 'facts') mdTable(['What', 'Value', 'How it is worked out'], view.rows.map(r => [r.label, r.value, r.formula]));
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
  else if (view?.type === 'journey') view.steps.forEach(st => { const note = readNote ? readNote(view.key, st.n) : ''; lines.push(`### ${st.n}. ${st.title} ${st.status === 'done' ? '(done)' : st.status === 'current' ? '(current)' : ''}`.trim(), ''); if (st.output) lines.push(`**Output:** ${st.output}`); if (st.guard) lines.push(`**Check:** ${st.guard}`); if (note.trim()) lines.push('', `Notes: ${note.trim()}`); lines.push(''); });
  else if (view?.type === 'flow') view.steps.forEach((t, i) => lines.push(`${i + 1}. ${t}${view.loops.filter(l => l.from === i + 1).map(l => ` (back to step ${l.to})`).join('')}`));
  else result.matches.forEach((m, i) => lines.push(`${i + 1}. **${m.label}**: ${m.detail}`));
  if (slot.legend) lines.push('', `_${slot.legend}_`);
  if (slot.note) lines.push('', `> ${slot.note}`);
  return lines.join('\n').trim() + '\n';
}
