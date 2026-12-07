// Diff: what changed between two texts, line by line. Input: before, after (or both in one box: the old text, a line with only ===, the new text),
// layout (unified or split) and context (how many unchanged lines to show around a change, 3 by default).
// Output: the changed places ("hunks") with line numbers, in the same @@ -a,b +c,d @@ form a git diff uses.
const MAX_LINES = 2000, CELL_LIMIT = 4_000_000, MAX_CONTEXT = 20;
// Small helpers, kept inside this file so the tool is one download (logic.mjs + data.json).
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
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// Lines of a text: any line ending, and one trailing line break does not make an extra empty line.
function lines(text) {
  const s = String(text ?? '').replace(/\r\n?/g, '\n');
  if (!s) return [];
  const out = s.split('\n'); if (out[out.length - 1] === '') out.pop();
  return out;
}
// The operations that turn a into b: { t: 'ctx' | 'del' | 'add', text }. Lines both sides share at the start and end are skipped first;
// the middle uses the longest common subsequence. If that would be too big, the middle is shown as all removed, then all added.
function operations(a, b, notes) {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const am = a.slice(s, ea), bm = b.slice(s, eb), n = am.length, m = bm.length;
  const ops = a.slice(0, s).map(text => ({ t: 'ctx', text }));
  if (n * m > CELL_LIMIT) {
    notes.add('The two texts differ too much to match line by line, so the changed part is shown as removed, then added.');
    for (const text of am) ops.push({ t: 'del', text }); for (const text of bm) ops.push({ t: 'add', text });
  } else {
    const L = new Uint32Array((n + 1) * (m + 1)), w = m + 1;
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * w + j] = am[i] === bm[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (am[i] === bm[j]) { ops.push({ t: 'ctx', text: am[i] }); i++; j++; }
      else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) ops.push({ t: 'del', text: am[i++] });
      else ops.push({ t: 'add', text: bm[j++] });
    }
    while (i < n) ops.push({ t: 'del', text: am[i++] }); while (j < m) ops.push({ t: 'add', text: bm[j++] });
  }
  for (const text of a.slice(ea)) ops.push({ t: 'ctx', text });
  return ops;
}

export function run(data, input) {
  const notes = new Set();
  let before = String(input?.before ?? ''), after = String(input?.after ?? '');
  const both = String(input?.both ?? '');
  if (both.trim() && !before.trim() && !after.trim()) {
    const at = /^[ \t]*={3,}[ \t]*$/m.exec(both);
    if (!at) return fail(input, 'In the one-box form, put a line with only === between the old text and the new text.', notes);
    before = both.slice(0, at.index); after = both.slice(at.index + at[0].length).replace(/^\r?\n/, '');
  } else if (both.trim()) notes.add('"both" was ignored, because "before" or "after" is filled in.');
  if (!before.trim() && !after.trim()) return fail(input, 'Give the old text (before) and the new text (after), or both in one box with a line of === between them.', notes);

  let context = 3;
  const rawContext = String(input?.context ?? '').trim();
  if (rawContext) { const c = Number(rawContext); if (Number.isInteger(c) && c >= 0 && c <= MAX_CONTEXT) context = c; else notes.add(`Context must be a whole number from 0 to ${MAX_CONTEXT}; using 3.`); }
  const wanted = String(input?.layout ?? '').trim().toLowerCase();
  const layout = wanted === 'split' || wanted === 'side' || wanted === 'side-by-side' ? 'split' : 'unified';
  if (wanted && !['split', 'side', 'side-by-side', 'unified'].includes(wanted)) notes.add(`Unknown layout "${wanted.slice(0, 20)}"; using unified.`);

  let a = lines(before), b = lines(after);
  if (a.length > MAX_LINES) { notes.add(`Only the first ${MAX_LINES} lines of "before" are compared.`); a = a.slice(0, MAX_LINES); }
  if (b.length > MAX_LINES) { notes.add(`Only the first ${MAX_LINES} lines of "after" are compared.`); b = b.slice(0, MAX_LINES); }

  const ops = operations(a, b, notes);
  let o = 0, n = 0;
  for (const op of ops) { if (op.t !== 'add') op.o = ++o; if (op.t !== 'del') op.n = ++n; }
  const added = ops.filter(x => x.t === 'add').length, removed = ops.filter(x => x.t === 'del').length;
  const slotsOut = slots(input);
  if (!added && !removed) return { ok: true, input, summary: `No differences (${plural(a.length, 'line', 'lines')})`, matches: [], notes: [...notes], slots: slotsOut, view: { type: 'diff', layout, hunks: [], added: 0, removed: 0, same: true, lines: a.length } };

  // Keep each change and `context` lines around it; neighbouring keeps join into one hunk.
  const keep = new Array(ops.length).fill(false);
  ops.forEach((op, i) => { if (op.t !== 'ctx') for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) keep[k] = true; });
  const hunks = [];
  for (let i = 0; i < ops.length; i++) {
    if (!keep[i]) continue;
    let j = i; while (j + 1 < ops.length && keep[j + 1]) j++;
    const part = ops.slice(i, j + 1), olds = part.filter(x => x.o), news = part.filter(x => x.n);
    const before0 = ops.slice(0, i).reverse().find(x => x.o)?.o ?? 0, after0 = ops.slice(0, i).reverse().find(x => x.n)?.n ?? 0;
    const os = olds.length ? olds[0].o : before0, ns = news.length ? news[0].n : after0;
    hunks.push({ header: `@@ -${os},${olds.length} +${ns},${news.length} @@`, added: part.filter(x => x.t === 'add').length, removed: part.filter(x => x.t === 'del').length, ops: part });
    i = j;
  }
  return {
    ok: true, input,
    summary: `${plural(added, 'line', 'lines')} added, ${removed} removed, in ${plural(hunks.length, 'place', 'places')}`,
    matches: hunks.map(h => ({ id: h.header, label: h.header, detail: `${h.added} added, ${h.removed} removed` })),
    notes: [...notes], slots: slotsOut,
    view: { type: 'diff', layout, hunks, added, removed, same: false, lines: Math.max(a.length, b.length) }
  };
}
