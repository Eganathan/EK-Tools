// The compact link (#z=) must round-trip, and reading it must be bounded: a tiny link that expands to a huge text is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { b64url, deflateText, inflateText, limitParams, MAX_COMPACT_CHARS, MAX_INFLATED_BYTES, MAX_VALUE_CHARS } from '../themes/tools/static/js/compact.mjs';

test('a text survives deflate and inflate, including non-Latin characters', async () => {
  const text = 'title=Résumé 日本語&data=' + 'Done=5\nOpen=3\n'.repeat(200);
  assert.equal(await inflateText(await deflateText(text)), text);
});
test('a big byte array is encoded without a stack overflow', () => {
  assert.ok(b64url(new Uint8Array(500_000).fill(65)).length > 600_000);
});
test('a link that expands past the limit is refused, and quickly', async () => {
  const bomb = b64url(deflateRawSync(Buffer.alloc(50_000_000, 'a')));
  assert.ok(bomb.length < 100_000, 'the bomb is small on the wire');
  const t0 = Date.now();
  await assert.rejects(() => inflateText(bomb), /expands to more than/);
  assert.ok(Date.now() - t0 < 2000, 'refused without expanding it all');
});
test('a text just under the limit is accepted', async () => {
  const text = 'x'.repeat(MAX_INFLATED_BYTES - 10);
  assert.equal((await inflateText(b64url(deflateRawSync(Buffer.from(text))))).length, text.length);
});
test('a link that is itself too long is refused before it is decoded', async () => {
  await assert.rejects(() => inflateText('A'.repeat(MAX_COMPACT_CHARS + 1)), /too long/);
});
test('garbage is an error, not a hang', async () => {
  await assert.rejects(() => inflateText('!!!not base64!!!'));
  await assert.rejects(() => inflateText('AAAA'));
});
test('one huge value in the address is cut and reported', () => {
  const p = new URLSearchParams({ data: 'y'.repeat(MAX_VALUE_CHARS + 5), title: 'ok' });
  const note = limitParams(p);
  assert.equal(p.get('data').length, MAX_VALUE_CHARS); assert.equal(p.get('title'), 'ok'); assert.match(note, /data/);
  assert.equal(limitParams(new URLSearchParams({ a: 'b' })), '');
});
