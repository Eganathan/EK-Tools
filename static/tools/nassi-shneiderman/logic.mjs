// Nassi–Shneiderman diagram (a structogram) from pseudocode: steps, if / else if / else, while, for and repeat ... until.
// A block is closed with "end" (or "}"). Text that never uses either is read by its indentation instead.
const MAX_LINES = 120, MAX_LEN = 80;
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}

const END = /^(?:end(?:\s*(?:if|while|for|loop))?)$/i;
// "(x > 0)" and "x > 0:" both mean x > 0.
const condition = text => {
  const t = text.replace(/:$/, '').trim();
  // "(;;)" keeps its brackets: without them the last ";" would read as the end of a line.
  return /^\([^()]*(?:\([^()]*\)[^()]*)*\)$/.test(t) && !/;\s*\)$/.test(t) ? t.slice(1, -1).trim() : t;
};

// What one line says. The text has no indentation and no brace.
function read(text) {
  let m;
  if (END.test(text)) return { type: 'end' };
  if ((m = /^(?:else\s*if\b|elif\b|elsif\b|elseif\b)\s*(.*?)(?:\s+then)?:?$/i.exec(text))) return { type: 'elseif', cond: condition(m[1]) };
  if (/^else\s*:?$/i.test(text)) return { type: 'else' };
  if ((m = /^else\s*:?\s+(.+)$/i.exec(text))) return /^(?:\/\/|#)/.test(m[1]) ? { type: 'else' } : { type: 'else', rest: m[1] };
  if ((m = /^if\b\s*(.+?)(?:\s+then)?\s*:?$/i.exec(text))) return { type: 'if', cond: condition(m[1]) };
  if ((m = /^(while|for each|foreach|for)\b\s*(.+?)(?:\s+do)?\s*:?$/i.exec(text))) {
    const word = m[1].toLowerCase();
    return { type: 'loop', word: word === 'while' ? 'While' : word === 'for' ? 'For' : 'For each', cond: condition(m[2]) };
  }
  if (/^(?:repeat|do)\s*:?$/i.test(text)) return { type: 'repeat' };
  if ((m = /^until\b\s*(.+)$/i.exec(text))) return { type: 'until', cond: condition(m[1]) };
  return { type: 'step' };
}

const CONTROL = /^(?:\}\s*)?(?:if|else|elif|elsif|elseif|while|for|foreach|do)\b/i;

// "if (a) { x(); }" written on one line, as the lines it stands for. A brace opens a block only after ")", "else" or "do",
// and outside every bracket, so "send {id: 1}" and "for x in {1, 2}" stay as they are.
function unfold(raw) {
  const line = raw.trim();
  if (!CONTROL.test(line)) return [raw];
  const indent = /^\s*/.exec(raw)[0], parts = [], braces = [];
  let part = '', round = 0, quote = '', blocks = 0;
  const cut = () => { if (part.trim()) parts.push(indent + part.trim()); part = ''; };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { part += c; if (c === '\\') part += line[++i] ?? ''; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" && !/\w/.test(line[i - 1] ?? '')) quote = c;
    else if (c === '(' || c === '[') round++;
    else if (c === ')' || c === ']') round--;
    else if (c === '{' && !round) {
      const block = /(?:\)|\belse|\bdo)\s*$/i.test(part);
      braces.push(block);
      if (block) { part += c; cut(); continue; }
    } else if (c === '}' && !round && braces.length) {
      if (braces.pop()) { cut(); blocks++; part = c; continue; }
    } else if (c === ';' && !round && braces[braces.length - 1]) { cut(); continue; }
    part += c;
  }
  cut();
  // Only a block that closes on the same line is unfolded.
  return blocks ? parts.filter(p => p.trim() !== ';') : [raw];
}

