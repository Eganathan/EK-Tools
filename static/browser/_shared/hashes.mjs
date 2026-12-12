// Hash functions on bytes, our own code (Browser Tool Spec B-21). The browser offers SHA-1, SHA-256, SHA-384 and SHA-512; this adds MD4, MD5, SHA-224, SHA-3, NTLM,
// CRC-32 and HMAC for any of them. Every function takes a Uint8Array and returns a Uint8Array (CRC-32 returns a number). Checked against Python's hashlib in the tests.
import { crc32 } from './zip.mjs';
export { crc32 };
export const utf8 = text => new TextEncoder().encode(text);
export const toHex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
export const fromHex = h => Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16));
const rotl = (x, n) => (x << n) | (x >>> (32 - n));
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

// ---- MD5 ----
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
export function md5(data) {
  const len = data.length, padded = new Uint8Array(((len + 8) >> 6 << 6) + 64); padded.set(data); padded[len] = 0x80;
  const view = new DataView(padded.buffer); view.setUint32(padded.length - 8, (len * 8) >>> 0, true); view.setUint32(padded.length - 4, Math.floor(len / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let off = 0; off < padded.length; off += 64) {
    const M = Array.from({ length: 16 }, (_, i) => view.getUint32(off + i * 4, true)); let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0; A = D; D = C; C = B; B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), o = new DataView(out.buffer); [a0, b0, c0, d0].forEach((v, i) => o.setUint32(i * 4, v, true)); return out;
}
// ---- MD4 (the first step of an NTLM hash) ----
export function md4(data) {
  const len = data.length, padded = new Uint8Array(((len + 8) >> 6 << 6) + 64); padded.set(data); padded[len] = 0x80;
  const view = new DataView(padded.buffer); view.setUint32(padded.length - 8, (len * 8) >>> 0, true); view.setUint32(padded.length - 4, Math.floor(len / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let off = 0; off < padded.length; off += 64) {
    const X = Array.from({ length: 16 }, (_, i) => view.getUint32(off + i * 4, true)); let a = a0, b = b0, c = c0, d = d0;
    const F = (x, y, z) => (x & y) | (~x & z), G = (x, y, z) => (x & y) | (x & z) | (y & z), H = (x, y, z) => x ^ y ^ z;
    for (const k of [0, 4, 8, 12]) { a = rotl((a + F(b, c, d) + X[k]) | 0, 3); d = rotl((d + F(a, b, c) + X[k + 1]) | 0, 7); c = rotl((c + F(d, a, b) + X[k + 2]) | 0, 11); b = rotl((b + F(c, d, a) + X[k + 3]) | 0, 19); }
    for (const k of [0, 1, 2, 3]) { a = rotl((a + G(b, c, d) + X[k] + 0x5a827999) | 0, 3); d = rotl((d + G(a, b, c) + X[k + 4] + 0x5a827999) | 0, 5); c = rotl((c + G(d, a, b) + X[k + 8] + 0x5a827999) | 0, 9); b = rotl((b + G(c, d, a) + X[k + 12] + 0x5a827999) | 0, 13); }
    for (const k of [0, 2, 1, 3]) { a = rotl((a + H(b, c, d) + X[k] + 0x6ed9eba1) | 0, 3); d = rotl((d + H(a, b, c) + X[k + 8] + 0x6ed9eba1) | 0, 9); c = rotl((c + H(d, a, b) + X[k + 4] + 0x6ed9eba1) | 0, 11); b = rotl((b + H(c, d, a) + X[k + 12] + 0x6ed9eba1) | 0, 15); }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  const out = new Uint8Array(16), o = new DataView(out.buffer); [a0, b0, c0, d0].forEach((v, i) => o.setUint32(i * 4, v >>> 0, true)); return out;
}
// NTLM: MD4 of the password written as UTF-16 little-endian (the hash Windows keeps, without a salt).
export function ntlm(text) { const u = new Uint8Array(text.length * 2); for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); u[i * 2] = c & 255; u[i * 2 + 1] = c >> 8; } return md4(u); }

// ---- SHA-224 (SHA-256 with other starting values, cut to 28 bytes; the browser has no SHA-224) ----
const K256 = Array.from({ length: 64 }, (_, i) => { let p = 2, n = 0; const primes = []; while (primes.length < 64) { if (primes.every(q => p % q)) primes.push(p); p++; } return Math.floor((Math.cbrt(primes[i]) % 1) * 2 ** 32) >>> 0; });
export function sha224(data) {
  const H = [0xc1059ed8, 0x367cd507, 0x3070dd17, 0xf70e5939, 0xffc00b31, 0x68581511, 0x64f98fa7, 0xbefa4fa4], len = data.length;
  const padded = new Uint8Array(((len + 8) >> 6 << 6) + 64); padded.set(data); padded[len] = 0x80;
  const view = new DataView(padded.buffer); view.setUint32(padded.length - 4, (len * 8) >>> 0); view.setUint32(padded.length - 8, Math.floor(len / 0x20000000));
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0, t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  const out = new Uint8Array(32), o = new DataView(out.buffer); H.forEach((v, i) => o.setUint32(i * 4, v >>> 0)); return out.slice(0, 28);
}

// ---- SHA-3 (Keccak). Each 64-bit lane is kept as two 32-bit numbers, high and low ----
const RC = [[0, 1], [0, 0x8082], [0x80000000, 0x808a], [0x80000000, 0x80008000], [0, 0x808b], [0, 0x80000001], [0x80000000, 0x80008081], [0x80000000, 0x8009], [0, 0x8a], [0, 0x88], [0, 0x80008009], [0, 0x8000000a], [0, 0x8000808b], [0x80000000, 0x8b], [0x80000000, 0x8089], [0x80000000, 0x8003], [0x80000000, 0x8002], [0x80000000, 0x80], [0, 0x800a], [0x80000000, 0x8000000a], [0x80000000, 0x80008081], [0x80000000, 0x8080], [0, 0x80000001], [0x80000000, 0x80008008]];
const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];   // ROT[x][y]
function keccakF(hi, lo) {
  const bh = new Uint32Array(25), bl = new Uint32Array(25), ch = new Uint32Array(5), cl = new Uint32Array(5);
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) { ch[x] = hi[x] ^ hi[x + 5] ^ hi[x + 10] ^ hi[x + 15] ^ hi[x + 20]; cl[x] = lo[x] ^ lo[x + 5] ^ lo[x + 10] ^ lo[x + 15] ^ lo[x + 20]; }
    for (let x = 0; x < 5; x++) {
      const px = (x + 4) % 5, nx = (x + 1) % 5, rh = (ch[nx] << 1) | (cl[nx] >>> 31), rl = (cl[nx] << 1) | (ch[nx] >>> 31), dh = ch[px] ^ rh, dl = cl[px] ^ rl;
      for (let y = 0; y < 25; y += 5) { hi[y + x] ^= dh; lo[y + x] ^= dl; }
    }
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) {
      const i = x + 5 * y, r = ROT[x][y], h = hi[i], l = lo[i];
      const j = y + 5 * ((2 * x + 3 * y) % 5);   // the lane moves to (y, 2x+3y)
      let nh, nl;
      if (r === 0) { nh = h; nl = l; } else if (r < 32) { nh = (h << r) | (l >>> (32 - r)); nl = (l << r) | (h >>> (32 - r)); } else if (r === 32) { nh = l; nl = h; } else { const s = r - 32; nh = (l << s) | (h >>> (32 - s)); nl = (h << s) | (l >>> (32 - s)); }
      bh[j] = nh; bl[j] = nl;
    }
    for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) { hi[y + x] = bh[y + x] ^ (~bh[y + (x + 1) % 5] & bh[y + (x + 2) % 5]); lo[y + x] = bl[y + x] ^ (~bl[y + (x + 1) % 5] & bl[y + (x + 2) % 5]); }
    hi[0] ^= RC[round][0]; lo[0] ^= RC[round][1];
  }
}
export function sha3(data, bits) {
  const rate = 200 - 2 * (bits / 8), hi = new Uint32Array(25), lo = new Uint32Array(25), len = data.length;
  const padded = new Uint8Array((Math.floor(len / rate) + 1) * rate); padded.set(data); padded[len] ^= 0x06; padded[padded.length - 1] ^= 0x80;
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) { const p = off + i * 8; lo[i] ^= padded[p] | (padded[p + 1] << 8) | (padded[p + 2] << 16) | (padded[p + 3] << 24); hi[i] ^= padded[p + 4] | (padded[p + 5] << 8) | (padded[p + 6] << 16) | (padded[p + 7] << 24); }
    keccakF(hi, lo);
  }
  const out = new Uint8Array(bits / 8);
  for (let i = 0; i < out.length; i++) { const lane = i >> 3, sh = (i & 3) * 8; out[i] = ((i & 4 ? hi[lane] : lo[lane]) >>> sh) & 255; }
  return out;
}

