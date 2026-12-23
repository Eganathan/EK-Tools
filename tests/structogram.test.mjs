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
  assert.match(html, /d="M0 0 L66\.7 100 L100 0"/);
  assert.match(html, /style="flex-grow:2" role="group" aria-label="Yes"/);
  assert.match(html, /&lt;three&gt;/);
  assert.match(html, /<div class="ns-body"><div class="ns-step">four<\/div><\/div><div class="ns-head">Until done<\/div>/);
  assert.equal((html.match(/<div/g) ?? []).length, (html.match(/<\/div>/g) ?? []).length);
  assert.match(drawMore(read('if a\n  b\nend').view), /ns-none/);
});

test('a report embeds it and keeps the indentation', async () => {
  const { run: report } = await import('../static/tools/report/logic.mjs');
  const data = JSON.parse(readFileSync(new URL('../static/tools/report/data.json', import.meta.url), 'utf8'));
  const md = '# Logic\n\n```nassi-shneiderman\nstart the job\nif ok\n  save\nelse\n  stop\n```\n';
  const res = report(data, { report: md }, { run: (tool, input) => { assert.equal(tool, 'nassi-shneiderman'); return run({}, input); } });
  const block = res.view.blocks.find(b => b.kind !== 'text').result;
  assert.deepEqual(block.view.blocks[1], { kind: 'if', cond: 'ok', yes: [step('save')], no: [step('stop')] });
});

test('searching for pseudocode, structogram or Nassi–Shneiderman finds it', () => {
  const page = readFileSync(new URL('../content/tools/nassi-shneiderman.md', import.meta.url), 'utf8');
  const words = ['title', 'description', 'tags'].map(key => page.match(new RegExp(`^${key}: (.*)$`, 'm'))[1]).join(' ').toLowerCase();
  for (const query of ['pseudocode', 'structogram', 'nassi–shneiderman', 'algorithm']) assert.ok(words.includes(query), query);
});
