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

  // Cycle-safe layered rank assignment via DFS back-edge detection + longest-path layering.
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
  nodes.forEach((n, order) => {
    n.w = Math.min(210, Math.max(118, n.label.length * 8.2 + 34));
    n.h = 46;
    n.rank = rank.get(n.id) ?? 0;
    n.order = order;
  });

  // Pack groups into disjoint bands along the cross axis so group boxes never overlap.
  const bands = []; // each band: { ranges: [[minR, maxR]], hasGroup: bool, groups: Set }
  const activeGroups = groups
    .map(g => {
      const members = nodes.filter(n => n.group === g.name);
      if (!members.length) return null;
      return { name: g.name, minR: Math.min(...members.map(n => n.rank)), maxR: Math.max(...members.map(n => n.rank)) };
    })
    .filter(Boolean);

  const groupBand = new Map();
  for (const g of activeGroups) {
    let bIdx = bands.findIndex(b => b.ranges.every(([a, c]) => c < g.minR || a > g.maxR));
    if (bIdx < 0) { bIdx = bands.length; bands.push({ ranges: [], hasGroup: true, groups: new Set() }); }
    bands[bIdx].ranges.push([g.minR, g.maxR]);
    bands[bIdx].groups.add(g.name);
    groupBand.set(g.name, bIdx);
  }

  // Assign ungrouped nodes to a band not occupied by any group at their rank.
  const nodeBand = new Map();
  let freeBand = -1;
  for (const n of nodes) {
    if (n.group && groupBand.has(n.group)) { nodeBand.set(n.id, groupBand.get(n.group)); continue; }
    let bIdx = bands.findIndex(b => b.ranges.every(([a, c]) => n.rank < a || n.rank > c));
    if (bIdx < 0) {
      if (freeBand < 0) { freeBand = bands.length; bands.push({ ranges: [], hasGroup: false, groups: new Set() }); }
      bIdx = freeBand;
    }
    nodeBand.set(n.id, bIdx);
  }
  if (!bands.length) bands.push({ ranges: [], hasGroup: false, groups: new Set() });

  const nodeGap = 28, bandGap = 32, groupTopPad = 32, groupSidePad = 16, groupBotPad = 16, outerPad = 34;

  // Main-axis sizing: ensure enough gap after each rank for the longest adjacent edge label.
  const byId = new Map(nodes.map(n => [n.id, n]));
  const gapAfter = Array.from({ length: maxRank + 1 }, (_, r) => {
    let maxLbl = 0;
    for (const e of edges) {
      const a = byId.get(e.from), b = byId.get(e.to);
      if (!a || !b || !e.label) continue;
      if (Math.abs(b.rank - a.rank) === 1 && Math.min(a.rank, b.rank) === r) {
        maxLbl = Math.max(maxLbl, e.label.length * 7.6);
      }
    }
    return direction === 'lr' ? Math.max(124, Math.ceil(maxLbl + 52)) : Math.max(82, Math.ceil(maxLbl ? 96 : 82));
  });

  const mainSizes = Array.from({ length: maxRank + 1 }, (_, r) => {
    const inRank = nodes.filter(n => n.rank === r);
    if (!inRank.length) return direction === 'lr' ? 120 : 46;
    return Math.max(...inRank.map(n => (direction === 'lr' ? n.w : n.h)));
  });

  const rankStart = [outerPad];
  for (let r = 0; r < maxRank; r++) rankStart.push(rankStart[r] + mainSizes[r] + gapAfter[r]);

  let crossCursor = outerPad;
  let maxCrossEnd = outerPad;
  for (let b = 0; b < bands.length; b++) {
    const bNodes = nodes.filter(n => nodeBand.get(n.id) === b);
    if (!bNodes.length) continue;
    const hasGrp = bands[b].hasGroup;
    const topExtra = hasGrp ? groupTopPad : 0;
    const botExtra = hasGrp ? groupBotPad : 0;

    // Cross-axis span of each rank within this band.
    const cellSpans = Array.from({ length: maxRank + 1 }, (_, r) => {
      const list = bNodes.filter(n => n.rank === r).sort((x, y) => x.order - y.order);
      if (!list.length) return 0;
      return list.reduce((s, n, i) => s + (direction === 'lr' ? n.h : n.w) + (i ? nodeGap : 0), 0);
    });
    const bandCross = Math.max(direction === 'lr' ? 46 : 118, ...cellSpans);

    for (let r = 0; r <= maxRank; r++) {
      const list = bNodes.filter(n => n.rank === r).sort((x, y) => x.order - y.order);
      if (!list.length) continue;
      let c = crossCursor + topExtra + (bandCross - cellSpans[r]) / 2;
      for (const n of list) {
        if (direction === 'lr') {
          n.x = Math.round(rankStart[r] + (mainSizes[r] - n.w) / 2);
          n.y = Math.round(c);
          c += n.h + nodeGap;
        } else {
          n.x = Math.round(c);
          n.y = Math.round(rankStart[r] + (mainSizes[r] - n.h) / 2);
          c += n.w + nodeGap;
        }
      }
    }
    crossCursor += topExtra + bandCross + botExtra;
    maxCrossEnd = crossCursor;
    crossCursor += bandGap;
  }

  const outGroups = activeGroups.map(g => {
    const members = nodes.filter(n => n.group === g.name);
    const minX = Math.min(...members.map(n => n.x)) - groupSidePad;
    const minY = Math.min(...members.map(n => n.y)) - groupTopPad;
    const maxX = Math.max(...members.map(n => n.x + n.w)) + groupSidePad;
    const maxY = Math.max(...members.map(n => n.y + n.h)) + groupBotPad;
    return { name: g.name, x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  });

  // Ensure enough room at top/bottom/sides for skip-rank arcs and group boxes.
  const minXAll = Math.min(outerPad, ...nodes.map(n => n.x), ...outGroups.map(g => g.x));
  const minYAll = Math.min(outerPad, ...nodes.map(n => n.y), ...outGroups.map(g => g.y));
  const hasSkipArc = edges.some(e => {
    const a = byId.get(e.from), b = byId.get(e.to);
    return a && b && (Math.abs(b.rank - a.rank) > 1 || b.rank < a.rank);
  });
  const arcPad = hasSkipArc ? 34 : 0;
  const shiftX = Math.max(0, outerPad - minXAll) + (direction === 'td' ? arcPad : 0);
  const shiftY = Math.max(0, outerPad - minYAll) + (direction === 'lr' ? arcPad : 0);
  if (shiftX || shiftY) {
    nodes.forEach(n => { n.x += shiftX; n.y += shiftY; });
    outGroups.forEach(g => { g.x += shiftX; g.y += shiftY; });
  }

  const maxXAll = Math.max(...nodes.map(n => n.x + n.w), ...outGroups.map(g => g.x + g.w));
  const maxYAll = Math.max(...nodes.map(n => n.y + n.h), ...outGroups.map(g => g.y + g.h), maxCrossEnd);
  const width = Math.round(maxXAll + outerPad + (direction === 'td' ? arcPad : 0));
  const height = Math.round(maxYAll + outerPad);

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
