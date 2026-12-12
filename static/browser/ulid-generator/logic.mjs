// ULIDs: 26-character, sortable identifiers made of a 48-bit time in milliseconds and 80 random bits, written in Crockford's base 32.
export const meta = { id: 'ulid-generator', access: 'open', regenerate: true, sample: { count: '3' }, inputs: [
  { name: 'count', label: 'How many', type: 'number', default: '5' },
  { name: 'lower', label: 'Lower case', type: 'checkbox', default: false },
  { name: 'look', label: 'Look inside a ULID (optional)', type: 'text', placeholder: 'paste a ULID to see when it was made' }] };
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function encodeTime(ms) { let n = BigInt(ms), s = ''; for (let i = 0; i < 10; i++) { s = ALPHABET[Number(n & 31n)] + s; n >>= 5n; } return s; }
export function encodeRandom(bytes) { let n = 0n; for (const b of bytes) n = (n << 8n) | BigInt(b); let s = ''; for (let i = 0; i < 16; i++) { s = ALPHABET[Number(n & 31n)] + s; n >>= 5n; } return s; }
export const ulid = (now = Date.now(), rnd = n => crypto.getRandomValues(new Uint8Array(n))) => encodeTime(now) + encodeRandom(rnd(10));
// Several in one millisecond: each is the one before plus one in its random part, so they still sort in the order they were made.
export function ulids(count, now = Date.now(), rnd) {
  const out = [ulid(now, rnd)];
  for (let i = 1; i < count; i++) { const prev = out[i - 1], head = prev.slice(0, 10); let digits = [...prev.slice(10)].map(c => ALPHABET.indexOf(c)), k = 15; while (k >= 0 && digits[k] === 31) { digits[k] = 0; k--; } if (k < 0) { out.push(ulid(now + 1, rnd)); continue; } digits[k]++; out.push(head + digits.map(d => ALPHABET[d]).join('')); }
  return out;
}
export function parseUlid(text) {
  const t = String(text).trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(t)) return null;
  if (t[0] > '7') return { overflow: true, ulid: t };
  let ms = 0n; for (const c of t.slice(0, 10)) ms = (ms << 5n) | BigInt(ALPHABET.indexOf(c));
  return { ulid: t, ms: Number(ms), time: new Date(Number(ms)), random: t.slice(10) };
}
export function run({ count = 5, lower = false, look = '' } = {}) {
  const outputs = [];
  if (String(look).trim()) {
    const p = parseUlid(look); if (!p) return { ok: false, summary: 'This is not a ULID. A ULID has 26 characters: the digits and the letters except I, L, O and U.' };
    if (p.overflow) return { ok: false, summary: 'The first character is above 7, so the time would be past the year 10889: this is not a valid ULID.' };
    outputs.push({ label: 'Looked at', value: p.ulid }, { label: 'Made at', value: p.time.toISOString() }, { label: 'Milliseconds', value: String(p.ms) }, { label: 'Random part', value: p.random });
  }
  const n = Math.min(100, Math.max(1, Math.round(Number(count)) || 1)), list = ulids(n);
  list.forEach((u, i) => outputs.push({ label: n > 1 ? `#${i + 1}` : 'ULID', value: lower ? u.toLowerCase() : u }));
  return { ok: true, summary: `${n} ULID${n === 1 ? '' : 's'}.`, outputs, notes: n > 1 ? ['Made in the same millisecond, they still sort in the order shown.'] : [] };
}
