import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderMarkdown, safeUrl, toExcalidraw, toMarkdown } from '../themes/tools/static/js/format.mjs';
import { run as runDiagram } from '../static/tools/diagram/logic.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('safeUrl only allows http(s) and mailto URLs', () => {
  assert.equal(safeUrl('https://tools.eknath.dev/a'), 'https://tools.eknath.dev/a');
  assert.equal(safeUrl('mailto:hi@eknath.dev'), 'mailto:hi@eknath.dev');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,<script>'), '');
});

test('renderMarkdown protects inline code spans from emphasis pairing', () => {
  const html = renderMarkdown('Use `a * b` and `c * d` safely.');
  assert.equal(html, '<p>Use <code>a * b</code> and <code>c * d</code> safely.</p>');
});

test('renderMarkdown stops paragraphs before horizontal rules, tables, and deep headings', () => {
  const md = 'Intro line\n---\n##### Subhead\nParagraph\n| A | B |\n|---|---|\n| 1 | 2 |';
  const html = renderMarkdown(md);
  assert.match(html, /<p>Intro line<\/p><hr><h6>Subhead<\/h6><p>Paragraph<\/p><div class="tb-wrap"><table class="tb">/);
});

test('renderMarkdown escapes HTML and blocks unsafe links', () => {
  const html = renderMarkdown('<script>x</script> [bad](javascript:alert(1)) [ok](https://eknath.dev)');
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('href="javascript:'));
  assert.equal(html.match(/<a /g)?.length, 1);
  assert.match(html, /<a href="https:\/\/eknath\.dev"/);
});

test('toMarkdown formats tables, bars, timelines, and reports cleanly', () => {
  const barsMd = toMarkdown({
    summary: '2 bars',
    slots: { title: 'Load' },
    matches: [],
    view: { type: 'bars', unit: 'todos', bars: [{ label: 'Core', value: 12, percent: 100 }] }
  });
  assert.match(barsMd, /\| Item \| Value \(todos\) \| Share \|/);
  assert.match(barsMd, /\| Core \| 12 \| 100% \|/);

  const tableMd = toMarkdown({
    summary: '1 row',
    slots: {},
    matches: [],
    view: { type: 'table', columns: [{ name: 'A|B' }, { name: 'N' }], rows: [['x', '1']] }
  });
  assert.match(tableMd, /\| A\\\|B \| N \|/);

  const reportMd = toMarkdown({
    summary: '1 section',
    input: { report: '## Hello\n\nBody' },
    slots: { title: 'Report' },
    matches: [],
    view: { type: 'report', blocks: [] }
  });
  assert.match(reportMd, /^# Report\n\n## Hello\n\nBody/);

  const statsMd = toMarkdown({
    summary: '1 metric',
    slots: {},
    matches: [],
    view: { type: 'stats', items: [{ label: 'Tests', value: '178', status: 'ok', note: 'pass' }] }
  });
  assert.match(statsMd, /\| Tests \| 178 \| ok \| pass \|/);

  const compareMd = toMarkdown({
    summary: 'compare',
    slots: {},
    matches: [],
    view: { type: 'compare', aspectLabel: 'Aspect', options: ['Before', 'After'], rows: [{ label: 'Setup', cells: ['Hard', 'Easy'] }], highlight: 1 }
  });
  assert.match(compareMd, /\| Aspect \| Before \| After \(preferred\) \|/);

  const lookupMd = toMarkdown({
    summary: 'For 50k: O(n log n)',
    slots: {},
    matches: [],
    view: { type: 'lookup', rows: [{ maxLabel: '10^5', answer: 'O(n log n)', note: 'sort', hit: true }] }
  });
  assert.match(lookupMd, /\| 10\^5 \(match\) \| O\(n log n\) \| sort \|/);

  const seqMd = toMarkdown({
    summary: '2 messages',
    slots: {},
    matches: [],
    view: { type: 'sequence', actors: ['A', 'B'], steps: [{ n: 1, from: 'A', to: 'B', label: 'call', dashed: false }, { n: 2, from: 'B', to: 'A', label: 'ok', dashed: true }] }
  });
  assert.match(seqMd, /1\. \*\*A -> B\*\*: call\n2\. \*\*B --> A\*\*: ok/);

  const dgView = {
    type: 'diagram',
    style: 'sketch',
    direction: 'lr',
    groups: [{ name: 'Core', x: 10, y: 10, w: 200, h: 120 }],
    nodes: [{ id: 'n1', label: 'API', group: 'Core', x: 20, y: 40, w: 120, h: 46 }, { id: 'n2', label: 'DB', group: 'Core', x: 220, y: 40, w: 120, h: 46 }],
    edges: [{ from: 'n1', to: 'n2', fromLabel: 'API', toLabel: 'DB', label: 'SQL', dashed: false, bidir: false }]
  };
  const dgMd = toMarkdown({ summary: '2 nodes', slots: {}, matches: [], view: dgView });
  assert.match(dgMd, /\*\*Core\*\*: API, DB/);
  assert.match(dgMd, /1\. \*\*API -> DB\*\*: SQL/);

  const ex = toExcalidraw(dgView);
  assert.equal(ex.type, 'excalidraw');
  assert.equal(ex.version, 2);
  assert.ok(ex.elements.some(e => e.type === 'rectangle' && e.roughness === 1));
  assert.ok(ex.elements.some(e => e.type === 'arrow' && e.endBinding?.elementId));
  assert.equal(toExcalidraw({ type: 'pie' }), null);
});

test('cli.mjs exits cleanly with code 2 on missing args or bad JSON', () => {
  for (const args of [['link'], ['report'], ['link', 'unknown-tool'], ['pie-chart', '{bad']]) {
    assert.throws(
      () => execFileSync('node', [path.join(root, 'cli.mjs'), ...args], { stdio: 'pipe' }),
      err => err.status === 2
    );
  }
  const out = execFileSync('node', [path.join(root, 'cli.mjs'), 'report', '{"report":"```stats\\nTests | 10 | ok\\n```"}'], { encoding: 'utf8' });
  assert.equal(JSON.parse(out).ok, true);
});

test('diagram layout keeps groups and nodes disjoint even across shared ranks', () => {
  const res = runDiagram({}, {
    spec: [
      'group Agents: Web Chat, Antigravity, Claude Code',
      'group Local: Keel, Tools CLI',
      'group Static Site: llms.txt, tools.eknath.dev',
      'Web Chat -> llms.txt: read guide',
      'Web Chat -> tools.eknath.dev: build #z= link',
      'Antigravity -> Keel: .agents/ + MCP',
      'Antigravity -> Tools CLI: run & verify',
      'Tools CLI -> tools.eknath.dev: compressed link'
    ].join('\n')
  });
  assert.equal(res.ok, true);
  const overlaps = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  const { groups, nodes } = res.view;
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      assert.equal(overlaps(groups[i], groups[j]), false, `groups ${groups[i].name} and ${groups[j].name} overlap`);
    }
  }
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      assert.equal(overlaps(nodes[i], nodes[j]), false, `nodes ${nodes[i].label} and ${nodes[j].label} overlap`);
    }
  }
});
