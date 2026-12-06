// Contract test for every tool in static/tools: the data has the required shape, and every example in data.json
// produces exactly the expected matches (and the expected ok flag), in this order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const base = path.join(path.dirname(fileURLToPath(import.meta.url)), '../static/tools');
const names = (await readdir(base, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);
test('there is at least one tool', () => assert.ok(names.length > 0));
for (const name of names) {
  const data = JSON.parse(await readFile(path.join(base, name, 'data.json'), 'utf8'));
  const { run } = await import(pathToFileURL(path.join(base, name, 'logic.mjs')));
  test(`${name}: data has a tool id, a title, inputs and examples`, () => {
    assert.equal(data.tool, name);
    assert.ok(data.title && Array.isArray(data.inputs) && data.inputs.length && Array.isArray(data.examples) && data.examples.length);
  });
  for (const [i, ex] of data.examples.entries()) {
    test(`${name}: example ${i + 1} ${JSON.stringify(ex.input)}`, () => {
      const r = run(data, ex.input);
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
