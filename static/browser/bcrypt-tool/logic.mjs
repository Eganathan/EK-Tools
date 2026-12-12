// bcrypt, our own code (Browser Tool Spec B-21). bcrypt is a slow, salted password hash built on the Blowfish cipher. Blowfish starts from the
// hexadecimal digits of pi, so those 1042 numbers are worked out here from pi instead of being pasted in as a table. Checked against published test vectors and
// against Apache's htpasswd in the tests. Hashes made here use the "$2b$" form; "$2a$", "$2b$" and "$2y$" hashes can be checked. The old "$2x$" form is not supported.
const WORDS = 18 + 4 * 256;
let init;   // the starting P-array and S-boxes: 1042 words of the fraction of pi, in hex
function piWords() {
  if (init) return init;
  const bits = WORDS * 32, guard = 64n, one = 1n << (BigInt(bits) + guard);
  const arctanInv = x => { const x2 = BigInt(x * x); let term = one / BigInt(x), sum = term, n = 1n, sign = -1n; while (term) { term /= x2; n += 2n; sum += (sign * term) / n; sign = -sign; } return sum; };
  const pi = 16n * arctanInv(5) - 4n * arctanInv(239), frac = (pi - 3n * one) >> guard;   // the fraction of pi, as a number with `bits` binary places
  const words = new Uint32Array(WORDS); for (let i = 0; i < WORDS; i++) words[i] = Number((frac >> BigInt(bits - 32 * (i + 1))) & 0xffffffffn);
  return (init = words);
}
export const initialWords = () => piWords().slice();

class Blowfish {
  constructor() { const w = piWords(); this.P = w.slice(0, 18); this.S = w.slice(18); }
  encipher(l, r, out) {
    const P = this.P, S = this.S; l ^= P[0];
    for (let i = 1; i <= 16; i += 2) {
      r ^= (((S[l >>> 24] + S[256 + ((l >>> 16) & 255)]) ^ S[512 + ((l >>> 8) & 255)]) + S[768 + (l & 255)]) ^ P[i];
      l ^= (((S[r >>> 24] + S[256 + ((r >>> 16) & 255)]) ^ S[512 + ((r >>> 8) & 255)]) + S[768 + (r & 255)]) ^ P[i + 1];
    }
    out[0] = r ^ P[17]; out[1] = l;
  }
}
const word = (bytes, pos) => { let w = 0; for (let i = 0; i < 4; i++) { w = (w << 8) | bytes[pos.j]; pos.j = (pos.j + 1) % bytes.length; } return w >>> 0; };
function expand(bf, salt, key) {   // the "expensive key schedule": with a salt on the first pass, without on the rounds that follow
  const pos = { j: 0 }, out = new Uint32Array(2);
  for (let i = 0; i < 18; i++) bf.P[i] = (bf.P[i] ^ word(key, pos)) >>> 0;
  pos.j = 0; let l = 0, r = 0;
  const step = () => { if (salt) { l = (l ^ word(salt, pos)) >>> 0; r = (r ^ word(salt, pos)) >>> 0; } bf.encipher(l, r, out); l = out[0]; r = out[1]; };
  for (let i = 0; i < 18; i += 2) { step(); bf.P[i] = l; bf.P[i + 1] = r; }
  for (let i = 0; i < 1024; i += 2) { step(); bf.S[i] = l; bf.S[i + 1] = r; }
}

const B64 = './ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function b64Encode(bytes, length = bytes.length) {   // bcrypt's own base64: a different alphabet, and no "=" padding
  let out = '', i = 0;
  while (i < length) {
    let c1 = bytes[i++]; out += B64[c1 >> 2]; c1 = (c1 & 3) << 4;
    if (i >= length) { out += B64[c1]; break; }
    let c2 = bytes[i++]; c1 |= c2 >> 4; out += B64[c1]; c1 = (c2 & 15) << 2;
    if (i >= length) { out += B64[c1]; break; }
    c2 = bytes[i++]; c1 |= c2 >> 6; out += B64[c1] + B64[c2 & 63];
  }
  return out;
}
export function b64Decode(text, length) {
  const idx = c => { const n = B64.indexOf(c); if (n < 0) throw new Error('This is not a bcrypt hash: it holds a character bcrypt does not use.'); return n; };
  const out = []; let i = 0;
  while (out.length < length && i < text.length) {
    const c1 = idx(text[i++]), c2 = idx(text[i++]); out.push(((c1 << 2) | ((c2 & 48) >> 4)) & 255); if (out.length >= length || i >= text.length) break;
    const c3 = idx(text[i++]); out.push((((c2 & 15) << 4) | ((c3 & 60) >> 2)) & 255); if (out.length >= length || i >= text.length) break;
    const c4 = idx(text[i++]); out.push((((c3 & 3) << 6) | c4) & 255);
  }
  return Uint8Array.from(out);
}