// ---- The list the tools show, and HMAC for any of them ----
const subtleHash = name => async d => new Uint8Array(await crypto.subtle.digest(name, d));
export const ALGORITHMS = [
  { id: 'md5', label: 'MD5', bits: 128, block: 64, fn: async d => md5(d), note: 'Broken for security: use only to compare files or match old systems.' },
  { id: 'sha1', label: 'SHA-1', bits: 160, block: 64, fn: subtleHash('SHA-1'), note: 'Broken for security: use only for old systems such as Git.' },
  { id: 'sha224', label: 'SHA-224', bits: 224, block: 64, fn: async d => sha224(d) },
  { id: 'sha256', label: 'SHA-256', bits: 256, block: 64, fn: subtleHash('SHA-256') },
  { id: 'sha384', label: 'SHA-384', bits: 384, block: 128, fn: subtleHash('SHA-384') },
  { id: 'sha512', label: 'SHA-512', bits: 512, block: 128, fn: subtleHash('SHA-512') },
  { id: 'sha3-224', label: 'SHA3-224', bits: 224, block: 144, fn: async d => sha3(d, 224) },
  { id: 'sha3-256', label: 'SHA3-256', bits: 256, block: 136, fn: async d => sha3(d, 256) },
  { id: 'sha3-384', label: 'SHA3-384', bits: 384, block: 104, fn: async d => sha3(d, 384) },
  { id: 'sha3-512', label: 'SHA3-512', bits: 512, block: 72, fn: async d => sha3(d, 512) },
];
export async function hmac(algo, key, message) {
  const a = ALGORITHMS.find(x => x.id === algo); if (!a) throw new Error('Unknown algorithm');
  let k = key.length > a.block ? await a.fn(key) : key; const ipad = new Uint8Array(a.block).fill(0x36), opad = new Uint8Array(a.block).fill(0x5c);
  k.forEach((b, i) => { ipad[i] ^= b; opad[i] ^= b; });
  const inner = await a.fn(Uint8Array.from([...ipad, ...message]));
  return a.fn(Uint8Array.from([...opad, ...inner]));
}