// The source as one line per statement: how far in it sits, and whether a brace closed something just before it.
function split(source) {
  const lines = [];
  for (const raw of source.replace(/\r/g, '').split('\n').flatMap(unfold)) {
    const indent = /^\s*/.exec(raw)[0].replace(/\t/g, '    ').length;
    let text = raw.trim().replace(/^(?:\d+[.)]|[-*•])\s+/, '');
    if (!text || text.startsWith('//') || text.startsWith('#')) continue;
    let brace = false;
    if (text.startsWith('}')) { brace = true; text = text.slice(1).trim(); }
    text = text.replace(/\s*\{$/, '').replace(/;$/, '').trim();
    if (/^begin$/i.test(text)) text = '';
    if (!brace && !text) continue;
    // A "}" on its own line belongs to the "else", or to the "while" of a do block, under it: read them as one line.
    const last = lines[lines.length - 1];
    if (!brace && last?.brace && !last.text && /^(?:else|elif|elsif|elseif|while)\b/i.test(text)) { lines.pop(); brace = true; }
    lines.push({ indent, brace, text });
  }
  return lines;
}

export function run(data, input) {
  const notes = new Set();
  const short = text => {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length <= MAX_LEN) return t;
    notes.add(`Shortened a line to ${MAX_LEN} characters.`);
    return t.slice(0, MAX_LEN - 1) + '…';
  };
  let lines = split(String(input?.code ?? ''));
  const empty = summary => ({ ok: false, input, summary, matches: [], notes: [...notes] });
  if (!lines.length) return empty('Write pseudocode, one step to a line, with "if", "else", "while", "for" or "repeat ... until" and "end" to close a block.');
  if (lines.length > MAX_LINES) { notes.add(`Only the first ${MAX_LINES} lines are drawn.`); lines = lines.slice(0, MAX_LINES); }

  const ended = lines.some(l => l.brace || END.test(l.text));
  const root = [], stack = []; // each open block: { node, list, indent, kind, label }
  const list = () => (stack.length ? stack[stack.length - 1].list : root);
  const top = () => stack[stack.length - 1];
  const open = (node, kind, inner, indent, label) => { list().push(node); stack.push({ node, list: inner, indent, kind, label }); };
  const close = () => {
    const frame = stack.pop();
    const n = frame.node, hollow = frame.kind === 'if' ? !frame.first.yes.length && !frame.first.no.length : !n.body.length;
    if (hollow) notes.add(`"${frame.label}" has nothing inside: indent its lines, or close it with "end".`);
  };
  const skip = text => notes.add(`Skipped "${short(text)}": there is no open block for it.`);

  // A list that grows as it is read: what follows an "else" on its line is read next, as a line of its own.
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at];
    // "} while (x)" closes a do block.
    const doWhile = line.brace && top()?.kind === 'repeat' ? /^while\b\s*(.+)$/i.exec(line.text) : null;
    if (doWhile) { top().node.foot = `While ${short(condition(doWhile[1]))}`; close(); continue; }
    const said = line.text ? read(line.text) : null;
    // A closing brace ends a block, unless an "else" on the same line carries the same "if" on.
    if (line.brace && !(said && (said.type === 'else' || said.type === 'elseif'))) {
      if (stack.length) close(); else skip('}');
    }
    if (!said) continue;
    if (!ended && !line.inElse) {
      // By indentation: a line that is not further in ends the block, except the "else" or "until" that belongs to it.
      while (stack.length && line.indent <= top().indent) {
        const mine = line.indent === top().indent && ((top().kind === 'if' && (said.type === 'else' || said.type === 'elseif')) || (top().kind === 'repeat' && said.type === 'until'));
        if (mine) break;
        close();
      }
    }

    if (said.type === 'step') list().push({ kind: 'step', text: short(line.text) });
    else if (said.type === 'if') {
      const node = { kind: 'if', cond: short(said.cond), yes: [], no: [] };
      open(node, 'if', node.yes, line.indent, `if ${node.cond}`);
      top().first = node;
    } else if (said.type === 'elseif' || said.type === 'else') {
      const frame = top();
      if (frame?.kind !== 'if' || frame.otherwise) { skip(line.text); continue; }
      if (said.type === 'elseif') {
        if (!said.cond) { notes.add('An "else if" has no condition: say what it asks.'); said.cond = '?'; }
        const node ={ kind: 'if', cond: short(said.cond), yes: [], no: [] };
        frame.node.no.push(node);
        frame.node = node;
        frame.list = node.yes;
      } else {
        frame.otherwise = true;
        frame.list = frame.node.no;
        // "else save" is a step; "else while x" or "else repeat" opens that block inside the "else".
        if (said.rest && read(said.rest).type === 'step') frame.list.push({ kind: 'step', text: short(said.rest) });
        else if (said.rest) lines.splice(at + 1, 0, { indent: line.indent, brace: false, text: said.rest, inElse: true });
      }
    } else if (said.type === 'loop') {
      const node = { kind: 'loop', head: `${said.word} ${short(said.cond)}`, body: [] };
      open(node, 'loop', node.body, line.indent, node.head);
    } else if (said.type === 'repeat') {
      const node = { kind: 'repeat', body: [], foot: '' };
      open(node, 'repeat', node.body, line.indent, 'repeat');
    } else if (said.type === 'until') {
      if (!stack.some(f => f.kind === 'repeat')) { skip(line.text); continue; }
      while (top().kind !== 'repeat') close();
      top().node.foot = `Until ${short(said.cond)}`;
      close();
    } else if (ended) {
      if (stack.length) close(); else skip(line.text);
    }
  }
  if (ended && stack.length) notes.add('Closed the blocks still open at the end: add "end" where each one stops.');
  while (stack.length) close();

  // Walk the blocks once for the list of steps, the counts, the width and the tidied pseudocode.
  const matches = [], code = [], count = { step: 0, if: 0, loop: 0 };
  const match = (label, detail) => matches.push({ id: String(matches.length + 1), label, detail });
  const walk = (blocks, depth) => {
    const pad = '  '.repeat(depth);
    let columns = 1;
    for (const b of blocks) {
      if (b.kind === 'step') {
        count.step++;
        match(b.text, 'step');
        code.push(pad + b.text);
      } else if (b.kind === 'if') {
        count.if++;
        match(`if ${b.cond}`, 'decision');
        code.push(`${pad}if ${b.cond}`);
        const yes = walk(b.yes, depth + 1);
        let no = 1;
        if (b.no.length) { code.push(`${pad}else`); no = walk(b.no, depth + 1); }
        columns = Math.max(columns, yes + no);
        code.push(`${pad}end`);
      } else {
        count.loop++;
        if (b.kind === 'repeat' && !b.foot) { notes.add('A "repeat" has no "until": say when it stops.'); b.foot = 'Until ?'; }
        match(b.kind === 'loop' ? b.head : `Repeat, ${b.foot.toLowerCase()}`, 'loop');
        // A "do ... while" keeps its braces: a "while" line under "repeat" would read back as a new loop.
        const braced = b.kind === 'repeat' && b.foot.startsWith('While ');
        code.push(pad + (b.kind === 'loop' ? b.head.replace(/^./, c => c.toLowerCase()) : braced ? 'do {' : 'repeat'));
        columns = Math.max(columns, walk(b.body, depth + 1));
        const foot = b.kind === 'loop' ? 'end' : b.foot.replace(/^./, c => c.toLowerCase());
        code.push(pad + (braced ? `} ${foot}` : foot));
      }
    }
    return columns;
  };
  const columns = walk(root, 0);
  if (!root.length) return empty('No steps could be read. Write one step to a line, for example "read the order".');

  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return {
    ok: true, input,
    summary: [many(count.step, 'step'), count.if && many(count.if, 'decision'), count.loop && many(count.loop, 'loop')].filter(Boolean).join(', '),
    matches,
    notes: [...notes], slots: slots(input),
    view: { type: 'structogram', blocks: root, columns, code: code.join('\n') }
  };
}
