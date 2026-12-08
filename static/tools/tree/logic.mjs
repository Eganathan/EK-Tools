// Tree: a folder structure, a breakdown or who reports to whom, from indented lines.
//   src                      Indent with spaces or tabs: deeper means inside the line above.
//     components             "-", "*" and "|--" marks at the start are ignored.
//       Button.kt # shared   Text after " # " is a note.
// When no line is indented and lines hold "/", each line is read as a path: src/components/Button.kt
const MAX_NODES = 300, MAX_DEPTH = 12;
const cut = (text, max = 120) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
// Optional text slots a model or person can fill: title, description, summary (a headline for people), legend (how to read it), note.
// Empty ones are left out, so the page shows no blank heading or gap.
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
function parse(text, notes) {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  const paths = lines.every(l => !/^[\s│├└|]/.test(l)) && lines.some(l => l.split(' # ')[0].includes('/')) && lines.every(l => !/\s\/|\/\s/.test(l.split(' # ')[0]));
  const root = { children: [] };
  let count = 0;
  const add = (parent, label, note) => {
    if (count >= MAX_NODES) { notes.add(`Only the first ${MAX_NODES} items are shown.`); return null; }
    const node = { label: cut(label), note: cut(note, 160), children: [] };
    parent.children.push(node); count++; return node;
  };
  const noteOf = line => { const at = line.indexOf(' # '); return at < 0 ? [line, ''] : [line.slice(0, at), line.slice(at + 3).trim()]; };
  if (paths) {
    for (const line of lines) {
      const [path, note] = noteOf(line.trim());
      let at = root;
      const parts = path.split('/').filter(Boolean);
      for (const [i, part] of parts.entries()) {
        if (i >= MAX_DEPTH) { notes.add(`Nothing deeper than ${MAX_DEPTH} levels is shown.`); break; }
        const next = at.children.find(c => c.label === cut(part)) ?? add(at, part, '');
        if (!next) break;
        if (i === parts.length - 1 && note) next.note = cut(note, 160);
        at = next;
      }
    }
  } else {
    const stack = [{ indent: -1, node: root }];
    for (const line of lines) {
      // A pasted "tree" command output draws its branches with these marks: they count as indentation.
      const lead = /^(?:[\s│]|[├└]──\s?|\|--\s?|`--\s?|\|\s)*/.exec(line)[0];
      const indent = lead.replace(/\t/g, '    ').length;
      const [label, note] = noteOf(line.slice(lead.length).replace(/^(?:[-*+•])\s+/, '').trim());
      if (!label) continue;
      while (stack[stack.length - 1].indent >= indent) stack.pop();
      if (stack.length > MAX_DEPTH) { notes.add(`Nothing deeper than ${MAX_DEPTH} levels is shown.`); continue; }
      const node = add(stack[stack.length - 1].node, label, note);
      if (!node) break;
      stack.push({ indent, node });
    }
  }
  return { root, count };
}
export function run(data, input) {
  const notes = new Set();
  const { root, count } = parse(String(input?.lines ?? ''), notes);
  if (!count) return fail(input, 'Write one item per line and indent what is inside it, for example "src" then "  main".', notes);
  const rows = [];
  let leaves = 0, depth = 0;
  const walk = (node, level, path, guides) => {
    node.children.forEach((child, i) => {
      const last = i === node.children.length - 1, id = `${path}${child.label}`;
      rows.push({ id: rows.some(r => r.id === id) ? `${id} (${rows.length + 1})` : id, label: child.label, note: child.note, level, last, guides, children: child.children.length });
      depth = Math.max(depth, level + 1);
      if (!child.children.length) leaves++;
      // The top level draws no branches, so it adds no guide of its own.
      walk(child, level + 1, `${id}/`, level === 0 ? [] : [...guides, !last]);
    });
  };
  walk(root, 0, '', []);
  const style = String(input?.style ?? '').trim().toLowerCase() === 'boxes' ? 'boxes' : 'list';
  if (style === 'boxes' && rows.length > 80) notes.add('More than 80 boxes are hard to read: style=list may suit this better.');
  return {
    ok: true, input,
    summary: `${rows.length} item${rows.length === 1 ? '' : 's'}, ${depth} level${depth === 1 ? '' : 's'}, ${leaves} with nothing inside`,
    matches: rows.map(r => ({ id: r.id, label: r.label, detail: r.note || (r.children ? `${r.children} inside` : `level ${r.level + 1}`) })),
    notes: [...notes], slots: slots(input), view: { type: 'tree', style, rows }
  };
}
