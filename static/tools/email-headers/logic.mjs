// Email header reader: paste the headers of a message ("Show original" or "View source" in a mail app) and read who sent it, whether
// the sender checks passed and where it waited. Nothing is looked up or sent anywhere.
// Header lines are written by whoever handled the message, and a sender can invent the lower ones. Only the top
// Authentication-Results line, added by the receiving server, is read as a verdict.
const MAX_CHARS = 30000;
// Optional text slots a model or person can fill: title, description, summary (a headline for people), legend (how to read it), note.
// Empty ones are left out, so the page shows no blank heading or gap.
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
const cut = (text, max = 300) => (String(text).length > max ? String(text).slice(0, max - 1) + '…' : String(text));
const domainIn = text => /@([a-z0-9.-]+\.[a-z]{2,})/i.exec(String(text ?? ''))?.[1]?.toLowerCase() ?? '';
// Two domains belong together when one is the other, or sits under it (mail.example.com and example.com).
const related = (a, b) => !a || !b || a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
const words = text => String(text).replace(/=\?utf-8\?b\?([a-z0-9+/=]+)\?=\s*/gi, (all, data) => { try { return new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0))); } catch { return all; } })
  .replace(/=\?utf-8\?q\?([^?]*)\?=\s*/gi, (all, data) => { try { return decodeURIComponent(data.replace(/_/g, ' ').replace(/%/g, '%25').replace(/=([0-9a-f]{2})/gi, '%$1')); } catch { return all; } });
const wait = seconds => (seconds < 60 ? `${seconds} s` : seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} h`);
export function run(data, input) {
  const text = String(input?.headers ?? '').replace(/\r/g, '').slice(0, MAX_CHARS);
  const headers = [];
  for (const line of text.replace(/^\n+/, '').split('\n')) {
    if (!line.trim()) { if (headers.length) break; continue; }
    const m = /^([A-Za-z0-9-]+):\s?(.*)$/.exec(line);
    if (m) headers.push([m[1].toLowerCase(), m[2]]);
    else if (headers.length) headers[headers.length - 1][1] += ` ${line.trim()}`;
  }
  const get = name => headers.find(h => h[0] === name)?.[1]?.trim() ?? '';
  const all = name => headers.filter(h => h[0] === name).map(h => h[1].trim());
  if (!get('from') && !all('received').length) return fail(input, 'Paste the message headers: the lines such as "From:", "Received:" and "Authentication-Results:".');
  const findings = [], say = (id, state, title, detail) => findings.push({ id, state, title, detail: cut(detail) });
  const from = words(get('from')), fromDomain = domainIn(from), bounce = domainIn(get('return-path')), reply = domainIn(get('reply-to'));
  const auth = get('authentication-results');
  for (const [id, name] of [['spf', 'SPF (was the server allowed to send)'], ['dkim', 'DKIM (is the signature intact)'], ['dmarc', 'DMARC (does it match the From address)']]) {
    const results = [...auth.matchAll(new RegExp(`\\b${id}=([a-z]+)`, 'gi'))].map(m => m[1].toLowerCase());
    const result = results.includes('pass') ? 'pass' : results[0] ?? (id === 'spf' ? /^(\w+)/.exec(get('received-spf'))?.[1]?.toLowerCase() : undefined);
    if (result) say(id, result === 'pass' ? 'ok' : 'warn', `${name}: ${result}`, auth ? `Reported by ${auth.split(';')[0].trim()}` : 'Reported in Received-SPF');
    else say(id, '', `${name}: not reported`, 'The receiving server wrote no result for this check.');
  }
  if (fromDomain && !related(fromDomain, bounce)) say('bounce', '', 'Sent through another domain', `From is ${fromDomain}, but bounces go to ${bounce}. Usual for newsletters and mail services.`);
  if (fromDomain && !related(fromDomain, reply)) say('reply', 'warn', 'Replies go somewhere else', `From is ${fromDomain}, but a reply goes to ${reply}. Check before you answer.`);
  const spam = get('x-spam-status') || get('x-spam-flag') || get('x-forefront-antispam-report');
  if (/^yes\b|SCL:[5-9]|SFV:SPM/i.test(spam)) say('spam', 'warn', 'Marked as spam on the way', spam);
  // Each server adds its line on top, so the journey is read from the bottom up.
  const hops = all('received').reverse().map(line => {
    const at = line.lastIndexOf(';'), time = at >= 0 ? Date.parse(line.slice(at + 1).replace(/\([^)]*\)/g, '').trim()) : NaN;
    return { from: /^from\s+([^\s;]+)/i.exec(line)?.[1] ?? '', by: /\bby\s+([^\s;]+)/i.exec(line)?.[1] ?? '', time };
  });
  let slowest = null, last = NaN;
  const route = hops.map((h, i) => {
    const gap = Number.isFinite(h.time) && Number.isFinite(last) ? Math.max(0, Math.round((h.time - last) / 1000)) : null;
    if (Number.isFinite(h.time)) last = h.time;
    if (gap !== null && (!slowest || gap > slowest.gap)) slowest = { gap, n: i + 1, by: h.by };
    return [`${i + 1}. ${cut(h.by || h.from || 'unknown', 80)}`, `${h.from ? `from ${cut(h.from, 80)}` : ''}${gap === null ? '' : `${h.from ? ', ' : ''}after ${wait(gap)}`}`];
  });
  if (slowest && slowest.gap >= 60) say('delay', slowest.gap >= 600 ? 'warn' : '', `It waited ${wait(slowest.gap)}`, `Before step ${slowest.n}, ${slowest.by}.`);
  const signed = [...new Set(all('dkim-signature').map(v => /\bd=([^;\s]+)/.exec(v)?.[1]).filter(Boolean))];
  const about = [['From', from], ['Subject', words(get('subject'))], ['Date', get('date')], ['Bounces to', get('return-path')], ['Reply-To', words(get('reply-to'))], ['Signed by', signed.join(', ')], ['Sent with', get('x-mailer') || get('user-agent')], ['Unsubscribe', get('list-unsubscribe') ? 'offered' : '']].filter(r => r[1]).map(([k, v]) => [k, cut(v)]);
  const sections = [{ title: 'The message', rows: about }, ...(route.length ? [{ title: 'Route, first server first', rows: route.slice(0, 30) }] : [])];
  const warnings = findings.filter(f => f.state === 'warn').length;
  const passed = ['spf', 'dkim', 'dmarc'].filter(id => findings.find(f => f.id === id)?.state === 'ok').length;
  const notes = auth ? [] : ['No Authentication-Results line: copy the full original message headers to see the sender checks.'];
  return { ok: true, input, summary: `${passed} of 3 sender checks passed${warnings ? `; ${warnings} thing${warnings === 1 ? '' : 's'} to look at` : ''}`, matches: findings.map(f => ({ id: f.id, label: f.title, detail: f.detail })), notes, slots: slots(input), view: { type: 'findings', findings, sections } };
}
