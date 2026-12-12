// Base64 of text, both ways. Text is read and written as UTF-8. Plain functions (Browser Tool Spec B-21).
export const meta = { id: 'base64-text', access: 'open', sample: { mode: 'encode', input: 'Hello, नमस्ते! ✓' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'encode', options: [['encode', 'Text to Base64'], ['decode', 'Base64 to text']] },
  { name: 'urlsafe', label: 'URL-safe form (- and _ instead of + and /, no = padding)', type: 'checkbox', default: false },
  { name: 'input', label: 'Input', type: 'textarea', rows: 6, placeholder: 'Type or paste here' }] };
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join(' ');
export const encode = (bytes, urlsafe = false) => { let s = btoa(String.fromCharCode(...bytes)); if (urlsafe) s = s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return s; };
export function decode(text) {   // accepts both alphabets, spaces and line breaks, and missing padding
  const t = String(text).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(t)) throw new Error('This is not Base64: it has a character Base64 does not use (it uses letters, digits, + and /, or - and _).');
  if (t.length % 4 === 1) throw new Error('This is not complete Base64: its length is not possible. A character may be missing.');
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), c => c.charCodeAt(0));
}
export function run({ mode = 'encode', urlsafe = false, input = '' } = {}) {
  if (!String(input).length) return { ok: true, summary: 'Write something to convert.', outputs: [] };
  if (mode === 'encode') { const bytes = new TextEncoder().encode(input), out = encode(bytes, urlsafe); return { ok: true, summary: `${bytes.length} bytes of text became ${out.length} characters.`, outputs: [{ label: 'Base64', value: out }] }; }
  let bytes; try { bytes = decode(input); } catch (e) { return { ok: false, summary: e.message }; }
  try { const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); return { ok: true, summary: `${bytes.length} bytes decoded.`, outputs: [{ label: 'Text', value: text }] }; }
  catch { return { ok: true, summary: `${bytes.length} bytes decoded, but they are not text.`, outputs: [{ label: 'Bytes (hex)', value: hex(bytes), note: 'The bytes are not valid UTF-8 text, so they could be a file or a binary value.' }] }; }
}
