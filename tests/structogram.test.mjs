import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run } from '../static/tools/nassi-shneiderman/logic.mjs';
import { toMarkdown } from '../themes/tools/static/js/format.mjs';

const read = code => run({}, { code });
const blocks = code => read(code).view.blocks;
const step = text => ({ kind: 'step', text });

test('the same logic written with "end", with braces and with indentation gives the same blocks', () => {
  const want = [
    { kind: 'if', cond: 'x > 0', yes: [step('keep it')], no: [{ kind: 'if', cond: 'x < 0', yes: [step('flip it')], no: [step('skip it')] }] },
    { kind: 'loop', head: 'While items left', body: [step('pack one')] },
    step('done packing')
  ];
  assert.deepEqual(blocks('if x > 0\nkeep it\nelse if x < 0\nflip it\nelse\nskip it\nend if\nwhile items left\npack one\nend while\ndone packing'), want);
  assert.deepEqual(blocks('if (x > 0) {\n keep it;\n} else if (x < 0) {\n flip it;\n} else {\n skip it;\n}\nwhile (items left) {\n pack one;\n}\ndone packing'), want);
  assert.deepEqual(blocks('if x > 0:\n    keep it\nelif x < 0:\n    flip it\nelse:\n    skip it\nwhile items left:\n    pack one\ndone packing'), want);
});

test('repeat ... until is tested at the end, also as do ... while', () => {
  assert.deepEqual(blocks('repeat\n  ask\nuntil ok\nstop'), [{ kind: 'repeat', body: [step('ask')], foot: 'Until ok' }, step('stop')]);
  assert.deepEqual(blocks('do {\n  ask;\n} while (!ok);'), [{ kind: 'repeat', body: [step('ask')], foot: 'While !ok' }]);
});

test('a closing brace on its own line still carries the "else" or "while" under it', () => {
  const same = (a, b) => { assert.deepEqual(blocks(a), blocks(b)); assert.deepEqual(read(a).notes, []); };
  same('if (a) {\n  x;\n}\nelse if (b) {\n  y;\n}\nelse {\n  z;\n}\nafter', 'if (a) {\n  x;\n} else if (b) {\n  y;\n} else {\n  z;\n}\nafter');
  same('if (a)\n{\n  if (b)\n  {\n    x;\n  }\n}\nelse\n{\n  y;\n}', 'if a\n  if b\n    x\n  end\nelse\n  y\nend');
  same('do\n{\n  ask;\n}\nwhile (!ok);\nstop', 'do {\n  ask;\n} while (!ok);\nstop');
  // A "while" under the brace of any other block is its own loop.
  same('if (a) {\n  x;\n}\nwhile (b) {\n  y;\n}', 'if a\n  x\nend\nwhile b\n  y\nend');
});

test('a block written on one line with braces ends on that line', () => {
  const same = (a, b) => { assert.deepEqual(blocks(a), blocks(b), a); assert.deepEqual(read(a).notes, [], a); };
  same('while (on) {\n  if (a) { return; }\n  work();\n}', 'while on\n  if a\n    return\n  end\n  work()\nend');
  // A function header is not a block, so its last brace is reported, and the one-line "if" still ends where it did.
  assert.deepEqual(blocks('f() {\n  if (a) { return; }\n  work();\n}'), blocks('f()\nif a\n  return\nend\nwork()'));
  same('if (a) { x(); y(); } else if (b) { z(); } else { w(); }\nafter', 'if a\n  x()\n  y()\nelse if b\n  z()\nelse\n  w()\nend\nafter');
  same('do { ask(); } while (!ok);\nstop', 'do {\n  ask();\n} while (!ok);\nstop');
  same('for (i = 0; i < n; i++) { if (i) { skip(); } }\nstop', 'for i = 0; i < n; i++\n  if i\n    skip()\n  end\nend\nstop');
  same("if (c == '}') { log(\"{;}\"); }\nstop", "if c == '}'\n  log(\"{;}\")\nend\nstop");
  // Braces that are part of a step or of a condition are not blocks.
  assert.deepEqual(blocks('send {id: 1}\nfor x in {1, 2}\n  show x'), [step('send {id: 1}'), { kind: 'loop', head: 'For x in {1, 2}', body: [step('show x')] }]);
});

