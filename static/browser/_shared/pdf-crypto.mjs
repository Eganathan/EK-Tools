// Lock and unlock a PDF with a password, on the device (Browser Tool Spec B-1, B-21). Our own code, using the browser's built-in cryptography
// (Web Crypto: AES and SHA) plus a small MD5 and RC4, which the browser does not offer and the older PDF lock needs to check a password.
//
// Supported (the modern locks): AES 256-bit (PDF 2.0, revision 6) to lock and unlock, and AES 128-bit (revision 4) to unlock.
// Not supported, and said so: the older locks (RC4, 40-bit and 128-bit), locks that need a certificate, and PDFs whose structure is kept inside compressed object streams.
import { PdfProblem, openPdf } from './pdf-ops.mjs';

const subtle = globalThis.crypto.subtle, te = new TextEncoder();
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const unhex = h => Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16));
export const random = n => crypto.getRandomValues(new Uint8Array(n));

// ---- MD5 and RC4 (the older lock's password check and per-object keys) ----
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
export function rc4(key, data) {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i); let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
  const out = new Uint8Array(data.length); let a = 0, b = 0;
  for (let n = 0; n < data.length; n++) { a = (a + 1) & 255; b = (b + s[a]) & 255; [s[a], s[b]] = [s[b], s[a]]; out[n] = data[n] ^ s[(s[a] + s[b]) & 255]; }
  return out;
}

// ---- AES (CBC). Web Crypto always adds or strips padding, so "no padding" is done by adding or dropping one block ----
const aesKey = (key, use) => subtle.importKey('raw', key, 'AES-CBC', false, use);
export const aesEncrypt = async (key, iv, data) => new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv }, await aesKey(key, ['encrypt']), data));
export const aesDecrypt = async (key, iv, data) => new Uint8Array(await subtle.decrypt({ name: 'AES-CBC', iv }, await aesKey(key, ['decrypt']), data));
const encryptNoPad = async (key, iv, data) => (await aesEncrypt(key, iv, data)).slice(0, data.length);
const decryptNoPad = async (key, iv, data) => {
  const fake = (await aesEncrypt(key, data.slice(-16), new Uint8Array(16).fill(16))).slice(0, 16);   // a block that decrypts to a full block of padding
  return aesDecrypt(key, iv, cat(data, fake));
};
const sha = (name, data) => subtle.digest(name, data).then(b => new Uint8Array(b));

// The revision 6 password hash (ISO 32000-2, algorithm 2.B).
export async function hash2B(password, salt, udata = new Uint8Array(0)) {
  let k = await sha('SHA-256', cat(password, salt, udata)), e = new Uint8Array(1), i = 0;
  while (i < 64 || e[e.length - 1] > i - 32) {
    const k1 = cat(...Array.from({ length: 64 }, () => cat(password, k, udata)));
    e = await encryptNoPad(k.slice(0, 16), k.slice(16, 32), k1);
    let sum = 0; for (let n = 0; n < 16; n++) sum += e[n];   // the first 16 bytes read as a big number, modulo 3, equals their sum modulo 3
    k = await sha(['SHA-256', 'SHA-384', 'SHA-512'][sum % 3], e); i++;
  }
  return k.slice(0, 32);
}
const pwBytes = text => te.encode(String(text ?? '').normalize('NFKC')).slice(0, 127);

