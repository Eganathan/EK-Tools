import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run } from '../static/tools/diagram/logic.mjs';

// Results recorded before symbols and the circuit style were added: a link that uses neither must still give these.
test('diagram links without symbols or the circuit style give the same result as before', () => {
  const before = JSON.parse(readFileSync(new URL('./diagram-before.json', import.meta.url), 'utf8'));
  assert.ok(before.length >= 10);
  for (const { input, result } of before) {
    const now = JSON.parse(JSON.stringify(run({}, input)));
    assert.deepEqual(now, result, `changed for ${JSON.stringify(input)}`);
  }
});
