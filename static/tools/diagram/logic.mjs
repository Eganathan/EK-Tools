// Architecture / box-and-arrow diagram from plain text: nodes, edges (->, -->, <->), and optional groups.
const MAX_NODES = 28, MAX_EDGES = 60, MAX_GROUPS = 8, MAX_LEN = 80;
const clean = (text, notes) => {
  let t = String(text ?? '').replace(/^["'\[]|["'\]]$/g, '').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened a label to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + '…'; }
  return t;
};
const cleanNode = (text, notes) => {
  let t = String(text ?? '').trim();
  if (t.startsWith('[') && t.endsWith(']')) t = t.slice(1, -1);
  return clean(t, notes);
};
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}

export function run(data, input) {
  const notes = new Set();
  const rawLines = String(input?.spec ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!rawLines.length) {
    return {
      ok: false, input,
      summary: 'Write connections like "Browser -> API: HTTPS" and optional groups like "group Backend: API, DB".',
      matches: [], notes: [...notes]
    };
  }

  const styleRaw = String(input?.style ?? 'sketch').trim().toLowerCase() || 'sketch';
  const style = ['clean', 'plain'].includes(styleRaw) ? 'clean' : 'sketch';
  if (!['sketch', 'clean', 'plain'].includes(styleRaw)) notes.add(`Unknown style "${styleRaw}"; using sketch.`);

  const dirRaw = String(input?.direction ?? 'lr').trim().toLowerCase() || 'lr';
  const direction = ['td', 'tb', 'down', 'vertical'].includes(dirRaw) ? 'td' : 'lr';
  if (!['lr', 'rl', 'td', 'tb', 'down', 'vertical', 'horizontal'].includes(dirRaw)) notes.add(`Unknown direction "${dirRaw}"; using lr.`);

  const nodes = [], nodeMap = new Map();
  const groups = [], groupMap = new Map();
  const edges = [];

  const ensureNode = raw => {
    const label = cleanNode(raw, notes);
    if (!label) return null;
    const key = label.toLowerCase();
    if (nodeMap.has(key)) return nodeMap.get(key);
    if (nodes.length >= MAX_NODES) { notes.add(`Stopped at ${MAX_NODES} nodes.`); return null; }
    const node = { id: `n${nodes.length + 1}`, key, label, group: '' };
    nodes.push(node);
    nodeMap.set(key, node);
    return node;
  };

  for (const raw0 of rawLines) {
    const line = raw0.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    const grp = /^group\s+([^:=]+?)\s*[:=]\s*(.+)$/i.exec(line);
    if (grp) {
      const gName = clean(grp[1], notes);
      if (!gName) continue;
      if (!groupMap.has(gName.toLowerCase()) && groups.length >= MAX_GROUPS) {
        notes.add(`Only the first ${MAX_GROUPS} groups are used.`);
        continue;
      }
      let g = groupMap.get(gName.toLowerCase());
      if (!g) { g = { name: gName }; groups.push(g); groupMap.set(gName.toLowerCase(), g); }
      for (const memberRaw of grp[2].split(/[,;]/)) {
        const n = ensureNode(memberRaw);
        if (n) {
          if (n.group && n.group !== g.name) notes.add(`"${n.label}" kept its first group (${n.group}).`);
          else n.group = g.name;
        }
      }
      continue;
    }

    const solo = /^node\s+(.+)$/i.exec(line);
    if (solo) { ensureNode(solo[1]); continue; }

    // Split optional trailing ": label" or "| label" before parsing chained arrows (A -> B -> C: label).
    let edgePart = line, edgeLabel = '';
    const lblMatch = /^(.+?)\s*[:|]\s*([^>|<-]+)$/.exec(line);
    if (lblMatch && /(?:<-->|<->|-->|\.\.>|->|=>|→)/.test(lblMatch[1])) {
      edgePart = lblMatch[1].trim();
      edgeLabel = clean(lblMatch[2], notes);
    }

    const tokens = edgePart.split(/\s*(<-->|<->|-->|\.\.>|->|=>|→)\s*/);
    if (tokens.length >= 3) {
      for (let i = 0; i + 2 < tokens.length; i += 2) {
        if (edges.length >= MAX_EDGES) { notes.add(`Only the first ${MAX_EDGES} edges are shown.`); break; }
        const a = ensureNode(tokens[i]), arrow = tokens[i + 1], b = ensureNode(tokens[i + 2]);
        if (!a || !b) continue;
        edges.push({
          from: a.id, to: b.id, fromLabel: a.label, toLabel: b.label,
          label: i + 2 === tokens.length - 1 ? edgeLabel : '',
          dashed: arrow === '-->' || arrow === '..>',
          bidir: arrow === '<->' || arrow === '<-->'
        });
      }
      continue;
    }

    if (/^\[[^\]]+\]$/.test(line)) { ensureNode(line); continue; }
    notes.add(`Skipped "${clean(raw0, notes)}": write "A -> B: label" or "group Zone: A, B".`);
  }

  if (!nodes.length) {
    return { ok: false, input, summary: 'No nodes or connections could be read. Write lines like "Browser -> API: HTTPS".', matches: [], notes: [...notes] };
  }

  // Cycle-safe layered layout: break back-edges via DFS, then assign longest-path ranks.
  const adj = new Map(nodes.map(n => [n.id, []]));
  edges.forEach((e, idx) => { if (e.from !== e.to) adj.get(e.from)?.push({ to: e.to, idx }); });
  const state = new Map(), back = new Set();
  const dfs = u => {
    state.set(u, 1);
    for (const { to, idx } of adj.get(u) ?? []) {
      const st = state.get(to) ?? 0;
      if (st === 1) back.add(idx);
      else if (st === 0) dfs(to);
    }
    state.set(u, 2);
  };
  nodes.forEach(n => { if (!state.get(n.id)) dfs(n.id); });

  const rank = new Map(nodes.map(n => [n.id, 0]));
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    edges.forEach((e, idx) => {
      if (back.has(idx) || e.from === e.to) return;
      const next = (rank.get(e.from) ?? 0) + 1;
      if (next > (rank.get(e.to) ?? 0)) { rank.set(e.to, next); changed = true; }
    });
    if (!changed) break;
  }

  const maxRank = Math.max(0, ...rank.values());
  const layers = Array.from({ length: maxRank + 1 }, () => []);
  nodes.forEach((n, order) => {
    n.w = Math.min(200, Math.max(116, n.label.length * 8 + 34));
    n.h = 46;
    n.rank = rank.get(n.id) ?? 0;
    n.order = order;
    layers[n.rank].push(n);
  });
  const gRank = new Map(groups.map((g, i) => [g.name, i + 1]));
  layers.forEach(col => col.sort((a, b) => (gRank.get(a.group) ?? 99) - (gRank.get(b.group) ?? 99) || a.order - b.order));

  const pad = 40, gapMain = direction === 'lr' ? 84 : 70, gapCross = 28, groupGap = 18;
  const colWidths = layers.map(l => Math.max(116, ...l.map(n => n.w)));
  const rowHeights = layers.map(l => Math.max(46, ...l.map(n => n.h)));

  let width = 0, height = 0;
  if (direction === 'lr') {
    const colSpans = layers.map(col => col.reduce((s, n, i) => s + n.h + (i ? gapCross + (col[i - 1].group !== n.group ? groupGap : 0) : 0), 0));
    const maxSpan = Math.max(...colSpans, 46);
    let x = pad;
    layers.forEach((col, r) => {
      let y = pad + (maxSpan - colSpans[r]) / 2;
      col.forEach((n, i) => {
        if (i) y += gapCross + (col[i - 1].group !== n.group ? groupGap : 0);
        n.x = Math.round(x + (colWidths[r] - n.w) / 2);
        n.y = Math.round(y);
        y += n.h;
      });
      x += colWidths[r] + (r < layers.length - 1 ? gapMain : 0);
    });
    width = Math.round(x + pad);
    height = Math.round(maxSpan + pad * 2);
  } else {
    const rowSpans = layers.map(row => row.reduce((s, n, i) => s + n.w + (i ? gapCross + (row[i - 1].group !== n.group ? groupGap : 0) : 0), 0));
    const maxSpan = Math.max(...rowSpans, 116);
    let y = pad;
    layers.forEach((row, r) => {
      let x = pad + (maxSpan - rowSpans[r]) / 2;
      row.forEach((n, i) => {
        if (i) x += gapCross + (row[i - 1].group !== n.group ? groupGap : 0);
        n.x = Math.round(x);
        n.y = Math.round(y + (rowHeights[r] - n.h) / 2);
        x += n.w;
      });
      y += rowHeights[r] + (r < layers.length - 1 ? gapMain : 0);
    });
    width = Math.round(maxSpan + pad * 2);
    height = Math.round(y + pad);
  }

  const outGroups = groups.map(g => {
    const members = nodes.filter(n => n.group === g.name);
    if (!members.length) return null;
    const minX = Math.min(...members.map(n => n.x)) - 16;
    const minY = Math.min(...members.map(n => n.y)) - 30;
    const maxX = Math.max(...members.map(n => n.x + n.w)) + 16;
    const maxY = Math.max(...members.map(n => n.y + n.h)) + 16;
    return { name: g.name, x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }).filter(Boolean);

  // Shift down/right if any group box extended into the top/left padding.
  const shiftX = Math.max(0, 18 - Math.min(pad, ...outGroups.map(g => g.x)));
  const shiftY = Math.max(0, 18 - Math.min(pad, ...outGroups.map(g => g.y)));
  if (shiftX || shiftY) {
    nodes.forEach(n => { n.x += shiftX; n.y += shiftY; });
    outGroups.forEach(g => { g.x += shiftX; g.y += shiftY; });
    width += shiftX * 2; height += shiftY * 2;
  }

  return {
    ok: true, input,
    summary: `${nodes.length} node${nodes.length === 1 ? '' : 's'}, ${edges.length} edge${edges.length === 1 ? '' : 's'}${outGroups.length ? `, ${outGroups.length} group${outGroups.length === 1 ? '' : 's'}` : ''}`,
    matches: edges.length
      ? edges.map((e, i) => ({ id: `${i + 1}-${e.from}->${e.to}`, label: `${e.fromLabel} ${e.bidir ? '<->' : e.dashed ? '-->' : '->'} ${e.toLabel}`, detail: e.label || (e.dashed ? 'async/reply' : 'connection') }))
      : nodes.map(n => ({ id: n.id, label: n.label, detail: n.group ? `group: ${n.group}` : 'node' })),
    notes: [...notes], slots: slots(input),
    view: { type: 'diagram', style, direction, width, height, nodes, edges, groups: outGroups }
  };
}
