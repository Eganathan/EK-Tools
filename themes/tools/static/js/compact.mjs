// Compact links: the data is deflated and written in base64url after #z= so a long report fits in a chat message.
// Reading one is guarded: a small link can expand to a huge text (a "decompression bomb"), so every limit below is enforced
// while reading, before anything reaches the page.
export const MAX_COMPACT_CHARS = 120_000;   // the #z= text itself
export const MAX_INFLATED_BYTES = 200_000;  // the most it may expand to
export const MAX_VALUE_CHARS = 30_000;      // the longest single value (one input) the page will take from an address

export function b64url(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64url(code) {
  const raw = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
export async function deflateText(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64url(new Uint8Array(await new Response(stream).arrayBuffer()));
}
export async function inflateText(code, maxBytes = MAX_INFLATED_BYTES) {
  if (String(code).length > MAX_COMPACT_CHARS) throw new Error('This compact link is too long to open.');
  const reader = new Blob([fromB64url(String(code))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    total += value.length;
    if (total > maxBytes) { await reader.cancel(); throw new Error('This compact link expands to more than the page will open.'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total); let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; }
  return new TextDecoder().decode(out);
}
// Cuts any value longer than the limit (in place) and says so.
export function limitParams(params, max = MAX_VALUE_CHARS) {
  const cut = [];
  for (const [key, value] of [...params]) if (value.length > max) { params.set(key, value.slice(0, max)); cut.push(key); }
  return cut.length ? `The address held more than ${max.toLocaleString('en-US')} characters for ${cut.join(', ')}; the rest was left out.` : '';
}
