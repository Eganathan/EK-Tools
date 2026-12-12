// An RSA key pair, made with the browser's own secure generator. Nothing is sent anywhere. Written as PEM (the public key as "PUBLIC KEY", the private key as "PRIVATE KEY"
// in PKCS#8), and the public key also as an SSH line and a fingerprint.
export const meta = { id: 'rsa-key-pair', access: 'secret', manual: true, action: 'Make a key pair', inputs: [
  { name: 'bits', label: 'Key size', type: 'select', default: '3072', options: [['2048', '2048 bits (common, fast)'], ['3072', '3072 bits (recommended)'], ['4096', '4096 bits (slow to make)']] },
  { name: 'use', label: 'Made for', type: 'select', default: 'sign', options: [['sign', 'Signing (RS256 tokens, SSH, certificates)'], ['encrypt', 'Encrypting (RSA-OAEP)']] },
  { name: 'comment', label: 'Comment for the SSH line (optional)', type: 'text', placeholder: 'ann@laptop' }] };
const wrap = (b64, label) => `-----BEGIN ${label}-----\n${b64.match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const mpint = bytes => { let i = 0; while (i < bytes.length - 1 && bytes[i] === 0) i++; let b = bytes.slice(i); if (b[0] & 0x80) b = Uint8Array.from([0, ...b]); return b; };
const sshString = bytes => Uint8Array.from([(bytes.length >>> 24) & 255, (bytes.length >>> 16) & 255, (bytes.length >>> 8) & 255, bytes.length & 255, ...bytes]);
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
export async function makeKeyPair(bits = 3072, use = 'sign', comment = '') {
  const alg = use === 'encrypt' ? { name: 'RSA-OAEP', hash: 'SHA-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const pair = await crypto.subtle.generateKey({ ...alg, modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]) }, true, use === 'encrypt' ? ['encrypt', 'decrypt'] : ['sign', 'verify']);
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey), pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey), jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const blob = Uint8Array.from([...sshString(new TextEncoder().encode('ssh-rsa')), ...sshString(mpint(unb64url(jwk.e))), ...sshString(mpint(unb64url(jwk.n)))]);
  const fp = new Uint8Array(await crypto.subtle.digest('SHA-256', blob));
  return { publicPem: wrap(b64(spki), 'PUBLIC KEY'), privatePem: wrap(b64(pkcs8), 'PRIVATE KEY'), ssh: `ssh-rsa ${b64(blob)}${comment ? ' ' + comment.replace(/\s+/g, '-') : ''}`, fingerprint: `SHA256:${b64(fp).replace(/=+$/, '')}`, bits };
}
export async function run({ bits = '3072', use = 'sign', comment = '' } = {}) {
  const n = Number(bits); if (![2048, 3072, 4096].includes(n)) return { ok: false, summary: 'Choose 2048, 3072 or 4096 bits.' };
  const k = await makeKeyPair(n, use, String(comment));
  return { ok: true, summary: `A ${n}-bit RSA key pair, made on this device.`, outputs: [{ label: 'Public key', value: k.publicPem }, { label: 'Private key', value: k.privatePem, note: 'Keep this secret. Anyone who has it can sign as you and read what is encrypted to you.' }, ...(use === 'sign' ? [{ label: 'SSH public key', value: k.ssh }, { label: 'Fingerprint', value: k.fingerprint }] : [])], notes: ['The private key was made by your browser and is shown only here. For a key that protects something valuable, such as a server or a signing identity, many people prefer to make it with ssh-keygen or openssl on their own machine and protect it with a passphrase.'] };
}
