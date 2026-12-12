// A hash cannot be turned back into what it came from, and cannot be named for certain: this only says what a value LOOKS like, from its length, its
// characters and any prefix it carries. Plain functions on text (Browser Tool Spec B-21).
const HEX = /^[0-9a-f]+$/i;
const byLength = {
  8: [['CRC-32', 'a checksum, not a security hash'], ['Adler-32', 'a checksum, not a security hash']],
  16: [['MySQL (old, before 4.1)', ''], ['Half of an MD5 or NTLM hash', 'some systems keep only 16 hex characters']],
  32: [['MD5', 'also the most common guess'], ['NTLM', 'a Windows password hash, no salt'], ['MD4', ''], ['LM', 'a very old Windows hash'], ['HMAC-MD5', 'if a key was used']],
  40: [['SHA-1', 'also the most common guess'], ['RIPEMD-160', ''], ['HMAC-SHA-1', 'if a key was used']],
  56: [['SHA-224', ''], ['SHA3-224', ''], ['SHA-512/224', '']],
  64: [['SHA-256', 'also the most common guess'], ['SHA3-256', ''], ['BLAKE2s-256', ''], ['HMAC-SHA-256', 'if a key was used']],
  96: [['SHA-384', ''], ['SHA3-384', '']],
  128: [['SHA-512', 'also the most common guess'], ['SHA3-512', ''], ['Whirlpool', ''], ['BLAKE2b-512', '']],
};
const base64Bytes = { 24: ['MD5', 16], 28: ['SHA-1', 20], 44: ['SHA-256', 32], 64: ['SHA-384', 48], 88: ['SHA-512', 64] };
const prefixes = [
  [/^\$2[abxy]\$\d\d\$[./A-Za-z0-9]{53}$/, 'bcrypt', 'a slow password hash, the salt and the cost are inside the text'],
  [/^\$argon2(id|i|d)\$/, 'Argon2', 'a modern slow password hash'],
  [/^\$1\$[^$]{0,8}\$[./A-Za-z0-9]{22}$/, 'MD5-crypt', 'an old Unix password hash'],
  [/^\$5\$/, 'SHA-256-crypt', 'a Unix password hash'],
  [/^\$6\$/, 'SHA-512-crypt', 'a Unix password hash'],
  [/^\$apr1\$/, 'Apache MD5 (apr1)', 'an htpasswd hash'],
  [/^\$[PH]\$[./A-Za-z0-9]{31}$/, 'phpass (WordPress, phpBB)', 'a PHP password hash'],
  [/^\$(pbkdf2(-sha\d+)?|scrypt|7)\$/, 'PBKDF2 or scrypt', 'a slow password hash'],
  [/^pbkdf2_sha256\$\d+\$/, 'Django PBKDF2-SHA256', 'a Django password hash'],
  [/^\{SHA\}[A-Za-z0-9+/]{27}=$/, 'LDAP SHA-1', 'a base64 SHA-1'],
  [/^\*[0-9A-F]{40}$/, 'MySQL 4.1 and later', 'the SHA-1 of a SHA-1'],
];
export function identify(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  for (const [re, name, note] of prefixes) if (re.test(text)) return { text, kind: 'password hash', candidates: [{ name, note }], note: 'The salt and settings are part of the text. To check a password against it, use the matching tool, for example Bcrypt.' };
  if (/^[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*$/.test(text) && text.startsWith('eyJ')) return { text, kind: 'token', candidates: [{ name: 'JWT', note: 'a signed token, not a hash' }], note: 'Open it in the JWT tool to read it.' };
  if (HEX.test(text) && byLength[text.length]) return { text, kind: 'hash', candidates: byLength[text.length].map(([name, note]) => ({ name, note })), note: 'Only the length and the characters are known, so these are guesses. A hash cannot be reversed.' };
  if (HEX.test(text)) return { text, kind: 'unknown', candidates: [], note: `${text.length} hex characters does not match a common hash.` };
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(text) && base64Bytes[text.length]) { const [name, n] = base64Bytes[text.length]; return { text, kind: 'hash', candidates: [{ name: `${name}, written in base64`, note: `${n} bytes` }], note: 'Only the length and the characters are known. Convert it to hex to compare it with other tools.' }; }
  return { text, kind: 'unknown', candidates: [], note: 'This does not look like a hash I know. It may be a password, a token, a different encoding or a hash with a prefix I do not list.' };
}
