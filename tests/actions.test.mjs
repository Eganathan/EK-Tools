import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { linkAction } from '../themes/tools/static/js/actions.mjs';

const of = (text, options) => linkAction(new URLSearchParams(text), options);

test('download saves a PNG unless SVG is asked for', () => {
  assert.deepEqual(of('do=download'), { do: 'download', as: 'png' });
  assert.deepEqual(of('do=download&as=svg'), { do: 'download', as: 'svg' });
  assert.deepEqual(of('do=Download&as=PNG'), { do: 'download', as: 'png' });
});

test('print needs no format', () => assert.deepEqual(of('do=print'), { do: 'print' }));

test('anything else does nothing', () => {
  for (const text of ['', 'do=', 'do=copy', 'do=delete', 'as=png', 'do=download&as=html', 'do=download&as=json']) assert.equal(of(text), null, text);
});

test('never acts inside a frame', () => {
  assert.equal(of('do=download&as=png', { framed: true }), null);
  assert.equal(of('do=print', { framed: true }), null);
});

test('no tool input is called do or as', async () => {
  const base = new URL('../static/tools/', import.meta.url);
  for (const name of await readdir(base)) {
    const data = JSON.parse(await readFile(new URL(`${name}/data.json`, base), 'utf8'));
    for (const input of data.inputs) assert.ok(!['do', 'as'].includes(input.name), `${name} has an input called ${input.name}`);
  }
});
