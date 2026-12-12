// The HTTP "Basic" sign-in header: the user name and password joined by a colon and written in Base64. Both ways.
export const meta = { id: 'basic-auth-generator', access: 'secret', sample: { mode: 'make', user: 'ann', pass: 's3cret:pw', header: '' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'make', options: [['make', 'Make a header from a user and a password'], ['read', 'Read a header']] },
  { name: 'user', label: 'User name', type: 'text' }, { name: 'pass', label: 'Password', type: 'text', secret: true },
  { name: 'header', label: 'Header to read (the Base64 part, or the whole "Authorization: Basic …" line)', type: 'text' }] };
const utf8 = new TextEncoder(), un = new TextDecoder('utf-8', { fatal: true });
export function run({ mode = 'make', user = '', pass = '', header = '' } = {}) {
  if (mode === 'read') {
    const t = String(header).trim().replace(/^authorization:\s*/i, '').replace(/^basic\s+/i, '').replace(/\s+/g, ''); if (!t) return { ok: true, summary: 'Paste a header to read it.', outputs: [] };
    const core = t.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');   // padding is taken off and put back, so a header with or without it reads the same
    let text; try { if (core.length % 4 === 1) throw 0; text = un.decode(Uint8Array.from(atob(core + '='.repeat((4 - (core.length % 4)) % 4)), c => c.charCodeAt(0))); } catch { return { ok: false, summary: 'This is not a Base64 header that holds text. It should look like dXNlcjpwYXNz.' }; }
    const i = text.indexOf(':'); if (i < 0) return { ok: false, summary: 'There is no colon in the decoded text, so there is no user and password. A Basic header holds user:password.' };
    return { ok: true, summary: 'Read.', outputs: [{ label: 'User name', value: text.slice(0, i) }, { label: 'Password', value: text.slice(i + 1) }] };
  }
  if (!String(user).length && !String(pass).length) return { ok: true, summary: 'Write a user name and a password.', outputs: [] };
  if (String(user).includes(':')) return { ok: false, summary: 'A user name cannot contain a colon: the colon is what separates it from the password. (A password can.)' };
  const b = btoa(String.fromCharCode(...utf8.encode(`${user}:${pass}`)));
  return { ok: true, summary: 'Header made.', outputs: [{ label: 'Header', value: `Authorization: Basic ${b}` }, { label: 'Base64 part', value: b }, { label: 'curl', value: `curl -H 'Authorization: Basic ${b}' "$URL"` }], notes: ['Basic is not encryption: anyone who sees this header has the password. Only send it over https.'] };
}
