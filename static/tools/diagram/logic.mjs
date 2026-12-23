// Diagrams from plain text: nodes, edges (->, -->, <->) and optional groups. Drawn as an architecture sketch, or in a
// standard notation: program flowchart, UML activity diagram or data flow diagram (DFD).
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
// The standard notations, by the values "style" accepts for them. They use right-angle connectors; the other styles are looks only.
const NOTATIONS = { flowchart: 'flowchart', activity: 'activity', uml: 'activity', dfd: 'dfd', 'data-flow': 'dfd' };
// The words of a "shape" line and the symbol each one draws. A box ("process") is the default and is not written on the node.
const SHAPES = { start: 'start', end: 'end', process: 'process', decision: 'decision', io: 'io', store: 'store', entity: 'entity', fork: 'bar', join: 'bar' };
const SHAPE_WORDS = 'start, end, process, decision, io, store, entity, fork or join';
// Symbols that are a mark and carry no text.
const MARKS = { initial: [28, 28], final: [32, 32] };
const DECISION_MAX = 22; // a diamond has less room for text than a box
export const IO_SKEW = 24; // how far the sides of an input/output box lean, over its whole height

function size(n, notes, lr) {
  if (MARKS[n.shape]) { [n.w, n.h] = MARKS[n.shape]; return; }
  // A fork or join bar lies across the flow.
  if (n.shape === 'bar') { [n.w, n.h] = lr ? [8, 72] : [120, 8]; return; }
  if (n.shape === 'decision' && n.label.length > DECISION_MAX) {
    notes.add(`Shortened "${n.label}" to fit its diamond.`);
    n.label = n.label.slice(0, DECISION_MAX - 1) + '…';
  }
  const box = Math.min(210, Math.max(118, n.label.length * 8.2 + 34));
  n.w = n.shape === 'decision' ? Math.round(Math.min(240, Math.max(118, n.label.length * 8.2 / 0.72 + 20))) : n.shape === 'io' ? box + IO_SKEW : box;
  n.h = n.shape === 'decision' ? 72 : n.shape === 'store' ? 56 : 46;
}

// Right-angle connectors ("wires"): every one is made of straight runs. Boxes sit in columns (ranks); a wire only turns in the
// gap between two columns, and one that skips a column or loops back travels outside all the boxes. So no wire crosses a box.
// Gap g is the space before column g (gap 0 is the margin before the first one, the last gap is the margin after the last).
const LANE_FIRST = 22, LANE_STEP = 12, OUTER_FIRST = 28; // clear of a box's loop onto itself, 14 away
const pill = label => label.length * 6.9 + 14;
// Wires from one box share a lane, so they split at a dot. On a fork or join bar each has its own place and its own lane.
const laneKey = (side, node, i) => `${side}:${node.id}${node.shape === 'bar' ? `:${i}` : ''}`;

function planWires(nodes, edges, maxRank) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const gaps = Array.from({ length: maxRank + 2 }, () => ({ lanes: [], label: 0 }));
  const lane = (g, key) => { if (!gaps[g].lanes.includes(key)) gaps[g].lanes.push(key); };
  const outer = [];
  edges.forEach((e, i) => {
    const a = byId.get(e.from), b = byId.get(e.to);
    lane(a.rank + 1, laneKey('from', a, i));
    if (a === b) return;
    if (b.rank === a.rank + 1) {
      if (e.label) gaps[b.rank].label = Math.max(gaps[b.rank].label, pill(e.label));
    } else {
      lane(b.rank, laneKey('to', b, i));
      outer.push({ i, span: Math.abs(b.rank - a.rank), label: e.label ? pill(e.label) : 0 });
    }
  });
  // Shorter loops and skips run nearer the boxes.
  outer.sort((x, y) => x.span - y.span || x.i - y.i);
  return { gaps, outer };
}

const lanesSpan = gap => gap.lanes.length ? LANE_FIRST + (gap.lanes.length - 1) * LANE_STEP : 0;

// Where two wires that start at the same point part ways, or null.
function splitPoint(p, q) {
  let i = 1, j = 1, at = p[0];
  while (i < p.length && j < q.length) {
    const dir = to => `${Math.sign(to[0] - at[0])},${Math.sign(to[1] - at[1])}`;
    if (dir(p[i]) !== dir(q[j])) return at === p[0] ? null : at;
    const far = to => Math.abs(to[0] - at[0]) + Math.abs(to[1] - at[1]);
    const a = far(p[i]), b = far(q[j]);
    at = a <= b ? p[i] : q[j];
    if (a <= b) i++;
    if (b <= a) j++;
  }
  return null;
}

