// Encrypt and decrypt text with a password, using the browser's own cryptography. AES-256 in GCM mode (it also detects a wrong password or a changed text);
// the key comes from the password with PBKDF2-SHA-256 and 600,000 rounds. The result is one Base64 text that holds everything needed except the password:
//   "EK1" (3 bytes) + salt (16) + iv (12) + ciphertext and its 16-byte tag.   key = PBKDF2-HMAC-SHA-256(password as UTF-8, salt, 600000 rounds, 32 bytes)
// so any program can decrypt it (the tests decrypt with OpenSSL's AES through Node's crypto).
export const meta = { id: 'text-encryption', access: 'secret', manual: true, action: 'Encrypt or decrypt', sample: { mode: 'encrypt', password: 'correct horse battery staple', input: 'Meet at the old bridge at 6.' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'encrypt', options: [['encrypt', 'Encrypt text'], ['decrypt', 'Decrypt text']] },
  { name: 'password', label: 'Password', type: 'text', secret: true },
  { name: 'input', label: 'Text', type: 'textarea', rows: 6, placeholder: 'The text to encrypt, or the Base64 text to decrypt' }] };
export const ITERATIONS = 600000;
const MAGIC = new TextEncoder().encode('EK1');
const deriveKey = async (password, salt, iterations) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const b64 = bytes => btoa(String.fromCharCode(...bytes)), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export async function encryptText(plain, password, { salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iterations = ITERATIONS } = {}) {
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(password, salt, iterations), new TextEncoder().encode(plain)));
  return b64(Uint8Array.from([...MAGIC, ...salt, ...iv, ...ct]));
}
export async function decryptText(text, password, { iterations = ITERATIONS } = {}) {
  let bytes; try { bytes = unb64(String(text).replace(/\s+/g, '')); } catch { throw new Error('This is not Base64 text, so it was not made by this tool.'); }
  if (bytes.length < 3 + 16 + 12 + 16 || !MAGIC.every((b, i) => bytes[i] === b)) throw new Error('This text was not made by this tool, or it is cut short. It should start with RUsx (that is "EK1" in Base64).');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(19, 31) }, await deriveKey(password, bytes.slice(3, 19), iterations), bytes.slice(31))); }
  catch { throw new Error('This could not be decrypted: the password is wrong, or the text was changed.'); }
}
export async function run({ mode = 'encrypt', password = '', input = '' } = {}) {
  if (!String(input).length) return { ok: true, summary: 'Write the text first.', outputs: [] };
  if (!String(password).length) return { ok: false, summary: 'Write the password.' };
  try {
    if (mode === 'decrypt') return { ok: true, summary: 'Decrypted.', outputs: [{ label: 'Text', value: await decryptText(input, password) }] };
    return { ok: true, summary: 'Encrypted. Keep the password safe: without it the text cannot be read, by anyone.', outputs: [{ label: 'Encrypted text', value: await encryptText(input, password) }], notes: ['AES-256-GCM, key from your password with PBKDF2-SHA-256 and 600,000 rounds. A long password matters: anyone who has this text can try passwords at their leisure.'] };
  } catch (e) { return { ok: false, summary: e.message }; }
}
