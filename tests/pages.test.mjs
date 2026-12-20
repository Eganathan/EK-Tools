// Every link tool has two pages: its own page (information and a sample) and a playground. This keeps the pair in step:
// a tool without a playground stub, or a stub pointing at the wrong address, fails here instead of becoming a dead link.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const front = text => text.match(/^---\n([\s\S]*?)\n---/)[1];
const field = (fm, key) => (fm.match(new RegExp(`^${key}: "?(.*?)"?$`, 'm')) ?? [])[1];
const articles = readdirSync(path.join(root, 'content/tools')).filter(f => f.endsWith('.md') && f !== '_index.md')
  .map(f => ({ file: f, fm: front(readFileSync(path.join(root, 'content/tools', f), 'utf8')) })).filter(a => field(a.fm, 'tool'));
const toolIds = readdirSync(path.join(root, 'static/tools'), { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);

test('every tool in static/tools has an article and every article names a tool that exists', () => {
  assert.deepEqual(articles.map(a => field(a.fm, 'tool')).sort(), toolIds.sort());
});
for (const a of articles) {
  const id = field(a.fm, 'tool');
  test(`${id}: its own page turns on the two-page layout`, () => {
    assert.equal(field(a.fm, 'page_style'), 'playground', `${a.file} lacks page_style: playground`);
    assert.ok(!/^## Try it/m.test(readFileSync(path.join(root, 'content/tools', a.file), 'utf8')), 'the sample card replaces the "Try it" list');
  });
  const page = field(a.fm, 'url') || `/${id}/`; // a tool may have a page address of its own, such as /qr/
  test(`${id}: has a playground stub at ${page}play/`, () => {
    const stub = path.join(root, 'content/play', `${id}.md`);
    assert.ok(existsSync(stub), `content/play/${id}.md is missing`);
    const fm = front(readFileSync(stub, 'utf8'));
    assert.equal(field(fm, 'tool'), id);
    assert.equal(field(fm, 'url'), `${page}play/`);
  });
}
test('every tool redirects its old /tools/<id>/ address to the root page, keeping the data after #', () => {
  for (const id of toolIds) {
    const page = id === 'barcode' ? '/qr/' : `/${id}/`;
    for (const [file, target] of [[`static/tools/${id}/index.html`, page], [`static/tools/${id}/play/index.html`, `${page}play/`]]) {
      const html = readFileSync(path.join(root, file), 'utf8');
      assert.ok(html.includes(`location.replace("${target}" + location.search + location.hash)`), `${file} must send old links to ${target} with their data`);
    }
  }
});
test('no playground stub is left without a tool', () => {
  const stubs = readdirSync(path.join(root, 'content/play')).filter(f => f.endsWith('.md') && f !== '_index.md').map(f => f.replace(/\.md$/, ''));
  for (const s of stubs) assert.ok(toolIds.includes(s), `content/play/${s}.md has no tool`);
});

test('the /browser/ index lists exactly the browser tools that exist, and is reached by address only', () => {
  const index = readFileSync(path.join(root, 'content/browser.md'), 'utf8'), fm = front(index);
  assert.equal(field(fm, 'url'), '/browser/');
  assert.match(fm, /^\s+list: never/m, 'it must stay out of the lists while the area is hidden');
  const listed = (fm.match(/^tools: \[(.*)\]/m) ?? [])[1].split(',').map(s => s.trim()).filter(Boolean).sort();
  const browserPages = readdirSync(path.join(root, 'content/tools')).filter(f => f.endsWith('.md'))
    .map(f => front(readFileSync(path.join(root, 'content/tools', f), 'utf8'))).map(fm => field(fm, 'browser_tool')).filter(Boolean).sort();
  assert.deepEqual(listed, browserPages, 'the index and the browser tool pages differ');
  for (const id of listed) assert.ok(existsSync(path.join(root, 'static/browser', id, 'page.mjs')), `${id} has no page script`);
});

test('every browser tool belongs to one group that exists, and every group has a title, an icon and a line about it', () => {
  const data = readFileSync(path.join(root, 'data/browser_groups.yaml'), 'utf8');
  const groups = [...data.matchAll(/^- id: (\S+)\n  title: (.+)\n  symbol: (.+)\n  blurb: (.+)$/gm)].map(m => m[1]);
  assert.ok(groups.length >= 4 && new Set(groups).size === groups.length, 'the groups are listed once each');
  const files = readdirSync(path.join(root, 'content/tools')).filter(f => f.endsWith('.md'));
  const used = new Set();
  for (const f of files) {
    const fm = front(readFileSync(path.join(root, 'content/tools', f), 'utf8'));
    if (!field(fm, 'browser_tool')) continue;
    const g = field(fm, 'group'); assert.ok(groups.includes(g), `${f}: group "${g}" is not one of ${groups.join(', ')}`); used.add(g);
  }
  assert.deepEqual([...used].sort(), [...groups].sort().filter(g => used.has(g)));
});