test('mistakes are said in plain words and never throw', () => {
  const notes = code => read(code).notes.join(' ');
  assert.match(notes('else\nsave\nend'), /Skipped "else"/);
  assert.match(notes('if a\nsave'), /has nothing inside/);
  assert.match(notes('if a\n  save\nwhile b\n  go\nend'), /still open at the end/);
  assert.match(notes('repeat\n  ask'), /has no "until"/);
  assert.match(notes('until done\nstop'), /Skipped "until done"/);
  assert.match(notes('step\n'.repeat(130)), /first 120 lines/);
  for (const code of ['', '   ', '// only a comment', 'end', '}', '{']) assert.equal(read(code).ok, false, JSON.stringify(code));
  // Words that start like a keyword are ordinary steps.
  assert.deepEqual(blocks('format the output\niframe loads\nendorse it'), [step('format the output'), step('iframe loads'), step('endorse it')]);
});

test('the tidied pseudocode reads back to the same blocks, and is what Markdown gets', () => {
  const data = JSON.parse(readFileSync(new URL('../static/tools/nassi-shneiderman/data.json', import.meta.url), 'utf8'));
  for (const s of data.samples) {
    const res = run(data, Object.fromEntries(new URLSearchParams(s.link)));
    assert.deepEqual(res.notes, [], s.label);
    assert.deepEqual(blocks(res.view.code), res.view.blocks, s.label);
    assert.ok(toMarkdown(res).includes(res.view.code));
  }
});

// The page's own drawing code, taken from app.js.
const app = readFileSync(new URL('../themes/tools/static/js/app.js', import.meta.url), 'utf8');
const start = app.indexOf('function drawMore(');
const drawMore = new Function(`${app.match(/^const esc = .*$/m)[0]}\n${app.slice(start, app.indexOf('\n}\n', start) + 3)}\nreturn drawMore;`)();

test('the page draws nested blocks, with each side of a choice as wide as what is in it', () => {
  const res = read('if a\n  if b\n    one\n  else\n    two\n  end\nelse\n  <three>\nend\nrepeat\n  four\nuntil done');
  assert.equal(res.view.columns, 3);
  const html = drawMore(res.view);
  // A wide diagram scrolls sideways, so the keyboard has to reach it.
  assert.match(html, /^<div class="tool-view ns-wrap" tabindex="0" role="region" aria-label="[^"]+">/);
  assert.match(html, /d="M0 0 L66\.7 100 L100 0"/);
  assert.match(html, /style="flex-grow:2" role="group" aria-label="Yes"/);
  assert.match(html, /&lt;three&gt;/);
  assert.match(html, /<div class="ns-body"><div class="ns-step">four<\/div><\/div><div class="ns-head">Until done<\/div>/);
  assert.equal((html.match(/<div/g) ?? []).length, (html.match(/<\/div>/g) ?? []).length);
  assert.match(drawMore(read('if a\n  b\nend').view), /ns-none/);
});

test('a saved picture holds the whole of a wide diagram, with its padding', async () => {
  const from = app.indexOf('async function figureSvg(');
  const source = app.slice(from, app.indexOf('\n}\n', from) + 3);
  // A card 508 wide showing a diagram that needs 780.
  const probe = { style: {}, attachShadow: () => ({}), remove() {}, set shadowRoot(v) {}, get shadowRoot() { return { firstElementChild: { offsetHeight: 300 } }; } };
  const page = {
    styleSheets: [{ cssRules: [{ cssText: '.ns-step { padding:var(--ek-space-2) var(--ek-space-3); }' }, { cssText: '.other { margin:var(--ek-space-5); }' }] }],
    body: { appendChild: el => el }, createElement: () => probe
  };
  const style = () => ({ getPropertyValue: name => `<${name}>`, backgroundColor: '', color: '' });
  const figure = {
    getBoundingClientRect: () => ({ width: 508, height: 300 }),
    querySelectorAll: () => [{ scrollWidth: 780, clientWidth: 508 }],
    cloneNode: () => ({ querySelector: () => null })
  };
  const Serializer = class { serializeToString() { return '<div/>'; } };
  const figureSvg = new Function('document', 'getComputedStyle', 'XMLSerializer', `${app.match(/^const RESULT_STYLES = .*$/m)[0]}\n${source}\nreturn figureSvg;`)(page, style, Serializer);
  const { svg, width } = await figureSvg(figure);
  assert.equal(width, 780 + 48);
  assert.match(svg, /--ek-space-2:<--ek-space-2>;--ek-space-3:<--ek-space-3>/);
  assert.doesNotMatch(svg, /--ek-space-5/);
});

