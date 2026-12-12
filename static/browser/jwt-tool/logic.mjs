// Read, check and make JSON Web Tokens, using the browser's built-in cryptography (Web Crypto). A token is read on the device and never sent anywhere
// (Browser Tool Spec B-1). Plain functions on text (B-21).
const te = new TextEncoder(), td = new TextDecoder('utf-8', { fatal: true });
export const b64urlDecode = s => { if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('not base64url'); const p = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(p + '='.repeat((4 - (p.length % 4)) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
export const b64urlEncode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const json = part => JSON.parse(td.decode(b64urlDecode(part)));

export const ALGS = {
  HS256: { kind: 'hmac', hash: 'SHA-256' }, HS384: { kind: 'hmac', hash: 'SHA-384' }, HS512: { kind: 'hmac', hash: 'SHA-512' },
  RS256: { kind: 'rsa', hash: 'SHA-256' }, RS384: { kind: 'rsa', hash: 'SHA-384' }, RS512: { kind: 'rsa', hash: 'SHA-512' },
  PS256: { kind: 'pss', hash: 'SHA-256', salt: 32 }, PS384: { kind: 'pss', hash: 'SHA-384', salt: 48 }, PS512: { kind: 'pss', hash: 'SHA-512', salt: 64 },
  ES256: { kind: 'ec', hash: 'SHA-256', curve: 'P-256' }, ES384: { kind: 'ec', hash: 'SHA-384', curve: 'P-384' }, ES512: { kind: 'ec', hash: 'SHA-512', curve: 'P-521' },
};
const CLAIMS = { exp: 'Expires', iat: 'Issued', nbf: 'Not valid before' };
const rel = (seconds) => { const a = Math.abs(seconds), u = a >= 86400 ? [Math.floor(a / 86400), 'day'] : a >= 3600 ? [Math.floor(a / 3600), 'hour'] : a >= 60 ? [Math.floor(a / 60), 'minute'] : [Math.floor(a), 'second']; return `${u[0]} ${u[1]}${u[0] === 1 ? '' : 's'}`; };

// Split and read a token. Never throws: problems come back as messages that say what to do.
export function decodeJwt(token, now = Date.now()) {
  const text = String(token ?? '').trim().replace(/^Bearer\s+/i, ''), out = { ok: false, errors: [], warnings: [], times: [] };
  if (!text) { out.errors.push('Paste a token to read it.'); return out; }
  const parts = text.split('.');
  if (parts.length === 5) { out.errors.push('This looks like an encrypted token (JWE) with five parts. It cannot be read without the key, and this tool only reads signed tokens.'); return out; }
  if (parts.length !== 3) { out.errors.push(`A token has three parts separated by dots. This has ${parts.length}.`); return out; }
  try { out.header = json(parts[0]); } catch { out.errors.push('The first part is not a readable header. It should be base64url text holding JSON.'); }
  try { out.payload = json(parts[1]); } catch { out.errors.push('The second part is not a readable payload. It should be base64url text holding JSON.'); }
  if (out.errors.length) return out;
  out.parts = parts; out.signature = parts[2]; out.alg = out.header.alg; out.ok = true;
  if (!out.alg) out.warnings.push('The header has no "alg", so the signature cannot be checked.');
  else if (String(out.alg).toLowerCase() === 'none') out.warnings.push('This token is unsigned ("alg": "none"). Anyone could have written it: never trust what it says.');
  else if (!ALGS[out.alg]) out.warnings.push(`The algorithm "${out.alg}" is not supported here, so the signature cannot be checked.`);
  if (out.header.jku || out.header.x5u || out.header.jwk) out.warnings.push('The header points to where the key can be found. A server that fetches that key from the token itself can be fooled: only use keys you got by another route.');
  const sec = now / 1000;
  for (const [k, label] of Object.entries(CLAIMS)) {
    const v = out.payload?.[k]; if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) { out.times.push({ claim: k, label, value: v, iso: '', relative: 'not a number of seconds' }); continue; }
    const d = new Date(v * 1000), valid = !Number.isNaN(d.getTime()), iso = valid ? d.toISOString() : '';
    const diff = v - sec, when = k === 'exp' ? (diff < 0 ? `expired ${rel(diff)} ago` : `expires in ${rel(diff)}`) : k === 'nbf' ? (diff > 0 ? `not valid for another ${rel(diff)}` : `valid since ${rel(diff)} ago`) : (diff > 0 ? `${rel(diff)} in the future` : `${rel(diff)} ago`);
    out.times.push({ claim: k, label, value: v, iso, relative: valid ? when : 'not a date' });
    if (k === 'exp' && valid && diff < 0) out.warnings.push('This token has expired.'); if (k === 'nbf' && valid && diff > 0) out.warnings.push('This token is not valid yet.');
  }
  return out;
}

const pemToDer = pem => { const b = pem.replace(/-----(BEGIN|END)[^-]+-----/g, '').replace(/\s+/g, ''); return Uint8Array.from(atob(b), c => c.charCodeAt(0)); };
function importParams(alg) { const a = ALGS[alg]; return a.kind === 'hmac' ? { name: 'HMAC', hash: a.hash } : a.kind === 'rsa' ? { name: 'RSASSA-PKCS1-v1_5', hash: a.hash } : a.kind === 'pss' ? { name: 'RSA-PSS', hash: a.hash } : { name: 'ECDSA', namedCurve: a.curve }; }
const signParams = alg => { const a = ALGS[alg]; return a.kind === 'hmac' ? 'HMAC' : a.kind === 'rsa' ? 'RSASSA-PKCS1-v1_5' : a.kind === 'pss' ? { name: 'RSA-PSS', saltLength: a.salt } : { name: 'ECDSA', hash: a.hash }; };

// key: for HS tokens a secret (text, or base64url text if secretIsBase64); for the others a public key as PEM ("BEGIN PUBLIC KEY") or JWK JSON.
export async function importKey(alg, key, { secretIsBase64 = false } = {}, usage = 'verify') {
  const a = ALGS[alg]; if (!a) throw new Error(`The algorithm "${alg}" is not supported.`);
  const text = String(key ?? '');
  if (a.kind === 'hmac') {
    if (!text) throw new Error('Write the secret to check the signature.');
    let raw; try { raw = secretIsBase64 ? b64urlDecode(text.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) : te.encode(text); } catch { throw new Error('The secret is not valid base64.'); }
    return crypto.subtle.importKey('raw', raw, importParams(alg), false, [usage]);
  }
  if (usage === 'sign') throw new Error('This tool can only sign with the HS algorithms (a shared secret).');
  if (!text.trim()) throw new Error('Paste the public key (PEM or JWK) to check the signature.');
  try {
    if (text.trim().startsWith('{')) return await crypto.subtle.importKey('jwk', JSON.parse(text), importParams(alg), false, ['verify']);
    if (/BEGIN CERTIFICATE/.test(text)) throw new Error('cert');
    if (/BEGIN RSA PUBLIC KEY/.test(text)) throw new Error('pkcs1');
    return await crypto.subtle.importKey('spki', pemToDer(text), importParams(alg), false, ['verify']);
  } catch (e) {
    if (e.message === 'cert') throw new Error('That is a certificate. Paste the public key from it ("BEGIN PUBLIC KEY"), or use its JWK.');
    if (e.message === 'pkcs1') throw new Error('That key is in the older RSA format. Paste a "BEGIN PUBLIC KEY" key or a JWK.');
    throw new Error(`That key does not match ${alg}. For ${a.kind === 'ec' ? a.curve : 'RSA'} tokens paste a public key (PEM "BEGIN PUBLIC KEY", or JWK JSON) of the same type.`);
  }
}

// { valid: true|false|null, reason }. null means the signature could not be checked at all.
export async function verifyJwt(token, key, opts = {}) {
  const t = decodeJwt(token); if (!t.ok) return { valid: null, reason: t.errors[0] };
  const alg = t.alg;
  if (String(alg).toLowerCase() === 'none') return { valid: null, reason: 'The token is unsigned, so there is no signature to check.' };
  if (!ALGS[alg]) return { valid: null, reason: `The algorithm "${alg}" is not supported here.` };
  if (ALGS[alg].kind !== 'hmac' && /^\s*[^{\s-]/.test(String(key ?? '')) && !/BEGIN/.test(String(key))) return { valid: null, reason: 'Paste the public key as PEM ("BEGIN PUBLIC KEY") or JWK JSON.' };
  if (ALGS[alg].kind !== 'hmac' && /BEGIN (RSA |EC )?PRIVATE KEY/.test(String(key))) return { valid: null, reason: 'That is a private key. Paste the public key: a signature is checked with the public half.' };
  let k; try { k = await importKey(alg, key, opts, 'verify'); } catch (e) { return { valid: null, reason: e.message }; }
  let sig; try { sig = b64urlDecode(t.signature); } catch { return { valid: false, reason: 'The signature is not valid base64url.' }; }
  let ok; try { ok = await crypto.subtle.verify(signParams(alg), k, sig, te.encode(`${t.parts[0]}.${t.parts[1]}`)); } catch { return { valid: false, reason: 'The signature could not be checked with this key.' }; }
  const looksPublic = ALGS[alg].kind === 'hmac' && /BEGIN (RSA |EC )?PUBLIC KEY|BEGIN CERTIFICATE/.test(String(key));
  const warning = looksPublic ? 'This token uses a shared secret (HS), and the text you pasted looks like a public key. It was used as the secret text. A server that accepts a public key as an HS secret can be fooled: make sure yours only accepts the algorithm it expects.' : undefined;
  return ok ? { valid: true, reason: `The signature is valid for ${alg} with this key.`, warning } : { valid: false, reason: 'The signature does not match. The token was changed, or this is not the key it was signed with.' };
}

// Make a signed token from a header and a payload (objects or JSON text). Only HS256, HS384 and HS512 (a shared secret).
export async function signJwt(header, payload, secret, { secretIsBase64 = false } = {}) {
  const read = (v, name) => { if (typeof v !== 'string') return v; try { const o = JSON.parse(v); if (o === null || typeof o !== 'object' || Array.isArray(o)) throw 0; return o; } catch { throw new Error(`The ${name} must be a JSON object, like {"sub": "123"}.`); } };
  const h = { ...read(header, 'header') }, p = read(payload, 'payload');
  h.alg ??= 'HS256'; h.typ ??= 'JWT';
  if (!/^HS(256|384|512)$/.test(h.alg)) throw new Error('Only HS256, HS384 and HS512 can be made here, because they use a shared secret.');
  const key = await importKey(h.alg, secret, { secretIsBase64 }, 'sign');
  const body = `${b64urlEncode(te.encode(JSON.stringify(h)))}.${b64urlEncode(te.encode(JSON.stringify(p)))}`;
  return `${body}.${b64urlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', key, te.encode(body))))}`;
}