const MAGIC = new TextEncoder().encode('OrpheanBeholderScryDoubt');
export const MAX_COST = 15;
export class BcryptError extends Error {}
const wait = () => new Promise(r => setTimeout(r, 0));

// password: text. Returns the 60-character hash. salt: 16 random bytes (made here when not given). onProgress(fraction) is called during the slow part.
export async function bcryptHash(password, { cost = 10, salt, version = '2b' } = {}, onProgress) {
  if (!Number.isInteger(cost) || cost < 4 || cost > MAX_COST) throw new BcryptError(`The cost must be a whole number from 4 to ${MAX_COST}. Each step up doubles the time.`);
  if (!['2a', '2b', '2y'].includes(version)) throw new BcryptError('Only the $2a$, $2b$ and $2y$ forms are supported.');
  const pw = new TextEncoder().encode(String(password)), key = new Uint8Array(Math.min(pw.length + 1, 72)); key.set(pw.subarray(0, 72));   // a NUL ends the password, and only 72 bytes count
  salt = salt ?? crypto.getRandomValues(new Uint8Array(16)); if (salt.length !== 16) throw new BcryptError('The salt must be 16 bytes.');
  const bf = new Blowfish(); expand(bf, salt, key);
  const rounds = 2 ** cost, every = Math.max(1, rounds >> 6);
  for (let i = 0; i < rounds; i++) { expand(bf, null, key); expand(bf, null, salt); if (onProgress && i % every === 0) { onProgress(i / rounds); await wait(); } }
  const c = new Uint32Array(6), dv = new DataView(MAGIC.buffer.slice(MAGIC.byteOffset, MAGIC.byteOffset + 24)); for (let i = 0; i < 6; i++) c[i] = dv.getUint32(i * 4);
  const out = new Uint32Array(2);
  for (let n = 0; n < 64; n++) for (let i = 0; i < 6; i += 2) { bf.encipher(c[i], c[i + 1], out); c[i] = out[0]; c[i + 1] = out[1]; }
  const bytes = new Uint8Array(24), o = new DataView(bytes.buffer); c.forEach((w, i) => o.setUint32(i * 4, w >>> 0));
  onProgress?.(1);
  return `$${version}$${String(cost).padStart(2, '0')}$${b64Encode(salt)}${b64Encode(bytes, 23)}`;
}
export function parseHash(hash) {
  const m = /^\$(2[aby])\$(\d\d)\$([./A-Za-z0-9]{22})([./A-Za-z0-9]{31})$/.exec(String(hash ?? '').trim());
  if (!m) { if (/^\$2x\$/.test(String(hash).trim())) throw new BcryptError('The $2x$ form is an old form with a known bug and is not supported.'); throw new BcryptError('This is not a bcrypt hash. It should be 60 characters, starting with $2a$, $2b$ or $2y$, the cost, then 53 characters.'); }
  return { version: m[1], cost: Number(m[2]), salt: b64Decode(m[3], 16), hash: m[0] };
}
export async function bcryptCheck(password, hash, onProgress) {
  const p = parseHash(hash); if (p.cost < 4 || p.cost > MAX_COST) throw new BcryptError(`This hash has a cost of ${p.cost}. This tool works up to ${MAX_COST}.`);
  return (await bcryptHash(password, { cost: p.cost, salt: p.salt, version: p.version }, onProgress)) === p.hash;
}
export const truncates = password => new TextEncoder().encode(String(password)).length > 72;
