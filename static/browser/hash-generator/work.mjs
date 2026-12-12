// The hashing job of the hash generator: every hash of some bytes, with progress. A plain function, used by the worker, by the page when there is no worker,
// and by the tests. `message`: { bytes (a Uint8Array or an ArrayBuffer), key (text, for HMAC), ntlmOf (the text, for NTLM) }.
import { ALGORITHMS, hmac, ntlm, crc32, toHex, utf8 } from '../_shared/hashes.mjs';
export async function hashAll({ bytes, key = '', ntlmOf = null }, onProgress) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), rows = [], total = ALGORITHMS.length + 1;
  for (const [i, a] of ALGORITHMS.entries()) {
    onProgress?.({ label: a.label, fraction: i / total });
    await new Promise(r => setTimeout(r, 0));   // lets a progress message out between algorithms
    rows.push({ label: key ? `HMAC-${a.label}` : a.label, hex: toHex(key ? await hmac(a.id, utf8(key), data) : await a.fn(data)) });
  }
  if (!key) { rows.push({ label: 'CRC-32', hex: crc32(data).toString(16).padStart(8, '0') }); if (ntlmOf !== null) rows.push({ label: 'NTLM', hex: toHex(ntlm(ntlmOf)) }); }
  return { rows };
}