// Fills edge.points with [x, y] corners and returns the dots, plus how far the wires reach.
// All the work is done along the flow (u) and across it (v), so top-down is the same rules turned by 90 degrees.
function routeWires({ nodes, edges, groups, plan, columns, lr, outerStep }) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const box = n => lr ? { u: n.x, du: n.w, v: n.y, dv: n.h } : { u: n.y, du: n.h, v: n.x, dv: n.w };
  // The slanted sides of an input/output box are inside its rectangle, half the lean at mid-height.
  const slant = n => n.shape === 'io' ? IO_SKEW / 2 : 0;
  const laneU = (g, key) => {
    const k = plan.gaps[g].lanes.indexOf(key);
    return g === 0 ? columns[0].start - LANE_FIRST - k * LANE_STEP : columns[g - 1].start + columns[g - 1].size + LANE_FIRST + k * LANE_STEP;
  };
  const all = [...nodes, ...groups];
  const edgeOfBoxes = lr ? Math.min(...all.map(n => n.y)) : Math.max(...all.map(n => n.x + n.w));
  const outerV = new Map(plan.outer.map((o, k) => [o.i, lr ? edgeOfBoxes - OUTER_FIRST - k * outerStep : edgeOfBoxes + OUTER_FIRST + k * outerStep]));
  let reachU = 0, reachV = 0;
  // Where a wire meets a box across the flow: the middle, or on a bar its own place, in the order of the boxes at the far ends.
  const attach = (node, i, end, far) => {
    const B = box(node);
    if (node.shape !== 'bar') return B.v + B.dv / 2;
    const middle = j => { const F = box(byId.get(edges[j][far])); return F.v + F.dv / 2; };
    const mine = edges.map((e, j) => j).filter(j => edges[j][end] === node.id).sort((x, y) => middle(x) - middle(y) || x - y);
    return B.v + B.dv * (mine.indexOf(i) + 1) / (mine.length + 1);
  };

  edges.forEach((e, i) => {
    const a = byId.get(e.from), b = byId.get(e.to), A = box(a), B = box(b);
    const va = attach(a, i, 'from', 'to'), vb = attach(b, i, 'to', 'from');
    const out = [A.u + A.du - (lr ? slant(a) : 0), va], into = [B.u + (lr ? slant(b) : 0), vb];
    const la = laneU(a.rank + 1, laneKey('from', a, i));
    let pts;
    if (a === b) {
      // Out of the exit side, round outside the box, and back in across the flow.
      const over = A.v - 14, mid = A.u + A.du / 2;
      pts = [out, [la, va], [la, over], [mid, over], [mid, A.v + (lr ? 0 : slant(a))]];
    } else if (outerV.has(i)) {
      const o = outerV.get(i), lb = laneU(b.rank, laneKey('to', b, i));
      pts = [out, [la, va], [la, o], [lb, o], [lb, vb], into];
    } else {
      pts = Math.abs(va - vb) < 1.5 ? [out, [into[0], va]] : [out, [la, va], [la, vb], into];
    }
    for (const [u, v] of pts) { reachU = Math.max(reachU, u); reachV = Math.max(reachV, v); }
    e.points = pts.map(([u, v]) => (lr ? [u, v] : [v, u]).map(c => Math.round(c * 10) / 10));
  });

  const junctions = new Map();
  edges.forEach((e, i) => edges.slice(i + 1).forEach(f => {
    if (e.from !== f.from || byId.get(e.from).shape === 'bar') return;
    const at = splitPoint(e.points, f.points);
    if (at) junctions.set(at.join(), at);
  }));
  return { junctions: [...junctions.values()], maxX: lr ? reachU : reachV, maxY: lr ? reachV : reachU };
}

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
  const notation = Object.hasOwn(NOTATIONS, styleRaw) ? NOTATIONS[styleRaw] : '';
  const style = ['clean', 'plain'].includes(styleRaw) ? 'clean' : notation || 'sketch';
  if (!notation && !['sketch', 'clean', 'plain'].includes(styleRaw)) notes.add(`Unknown style "${styleRaw}"; using sketch.`);

  const dirRaw = String(input?.direction ?? 'lr').trim().toLowerCase() || 'lr';
  const direction = ['td', 'tb', 'down', 'vertical'].includes(dirRaw) ? 'td' : 'lr';
  if (!['lr', 'rl', 'td', 'tb', 'down', 'vertical', 'horizontal'].includes(dirRaw)) notes.add(`Unknown direction "${dirRaw}"; using lr.`);

  const nodes = [], nodeMap = new Map();
  const groups = [], groupMap = new Map();
  const edges = [];
  const wanted = new Map(); // node key -> what a "shape" line asked for
  // The label is what follows the first : or | after an arrow. It may hold hyphens ("real-time", "AES-256-GCM"), but not an arrow.
  const ARROW = /(?:<-->|<->|-->|\.\.>|->|=>|→)/;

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

    // "shape decision: Valid?, Paid?". Applied after every line is read, so it never changes the order of the boxes.
    const shp = ARROW.test(line) ? null : /^shape\s+([^:=]+?)\s*[:=]\s*(.+)$/i.exec(line);
    if (shp) {
      const word = shp[1].toLowerCase();
      if (!Object.hasOwn(SHAPES, word)) notes.add(`Unknown shape "${clean(shp[1], notes)}", so a box is drawn. Use ${SHAPE_WORDS}.`);
      for (const memberRaw of shp[2].split(/[,;]/)) {
        const label = cleanNode(memberRaw, notes);
        if (label) wanted.set(label.toLowerCase(), { label, shape: Object.hasOwn(SHAPES, word) ? SHAPES[word] : 'process' });
      }
      continue;
    }

    const solo = /^node\s+(.+)$/i.exec(line);
    if (solo) { ensureNode(solo[1]); continue; }

    let edgePart = line, edgeLabel = '';
    const lblMatch = /^(.+?)\s*[:|]\s*(.+)$/.exec(line);
    if (lblMatch && ARROW.test(lblMatch[1]) && !ARROW.test(lblMatch[2])) {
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

  // A box named only in a shape line is still drawn.
  for (const { label } of wanted.values()) ensureNode(label);
  const byName = style === 'flowchart' || style === 'activity';
  for (const n of nodes) {
    // In a flowchart or activity diagram the name can say what it is; a shape line always wins.
    const named = !byName ? '' : n.key === 'start' || n.key === 'end' ? n.key : n.key.endsWith('?') ? 'decision' : '';
    let shape = wanted.get(n.key)?.shape ?? named;
    // UML marks the beginning and the end with a filled circle and a ringed one; a flowchart uses a rounded box for both.
    if (shape === 'start' || shape === 'end') {
      if (style !== 'activity') shape = 'terminal';
      else {
        if (n.key !== shape) notes.add(`"${n.label}" is drawn as the UML ${shape === 'start' ? 'initial' : 'final'} node, which shows no name.`);
        shape = shape === 'start' ? 'initial' : 'final';
      }
    }
    if (shape && shape !== 'process') n.shape = shape;
  }
  const nodeById = new Map(nodes.map(n => [n.id, n]));
  if (style === 'activity') {
    // The way out of a UML decision is a guard, written in square brackets.
    for (const e of edges) if (e.label && nodeById.get(e.from).shape === 'decision') e.label = `[${e.label}]`;
  }
  if (style === 'dfd') {
    const passive = id => ['entity', 'store'].includes(nodeById.get(id).shape);
    for (const e of edges.filter(x => passive(x.from) && passive(x.to)).slice(0, 3)) {
      notes.add(`Data moves only through a process: put one between "${e.fromLabel}" and "${e.toLabel}".`);
    }
    const unnamed = edges.filter(e => !e.label);
    if (unnamed.length) notes.add(`Name the data on each flow, after a colon. Missing on "${unnamed[0].fromLabel} -> ${unnamed[0].toLabel}"${unnamed.length > 1 ? ` and ${unnamed.length - 1} more` : ''}.`);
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

  // Reorder the nodes inside each rank so fewer arrows cross (average position of the neighbours, a few sweeps). The first order
  // is kept unless the new one crosses less, so a diagram that is already tidy does not move.
  const adjacent = edges.filter((e, idx) => !back.has(idx) && e.from !== e.to);
  const rankOf = id => rank.get(id) ?? 0;
  // Groups keep their place (the layout stacks them in the order they were written), so only nodes of the same group trade places.
  const block = n => { const gi = groups.findIndex(g => g.name === n.group); return gi < 0 ? 1000 : gi; };
  const inRank = r => nodes.filter(n => rankOf(n.id) === r).sort((a, b) => block(a) - block(b) || a.order - b.order);
  const positions = () => { const pos = new Map(); for (let r = 0; r <= maxRank; r++) inRank(r).forEach((n, i) => pos.set(n.id, i)); return pos; };
  const crossings = () => {
    const pos = positions(); let count = 0;
    const between = adjacent.filter(e => Math.abs(rankOf(e.to) - rankOf(e.from)) === 1);
    for (let i = 0; i < between.length; i++) for (let j = i + 1; j < between.length; j++) {
      const a = between[i], b = between[j];
      const [a1, a2] = rankOf(a.from) < rankOf(a.to) ? [a.from, a.to] : [a.to, a.from], [b1, b2] = rankOf(b.from) < rankOf(b.to) ? [b.from, b.to] : [b.to, b.from];
      if (rankOf(a1) !== rankOf(b1)) continue;
      if ((pos.get(a1) - pos.get(b1)) * (pos.get(a2) - pos.get(b2)) < 0) count++;
    }
    return count;
  };
  nodes.forEach((n, i) => { n.order = i; });
  let bestOrder = nodes.map(n => n.order), bestCross = crossings();
  for (let sweep = 0; sweep < 6 && bestCross > 0; sweep++) {
    const down = sweep % 2 === 0;
    const ranks = [...Array(maxRank + 1).keys()]; if (!down) ranks.reverse();
    for (const r of ranks) {
      const pos = positions();
      const key = new Map();
      for (const n of inRank(r)) {
        const neighbours = adjacent.flatMap(e => e.from === n.id ? [e.to] : e.to === n.id ? [e.from] : []).filter(id => down ? rankOf(id) < r : rankOf(id) > r);
        key.set(n.id, neighbours.length ? neighbours.reduce((t, id) => t + pos.get(id), 0) / neighbours.length : pos.get(n.id));
      }
      inRank(r).sort((a, b) => block(a) - block(b) || key.get(a.id) - key.get(b.id) || a.order - b.order).forEach((n, i) => { n.order = i; });
    }
    const c = crossings();
    if (c < bestCross) { bestCross = c; bestOrder = nodes.map(n => n.order); }
  }
  nodes.forEach((n, i) => { n.order = bestOrder[i]; });
  nodes.forEach(n => {
    size(n, notes, direction === 'lr');
    n.rank = rank.get(n.id) ?? 0;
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
  const lr = direction === 'lr';
  const plan = notation ? planWires(nodes, edges, maxRank) : null;
  const gapAfter = Array.from({ length: maxRank + 1 }, (_, r) => {
    if (plan) {
      // Room for the lanes, then for the label on the last run into the next box. A gap widens when it needs more lanes.
      const gap = plan.gaps[r + 1];
      return lr ? Math.ceil(Math.max(96, lanesSpan(gap) + Math.max(40, gap.label + 24))) : lanesSpan(gap) + (gap.label ? 56 : 44);
    }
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

  const rankStart = [plan?.gaps[0].lanes.length ? Math.max(outerPad, lanesSpan(plan.gaps[0]) + 22) : outerPad];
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
  // Right-angle wires that skip or loop back get lanes above the boxes (left to right) or to their right (top down).
  const outerStep = plan && !lr ? Math.ceil(Math.max(24, ...plan.outer.map(o => o.label + 8))) : 24;
  const arcPad = plan ? (lr && plan.outer.length ? OUTER_FIRST + (plan.outer.length - 1) * outerStep + 14 : 0) : hasSkipArc ? 34 : 0;
  const shiftX = Math.max(0, outerPad - minXAll) + (direction === 'td' ? arcPad : 0);
  const shiftY = Math.max(0, outerPad - minYAll) + (direction === 'lr' ? arcPad : 0);
  if (shiftX || shiftY) {
    nodes.forEach(n => { n.x += shiftX; n.y += shiftY; });
    outGroups.forEach(g => { g.x += shiftX; g.y += shiftY; });
  }

  const maxXAll = Math.max(...nodes.map(n => n.x + n.w), ...outGroups.map(g => g.x + g.w));
  const maxYAll = Math.max(...nodes.map(n => n.y + n.h), ...outGroups.map(g => g.y + g.h), maxCrossEnd);
  let width = Math.round(maxXAll + outerPad + (direction === 'td' ? arcPad : 0));
  let height = Math.round(maxYAll + outerPad);
  let junctions;
  if (plan) {
    const shift = lr ? shiftX : shiftY;
    const columns = rankStart.map((start, r) => ({ start: start + shift, size: mainSizes[r] }));
    const wires = routeWires({ nodes, edges, groups: outGroups, plan, columns, lr, outerStep });
    junctions = wires.junctions;
    width = Math.round(Math.max(maxXAll, wires.maxX) + outerPad);
    height = Math.round(Math.max(maxYAll, wires.maxY) + outerPad);
  }

  return {
    ok: true, input,
    summary: `${nodes.length} node${nodes.length === 1 ? '' : 's'}, ${edges.length} edge${edges.length === 1 ? '' : 's'}${outGroups.length ? `, ${outGroups.length} group${outGroups.length === 1 ? '' : 's'}` : ''}`,
    matches: edges.length
      ? edges.map((e, i) => ({ id: `${i + 1}-${e.from}->${e.to}`, label: `${e.fromLabel} ${e.bidir ? '<->' : e.dashed ? '-->' : '->'} ${e.toLabel}`, detail: e.label || (e.dashed ? 'async/reply' : 'connection') }))
      : nodes.map(n => ({ id: n.id, label: n.label, detail: n.group ? `group: ${n.group}` : 'node' })),
    notes: [...notes], slots: slots(input),
    view: { type: 'diagram', style, direction, width, height, nodes, edges, groups: outGroups, ...(junctions ? { junctions } : {}) }
  };
}
