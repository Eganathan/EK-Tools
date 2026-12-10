// What a scanned code holds, in plain words: a link, Wi-Fi details, an e-mail address, a phone number, a place, a contact, or text.
const unesc = s => s.replace(/\\([\;,:"])/g, '$1');
export function parseWifi(text) {
  const m = /^WIFI:(.*)$/i.exec(text.trim()); if (!m) return null;
  const fields = {}; let cur = '', key = null, esc = false;
  for (const ch of m[1]) {
    if (esc) { cur += ch; esc = false; continue; }
    if (ch === '\\') { cur += ch; esc = true; continue; }
    if (ch === ':' && key === null) { key = cur; cur = ''; continue; }
    if (ch === ';') { if (key !== null) fields[key.toUpperCase()] = unesc(cur); key = null; cur = ''; continue; }
    cur += ch;
  }
  if (!fields.S) return null;
  return { network: fields.S, password: fields.P ?? '', security: fields.T ? fields.T.toUpperCase() : 'nopass', hidden: String(fields.H).toLowerCase() === 'true' };
}
export function classify(raw) {
  const text = String(raw ?? '').trim();
  if (/^https?:\/\/\S+$/i.test(text)) { let host = ''; try { host = new URL(text).hostname; } catch { /* not a valid address */ } return { kind: 'link', label: 'Web link', detail: host, href: text }; }
  const wifi = parseWifi(text); if (wifi) return { kind: 'wifi', label: 'Wi-Fi network', detail: wifi.network, wifi };
  if (/^mailto:/i.test(text)) return { kind: 'email', label: 'E-mail address', detail: text.replace(/^mailto:/i, '').split('?')[0] };
  if (/^tel:/i.test(text)) return { kind: 'phone', label: 'Phone number', detail: text.replace(/^tel:/i, '') };
  if (/^smsto?:/i.test(text)) return { kind: 'sms', label: 'Text message', detail: text.replace(/^smsto?:/i, '').split(':')[0] };
  if (/^geo:/i.test(text)) return { kind: 'place', label: 'Place', detail: text.replace(/^geo:/i, '').split('?')[0] };
  if (/^BEGIN:VCARD/i.test(text)) { const fn = /^FN:(.*)$/im.exec(text); return { kind: 'contact', label: 'Contact card', detail: fn ? fn[1].trim() : '' }; }
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(text)) return { kind: 'other-link', label: 'Link to an app or other address', detail: text.split('://')[0] };
  return { kind: 'text', label: 'Text', detail: '' };
}
