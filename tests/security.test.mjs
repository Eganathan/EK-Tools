// The security tools' logic: the hash identifier, the password generator and the JWT tool (Browser Tool Spec B-21, B-22).
// JWT signatures are made by Node's OpenSSL-based crypto and by Python's hmac, which are different implementations from the browser's Web Crypto.
import test from 'node:test';
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { identify } from '../static/browser/hash-identifier/logic.mjs';
import { generate, pool, secureInt, entropyBits, strength, SETS, AMBIGUOUS } from '../static/browser/password-generator/logic.mjs';
import { decodeJwt, verifyJwt, signJwt, b64urlEncode, b64urlDecode } from '../static/browser/jwt-tool/logic.mjs';

test('hash identifier: names the likely types from length and shape, and says they are guesses', () => {
  const md5 = identify('900150983cd24fb0d6963f7d28e17f72'); assert.equal(md5.kind, 'hash'); assert.equal(md5.candidates[0].name, 'MD5'); assert.ok(md5.candidates.some(c => c.name === 'NTLM')); assert.match(md5.note, /guesses/);
  assert.equal(identify('a9993e364706816aba3e25717850c26c9cd0d89d').candidates[0].name, 'SHA-1');
  assert.equal(identify('BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD').candidates[0].name, 'SHA-256', 'capital letters are fine');
  assert.ok(identify('a'.repeat(128)).candidates.some(c => c.name === 'SHA-512')); assert.ok(identify('a'.repeat(56)).candidates.some(c => c.name === 'SHA-224'));
  assert.equal(identify('$2b$12$' + 'a'.repeat(53)).candidates[0].name, 'bcrypt'); assert.equal(identify('$2b$12$' + 'a'.repeat(53)).kind, 'password hash');
  assert.equal(identify('$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$abc').candidates[0].name, 'Argon2'); assert.equal(identify('$6$salt$' + 'x'.repeat(86)).candidates[0].name, 'SHA-512-crypt');
  assert.equal(identify('*' + 'A'.repeat(40)).candidates[0].name, 'MySQL 4.1 and later');
  assert.equal(identify('ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=').candidates[0].name, 'SHA-256, written in base64');
  assert.equal(identify('eyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.abcdef').candidates[0].name, 'JWT');
  assert.equal(identify('hello world').kind, 'unknown'); assert.equal(identify('abcdef12').candidates[0].name, 'CRC-32'); assert.equal(identify('abc123').kind, 'unknown'); assert.equal(identify('   '), null); assert.equal(identify(undefined), null);
});

test('password generator: the length, the kinds of character, exclusions, and at least one of each kind', () => {
  for (let i = 0; i < 200; i++) {
    const p = generate({ length: 12, lower: true, upper: true, digits: true, symbols: true });
    assert.equal(p.length, 12); assert.ok(/[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p) && [...p].some(c => SETS.symbols.includes(c)), `every kind should appear: ${p}`);
    assert.ok(![...p].some(c => AMBIGUOUS.includes(c)), 'ambiguous characters are left out by default');
  }
  assert.match(generate({ length: 40, lower: true, upper: false, digits: false, symbols: false }), /^[a-z]{40}$/);
  assert.match(generate({ length: 30, lower: false, upper: false, digits: true, symbols: false }), /^[2-9]{30}$/, 'digits without the ambiguous 0 and 1');
  assert.match(generate({ length: 30, digits: true, lower: false, upper: false, ambiguous: true }), /^[0-9]{30}$/);
  assert.ok(![...generate({ length: 300, exclude: 'abcXYZ' })].some(c => 'abcXYZ'.includes(c)));
  assert.match(generate({ length: 20, custom: 'ab' }), /^[ab]{20}$/);
  assert.equal(generate({ length: 1, lower: true, upper: true, digits: true }).length, 1, 'a length smaller than the kinds still works');
  assert.throws(() => generate({ length: 0 }), /length/); assert.throws(() => generate({ length: 2000 }), /length/); assert.throws(() => generate({ length: 8, lower: false, upper: false, digits: false, symbols: false }), /at least one/);
  assert.equal(generate({ length: 5, custom: 'x' }, () => 0), 'xxxxx', 'a replaced random source is used');
});
test('password generator: every character is equally likely (no bias), and the random source is the secure one', () => {
  for (const max of [3, 10, 62, 1000]) {
    const counts = new Array(max).fill(0), draws = max * 3000; for (let i = 0; i < draws; i++) { const v = secureInt(max); assert.ok(v >= 0 && v < max && Number.isInteger(v)); counts[v]++; }
    const expected = draws / max, chi = counts.reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
    assert.ok(chi < max - 1 + 6 * Math.sqrt(2 * (max - 1)), `max ${max}: chi-square ${chi.toFixed(1)} is too far from ${max - 1}`);   // within about six standard deviations
  }
  assert.throws(() => secureInt(0), RangeError); assert.equal(secureInt(1), 0);
  assert.equal(pool({ lower: true, upper: false, digits: false, symbols: false, ambiguous: true }), SETS.lower);
  assert.ok(Math.abs(entropyBits(16, 62) - 95.27) < 0.01); assert.equal(entropyBits(10, 1), 0);
  assert.deepEqual([39, 40, 59, 60, 79, 80, 111, 112].map(b => strength(b).level), [0, 1, 1, 2, 2, 3, 3, 4]);
});

const jwtIoToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
test('JWT: reads a token, its claims and its times, and says what is wrong when it cannot', () => {
  const t = decodeJwt(jwtIoToken, Date.UTC(2026, 11, 12));
  assert.equal(t.ok, true); assert.deepEqual(t.header, { alg: 'HS256', typ: 'JWT' }); assert.deepEqual(t.payload, { sub: '1234567890', name: 'John Doe', iat: 1516239022 });
  assert.equal(t.times[0].iso, '2018-01-18T01:30:22.000Z'); assert.match(t.times[0].relative, /ago/);
  assert.equal(decodeJwt('Bearer ' + jwtIoToken).ok, true, 'a Bearer prefix is allowed');
  assert.match(decodeJwt('').errors[0], /Paste a token/); assert.match(decodeJwt('a.b').errors[0], /three parts.*has 2/); assert.match(decodeJwt('a.b.c.d.e').errors[0], /encrypted/);
  assert.match(decodeJwt('!!!.eyJhIjoxfQ.x').errors[0], /header/); assert.match(decodeJwt('eyJhbGciOiJIUzI1NiJ9.bm90anNvbg.x').errors[0], /payload/);
  const exp = decodeJwt(`${b64urlEncode(Buffer.from('{"alg":"HS256"}'))}.${b64urlEncode(Buffer.from(JSON.stringify({ exp: 1000, nbf: 5e9 })))}.x`, 2000 * 1000);
  assert.ok(exp.warnings.some(w => /expired/.test(w)) && exp.warnings.some(w => /not valid yet/.test(w)));
  const none = decodeJwt(`${b64urlEncode(Buffer.from('{"alg":"none"}'))}.${b64urlEncode(Buffer.from('{}'))}.`); assert.ok(none.warnings[0].includes('unsigned'));
  assert.ok(decodeJwt(`${b64urlEncode(Buffer.from('{"alg":"HS256","jku":"http://x"}'))}.${b64urlEncode(Buffer.from('{}'))}.x`).warnings.some(w => /where the key can be found/.test(w)));
});
test('JWT: the jwt.io example verifies with its secret and not with another, and a changed payload fails', async () => {
  assert.equal((await verifyJwt(jwtIoToken, 'your-256-bit-secret')).valid, true);
  assert.equal((await verifyJwt(jwtIoToken, 'your-256-bit-secreT')).valid, false);
  const [h, , s] = jwtIoToken.split('.'), forged = `${h}.${b64urlEncode(Buffer.from('{"sub":"1234567890","name":"Admin","iat":1516239022}'))}.${s}`;
  assert.equal((await verifyJwt(forged, 'your-256-bit-secret')).valid, false);
  assert.equal((await verifyJwt(jwtIoToken, '')).valid, null); assert.match((await verifyJwt(jwtIoToken, '')).reason, /secret/);
  assert.equal((await verifyJwt(jwtIoToken, Buffer.from('your-256-bit-secret').toString('base64'), { secretIsBase64: true })).valid, true, 'a base64 secret');
});
test('JWT: signing gives the known jwt.io token, matches Python HMAC for HS384 and HS512, and the result verifies', async () => {
  assert.equal(await signJwt({ alg: 'HS256', typ: 'JWT' }, { sub: '1234567890', name: 'John Doe', iat: 1516239022 }, 'your-256-bit-secret'), jwtIoToken);
  for (const [alg, py] of [['HS384', 'sha384'], ['HS512', 'sha512']]) {
    const token = await signJwt({ alg }, '{"a":1}', 'k3y'), [h, p, s] = token.split('.');
    const ref = spawnSync('python3', ['-I', '-c', `import hmac,hashlib,base64,sys; print(base64.urlsafe_b64encode(hmac.new(b'k3y', sys.argv[1].encode(), hashlib.${py}).digest()).decode().rstrip('='))`, `${h}.${p}`], { encoding: 'utf8' }).stdout.trim();
    if (ref) assert.equal(s, ref, `${alg} signature differs from Python`); assert.equal((await verifyJwt(token, 'k3y')).valid, true);
  }
  await assert.rejects(signJwt({ alg: 'RS256' }, {}, 'x'), /Only HS256/); await assert.rejects(signJwt('not json', {}, 'x'), /header must be a JSON object/); await assert.rejects(signJwt({}, '[1]', 'x'), /payload must be a JSON object/); await assert.rejects(signJwt({}, {}, ''), /secret/);
  assert.equal(decodeJwt(await signJwt({}, { a: 1 }, 's')).header.alg, 'HS256', 'HS256 and JWT are the defaults');
});
test('JWT: RS256, PS256 and ES256 tokens signed by OpenSSL verify with a PEM or JWK public key, and fail with another key', async () => {
  const sign = (alg, priv, extra = {}) => { const h = b64urlEncode(Buffer.from(JSON.stringify({ alg, typ: 'JWT' }))), p = b64urlEncode(Buffer.from('{"sub":"abc"}')); const hash = 'sha' + alg.slice(2); return `${h}.${p}.${b64urlEncode(nodeCrypto.sign(hash, Buffer.from(`${h}.${p}`), { key: priv, ...extra }))}`; };
  const rsa = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), other = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = k => k.publicKey.export({ type: 'spki', format: 'pem' });
  for (const alg of ['RS256', 'RS384', 'RS512']) { const tk = sign(alg, rsa.privateKey); assert.equal((await verifyJwt(tk, pem(rsa))).valid, true, alg); assert.equal((await verifyJwt(tk, pem(other))).valid, false, alg + ' with another key'); }
  const ps = sign('PS256', rsa.privateKey, { padding: nodeCrypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 }); assert.equal((await verifyJwt(ps, pem(rsa))).valid, true);
  assert.equal((await verifyJwt(sign('RS256', rsa.privateKey), JSON.stringify(rsa.publicKey.export({ format: 'jwk' })))).valid, true, 'a JWK');
  for (const [alg, curve] of [['ES256', 'prime256v1'], ['ES384', 'secp384r1'], ['ES512', 'secp521r1']]) {
    const ec = nodeCrypto.generateKeyPairSync('ec', { namedCurve: curve }), tk = sign(alg, ec.privateKey, { dsaEncoding: 'ieee-p1363' });
    assert.equal((await verifyJwt(tk, pem(ec))).valid, true, alg); assert.equal((await verifyJwt(tk, JSON.stringify(ec.publicKey.export({ format: 'jwk' })))).valid, true, alg + ' JWK');
  }
  const tk = sign('RS256', rsa.privateKey);
  assert.match((await verifyJwt(tk, rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }))).reason, /private key/);
  assert.match((await verifyJwt(tk, 'just some words')).reason, /public key/); assert.equal((await verifyJwt(tk, 'just some words')).valid, null);
  assert.match((await verifyJwt(tk, pem(nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }))) ).reason, /does not match RS256/);
});
test('JWT: an HS token checked with text that looks like a public key is warned about, and an unsigned or unknown-algorithm token is reported as such', async () => {
  const rsa = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), pubPem = rsa.publicKey.export({ type: 'spki', format: 'pem' });
  const forged = await signJwt({ alg: 'HS256' }, { admin: true }, pubPem);   // what an attacker does: signs with the public key text as the HMAC secret
  const r = await verifyJwt(forged, pubPem); assert.equal(r.valid, true, 'it is a valid HMAC with that text as the secret'); assert.match(r.warning, /looks like a public key/);
  assert.equal((await verifyJwt(jwtIoToken, 'your-256-bit-secret')).warning, undefined, 'no warning for an ordinary secret');
  const make = header => `${b64urlEncode(Buffer.from(JSON.stringify(header)))}.${b64urlEncode(Buffer.from('{}'))}.${b64urlEncode(Buffer.from('sig'))}`;
  const none = make({ alg: 'none' }); assert.equal((await verifyJwt(none, 'x')).valid, null); assert.match((await verifyJwt(none, 'x')).reason, /unsigned/);
  const odd = await verifyJwt(make({ alg: 'XX99' }), 'x'); assert.equal(odd.valid, null); assert.match(odd.reason, /not supported/);
  assert.equal((await verifyJwt(make({}), 'x')).valid, null);
  assert.deepEqual([...b64urlDecode(b64urlEncode(Uint8Array.of(251, 255, 254)))], [251, 255, 254], 'base64url round trip with + and / characters');
  assert.throws(() => b64urlDecode('a+b'), /base64url/);
});
