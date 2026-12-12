// bcrypt, checked against published test vectors (from the crypt_blowfish test suite) and against Apache's htpasswd, an independent implementation (Browser Tool Spec B-22, B-23).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { initialWords, bcryptHash, bcryptCheck, parseHash, b64Encode, b64Decode, BcryptError, truncates } from '../static/browser/bcrypt-tool/logic.mjs';

test('the Blowfish starting values worked out from pi are the published ones', () => {
  const w = initialWords(); assert.equal(w.length, 1042);
  assert.deepEqual([...w.slice(0, 4)].map(x => x.toString(16)), ['243f6a88', '85a308d3', '13198a2e', '3707344']);   // the first P-array words (the digits of pi)
  assert.equal(w[17].toString(16), '8979fb1b'); assert.equal(w[18].toString(16), 'd1310ba6'); assert.equal(w[1041].toString(16), '3ac372e6');   // the last P word, the first and the last S-box words
});
const vectors = [
  ['U*U', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW'],
  ['U*U*', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.VGOzA784oUp/Z0DY336zx7pLYAy0lwK'],
  ['U*U*U', '$2a$05$XXXXXXXXXXXXXXXXXXXXXOAcXxm9kjPGEMsLznoKqmqw7tc8WCx4a'],
  ['', '$2a$06$DCq7YPn5Rq63x1Lad4cll.TV4S6ytwfsfvkgY8jIucDrjc8deX1s.'],
  ['0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789chars after 72 are ignored', '$2a$05$abcdefghijklmnopqrstuu5s2v8.iXieOjg/.AySBTTZIIVFJeBui'],
];
test('published test vectors: the same hash comes out for the same password and salt, and each one checks', async () => {
  for (const [pw, hash] of vectors) {
    const p = parseHash(hash); assert.equal(await bcryptHash(pw, { cost: p.cost, salt: p.salt, version: p.version }), hash, `password "${pw.slice(0, 12)}…"`);
    assert.equal(await bcryptCheck(pw, hash), true); assert.equal(await bcryptCheck('!' + pw, hash), false);
  }
});
test('Apache htpasswd (an independent bcrypt) accepts our hashes and we accept its hashes', { skip: spawnSync('htpasswd', ['-h']).error && 'htpasswd is not installed' }, async () => {
  for (const [pw, cost] of [['correct horse', 5], ['pässwörd ✓', 6], ['x'.repeat(100), 5]]) {
    const theirs = spawnSync('htpasswd', ['-nbB', '-C', String(cost), 'u', pw], { encoding: 'utf8' }).stdout.trim().split(':').slice(1).join(':');
    assert.match(theirs, /^\$2y\$/); assert.equal(await bcryptCheck(pw, theirs), true, `we accept htpasswd's hash of "${pw.slice(0, 12)}"`); assert.equal(await bcryptCheck(pw + '!', theirs), pw.length > 72 ? true : false);
    const ours = await bcryptHash(pw, { cost, version: '2y' }); assert.equal(ours.length, 60);
    const ok = spawnSync('sh', ['-c', 'f=$(mktemp); printf "%s\\n" "$1" > "$f"; htpasswd -vb "$f" u "$2"; r=$?; rm -f "$f"; exit $r', 'sh', `u:${ours}`, pw], { encoding: 'utf8' });
    assert.equal(ok.status, 0, `htpasswd accepts our hash: ${ok.stderr}`);
  }
});
test('hashes made here have the right shape, a fresh salt each time, and the cost asked for', async () => {
  const a = await bcryptHash('same', { cost: 4 }), b = await bcryptHash('same', { cost: 4 });
  assert.match(a, /^\$2b\$04\$[./A-Za-z0-9]{53}$/); assert.notEqual(a, b, 'the salt differs every time'); assert.equal(await bcryptCheck('same', a), true); assert.equal(await bcryptCheck('Same', a), false);
  assert.match(await bcryptHash('x', { cost: 4, version: '2y' }), /^\$2y\$04\$/);
});
test('only the first 72 bytes count, and the tool can say so', async () => {
  assert.equal(truncates('a'.repeat(72)), false); assert.equal(truncates('a'.repeat(73)), true); assert.equal(truncates('é'.repeat(37)), true, 'bytes, not letters');
  const h = await bcryptHash('a'.repeat(80), { cost: 4 }); assert.equal(await bcryptCheck('a'.repeat(72) + 'zzz', h), true);
});
test('progress is reported while it works, and bad input gets a message that says what to do', async () => {
  const seen = []; await bcryptHash('x', { cost: 6 }, f => seen.push(f)); assert.ok(seen.length > 10 && seen.at(-1) === 1 && seen.every((v, i) => i === 0 || v >= seen[i - 1]));
  await assert.rejects(bcryptHash('x', { cost: 3 }), /cost must be a whole number from 4 to 15/); await assert.rejects(bcryptHash('x', { cost: 16 }), BcryptError); await assert.rejects(bcryptHash('x', { cost: 4.5 }), BcryptError); await assert.rejects(bcryptHash('x', { cost: 4, salt: new Uint8Array(3) }), /16 bytes/);
  assert.throws(() => parseHash('hello'), /not a bcrypt hash/); assert.throws(() => parseHash('$2x$05$' + 'a'.repeat(53)), /\$2x\$/); assert.throws(() => parseHash(undefined), /not a bcrypt hash/);
  await assert.rejects(bcryptCheck('x', '$2b$31$' + 'a'.repeat(53)), /cost of 31/);
  assert.deepEqual([...b64Decode(b64Encode(Uint8Array.from({ length: 16 }, (_, i) => i * 17)), 16)], Array.from({ length: 16 }, (_, i) => i * 17)); assert.throws(() => b64Decode('!!', 1), /not a bcrypt hash/);
});
