// UUIDs, ULIDs, one-time codes, Basic auth, text encryption, RSA keys and the password estimate. Cross-checked with Python (uuid, hmac, base64), the RFC 4226 and RFC 6238
// test vectors, Node's OpenSSL (AES-GCM, RSA) and the system's ssh-keygen (Browser Tool Spec B-21 to B-23).
import test from 'node:test';
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as uuid from '../static/browser/uuid-generator/logic.mjs';
import * as ulid from '../static/browser/ulid-generator/logic.mjs';
import * as otp from '../static/browser/otp-codes/logic.mjs';
import * as basic from '../static/browser/basic-auth-generator/logic.mjs';
import * as enc from '../static/browser/text-encryption/logic.mjs';
import * as rsa from '../static/browser/rsa-key-pair/logic.mjs';
import * as strength from '../static/browser/password-strength/logic.mjs';

const skip = spawnSync('python3', ['-V']).error && 'python3 is not installed';
const py = (code, input = '') => JSON.parse(spawnSync('python3', ['-I', '-c', code], { input, encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
const hex = b => Buffer.from(b).toString('hex');

test('every tool here has the shared shape, a helpful empty answer, and an honest access label', async () => {
  const sec = { uuid: 'open', ulid: 'open', otp: 'secret', basic: 'secret', enc: 'secret', rsa: 'secret', strength: 'secret' };
  for (const [name, m] of Object.entries({ uuid, ulid, otp, basic, enc, rsa, strength })) {
    assert.equal(m.meta.access, sec[name], name); assert.ok(m.meta.id && m.meta.inputs.length, name);
    for (const i of m.meta.inputs) { assert.ok(i.name && i.label && ['textarea', 'text', 'select', 'number', 'checkbox'].includes(i.type), `${name}.${i.name}`); if (/password|secret|pass$/.test(i.name)) assert.equal(i.secret, true, `${name}.${i.name} must be a hidden field`); }
    if (!m.meta.manual && name !== 'uuid' && name !== 'ulid') { const e = await m.run({}); assert.equal(e.ok, true, name); assert.deepEqual(e.outputs, [], name); }
  }
});

test('UUIDs: v4, v7 and v1 have the right version and variant bits, are all different, and v7 sorts by time', { skip }, () => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-([1-8])[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, seen = new Set();
  for (let i = 0; i < 500; i++) { const u = uuid.uuid4(); assert.match(u, re); assert.equal(u[14], '4'); seen.add(u); } assert.equal(seen.size, 500);
  const now = Date.UTC(2026, 11, 12, 10, 30, 15, 123), v7 = uuid.uuid7(now); assert.equal(v7[14], '7'); assert.equal(uuid.parseUuid(v7).time.getTime(), now);
  const stamps = [now, now + 1, now + 1000, now + 86400000].map(t => uuid.uuid7(t)); assert.deepEqual([...stamps].sort(), stamps, 'a later time sorts later');
  const v1 = uuid.uuid1(now); assert.equal(v1[14], '1'); assert.equal(uuid.parseUuid(v1).time.getTime(), now); assert.ok(parseInt(v1.slice(24, 26), 16) & 1, 'the node has the multicast bit set, so it is not a real MAC address');
  const ref = py(`import uuid,json,sys; d=json.load(sys.stdin); print(json.dumps([[str(u.version), str(u.variant), (u.time - 0x01b21dd213814000)//10000 if u.version==1 else 0] for u in (uuid.UUID(s) for s in d)]))`, JSON.stringify([v1, v7, uuid.uuid4()]));
  assert.deepEqual(ref.map(r => r[0]), ['1', '7', '4']); assert.ok(ref.every(r => r[1] === 'specified in RFC 4122')); assert.equal(ref[0][2], now, 'Python reads the same time out of our v1');
});
test('UUIDs: v3 and v5 are the same as Python for many names and namespaces, and the same name always gives the same answer', { skip }, async () => {
  const names = ['example.com', 'www.python.org', '', 'नमस्ते', 'a'.repeat(300), 'x y z', '😀', 'name with : colon'], custom = '12345678-1234-5678-1234-567812345678';
  const ref = py(`import uuid,json,sys; d=json.load(sys.stdin); ns={'dns':uuid.NAMESPACE_DNS,'url':uuid.NAMESPACE_URL,'oid':uuid.NAMESPACE_OID,'x500':uuid.NAMESPACE_X500,'custom':uuid.UUID('${custom}')}; print(json.dumps({k:[[str(uuid.uuid3(v,n)),str(uuid.uuid5(v,n))] for n in d] for k,v in ns.items()}))`, JSON.stringify(names));
  for (const k of ['dns', 'url', 'oid', 'x500', 'custom']) for (const [i, n] of names.entries()) { const nsu = k === 'custom' ? custom : uuid.NAMESPACES[k]; assert.equal(await uuid.uuidFromName(3, nsu, n), ref[k][i][0], `v3 ${k} ${n.slice(0, 8)}`); assert.equal(await uuid.uuidFromName(5, nsu, n), ref[k][i][1], `v5 ${k} ${n.slice(0, 8)}`); }
  const a = await uuid.run({ version: '5', name: 'example.com' }), b = await uuid.run({ version: '5', name: 'example.com' }); assert.equal(a.outputs[0].value, b.outputs[0].value); assert.equal(a.outputs[0].value, ref.dns[0][1]);
});
test('UUIDs: reading, the nil and max values, options, limits and clear messages', async () => {
  const p = uuid.parseUuid('{6BA7B810-9DAD-11D1-80B4-00C04FD430C8}'); assert.equal(p.version, 1); assert.equal(p.uuid, '6ba7b810-9dad-11d1-80b4-00c04fd430c8'); assert.equal(p.time.toISOString(), '1998-02-04T22:13:53.151Z');
  assert.equal(uuid.parseUuid('urn:uuid:6ba7b810-9dad-11d1-80b4-00c04fd430c8').version, 1); assert.equal(uuid.parseUuid('00000000000000000000000000000000').nil, true); assert.equal(uuid.parseUuid('ffffffff-ffff-ffff-ffff-ffffffffffff').max, true);
  for (const bad of ['', 'xyz', '6ba7b810-9dad-11d1-80b4-00c04fd430c', '6ba7b8109dad-11d1-80b4-00c04fd430c8', '6ba7b810-9dad-11d1-80b4-00c04fd430cg']) assert.equal(uuid.parseUuid(bad), null, bad);
  assert.equal((await uuid.run({ version: '4', count: 7 })).outputs.length, 7); assert.equal((await uuid.run({ version: '4', count: 1000 })).outputs.length, 100); assert.equal((await uuid.run({ version: '4', count: 0 })).outputs.length, 1);
  const o = await uuid.run({ version: '4', count: 1, upper: true, plain: true }); assert.match(o.outputs[0].value, /^[0-9A-F]{32}$/); assert.equal((await uuid.run({ version: 'nil' })).outputs[0].value, '00000000-0000-0000-0000-000000000000');
  assert.match((await uuid.run({ version: '5', name: '' })).summary, /Write the name/); assert.match((await uuid.run({ version: '3', name: 'x', namespace: 'custom', custom: 'nope' })).summary, /not a UUID/); assert.match((await uuid.run({ look: 'nope' })).summary, /not a UUID/);
  const l = await uuid.run({ version: '4', count: 1, look: '018f0000-0000-7000-8000-000000000000' }); assert.equal(l.outputs.find(x => x.label === 'Version').value, '7'); assert.ok(l.outputs.find(x => x.label === 'Made at'));
});

test('ULIDs: the time part matches the specification, both parts match an independent Crockford encoder, and they sort and overflow correctly', { skip }, () => {
  assert.equal(ulid.encodeTime(1469918176385), '01ARYZ6S41');   // the example in the ULID specification
  const times = [0, 1, 1469918176385, Date.now(), 2 ** 48 - 1], rnd = times.map((_, i) => Uint8Array.from({ length: 10 }, (_, k) => (i * 37 + k * 11) & 255));
  const ref = py(`import json,sys; d=json.load(sys.stdin); A='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
def enc(n,l):
    s=''
    for _ in range(l): s=A[n&31]+s; n>>=5
    return s
print(json.dumps([enc(t,10)+enc(int.from_bytes(bytes(r),'big'),16) for t,r in d]))`, JSON.stringify(times.map((t, i) => [t, [...rnd[i]]])));
  times.forEach((t, i) => assert.equal(ulid.ulid(t, () => rnd[i]), ref[i]));
  const same = ulid.ulids(50, 1000, n => new Uint8Array(n)); assert.deepEqual([...same].sort(), same, 'in one millisecond they still sort in order'); assert.equal(new Set(same).size, 50);
  const edge = ulid.ulids(2, 5000, n => new Uint8Array(n).fill(255)); assert.ok(edge[1] > edge[0] && edge[1].startsWith(ulid.encodeTime(5001)), 'a full random part moves on to the next millisecond');
  const p = ulid.parseUlid('01arz3ndektsv4rrffq69g5fav'); assert.equal(p.ms, 1469922850259); assert.equal(p.time.toISOString(), '2016-07-30T23:54:10.259Z'); assert.equal(ulid.parseUlid('01ARZ3NDEKTSV4RRFFQ69G5FAV').random, 'TSV4RRFFQ69G5FAV');
  assert.equal(ulid.parseUlid('OIARZ3NDEKTSV4RRFFQ69G5FAV').ulid, '01ARZ3NDEKTSV4RRFFQ69G5FAV', 'O and I are read as 0 and 1'); assert.equal(ulid.parseUlid('8ZZZZZZZZZZZZZZZZZZZZZZZZZ').overflow, true); assert.equal(ulid.parseUlid('01ARZ3NDEKTSV4RRFFQ69G5FAU'), null, 'U is not used'); assert.equal(ulid.parseUlid('short'), null);
  assert.match(ulid.run({ look: 'nope' }).summary, /not a ULID/); assert.match(ulid.run({ look: '8ZZZZZZZZZZZZZZZZZZZZZZZZZ' }).summary, /past the year/); assert.equal(ulid.run({ count: 4, lower: true }).outputs.length, 4); assert.match(ulid.run({ count: 1, lower: true }).outputs[0].value, /^[0-9a-hjkmnp-tv-z]{26}$/);
});

test('one-time codes: the RFC 4226 table, the RFC 6238 table for SHA-1, SHA-256 and SHA-512, and the same as Python on random secrets', { skip }, async () => {
  const s20 = new TextEncoder().encode('12345678901234567890'), s32 = new TextEncoder().encode('12345678901234567890123456789012'), s64 = new TextEncoder().encode('1234567890123456789012345678901234567890123456789012345678901234');
  const hotpTable = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  for (const [c, want] of hotpTable.entries()) assert.equal(await otp.hotp(s20, c), want, `HOTP counter ${c}`);
  const totpTable = [[59, '94287082', '46119246', '90693936'], [1111111109, '07081804', '68084774', '25091201'], [1111111111, '14050471', '67062674', '99943326'], [1234567890, '89005924', '91819424', '93441116'], [2000000000, '69279037', '90698825', '38618901'], [20000000000, '65353130', '77737706', '47863826']];
  for (const [t, a, b, c] of totpTable) { assert.equal(await otp.totp(s20, t, { digits: 8, algo: 'sha1' }), a, `SHA-1 at ${t}`); assert.equal(await otp.totp(s32, t, { digits: 8, algo: 'sha256' }), b, `SHA-256 at ${t}`); assert.equal(await otp.totp(s64, t, { digits: 8, algo: 'sha512' }), c, `SHA-512 at ${t}`); }
  const cases = Array.from({ length: 30 }, (_, i) => ({ key: [...nodeCrypto.randomBytes(10 + (i % 25))], counter: 1 + i * 1234567, digits: 6 + (i % 3), algo: ['sha1', 'sha256', 'sha512'][i % 3] }));
  const ref = py(`import hmac,hashlib,struct,json,sys; d=json.load(sys.stdin)
def h(key,c,digits,algo):
    m=hmac.new(bytes(key),struct.pack('>Q',c),getattr(hashlib,algo)).digest(); o=m[-1]&15; return str((int.from_bytes(m[o:o+4],'big')&0x7fffffff)%10**digits).zfill(digits)
print(json.dumps([h(c['key'],c['counter'],c['digits'],c['algo']) for c in d]))`, JSON.stringify(cases));
  for (const [i, c] of cases.entries()) assert.equal(await otp.hotp(Uint8Array.from(c.key), c.counter, { digits: c.digits, algo: c.algo }), ref[i], `case ${i}`);
});
test('one-time codes: Base32 the same as Python, and the page logic (now, before, next, check a code, the app link, clear errors)', { skip }, async () => {
  const bytes = Array.from({ length: 12 }, (_, i) => nodeCrypto.randomBytes(5 + i)), ref = py(`import base64,json,sys; d=json.load(sys.stdin); print(json.dumps([base64.b32encode(bytes(b)).decode().rstrip('=') for b in d]))`, JSON.stringify(bytes.map(b => [...b])));
  bytes.forEach((b, i) => { assert.equal(otp.base32Encode(b), ref[i]); if (b.length >= 10) assert.deepEqual([...otp.base32Decode(ref[i].toLowerCase().replace(/(.{4})/g, '$1 '))], [...b], 'lower case and spaces are fine'); });
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', at = '1111111111', base = { secret, at, digits: '8', period: '30', algo: 'sha1' };   // the RFC secret "12345678901234567890"
  const r = await otp.run(base); assert.equal(r.outputs[0].value, '14050471'); assert.equal(r.outputs[1].value, '07081804', 'the code before'); assert.match(r.outputs[0].note, /Changes in 29 seconds/);
  assert.match((await otp.run({ ...base, check: '14050471' })).summary, /right for this time/); assert.match((await otp.run({ ...base, check: '07081804' })).summary, /previous period/); assert.match((await otp.run({ ...base, check: '000000' })).summary, /does not match/);
  assert.equal((await otp.run({ ...base, check: ' 1405 0471 ' })).outputs[0].value, '14050471 ✓ matches (now)');
  const link = (await otp.run({ ...base, issuer: 'Example:ann@example.com', algo: 'sha256' })).outputs.find(o => o.label === 'App link').value; assert.match(link, /^otpauth:\/\/totp\/Example:ann%40example\.com\?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Example&algorithm=SHA256&digits=8$/);
  assert.match((await otp.run({ secret: 'abc1!' })).summary, /Base32|too short/); assert.match((await otp.run({ secret: '1111111111111111' })).summary, /A to Z and the digits 2 to 7/); assert.match((await otp.run({ ...base, at: 'tomorrow-ish' })).summary, /not a date/); assert.match((await otp.run({ ...base, period: '0' })).summary, /1 to 3600/);
  assert.equal((await otp.run({ ...base, at: '2005-03-18T01:58:31Z', digits: '8' })).outputs[0].value, '14050471', 'a date works as well as seconds');
  assert.match(otp.newSecret(), /^[A-Z2-7]{32}$/);
});

test('Basic auth: the same Base64 as Python for any characters, both ways, and the colon rules', { skip }, () => {
  const pairs = [['ann', 'pw'], ['ann', 's3cret:pw:more'], ['अन्न', 'पासवर्ड'], ['', 'x'], ['u', ''], ['😀', '😀😀']];
  const ref = py(`import base64,json,sys; d=json.load(sys.stdin); print(json.dumps([base64.b64encode((u+':'+p).encode()).decode() for u,p in d]))`, JSON.stringify(pairs));
  pairs.forEach(([u, p], i) => { const made = basic.run({ mode: 'make', user: u, pass: p }); if (!u && !p) return; assert.equal(made.outputs[1].value, ref[i]); assert.equal(made.outputs[0].value, `Authorization: Basic ${ref[i]}`); const back = basic.run({ mode: 'read', header: made.outputs[0].value }); assert.deepEqual([back.outputs[0].value, back.outputs[1].value], [u, p]); });
  assert.match(basic.run({ user: 'a:b', pass: 'x' }).summary, /cannot contain a colon/); assert.match(basic.run({ mode: 'read', header: '!!!' }).summary, /not a Base64/); assert.match(basic.run({ mode: 'read', header: 'bm9jb2xvbg==' }).summary, /no colon/);
  assert.equal(basic.run({ mode: 'read', header: 'basic dXNlcjpwYXNz' }).outputs[1].value, 'pass'); assert.equal(basic.run({ mode: 'read', header: 'dXNlcjpwYXNz' }).outputs[0].value, 'user'); assert.deepEqual(basic.run({}).outputs, []);
});

test('text encryption: OpenSSL (via Node) decrypts what we encrypt and we decrypt what OpenSSL encrypts; wrong password and changed text are refused', async () => {
  const openssl = (text, password, iterations) => { const b = Buffer.from(text, 'base64'), key = nodeCrypto.pbkdf2Sync(password, b.subarray(3, 19), iterations, 32, 'sha256'), d = nodeCrypto.createDecipheriv('aes-256-gcm', key, b.subarray(19, 31)); d.setAuthTag(b.subarray(b.length - 16)); return Buffer.concat([d.update(b.subarray(31, b.length - 16)), d.final()]).toString('utf8'); };
  for (const [plain, pw] of [['Meet at the old bridge at 6.', 'correct horse'], ['नमस्ते 😀 ✓', 'पासवर्ड'], ['', 'x'.repeat(200)], ['a'.repeat(100000), 'p']]) { if (!plain) continue; const c = await enc.encryptText(plain, pw, { iterations: 1000 }); assert.equal(openssl(c, pw, 1000), plain); assert.equal(await enc.decryptText(c, pw, { iterations: 1000 }), plain); }
  const full = await enc.encryptText('the default number of rounds', 'pw'); assert.equal(openssl(full, 'pw', 600000), 'the default number of rounds'); assert.equal(await enc.decryptText(full, 'pw'), 'the default number of rounds'); assert.equal(Buffer.from(full, 'base64').subarray(0, 3).toString(), 'EK1');
  const salt = nodeCrypto.randomBytes(16), iv = nodeCrypto.randomBytes(12), key = nodeCrypto.pbkdf2Sync('from openssl', salt, 1000, 32, 'sha256'), c = nodeCrypto.createCipheriv('aes-256-gcm', key, iv), ct = Buffer.concat([c.update('made by node', 'utf8'), c.final()]);
  assert.equal(await enc.decryptText(Buffer.concat([Buffer.from('EK1'), salt, iv, ct, c.getAuthTag()]).toString('base64'), 'from openssl', { iterations: 1000 }), 'made by node');
  const two = [await enc.encryptText('same', 'pw', { iterations: 1000 }), await enc.encryptText('same', 'pw', { iterations: 1000 })]; assert.notEqual(two[0], two[1], 'a fresh salt and iv each time');
  await assert.rejects(enc.decryptText(two[0], 'wrong', { iterations: 1000 }), /password is wrong, or the text was changed/);
  const tampered = Buffer.from(two[0], 'base64'); tampered[tampered.length - 20] ^= 1; await assert.rejects(enc.decryptText(tampered.toString('base64'), 'pw', { iterations: 1000 }), /password is wrong, or the text was changed/);
  await assert.rejects(enc.decryptText('not base64 !!', 'pw'), /not Base64/); await assert.rejects(enc.decryptText('aGVsbG8gd29ybGQ=', 'pw'), /not made by this tool/); await assert.rejects(enc.decryptText(Buffer.from('EK1' + 'x'.repeat(10)).toString('base64'), 'pw'), /cut short/);
  const r = await enc.run({ mode: 'encrypt', password: 'pw', input: 'hi' }); assert.equal(r.ok, true); assert.equal((await enc.run({ mode: 'decrypt', password: 'pw', input: r.outputs[0].value })).outputs[0].value, 'hi'); assert.equal((await enc.run({ mode: 'decrypt', password: 'no', input: r.outputs[0].value })).ok, false); assert.match((await enc.run({ input: 'x' })).summary, /Write the password/);
});

test('RSA key pair: OpenSSL (via Node) reads both keys, they belong together (sign and verify, encrypt and decrypt), and ssh-keygen reads the SSH line and gives the same fingerprint', { timeout: 120000 }, async () => {
  const k = await rsa.makeKeyPair(2048, 'sign', 'ann@laptop'), pub = nodeCrypto.createPublicKey(k.publicPem), priv = nodeCrypto.createPrivateKey(k.privatePem);
  assert.equal(pub.asymmetricKeyDetails.modulusLength, 2048); assert.equal(pub.asymmetricKeyType, 'rsa'); assert.equal(Number(pub.asymmetricKeyDetails.publicExponent), 65537); assert.match(k.publicPem, /^-----BEGIN PUBLIC KEY-----\n([A-Za-z0-9+/=]{1,64}\n)+-----END PUBLIC KEY-----\n$/); assert.match(k.privatePem, /^-----BEGIN PRIVATE KEY-----\n/);
  const sig = nodeCrypto.sign('sha256', Buffer.from('hello'), priv); assert.equal(nodeCrypto.verify('sha256', Buffer.from('hello'), pub, sig), true); assert.equal(nodeCrypto.verify('sha256', Buffer.from('hellp'), pub, sig), false);
  const sk = spawnSync('ssh-keygen', ['-h']); if (!sk.error) { const dir = mkdtempSync(path.join(tmpdir(), 'rsa-')), f = path.join(dir, 'k.pub'); writeFileSync(f, k.ssh + '\n'); const out = spawnSync('ssh-keygen', ['-l', '-E', 'sha256', '-f', f], { encoding: 'utf8' }).stdout; rmSync(dir, { recursive: true, force: true }); assert.ok(out.startsWith('2048 ' + k.fingerprint), `ssh-keygen says: ${out}`); assert.match(out, /ann@laptop/); assert.match(out, /\(RSA\)/); }
  const e = await rsa.makeKeyPair(2048, 'encrypt'); const cipher = nodeCrypto.publicEncrypt({ key: e.publicPem, oaepHash: 'sha256', padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING }, Buffer.from('secret')); assert.equal(nodeCrypto.privateDecrypt({ key: e.privatePem, oaepHash: 'sha256', padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING }, cipher).toString(), 'secret');
  const r = await rsa.run({ bits: '2048', use: 'sign' }); assert.equal(r.outputs.length, 4); assert.deepEqual((await rsa.run({ bits: '2048', use: 'encrypt' })).outputs.map(o => o.label), ['Public key', 'Private key']); assert.match((await rsa.run({ bits: '512' })).summary, /2048, 3072 or 4096/);
});

test('password estimate: patterns are cheaper than random characters, length counts most, and the times and words are sensible', () => {
  const bits = pw => strength.analyse(pw).bits;
  assert.equal(strength.analyse('').bits, 0); assert.ok(bits('password') < 12 && strength.level(bits('password'))[0] === 'Very weak'); assert.ok(bits('123456') < 10); assert.ok(bits('qwertyuiop') < 20);
  assert.ok(bits('aaaaaaaaaaaa') < 20 && bits('aaaaaaaaaaaa') < bits('kqzvxjmwplhr') / 2, 'a repeat is far cheaper than 12 random letters'); assert.ok(bits('abcdefghij') < 20, 'a sequence');
  assert.ok(Math.abs(bits('p@ssw0rd') - bits('password')) <= 5, 'look-alike symbols barely help'); assert.ok(bits('Password') - bits('password') <= 2, 'a capital first letter barely helps'); assert.ok(bits('password1990') < 25, 'a common word and a year');
  assert.ok(Math.abs(bits('kqzvxjmwplhr') - 12 * Math.log2(26)) < 0.01, 'random lower-case letters count log2(26) bits each'); assert.ok(Math.abs(bits('aB3$kQ9!zX2#') - 12 * Math.log2(95)) < 12 * 0.2, 'twelve characters from all four kinds');
  assert.ok(bits('kqzvxjmwplhrbtnc') > bits('kqzvxjmwplhr') && bits('Tr0ub4dor&3') > bits('password') + 15);
  for (const [s, want] of [[0.5, 'less than a second'], [59, '59 seconds'], [60, '1 minute'], [3600 * 5, '5 hours'], [86400 * 3, '3 days'], [86400 * 365.25 * 3, '3 years'], [86400 * 365.25 * 500, '5 centuries']]) assert.equal(strength.duration(s), want, String(s));
  assert.match(strength.duration(86400 * 365.25 * 1e7), /centuries/); assert.deepEqual([10, 30, 50, 70, 100].map(b => strength.level(b)[1]), [0, 1, 2, 3, 4]);
  const r = strength.run({ password: 'Summer2024!' }); assert.equal(r.ok, true); assert.ok(r.outputs[0].value.includes('summer') || r.outputs[0].value.includes('Summer')); assert.equal(r.outputs.length, 5); assert.ok(r.notes.some(n => /Do not reuse/.test(n)));
  const pass = strength.run({ password: 'correcthorsebatterystaple' }); assert.ok(pass.notes.some(n => /passphrase/.test(n)), 'it says that a passphrase of ordinary words looks stronger than it is');
  assert.deepEqual(strength.run({}).outputs, []); assert.doesNotThrow(() => strength.run({ password: '😀'.repeat(40) + '\u0000'.repeat(5) })); assert.doesNotThrow(() => strength.run({ password: 'a'.repeat(500) }));
});
