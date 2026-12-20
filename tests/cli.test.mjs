// The command-line tool must work with nothing next to it: copied alone into an empty folder, it fetches the tools from a site.
// A small local server stands in for the site (the registry at /index.json, and each tool's data.json and logic.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, readdir, mkdtemp, copyFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const run = promisify(execFile);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const toolsDir = path.join(root, 'static/tools');
const ids = (await readdir(toolsDir, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);
const registry = JSON.stringify({ tools: await Promise.all(ids.map(async id => ({ id, title: JSON.parse(await readFile(path.join(toolsDir, id, 'data.json'), 'utf8')).title }))) });
const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/index.json') { res.setHeader('content-type', 'application/json'); return res.end(registry); }
    const m = /^\/tools\/([a-z-]+)\/(data\.json|logic\.mjs)$/.exec(req.url);
    if (!m || !ids.includes(m[1])) { res.statusCode = 404; return res.end('not found'); }
    res.end(await readFile(path.join(toolsDir, m[1], m[2])));
  } catch { res.statusCode = 500; res.end('error'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const dir = await mkdtemp(path.join(tmpdir(), 'ek-cli-'));
await copyFile(path.join(root, 'cli.mjs'), path.join(dir, 'cli.mjs'));
const cli = (...args) => run('node', [path.join(dir, 'cli.mjs'), ...args, '--base', base], { cwd: dir });
const exitCode = async (...args) => { try { await cli(...args); return 0; } catch (e) { return e.code; } };
test.after(() => server.close());

test('a tool runs from an empty folder, using the tools it fetched', async () => {
  const { stdout } = await cli('pie-chart', '{"data":"Done=5\\nPending=3"}');
  const r = JSON.parse(stdout);
  assert.equal(r.ok, true); assert.equal(r.matches.length, 2);
});
test('list shows every tool', async () => {
  const { stdout } = await cli('list');
  for (const id of ['pie-chart', 'report', 'percentage']) assert.ok(stdout.includes(id), `${id} is listed`);
});
test('link builds a link on the base, and the present and edit options add the mode', async () => {
  assert.equal((await cli('link', 'flow', '{"steps":"A -> B"}')).stdout.trim(), `${base}/flow/#steps=A+-%3E+B`);
  assert.ok((await cli('link', 'flow', '{"steps":"A -> B"}', '--present')).stdout.trim().endsWith('&mode=present'));
  assert.ok((await cli('link', 'flow', '{"steps":"A -> B"}', '--edit')).stdout.trim().endsWith('&mode=edit'));
  // A long link is compressed, and still points at the root page, never /tools/<id>/.
  const long = (await cli('link', 'checklist', JSON.stringify({ items: Array.from({ length: 200 }, (_, i) => `Item number ${i} with some words`).join('\n') }))).stdout.trim();
  assert.ok(long.startsWith(`${base}/checklist/#z=`), long.slice(0, 80));
});
test('a report runs the tools inside it', async () => {
  const { stdout } = await cli('report', '{"report":"```stats\\nTests | 10 | ok\\n```\\n\\n```pie-chart\\nA=1\\nB=2\\n```"}');
  const r = JSON.parse(stdout);
  assert.equal(r.ok, true); assert.match(r.summary, /2 embedded tools/);
});
test('report --check reads a file and prints a link', async () => {
  const file = path.join(dir, 'r.md'); await writeFile(file, '# Status\n\n```checklist\n[x] Built\n[ ] Shipped\n```\n');
  const { stdout } = await cli('report', file, '--check');
  assert.ok(stdout.startsWith(`${base}/report/#report=`));
});
test('exit codes: 2 for a bad call, 1 when the tool says not ok, 0 when it is ok', async () => {
  assert.equal(await exitCode('no-such-tool', '{}'), 2);
  assert.equal(await exitCode('pie-chart', '{bad'), 2);
  assert.equal(await exitCode('pie-chart', '{}'), 1);
  assert.equal(await exitCode('pie-chart', '{"data":"A=1"}'), 0);
});
test('an unreachable site gives a message, not a crash', async () => {
  const e = await run('node', [path.join(dir, 'cli.mjs'), 'list', '--base', 'http://127.0.0.1:9'], { cwd: dir }).catch(x => x);
  assert.equal(e.code, 2); assert.match(e.stderr, /could not reach/);
});
test('the published script is the same file as the one in the repository', async () => {
  assert.equal(await readFile(path.join(root, 'static/cli.mjs'), 'utf8'), await readFile(path.join(root, 'cli.mjs'), 'utf8'));
});

test('the input can be plain name=value words, and each tool has a one-line example that works', async () => {
  const r = JSON.parse((await cli('percentage', 'a=20', 'b=150')).stdout);
  assert.equal(r.ok, true);
  assert.match(r.summary, /30/);
  const bad = await cli('percentage', 'nonsense').catch(e => e);
  assert.equal(bad.code, 2);
  for (const id of (await readdir(toolsDir, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name)) {
    const example = JSON.parse(await readFile(path.join(toolsDir, id, 'data.json'), 'utf8')).cli_example;
    if (id === 'report') continue; // a report is a Markdown file: `report <file.md>`
    assert.ok(example, `${id} needs a cli_example`);
    assert.ok(example.length < 60, `${id}'s cli_example is too long for one line`);
  }
});

// Export needs a browser, which a test machine may not have: these check everything around it.
const noBrowser = { cwd: dir, env: { ...process.env, EK_TOOLS_BROWSER: path.join(dir, 'no-such-browser') } };
const exportRun = (...args) => run('node', [path.join(dir, 'cli.mjs'), 'export', ...args, '--base', base], noBrowser);
test('export with no browser prints the link and exits with 3', async () => {
  await writeFile(path.join(dir, 'status.md'), '# Status\n\nAll good.');
  await assert.rejects(exportRun('report', 'status.md', '--pdf', 'out.pdf', '--fit'), e => e.code === 3 && /\/report\/#report=.*&mode=present&fit=page/.test(e.stdout));
});
test('export checks the input before it looks for a browser', async () => {
  await assert.rejects(exportRun('pie-chart', 'data=', '--png', 'out.png'), e => e.code === 1);
  await assert.rejects(exportRun('pie-chart', 'data=A=1'), e => e.code === 2);
});
