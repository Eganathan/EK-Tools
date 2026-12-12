// UUIDs: random (v4), time-ordered (v7), time-based (v1), and name-based (v3 with MD5, v5 with SHA-1), plus a look inside any UUID. Plain functions (Browser Tool Spec B-21).
// The random parts come from the browser's secure generator; a test can pass in its own source of random bytes and its own clock.
import { md5, fromHex, toHex } from '../_shared/hashes.mjs';
export const meta = { id: 'uuid-generator', access: 'open', regenerate: true, sample: { version: '4', count: '3' }, inputs: [
  { name: 'version', label: 'Kind', type: 'select', default: '4', options: [['4', 'v4: random (the usual choice)'], ['7', 'v7: random, ordered by time (good for database keys)'], ['1', 'v1: time and a random node'], ['5', 'v5: from a name (SHA-1)'], ['3', 'v3: from a name (MD5)'], ['nil', 'Nil (all zeros)'], ['max', 'Max (all ones)']] },
  { name: 'count', label: 'How many', type: 'number', default: '5' },
  { name: 'namespace', label: 'For v3 and v5: namespace', type: 'select', default: 'dns', options: [['dns', 'DNS (a domain name)'], ['url', 'URL'], ['oid', 'OID'], ['x500', 'X.500'], ['custom', 'My own UUID, below']] },
  { name: 'custom', label: 'My own namespace UUID', type: 'text', placeholder: 'only if you chose "My own" above' },
  { name: 'name', label: 'For v3 and v5: the name', type: 'text', placeholder: 'for example example.com' },
  { name: 'upper', label: 'Capital letters', type: 'checkbox', default: false }, { name: 'plain', label: 'No hyphens', type: 'checkbox', default: false },
  { name: 'look', label: 'Look inside a UUID (optional)', type: 'text', placeholder: 'paste a UUID to see its version and time' }] };
export const NAMESPACES = { dns: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', url: '6ba7b811-9dad-11d1-80b4-00c04fd430c8', oid: '6ba7b812-9dad-11d1-80b4-00c04fd430c8', x500: '6ba7b814-9dad-11d1-80b4-00c04fd430c8' };
const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));
const format = bytes => { const h = toHex(bytes); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
const setBits = (b, version) => { b[6] = (b[6] & 0x0f) | (version << 4); b[8] = (b[8] & 0x3f) | 0x80; return b; };   // the version, and the "RFC 4122" variant
export const uuid4 = (rnd = randomBytes) => format(setBits(rnd(16), 4));
export function uuid7(now = Date.now(), rnd = randomBytes) {   // 48 bits of milliseconds since 1970, then random
  const b = rnd(16); let t = BigInt(now); for (let i = 5; i >= 0; i--) { b[i] = Number(t & 0xffn); t >>= 8n; } return format(setBits(b, 7));
}
export function uuid1(now = Date.now(), rnd = randomBytes) {   // 100-nanosecond steps since 1582-10-15, a random clock sequence and a random node with the multicast bit set (it is not a real MAC address)
  const t = BigInt(now) * 10000n + 0x01b21dd213814000n, b = rnd(16), hex = t.toString(16).padStart(16, '0');
  const out = fromHex(hex.slice(8) + hex.slice(4, 8) + hex.slice(0, 4) + '0000' + '000000000000'); out.set(b.slice(8, 10), 8); out.set(b.slice(10, 16), 10); out[10] |= 0x01;
  return format(setBits(out, 1));
}
export async function uuidFromName(version, namespace, name) {
  const ns = fromHex(String(namespace).replace(/-/g, '')), data = Uint8Array.from([...ns, ...new TextEncoder().encode(name)]);
  const digest = version === 3 ? md5(data) : new Uint8Array(await crypto.subtle.digest('SHA-1', data));
  return format(setBits(digest.slice(0, 16), version));
}
export function parseUuid(text) {
  const t = String(text).trim().replace(/^urn:uuid:/i, '').replace(/^\{|\}$/g, '').toLowerCase(), h = t.replace(/-/g, '');
  if (!/^[0-9a-f]{32}$/.test(h) || (t.includes('-') && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(t))) return null;
  const b = fromHex(h), version = b[6] >> 4, v = b[8] >> 4, variant = v < 8 ? 'NCS (old)' : v < 12 ? 'RFC 4122 / 9562 (standard)' : v < 14 ? 'Microsoft (old)' : 'reserved';
  const out = { uuid: format(b), version, variant, nil: h === '0'.repeat(32), max: h === 'f'.repeat(32) };
  if (version === 1) { const t100 = (BigInt('0x' + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8)) - 0x01b21dd213814000n) / 10000n; out.time = new Date(Number(t100)); }
  if (version === 7) out.time = new Date(Number(BigInt('0x' + h.slice(0, 12))));
  return out;
}
export async function run({ version = '4', count = 5, namespace = 'dns', custom = '', name = '', upper = false, plain = false, look = '' } = {}) {
  const outputs = [], notes = [];
  if (String(look).trim()) {
    const p = parseUuid(look); if (!p) return { ok: false, summary: 'This is not a UUID. A UUID has 32 hex digits, usually written 8-4-4-4-12 with hyphens.' };
    outputs.push({ label: 'Looked at', value: p.uuid }, { label: 'Version', value: p.nil ? 'nil (all zeros)' : p.max ? 'max (all ones)' : `${p.version}${[1, 3, 4, 5, 6, 7, 8].includes(p.version) ? '' : ' (not a defined version)'}` }, { label: 'Variant', value: p.variant });
    if (p.time) outputs.push({ label: 'Made at', value: p.time.toISOString() });
  }
  const n = Math.min(100, Math.max(1, Math.round(Number(count)) || 1)); if (Number(count) > 100) notes.push('At most 100 at a time.');
  let list;
  if (version === 'nil') list = ['00000000-0000-0000-0000-000000000000']; else if (version === 'max') list = ['ffffffff-ffff-ffff-ffff-ffffffffffff'];
  else if (version === '3' || version === '5') {
    if (!String(name).length) return outputs.length ? { ok: true, summary: 'Looked at.', outputs } : { ok: false, summary: 'Write the name to make a v3 or v5 UUID from. The same name and namespace always give the same UUID.' };
    let ns = NAMESPACES[namespace]; if (namespace === 'custom') { const p = parseUuid(custom); if (!p) return { ok: false, summary: 'The namespace is not a UUID. Write one, like 6ba7b810-9dad-11d1-80b4-00c04fd430c8.' }; ns = p.uuid; }
    list = [await uuidFromName(Number(version), ns, String(name))]; notes.push('A name always gives the same UUID, so only one is shown.');
  } else if (version === '7') { const base = Date.now(); list = Array.from({ length: n }, (_, i) => uuid7(base)); list.sort(); notes.push('Version 7 puts the time first, so these sort in the order they were made.'); }
  else if (version === '1') list = Array.from({ length: n }, () => uuid1()); else list = Array.from({ length: n }, () => uuid4());
  const fix = u => { let s = plain ? u.replace(/-/g, '') : u; return upper ? s.toUpperCase() : s; };
  list.forEach((u, i) => outputs.push({ label: list.length > 1 ? `#${i + 1}` : 'UUID', value: fix(u) }));
  return { ok: true, summary: `${list.length} UUID${list.length === 1 ? '' : 's'}.`, outputs, notes };
}
