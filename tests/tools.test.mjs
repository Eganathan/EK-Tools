// Contract test for every tool in static/tools: the data has the required shape, and every example in data.json
// produces exactly the expected matches (and the expected ok flag), in this order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const base = path.join(path.dirname(fileURLToPath(import.meta.url)), '../static/tools');
const names = (await readdir(base, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);
// The host the page and cli.mjs provide: it runs another tool by name, so a report can embed them.
const tools = {};
for (const name of names) tools[name] = { data: JSON.parse(await readFile(path.join(base, name, 'data.json'), 'utf8')), run: (await import(pathToFileURL(path.join(base, name, 'logic.mjs')))).run };
const host = { run: (id, input) => { if (!tools[id]) throw new Error(`no tool ${id}`); return tools[id].run(tools[id].data, input); } };
test('the report knows every tool it can embed, with the right main input', () => {
  const embeds = tools.report.data.embeds;
  for (const [id, primary] of Object.entries(embeds)) assert.equal(tools[id]?.data.primary, primary, `${id}: main input differs from the report's list`);
  // A tool that goes to the network is not embedded: opening a report must not send anything.
  for (const id of names) if (id !== 'report' && !tools[id].data.network) assert.ok(id in embeds, `${id} is not in the report's embeds`);
});
test('there is at least one tool', () => assert.ok(names.length > 0));
for (const name of names) {
  const data = JSON.parse(await readFile(path.join(base, name, 'data.json'), 'utf8'));
  const { run } = await import(pathToFileURL(path.join(base, name, 'logic.mjs')));
  test(`${name}: data has a tool id, a title, inputs and examples`, () => {
    assert.equal(data.tool, name);
    assert.ok(data.title && Array.isArray(data.inputs) && data.inputs.length && Array.isArray(data.examples) && data.examples.length);
  });
  // A tool with several modes lists a sample for each: every one must open a working result.
  for (const s of data.samples ?? []) test(`${name}: sample "${s.label}" works`, () => { assert.ok(s.label && s.note && s.link); assert.equal(run(data, Object.fromEntries(new URLSearchParams(s.link)), host).ok, true); });
  for (const [i, ex] of data.examples.entries()) {
    test(`${name}: example ${i + 1} ${JSON.stringify(ex.input)}`, () => {
      const r = run(data, ex.input, host);
      assert.equal(r.ok, ex.ok ?? true);
      assert.deepEqual(r.matches.map(m => m.id), ex.ids);
      assert.equal(typeof r.summary, 'string');
      if (r.ok) assert.equal(typeof r.slots, 'object', 'an ok result has a slots object');
      if (ex.details !== undefined) assert.deepEqual(r.matches.map(m => m.detail), ex.details);
      if (ex.summary !== undefined) assert.equal(r.summary, ex.summary);
      if (ex.slots !== undefined) assert.deepEqual(r.slots, ex.slots);
      if (ex.notes !== undefined) assert.ok((r.notes ?? []).length >= ex.notes, `expected at least ${ex.notes} note(s), got ${JSON.stringify(r.notes)}`);
      for (const m of r.matches) assert.ok(m.id && m.label && m.detail);
    });
  }
}