// ---- Reading and writing the document's objects ----
const isString = (L, o) => o instanceof L.PDFString || o instanceof L.PDFHexString;
const typeOf = (L, obj) => { const d = obj instanceof L.PDFStream ? obj.dict : obj; return d instanceof L.PDFDict ? d.get(L.PDFName.of('Type'))?.toString() : undefined; };
// Runs an async function over every string and stream, giving it the object's number and generation.
async function everyObject(L, doc, skipRefs, fn) {
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (skipRefs.has(ref.toString())) continue;
    const t = typeOf(L, obj);
    if (t === '/XRef') continue;
    const stream = obj instanceof L.PDFStream;
    if (stream && !(obj instanceof L.PDFRawStream)) { obj.updateDict?.(); doc.context.assign(ref, L.PDFRawStream.of(obj.dict, obj.getContents())); }
    const now = doc.context.lookup(ref), jobs = [];
    const collect = o => { if (o instanceof L.PDFDict) { for (const [k, v] of o.entries()) { if (isString(L, v)) jobs.push(async () => o.set(k, L.PDFHexString.of(hex(await fn(ref, v.asBytes()))))); else if (v instanceof L.PDFDict || v instanceof L.PDFArray) collect(v); } } else if (o instanceof L.PDFArray) for (let i = 0; i < o.size(); i++) { const v = o.get(i); if (isString(L, v)) jobs.push(async () => o.set(i, L.PDFHexString.of(hex(await fn(ref, v.asBytes()))))); else if (v instanceof L.PDFDict || v instanceof L.PDFArray) collect(v); } };
    collect(stream ? now.dict : now);
    for (const j of jobs) await j();
    if (stream && t !== '/ObjStm') { now.contents = await fn(ref, now.contents, true); now.dict.set(L.PDFName.of('Length'), L.PDFNumber.of(now.contents.length)); }
  }
}

// ---- Lock (AES 256-bit) ----
export async function lockPdf(L, bytes, { password, ownerPassword } = {}) {
  if (!password) throw new PdfProblem('Write the password to lock the PDF with.');
  const doc = await openPdf(L, bytes), ctx = doc.context;
  const user = pwBytes(password), owner = pwBytes(ownerPassword || password), zero = new Uint8Array(16), empty = new Uint8Array(0);
  const fileKey = random(32), vs = random(8), ks = random(8), ovs = random(8), oks = random(8);
  const U = cat(await hash2B(user, vs), vs, ks), UE = await encryptNoPad(await hash2B(user, ks), zero, fileKey);
  const O = cat(await hash2B(owner, ovs, U), ovs, oks), OE = await encryptNoPad(await hash2B(owner, oks, U), zero, fileKey);
  const P = -4, perms = new Uint8Array(16); new DataView(perms.buffer).setInt32(0, P, true); perms.fill(0xff, 4, 8); perms.set(te.encode('Tadb'), 8); perms.set(random(4), 12);
  const Perms = (await aesEncrypt(fileKey, zero, perms)).slice(0, 16);   // one block in CBC with a zero start is the same as ECB
  await everyObject(L, doc, new Set(), async (_ref, data) => { const iv = random(16); return cat(iv, await aesEncrypt(fileKey, iv, data)); });
  const filter = ctx.obj({ Type: 'CryptFilter', CFM: 'AESV3', AuthEvent: 'DocOpen', Length: 32 });
  const enc = ctx.obj({ Filter: 'Standard', V: 5, R: 6, Length: 256, P, EncryptMetadata: true, StmF: 'StdCF', StrF: 'StdCF', CF: { StdCF: filter } });
  for (const [k, v] of Object.entries({ O, U, OE, UE, Perms })) enc.set(L.PDFName.of(k), L.PDFHexString.of(hex(v)));
  ctx.trailerInfo.Encrypt = ctx.register(enc);
  if (!ctx.trailerInfo.ID) ctx.trailerInfo.ID = ctx.obj([L.PDFHexString.of(hex(random(16))), L.PDFHexString.of(hex(random(16)))]);
  const out = await doc.save({ useObjectStreams: false });
  return { bytes: out, pages: doc.getPageCount(), notes: [] };
}

