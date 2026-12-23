import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run } from '../static/tools/diagram/logic.mjs';
import { toExcalidraw } from '../themes/tools/static/js/format.mjs';

// The page's own drawing code, taken from app.js, so the picture is checked without a browser.
const app = readFileSync(new URL('../themes/tools/static/js/app.js', import.meta.url), 'utf8');
const start = app.indexOf('function drawMore(');
const source = app.slice(start, app.indexOf('\n}\n', start) + 3);
const drawMore = new Function(`${app.match(/^const esc = .*$/m)[0]}\n${source}\nreturn drawMore;`)();

test('the page draws each symbol, the dots and the wires with their corners', () => {
  const spec = 'Start -> Read -> Valid?\nValid? -> Orders: yes\nValid? -> Read: no\nOrders -> End\nshape io: Read\nshape store: Orders';
  for (const direction of ['lr', 'td']) {
    const { view } = run({}, { style: 'flowchart', direction, spec });
    const svg = drawMore(view);
    assert.doesNotMatch(svg, /NaN|undefined/);
    assert.equal(svg.match(/class="dg-dot"/g).length, view.junctions.length);
    assert.equal(svg.match(/rx="23" class="dg-node"/g).length, 2); // Start and End
    assert.equal(svg.match(/<path d="M[^"]* Z" class="dg-node"/g).length, 2); // the diamond and the slanted box
    assert.equal(svg.match(/<path d="M[^"]* A[^"]*" class="dg-node"/g).length, 1); // the cylinder
    for (const e of view.edges) assert.ok(svg.includes(`d="M${e.points.map(p => p.join(' ')).join(' L')}" class="dg-edge"`));
    assert.match(svg, /tabindex="0"/);
  }
  // Without a notation the arrows are still curves and there are no dots.
  const plain = drawMore(run({}, { spec }).view);
  assert.doesNotMatch(plain, /dg-dot|NaN|undefined/);
  assert.match(plain, / Q[^"]*" class="dg-edge"/);
});

test('searching for flowchart, circuit or program logic finds Diagram', () => {
  const page = readFileSync(new URL('../content/tools/diagram.md', import.meta.url), 'utf8');
  // The same words the filter on the tools list reads: title, description and tags.
  const words = ['title', 'description', 'tags'].map(key => page.match(new RegExp(`^${key}: (.*)$`, 'm'))[1]).join(' ').toLowerCase();
  // The names the owner gave the notations are there too.
  for (const query of ['flowchart', 'circuit', 'program logic', 'program flowchart', 'control flow graph', 'uml activity diagram', 'data flow diagram']) assert.ok(query.split(' ').every(term => words.includes(term)), query);
});

test('the Excalidraw file keeps diamonds, square boxes, dots and every corner of a wire', () => {
  const { view } = run({}, { style: 'flowchart', spec: 'Start -> Valid?\nValid? -> Save: yes\nValid? -> Start: no\nshape io: Save' });
  const { elements } = toExcalidraw(view);
  const count = type => elements.filter(e => e.type === type).length;
  assert.equal(count('diamond'), 1);
  assert.equal(count('rectangle'), 1); // the slanted box
  assert.equal(count('ellipse'), 1 + view.junctions.length); // the start terminal and the dots
  assert.equal(elements.find(e => e.type === 'rectangle').roundness, null);
  const arrows = elements.filter(e => e.type === 'arrow');
  arrows.forEach((arrow, i) => assert.deepEqual(arrow.points.map(([x, y]) => [x + arrow.x, y + arrow.y].map(Math.round)), view.edges[i].points.map(p => p.map(Math.round))));
  assert.ok(arrows.some(a => a.points.length === 6));
});

test('the Excalidraw file puts each name in the middle of its symbol', () => {
  const { view } = run({}, { style: 'flowchart', spec: 'Start -> Valid? -> Orders -> Step\nshape store: Orders' });
  const { elements } = toExcalidraw(view);
  for (const box of elements.filter(e => e.boundElements)) {
    const text = elements.find(e => e.containerId === box.id);
    assert.equal(text.y + text.height / 2, box.y + box.height / 2, `${text.text} in a ${box.type}`);
  }
});

test('a button that adds a whole line never joins it onto the line the cursor is on', () => {
  const at = app.indexOf('function insertInto(');
  const insertInto = new Function(`${app.slice(at, app.indexOf('\n}\n', at) + 3)}\nreturn insertInto;`)();
  const read = tool => JSON.parse(readFileSync(new URL(`../static/tools/${tool}/data.json`, import.meta.url), 'utf8')).inputs.flatMap(i => i.insert ?? []);
  const buttons = [...read('diagram').filter(b => ['Group', 'Shape'].includes(b.label)), ...read('stats').filter(b => b.label === 'Add line')];
  assert.equal(buttons.length, 3);
  const text = 'A -> B\nB -> C';
  for (const b of buttons) {
    // In the middle of the first line, and at the very end.
    for (const [caret, want] of [[2, `A -> B\n${b.text}\nB -> C`], [text.length, `${text}\n${b.text}`]]) {
      const got = insertInto(text, caret, caret, b);
      assert.equal(got.text, want, b.label);
      assert.equal(got.text.slice(0, got.caret).endsWith(b.text), true, `cursor after ${b.label}`);
    }
    assert.equal(insertInto('', 0, 0, b).text, b.text);
    assert.equal(insertInto('A -> B\n', 7, 7, b).text, `A -> B\n${b.text}`); // on an empty line it uses that line
  }
  // The other kinds of button still work as they did.
  assert.equal(insertInto('one\ntwo', 5, 5, { at: 'line', text: '[x] ' }).text, 'one\n[x] two');
  assert.equal(insertInto('A B', 1, 1, { at: 'caret', text: ' -> ' }).text, 'A ->  B');
});

test('a report’s diagram block draws a flowchart and the symbols', async () => {
  const { run: report } = await import('../static/tools/report/logic.mjs');
  const data = JSON.parse(readFileSync(new URL('../static/tools/report/data.json', import.meta.url), 'utf8'));
  const md = '# Order\n\n```diagram\n@style flowchart\n@direction td\nStart -> Valid?\nValid? -> Save: yes\nshape store: Save\n```\n';
  const res = report(data, { report: md }, { run: (tool, input) => { assert.equal(tool, 'diagram'); return run({}, input); } });
  const block = res.view.blocks.find(b => b.kind !== 'text').result;
  assert.deepEqual([block.view.style, block.view.direction], ['flowchart', 'td']);
  assert.deepEqual(block.view.nodes.map(n => n.shape), ['terminal', 'decision', 'store']);
  assert.ok(block.view.edges.every(e => e.points.length >= 2));
});

test('the biggest diagram the tool accepts still has no wire through a box', () => {
  const lines = [];
  for (let i = 0; i < 40; i++) lines.push(`N${i} -> N${i + 1}`, `N${i} -> N${(i * 7) % 28}: skip or loop`);
  for (const direction of ['lr', 'td']) {
    const res = draw(lines.join('\n'), { direction });
    assert.equal(res.view.nodes.length, 28);
    assert.match(res.notes.join(' '), /Stopped at 28 nodes/);
    checkWires(res, `biggest ${direction}`);
  }
});

test('diagrams with only shape lines, only a loop, or Windows line ends still draw', () => {
  for (const spec of ['shape decision: Ready?', 'Retry? -> Retry?: again', 'Start -> End\r\nshape io: End\r\n']) {
    const res = draw(spec);
    assert.equal(res.ok, true, spec);
    checkWires(res, spec);
  }
  assert.deepEqual(draw('Start -> End\r\nshape io: End\r\n').view.nodes.map(n => n.shape), ['terminal', 'io']);
  assert.equal(draw('shape decision:').ok, false);
});

// Results recorded before symbols and the circuit style were added: a link that uses neither must still give these.
test('diagram links without symbols or the circuit style give the same result as before', () => {
  const before = JSON.parse(readFileSync(new URL('./diagram-before.json', import.meta.url), 'utf8'));
  assert.ok(before.length >= 10);
  for (const { input, result } of before) {
    const now = JSON.parse(JSON.stringify(run({}, input)));
    assert.deepEqual(now, result, `changed for ${JSON.stringify(input)}`);
  }
});

const draw = (spec, extra = {}) => run({}, { spec, style: 'flowchart', ...extra });
const shapeOf = (res, label) => res.view.nodes.find(n => n.label === label)?.shape ?? 'process';

test('a shape line sets each of the five symbols, in every style', () => {
  const spec = 'shape start: A\nshape end: B\nshape decision: C\nshape io: D\nshape store: E\nshape process: F\nA -> B -> C -> D -> E -> F';
  for (const style of ['sketch', 'clean', 'flowchart']) {
    const res = run({}, { spec, style });
    assert.deepEqual(['A', 'B', 'C', 'D', 'E', 'F'].map(l => shapeOf(res, l)), ['terminal', 'terminal', 'decision', 'io', 'store', 'process']);
    assert.equal(Object.hasOwn(res.view.nodes.find(n => n.label === 'F'), 'shape'), false);
    assert.deepEqual(res.notes, []);
  }
});

test('names say what they are in flowchart and activity diagrams only, and a shape line wins', () => {
  const spec = 'Start -> Paid? -> End';
  assert.deepEqual(['Start', 'Paid?', 'End'].map(l => shapeOf(draw(spec), l)), ['terminal', 'decision', 'terminal']);
  assert.deepEqual(['Start', 'Paid?', 'End'].map(l => shapeOf(run({}, { spec }), l)), ['process', 'process', 'process']);
  assert.equal(shapeOf(draw(`${spec}\nshape process: Paid?`), 'Paid?'), 'process');
  assert.equal(shapeOf(draw(`shape store: end\n${spec}`), 'End'), 'store');
});

test('an unknown symbol draws a box and names the valid words', () => {
  const res = draw('shape cloud: A?\nA? -> B');
  assert.equal(res.ok, true);
  assert.equal(shapeOf(res, 'A?'), 'process');
  assert.match(res.notes.join(' '), /Unknown shape "cloud".*start, end, process, decision, io, store, entity, fork or join/);
});

test('a shape line never moves the other boxes, and a box named only there is still drawn', () => {
  const spec = 'A -> B -> C\nC -> B: again';
  assert.deepEqual(draw(`shape io: B\n${spec}`).view.nodes.map(n => n.label), ['A', 'B', 'C']);
  assert.deepEqual(draw('shape store: Orders').view.nodes.map(n => [n.label, n.shape]), [['Orders', 'store']]);
});

test('a long name in a diamond is shortened with a note; the arrows keep the whole name', () => {
  const res = draw('A -> Has the customer paid for the whole order?');
  const node = res.view.nodes[1];
  assert.ok(node.label.length <= 22 && node.label.endsWith('…') && node.w <= 240);
  assert.match(res.notes.join(' '), /to fit its diamond/);
  assert.match(res.matches[0].label, /whole order\?$/);
});

// No run of a wire may pass through a box. The slanted sides of an input/output box sit inside its rectangle.
function checkWires(res, what) {
  const { nodes, edges, width, height } = res.view;
  const byId = new Map(nodes.map(n => [n.id, n]));
  const inner = n => {
    const slant = n.shape === 'io' ? 12 : 0;
    return { x1: n.x + slant + 0.6, x2: n.x + n.w - slant - 0.6, y1: n.y + 0.6, y2: n.y + n.h - 0.6 };
  };
  for (const e of edges) {
    const where = `${what}: ${e.fromLabel} -> ${e.toLabel} ${JSON.stringify(e.points)}`;
    assert.ok(e.points.length >= 2, where);
    for (let i = 1; i < e.points.length; i++) {
      const [x1, y1] = e.points[i - 1], [x2, y2] = e.points[i];
      assert.ok(Math.abs(x1 - x2) < 1.5 || Math.abs(y1 - y2) < 1.5, `slanted run, ${where}`);
      assert.ok(Math.min(x1, x2, y1, y2) >= 0 && Math.max(x1, x2) <= width && Math.max(y1, y2) <= height, `off the picture, ${where}`);
      for (const n of nodes) {
        const b = inner(n);
        assert.ok(!(Math.max(x1, x2) > b.x1 && Math.min(x1, x2) < b.x2 && Math.max(y1, y2) > b.y1 && Math.min(y1, y2) < b.y2), `through ${n.label}, ${where}`);
      }
    }
    // The wire starts on its source and ends on its target.
    for (const [[x, y], id] of [[e.points[0], e.from], [e.points.at(-1), e.to]]) {
      const n = byId.get(id);
      assert.ok(x >= n.x - 1.5 && x <= n.x + n.w + 1.5 && y >= n.y - 1.5 && y <= n.y + n.h + 1.5, `loose end, ${where}`);
    }
  }
}

const CASES = {
  branch: 'Start -> Valid?\nValid? -> Save: yes\nValid? -> Reject: no\nSave -> End\nReject -> End',
  loop: 'shape io: Read order\nshape store: Orders\nStart -> Read order\nRead order -> Valid?\nValid? -> Orders: yes\nValid? -> Read order: no\nOrders -> End',
  skip: 'A -> B -> C -> D\nA -> D: skip\nA -> C\nD -> A: back\nB -> B: retry',
  grouped: 'group Shop: Start, Cart, Paid?\ngroup Back office: Pack, Ship\nStart -> Cart -> Paid?\nPaid? -> Pack: yes\nPaid? -> Cart: no\nPack -> Ship -> End\nStart -> End'
};

const NOTATIONS = ['flowchart', 'activity', 'dfd'];

test('right-angle wires never cross a box, on branches, loops, skips and groups, in every notation, both ways round', () => {
  for (const [name, spec] of Object.entries(CASES)) for (const style of NOTATIONS) for (const direction of ['lr', 'td']) {
    const res = draw(spec, { style, direction });
    assert.equal(res.ok, true);
    checkWires(res, `${name} ${style} ${direction}`);
  }
});

test('UML activity: initial and final nodes, rounded actions, guards and bars', () => {
  const spec = 'Start -> Ok?\nOk? -> Split: yes\nOk? -> End: no\nshape fork: Split\nshape join: Sync\nSplit -> Pack -> Sync\nSplit -> Bill -> Sync\nSync -> End';
  for (const direction of ['lr', 'td']) {
    const res = draw(spec, { style: 'uml', direction });
    assert.equal(res.view.style, 'activity');
    assert.deepEqual(['Start', 'Ok?', 'Split', 'Sync', 'End'].map(l => shapeOf(res, l)), ['initial', 'decision', 'bar', 'bar', 'final']);
    assert.deepEqual(res.view.edges.slice(1, 3).map(e => e.label), ['[yes]', '[no]']);
    assert.deepEqual(res.notes, []);
    checkWires(res, `activity ${direction}`);
    // Each wire has its own place on a bar, so a fork is not drawn as one wire that splits.
    const across = direction === 'lr' ? 1 : 0;
    const [split, sync] = ['Split', 'Sync'].map(l => res.view.nodes.find(n => n.label === l));
    for (const [bar, end, at] of [[split, 'from', 0], [sync, 'to', -1]]) {
      const places = res.view.edges.filter(e => e[end] === bar.id).map(e => e.points.at(at)[across]);
      assert.equal(new Set(places).size, 2, `${bar.label} ${direction}`);
    }
    const svg = drawMore(res.view);
    assert.doesNotMatch(svg, /NaN|undefined/);
    assert.equal(svg.match(/class="dg-node dg-solid"/g).length, 3); // the initial node and two bars
    assert.equal(svg.match(/<circle [^>]*class="dg-solid"/g).length, 1); // the middle of the final node
    assert.doesNotMatch(svg, />Start<\/text>|>Split<\/text>/);
  }
  assert.match(draw('shape start: Order in\nOrder in -> End', { style: 'activity' }).notes.join(' '), /shows no name/);
});

test('data flow diagram: entities, processes and open data stores, with the rules checked', () => {
  const res = draw('shape entity: Customer\nshape store: Orders\nCustomer -> Take order: order\nTake order -> Orders: new order', { style: 'dfd' });
  assert.deepEqual(res.notes, []);
  assert.deepEqual(res.view.nodes.map(n => n.shape), ['entity', undefined, 'store']);
  const svg = drawMore(res.view);
  assert.match(svg, /rx="0" class="dg-node"/); // the entity
  assert.match(svg, /rx="16" class="dg-node"/); // the process
  assert.match(svg, /<path d="M[\d.]+ [\d.]+ H[\d.]+ V[\d.]+ H[\d.]+" class="dg-node"/); // open on one side
  const bad = draw('shape entity: A\nshape store: B\nA -> B', { style: 'dfd' }).notes.join(' ');
  assert.match(bad, /only through a process.*"A" and "B"/);
  assert.match(bad, /Name the data on each flow/);
  // Names say nothing here: a data flow diagram has no decisions or terminals.
  assert.deepEqual(draw('Start -> Ok?', { style: 'data-flow' }).view.nodes.map(n => n.shape), [undefined, undefined]);
});

test('the sample for each notation opens with no notes and no wire through a box', () => {
  const { samples } = JSON.parse(readFileSync(new URL('../static/tools/diagram/data.json', import.meta.url), 'utf8'));
  const inputs = samples.map(s => Object.fromEntries(new URLSearchParams(s.link))).filter(i => NOTATIONS.includes(i.style));
  assert.deepEqual(inputs.map(i => i.style).sort(), [...NOTATIONS].sort());
  for (const input of inputs) {
    const res = run({}, input);
    assert.deepEqual(res.notes, [], input.style);
    checkWires(res, input.style);
  }
});

test('the Excalidraw file has the UML marks without text', () => {
  const { view } = draw('Start -> Split -> End\nshape fork: Split', { style: 'activity' });
  const { elements } = toExcalidraw(view);
  assert.equal(elements.filter(e => e.type === 'text').length, 0);
  assert.equal(elements.filter(e => e.type === 'ellipse').length, 3); // the start, and the end with its middle
});

test('right-angle wires never cross a box in many made-up diagrams', () => {
  let seed = 7;
  const next = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const names = ['A', 'Read order', 'Valid?', 'Start', 'End', 'Orders', 'A rather long step name here', 'G', 'H', 'I', 'J', 'K'];
  for (let round = 0; round < 300; round++) {
    const some = names.slice(0, 3 + next(10));
    const pick = () => some[next(some.length)];
    const lines = Array.from({ length: 2 + next(16) }, () => `${pick()} -> ${pick()}${next(3) ? '' : ': maybe later'}`);
    if (next(2)) lines.push(`group One: ${pick()}, ${pick()}`, `group Two: ${pick()}, ${pick()}`);
    lines.push(`shape io: ${pick()}`, `shape store: ${pick()}`);
    if (next(2)) lines.push(`shape fork: ${pick()}, ${pick()}`);
    const style = NOTATIONS[round % NOTATIONS.length];
    for (const direction of ['lr', 'td']) checkWires(draw(lines.join('\n'), { style, direction }), `round ${round} ${style} ${direction}: ${lines.join(' / ')}`);
  }
});

test('boxes never overlap and stay on the picture, in every style, and odd names are safe', () => {
  let seed = 1;
  const next = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const names = ['Start', 'End', 'A', 'B', 'C', 'Valid?', 'Read order', 'Pay?', 'A very long name of a step that goes on and on', 'constructor', '__proto__', 'toString'];
  const shapes = ['start', 'end', 'decision', 'io', 'store', 'entity', 'fork', 'constructor'];
  const broken = new Map();
  for (let round = 0; round < 1500; round++) {
    const pool = names.slice(0, 2 + next(names.length - 1));
    const pick = () => pool[next(pool.length)];
    const lines = Array.from({ length: 1 + next(10) }, () => `${pick()} -> ${pick()}${next(3) ? '' : ': lbl' + 'x'.repeat(next(30))}`);
    for (let i = next(3); i > 0; i--) lines.push(`shape ${shapes[next(shapes.length)]}: ${pick()}`);
    if (!next(3)) for (let i = next(3); i >= 0; i--) lines.push(`group G${i}: ${pick()}, ${pick()}`);
    const spec = lines.join('\n');
    for (const style of [...NOTATIONS, 'sketch', 'constructor']) for (const direction of ['lr', 'td']) {
      const res = run({}, { spec, style, direction });
      assert.equal(res.ok, true, spec);
      const { nodes, width, height } = res.view;
      const say = what => { const k = `${what} ${style} ${direction}`; if (!broken.has(k) || broken.get(k).length > spec.length) broken.set(k, spec); };
      nodes.forEach((a, i) => {
        if (!(a.x >= 0 && a.y >= 0 && a.x + a.w <= width && a.y + a.h <= height)) say('outside');
        if (nodes.slice(i + 1).some(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)) say('overlap');
      });
    }
  }
  assert.deepEqual(Object.fromEntries(broken), {});
});

test('a dot marks where one box’s wire splits, and nowhere else', () => {
  assert.deepEqual(draw('A -> B -> C').view.junctions, []);
  const res = draw('A -> B\nA -> C');
  assert.equal(res.view.junctions.length, 1);
  const [x, y] = res.view.junctions[0], a = res.view.nodes[0];
  assert.ok(x > a.x + a.w && Math.abs(y - (a.y + a.h / 2)) < 1.5);
  // Two different boxes into one does not make a dot.
  assert.deepEqual(draw('A -> C\nB -> C').view.junctions, []);
  assert.equal(run({}, { spec: 'A -> B\nA -> C' }).view.junctions, undefined);
  assert.equal(run({}, { spec: 'A -> B' }).view.edges[0].points, undefined);
});