test('a report embeds it and keeps the indentation', async () => {
  const { run: report } = await import('../static/tools/report/logic.mjs');
  const data = JSON.parse(readFileSync(new URL('../static/tools/report/data.json', import.meta.url), 'utf8'));
  const md = '# Logic\n\n```nassi-shneiderman\nstart the job\nif ok\n  save\nelse\n  stop\n```\n';
  const res = report(data, { report: md }, { run: (tool, input) => { assert.equal(tool, 'nassi-shneiderman'); return run({}, input); } });
  const block = res.view.blocks.find(b => b.kind !== 'text').result;
  assert.deepEqual(block.view.blocks[1], { kind: 'if', cond: 'ok', yes: [step('save')], no: [step('stop')] });
});

test('a block or a comment on the "else" line is read as one, not as a step', () => {
  const same = (a, b) => assert.deepEqual(blocks(a), blocks(b), a);
  same('if a\n  x\nelse while b\n    y\nz', 'if a\n  x\nelse\n  while b\n    y\n  end\nend\nz');
  same('if a\n  x\nelse repeat\n    y\n  until c\nz', 'if a\n  x\nelse\n  repeat\n    y\n  until c\nend\nz');
  same('if a\n  x\nelse // the other way\n  y', 'if a\n  x\nelse\n  y');
  same('if a\n  x\nelse end\nz', 'if a\n  x\nend\nz');
  assert.match(read('if a\n  x\nelse if\n  y').notes.join(' '), /"else if" has no condition/);
  // The C loop with nothing between its semicolons keeps its brackets.
  assert.equal(read('for (;;) {\n  wait();\n}').view.blocks[0].head, 'For (;;)');
  same(read('for (;;) {\n  wait();\n}').view.code, 'for (;;) {\n  wait();\n}');
});

test('made-up pseudocode never throws, and its tidied text reads back to the same blocks', () => {
  const bits = ['if a', 'else', 'else if b', 'elif c', 'while d', 'for each x', 'repeat', 'do', 'until e', 'end', 'step', 'if (a) {', '}', '} else {', '} while (x);', '{', 'else save', 'if a then b', 'while', 'if', 'until', 'begin', 'endwhile', '1. read', '- write', 'if (a) { b(); }', 'else { c(); }', 'do { x(); } while (y);', 'end repeat', 'else:', 'print "}"', '# note', 'for (;;) {}', 'else if', 'else done', 'else end', 'else if x then'];
  let seed = 1;
  const next = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const broken = new Map();
  for (let round = 0; round < 40000; round++) {
    const code = Array.from({ length: 1 + next(9) }, () => '  '.repeat(next(3)) + bits[next(bits.length)]).join('\n');
    const res = read(code);
    if (!res.ok) continue;
    const again = read(res.view.code);
    if (JSON.stringify(again.view?.blocks) === JSON.stringify(res.view.blocks)) continue;
    const kind = res.notes.length ? 'with notes' : 'clean';
    if (!broken.has(kind) || broken.get(kind).length > code.length) broken.set(kind, code);
  }
  assert.deepEqual(Object.fromEntries(broken), {});
});

test('searching for pseudocode, structogram or Nassi–Shneiderman finds it', () => {
  const page = readFileSync(new URL('../content/tools/nassi-shneiderman.md', import.meta.url), 'utf8');
  const words = ['title', 'description', 'tags'].map(key => page.match(new RegExp(`^${key}: (.*)$`, 'm'))[1]).join(' ').toLowerCase();
  for (const query of ['pseudocode', 'structogram', 'nassi–shneiderman', 'algorithm']) assert.ok(words.includes(query), query);
});