// ---- Unlock (AES 256-bit and AES 128-bit) ----
const PAD = Uint8Array.from([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
const OLD = 'This PDF uses an older kind of lock, which this tool does not support. Only the modern locks (AES 128-bit and AES 256-bit) are supported.';
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// Is this PDF locked, and how? Returns null if it is not.
export async function lockInfo(L, bytes) {
  let doc; try { doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }); } catch { throw new PdfProblem('This file could not be read as a PDF. It may be damaged, cut short, or not a PDF.'); }
  const ref = doc.context.trailerInfo.Encrypt; if (!ref) return null;
  const d = doc.context.lookup(ref, L.PDFDict), num = k => d.lookup(L.PDFName.of(k))?.asNumber?.(), str = k => d.lookup(L.PDFName.of(k))?.asBytes?.(), name = k => d.lookup(L.PDFName.of(k))?.toString();
  const info = { doc, ref, V: num('V'), R: num('R'), length: num('Length') ?? 40, P: num('P') | 0, O: str('O'), U: str('U'), OE: str('OE'), UE: str('UE'), filter: name('Filter'), encryptMetadata: d.lookup(L.PDFName.of('EncryptMetadata'))?.toString() !== 'false' };
  const cf = d.lookup(L.PDFName.of('CF')), cfm = key => { const n = name(key)?.slice(1); return n && n !== 'Identity' ? cf?.lookup?.(L.PDFName.of(n))?.lookup?.(L.PDFName.of('CFM'))?.toString() : undefined; };
  info.cfm = info.V >= 4 ? cfm('StmF') : '/V2'; info.cfmStr = info.V >= 4 ? cfm('StrF') : '/V2';
  const id = doc.context.trailerInfo.ID; info.id0 = id?.lookup?.(0)?.asBytes?.() ?? new Uint8Array(0);
  info.supported = info.filter === '/Standard' && ((info.V === 5 && info.R === 6 && info.cfm === '/AESV3' && info.cfmStr === '/AESV3') || (info.V === 4 && info.R === 4 && info.cfm === '/AESV2' && info.cfmStr === '/AESV2'));
  return info;
}

// The file key from a password, or null if the password does not open the file.
async function fileKeyFor(info, password) {
  const pw = pwBytes(password), zero = new Uint8Array(16);
  if (info.R === 6) {
    const U = info.U.slice(0, 48), O = info.O.slice(0, 48);
    if (eq(await hash2B(pw, U.slice(32, 40)), U.slice(0, 32))) return decryptNoPad(await hash2B(pw, U.slice(40, 48)), zero, info.UE.slice(0, 32));
    if (eq(await hash2B(pw, O.slice(32, 40), U), O.slice(0, 32))) return decryptNoPad(await hash2B(pw, O.slice(40, 48), U), zero, info.OE.slice(0, 32));
    return null;
  }
  const n = 16, padded = cat(pw, PAD).slice(0, 32), p = new Uint8Array(4); new DataView(p.buffer).setInt32(0, info.P, true);
  let key = md5(cat(padded, info.O.slice(0, 32), p, info.id0, info.encryptMetadata ? new Uint8Array(0) : Uint8Array.of(255, 255, 255, 255)));
  for (let i = 0; i < 50; i++) key = md5(key.slice(0, n));
  key = key.slice(0, n);
  let check = rc4(key, md5(cat(PAD, info.id0)));
  for (let i = 1; i <= 19; i++) check = rc4(key.map(b => b ^ i), check);
  return eq(check, info.U.slice(0, 16)) ? key : null;
}

export async function unlockPdf(L, bytes, password = '') {
  const info = await lockInfo(L, bytes);
  if (!info) throw new PdfProblem('This PDF is not locked, so there is nothing to unlock.');
  if (!info.supported) throw new PdfProblem(OLD);
  const key = await fileKeyFor(info, password);
  if (!key) throw new PdfProblem(password ? 'That password did not open the PDF. Check it and try again.' : 'This PDF needs a password to open. Write it in the password box.');
  const { doc } = info, ctx = doc.context, perObject = info.R === 4;
  await everyObject(L, doc, new Set([info.ref.toString()]), async (ref, data) => {
    if (!data.length) return data;
    const k = perObject ? md5(cat(key, Uint8Array.of(ref.objectNumber & 255, (ref.objectNumber >> 8) & 255, (ref.objectNumber >> 16) & 255, ref.generationNumber & 255, (ref.generationNumber >> 8) & 255), te.encode('sAlT'))).slice(0, Math.min(key.length + 5, 16)) : key;
    if (data.length < 32 || data.length % 16) throw new PdfProblem('This PDF has a damaged lock and could not be opened.');
    try { return await aesDecrypt(k, data.slice(0, 16), data.slice(16)); } catch { throw new PdfProblem('This PDF could not be unlocked: a part of it did not decrypt. It may use a lock this tool does not handle, or it may be damaged.'); }
  });
  ctx.delete(info.ref); delete ctx.trailerInfo.Encrypt;
  const out = await doc.save({ useObjectStreams: true });
  return { bytes: out, pages: doc.getPageCount(), notes: [] };
}
