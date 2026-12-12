// Our hash functions, checked against Python's hashlib, hmac and zlib on inputs of every length from 0 to 300 bytes, which includes every block and
// padding boundary where mistakes hide (Browser Tool Spec B-22, B-23). MD4 and NTLM use published test values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { ALGORITHMS, hmac, md4, md5, ntlm, crc32, toHex, fromHex, utf8, sha224, sha3 } from '../static/browser/_shared/hashes.mjs';

const skip = spawnSync('python3', ['-V']).error && 'python3 is not installed';
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255;
const keys = ['', '6b', ...[200, 64, 129].map(n => toHex(Uint8Array.from({ length: n }, rnd)))];   // HMAC keys: empty, one byte, shorter and longer than a block
const inputs = [...Array.from({ length: 301 }, (_, n) => Uint8Array.from({ length: n }, rnd)), Uint8Array.from({ length: 5000 }, rnd), new Uint8Array(1000).fill(0xff)];
const py = spawnSync('python3', ['-I', '-c', `
import sys, json, hashlib, hmac, zlib
names = {'md5':'md5','sha1':'sha1','sha224':'sha224','sha256':'sha256','sha384':'sha384','sha512':'sha512','sha3-224':'sha3_224','sha3-256':'sha3_256','sha3-384':'sha3_384','sha3-512':'sha3_512'}
data = json.load(sys.stdin); out = {'hash':{}, 'hmac':{}, 'crc':[]}
for k, v in names.items(): out['hash'][k] = [hashlib.new(v, bytes.fromhex(h)).hexdigest() for h in data['inputs']]
for k, v in names.items(): out['hmac'][k] = [hmac.new(bytes.fromhex(data['keys'][i % len(data['keys'])]), bytes.fromhex(h), v).hexdigest() for i, h in enumerate(data['inputs'])]
out['crc'] = [format(zlib.crc32(bytes.fromhex(h)) & 0xffffffff, '08x') for h in data['inputs']]
print(json.dumps(out))`], { input: JSON.stringify({ inputs: inputs.map(toHex), keys }), encoding: 'utf8', maxBuffer: 1 << 28 });
const ref = py.status === 0 ? JSON.parse(py.stdout) : null;

for (const a of ALGORITHMS) {
  test(`${a.label}: the same as Python on ${inputs.length} inputs of different lengths`, { skip: skip || !ref && 'python failed: ' + py.stderr }, async () => {
    for (const [i, input] of inputs.entries()) assert.equal(toHex(await a.fn(input)), ref.hash[a.id][i], `${a.label} differs on an input of ${input.length} bytes`);
  });
  test(`HMAC-${a.label}: the same as Python's hmac, with keys shorter and longer than the block`, { skip: skip || !ref && 'python failed' }, async () => {
    for (const [i, input] of inputs.entries()) assert.equal(toHex(await hmac(a.id, fromHex(keys[i % keys.length]), input)), ref.hmac[a.id][i], `HMAC-${a.label} differs on an input of ${input.length} bytes`);
  });
}
test('CRC-32 is the same as zlib on every input', { skip: skip || !ref && 'python failed' }, () => { for (const [i, input] of inputs.entries()) assert.equal(crc32(input).toString(16).padStart(8, '0'), ref.crc[i]); });
test('MD4 and NTLM give the published values', () => {
  assert.equal(toHex(md4(utf8(''))), '31d6cfe0d16ae931b73c59d7e0c089c0'); assert.equal(toHex(md4(utf8('abc'))), 'a448017aaf21d8525fc10ae87aa6729d');
  assert.equal(toHex(md4(utf8('message digest'))), 'd9130a8164549fe818874806e1c7014b'); assert.equal(toHex(md4(utf8('12345678901234567890123456789012345678901234567890123456789012345678901234567890'))), 'e33b4ddc9c38f2199c3e7b164fcc0536');
  assert.equal(toHex(ntlm('password')).toUpperCase(), '8846F7EAEE8FB117AD06BDD830B7586C'); assert.equal(toHex(ntlm('')).toUpperCase(), '31D6CFE0D16AE931B73C59D7E0C089C0');
});
test('SHA-3 and SHA-224 give the standard values for the empty text and for abc', () => {
  assert.equal(toHex(sha3(utf8(''), 256)), 'a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a'); assert.equal(toHex(sha3(utf8('abc'), 256)), '3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532');
  assert.equal(toHex(sha224(utf8('abc'))), '23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7');
});
