// One-time login codes (TOTP, the six digits an authenticator app shows, and HOTP), from a Base32 secret. RFC 4226 and RFC 6238. The secret never leaves this device.
import { hmac } from '../_shared/hashes.mjs';
export const meta = { id: 'otp-codes', access: 'secret', regenerate: true, sample: { secret: 'JBSWY3DPEHPK3PXP', digits: '6', period: '30', algo: 'sha1' }, inputs: [
  { name: 'secret', label: 'Secret (Base32)', type: 'text', secret: true, placeholder: 'for example JBSWY3DPEHPK3PXP' },
  { name: 'algo', label: 'Algorithm', type: 'select', default: 'sha1', options: [['sha1', 'SHA-1 (the usual one)'], ['sha256', 'SHA-256'], ['sha512', 'SHA-512']] },
  { name: 'digits', label: 'Digits', type: 'select', default: '6', options: ['6', '7', '8'] }, { name: 'period', label: 'Seconds per code', type: 'number', default: '30' },
  { name: 'at', label: 'At this time (optional, ISO date or seconds since 1970)', type: 'text', placeholder: 'leave empty for now' },
  { name: 'check', label: 'Check a code you were given (optional)', type: 'text', placeholder: 'the digits' },
  { name: 'issuer', label: 'For the app link: issuer and account', type: 'text', placeholder: 'Example:ann@example.com' }] };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Decode(text) {
  const t = String(text).toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, ''); if (!t) throw new Error('Write the secret. It is the Base32 text from the setup screen or QR code.');
  if (/[^A-Z2-7]/.test(t)) throw new Error('A Base32 secret has only the letters A to Z and the digits 2 to 7. This one has another character.');
  let bits = 0, value = 0; const out = []; for (const c of t) { value = (value << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  if (out.length < 10) throw new Error('This secret is too short to be real: a secret has at least 16 characters.'); return Uint8Array.from(out);
}
export function base32Encode(bytes) { let bits = 0, value = 0, out = ''; for (const b of bytes) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(value << (5 - bits)) & 31]; return out; }
export async function hotp(secret, counter, { digits = 6, algo = 'sha1' } = {}) {
  const msg = new Uint8Array(8); new DataView(msg.buffer).setBigUint64(0, BigInt(counter));
  const h = await hmac(algo, secret, msg), o = h[h.length - 1] & 15, bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export const totp = (secret, seconds, { period = 30, ...o } = {}) => hotp(secret, Math.floor(seconds / period), o);
export const parseTime = text => { const t = String(text).trim(); if (!t) return Date.now() / 1000; if (/^\d+(\.\d+)?$/.test(t)) return Number(t); const d = Date.parse(t); if (Number.isNaN(d)) throw new Error('The time is not a date. Write it like 2026-12-12T10:30:00Z, or as seconds since 1970.'); return d / 1000; };
export async function run({ secret = '', algo = 'sha1', digits = 6, period = 30, at = '', check = '', issuer = '' } = {}) {
  if (!String(secret).trim()) return { ok: true, summary: 'Write a secret to see its codes.', outputs: [] };
  let key, t; try { key = base32Decode(secret); t = parseTime(at); } catch (e) { return { ok: false, summary: e.message }; }
  const d = Number(digits), p = Math.round(Number(period)); if (!(p >= 1 && p <= 3600)) return { ok: false, summary: 'Seconds per code must be from 1 to 3600 (30 is usual).' };
  const o = { digits: d, algo }, step = Math.floor(t / p), left = p - (t % p);
  const [prev, now, next] = await Promise.all([hotp(key, step - 1, o), hotp(key, step, o), hotp(key, step + 1, o)]);
  const outputs = [{ label: 'Code now', value: now, note: `Changes in ${Math.ceil(left)} second${Math.ceil(left) === 1 ? '' : 's'}.` }, { label: 'Before', value: prev }, { label: 'Next', value: next }];
  let summary = 'Codes made.';
  if (String(check).trim()) { const c = String(check).replace(/\s/g, ''), hit = c === now ? 'now' : c === prev ? 'before' : c === next ? 'next' : null; summary = hit === 'now' ? 'The code is right for this time.' : hit ? `The code is the one from the ${hit === 'before' ? 'previous' : 'next'} period: it matches only if a small clock difference is allowed.` : 'The code does not match this time, the previous period or the next.'; outputs.unshift({ label: 'Your code', value: hit ? `${c} ✓ matches (${hit})` : `${c} ✗ no match` }); }
  if (String(issuer).trim()) { const label = encodeURIComponent(String(issuer).trim()).replace(/%3A/i, ':'), iss = String(issuer).includes(':') ? encodeURIComponent(String(issuer).split(':')[0]) : ''; outputs.push({ label: 'App link', value: `otpauth://totp/${label}?secret=${base32Encode(key)}${iss ? `&issuer=${iss}` : ''}${algo !== 'sha1' ? `&algorithm=${algo.toUpperCase()}` : ''}${d !== 6 ? `&digits=${d}` : ''}${p !== 30 ? `&period=${p}` : ''}`, note: 'Turn this into a QR code with the barcode tool to add it to an authenticator app. Treat it like the secret itself.' }); }
  return { ok: true, summary, outputs };
}
export const newSecret = (bytes = 20) => base32Encode(crypto.getRandomValues(new Uint8Array(bytes)));
