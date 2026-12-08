// Site check: what anyone can learn about a domain. DNS records and email protection from public DNS-over-HTTPS services, and the
// registrar and expiry date from the registry (RDAP).
//   run(data, input)      reads what was found (input.found) and says what it means. It never goes to the network.
//   gather(domain, ...)   does the looking up. The page calls it only when "Look up" is pressed; the command line calls it on run.
// What a registry or DNS server sends back is someone else's text: it is only ever shown as text.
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
const TYPES = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 15: 'MX', 16: 'TXT', 28: 'AAAA', 257: 'CAA' };
// A domain name from what was typed: "https://Example.com/page" becomes "example.com". Addresses and numbers are refused.
export function domainOf(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return { error: 'Give a domain, for example example.com.' };
  if (/^[^/]*@/.test(raw)) return { error: 'That looks like an email address. Give only the part after @.' };
  let host;
  try { host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase().replace(/\.$/, ''); }
  catch { return { error: `"${cut(raw, 60)}" is not a domain name.` }; }
  if (!/^(?=.{4,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(host) || /\.(local|localhost|internal|lan|home|arpa)$/.test(host)) return { error: `"${cut(raw, 60)}" is not a public domain name.` };
  return { domain: host };
}
export async function gather(domain, { fetch: get = fetch, selector = '' } = {}) {
  const found = { domain, checked: new Date().toISOString(), records: {}, errors: [] };
  const json = async (url, options) => {
    const response = await get(url, { ...options, signal: AbortSignal.timeout(10000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`answered ${response.status}`);
    return response.json();
  };
  // edns_client_subnet=0.0.0.0/0 asks Google not to pass any part of your address on to the domain's own servers.
  const dns = async (name, type) => {
    try {
      const r = await json(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}&edns_client_subnet=0.0.0.0/0`);
      return { status: r.Status, secure: Boolean(r.AD), answers: (r.Answer ?? []).map(x => ({ type: TYPES[x.type] ?? String(x.type), data: String(x.data), ttl: x.TTL })) };
    } catch (e) { found.errors.push(`${type} ${name}: ${e.message}`); return null; }
  };
  const first = await dns(domain, 'A');
  if (!first) return found;
  found.secure = first.secure;
  if (first.status === 3) { found.missing = true; return found; }
  found.records.A = first.answers;
  await Promise.all(['AAAA', 'MX', 'TXT', 'NS', 'CAA'].map(async type => { found.records[type] = (await dns(domain, type))?.answers; }));
  // The name that is registered may be above the one asked about: walk up until a level has its own name servers.
  const labels = domain.split('.');
  let apex = domain;
  if (!found.records.NS?.some(x => x.type === 'NS')) for (let i = 1; i < labels.length - 1; i++) { const up = labels.slice(i).join('.'); if ((await dns(up, 'NS'))?.answers.some(x => x.type === 'NS')) { apex = up; break; } }
  found.apex = apex;
  found.dmarc = (await dns(`_dmarc.${domain}`, 'TXT'))?.answers;
  if (apex !== domain && !found.dmarc?.some(x => /v=DMARC1/i.test(x.data))) found.dmarc = (await dns(`_dmarc.${apex}`, 'TXT'))?.answers;
  if (/^[a-z0-9._-]{1,63}$/i.test(selector)) { found.selector = selector; found.dkim = (await dns(`${selector}._domainkey.${domain}`, 'TXT'))?.answers; }
  try {
    const r = await json(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`, { headers: { accept: 'application/dns-json' } });
    found.second = (r.Answer ?? []).filter(x => x.type === 1).map(x => String(x.data));
  } catch (e) { found.errors.push(`second opinion: ${e.message}`); }
  try {
    const parts = apex.split('.');
    for (let i = 0; i < Math.min(parts.length - 1, 3) && !found.registry; i++) {
      const name = parts.slice(i).join('.'), r = await json(`https://rdap.org/domain/${encodeURIComponent(name)}`);
      if (!r) continue;
      const date = action => r.events?.find(e => e.eventAction === action)?.eventDate;
      const registrar = r.entities?.find(e => e.roles?.includes('registrar'))?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3];
      found.registry = { name, registrar, registered: date('registration'), expires: date('expiration'), changed: date('last changed'), status: r.status ?? [] };
    }
  } catch (e) { found.errors.push(`registry: ${e.message}`); }
  return found;
}
const txt = list => (list ?? []).filter(x => x.type === 'TXT').map(x => x.data.replace(/"\s*"/g, '').replace(/^"|"$/g, ''));
const of = (list, type) => (list ?? []).filter(x => x.type === type).map(x => x.data);
const day = iso => String(iso ?? '').slice(0, 10);
export function run(data, input) {
  const { domain, error } = domainOf(input?.domain);
  if (error) return fail(input, error);
  const found = input?.found;
  const base = { ok: true, input: { domain: input.domain, selector: input.selector }, notes: [], slots: slots(input) };
  if (!found || typeof found !== 'object' || found.domain !== domain) return { ...base, summary: `Ready to look up ${domain}. Nothing has been sent yet.`, matches: [], view: { type: 'findings', ask: domain, findings: [], sections: [] } };
  const notes = (found.errors ?? []).slice(0, 5).map(e => `Could not check ${cut(e, 120)}.`);
  if (found.missing) return { ...base, ok: false, summary: `${domain} does not exist in DNS.`, matches: [], notes };
  if (!found.records?.A) return { ...base, ok: false, summary: `Could not look up ${domain}.`, matches: [], notes };
  const r = found.records, findings = [], say = (id, state, title, detail) => findings.push({ id, state, title, detail: cut(detail) });
  const addresses = [...of(r.A, 'A'), ...of(r.AAAA, 'AAAA')], alias = of(r.A, 'CNAME');
  if (addresses.length) say('address', 'ok', 'It points somewhere', `${alias.length ? `through ${alias.join(' then ')} to ` : ''}${addresses.slice(0, 4).join(', ')}${addresses.length > 4 ? ` and ${addresses.length - 4} more` : ''}`);
  else say('address', 'warn', 'No address', 'There is no A or AAAA record, so no website can load at this name.');
  const mx = of(r.MX, 'MX'), spf = txt(r.TXT).find(t => /^v=spf1\b/i.test(t)), dmarc = txt(found.dmarc).find(t => /^v=DMARC1/i.test(t));
  const receives = mx.length && !mx.every(m => /\s\.?$/.test(m));
  say('mail', receives ? 'ok' : '', receives ? 'It can receive email' : 'It does not receive email', receives ? mx.join(', ') : 'No mail server is listed.');
  if (r.TXT) say('spf', !spf ? 'warn' : /[~-]all\b/i.test(spf) || /redirect=/i.test(spf) ? 'ok' : 'warn', spf ? 'Senders are listed (SPF)' : 'No list of allowed senders (SPF)', spf ?? 'Without an SPF record, receivers cannot tell which servers may send for this domain.');
  if (found.dmarc) {
    const policy = /\bp=(\w+)/i.exec(dmarc ?? '')?.[1]?.toLowerCase();
    if (policy === 'reject' || policy === 'quarantine') say('dmarc', 'ok', 'Faked email is turned away (DMARC)', dmarc);
    else say('dmarc', 'warn', dmarc ? 'Faked email is only reported (DMARC)' : 'Email can be faked: no DMARC record', dmarc ?? 'Receivers are not told to refuse mail that pretends to be from this domain.');
  }
  if (found.selector) { const key = txt(found.dkim).find(t => /\bp=/.test(t)); say('dkim', key ? 'ok' : 'warn', key ? `Signing key found (DKIM, ${found.selector})` : `No signing key under "${found.selector}" (DKIM)`, key ?? 'Check the selector: the mail provider names it.'); }
  say('dnssec', found.secure ? 'ok' : '', found.secure ? 'DNS answers are signed (DNSSEC)' : 'DNS answers are not signed (DNSSEC)', found.secure ? 'The resolver verified them.' : 'Common, and fine for most sites.');
  if (r.CAA) { const caa = of(r.CAA, 'CAA'); say('caa', caa.length ? 'ok' : '', caa.length ? 'Certificate issuers are limited (CAA)' : 'Any issuer may make a certificate (no CAA)', caa.join(', ') || 'A CAA record would name who is allowed.'); }
  const reg = found.registry;
  if (reg?.expires) {
    const days = Math.floor((Date.parse(reg.expires) - Date.parse(found.checked)) / 86400000);
    say('expiry', days < 30 ? 'warn' : 'ok', days < 0 ? 'The registration has expired' : `Registered until ${day(reg.expires)}`, `${days < 0 ? `${-days} days ago` : `${days} days left`}${reg.registrar ? `, with ${reg.registrar}` : ''}`);
  }
  if (found.second?.length && of(r.A, 'A').length) {
    const same = [...found.second].sort().join() === [...of(r.A, 'A')].sort().join();
    say('spread', same ? 'ok' : '', same ? 'Google and Cloudflare agree' : 'Google and Cloudflare give different addresses', same ? 'Both return the same addresses.' : `Cloudflare says ${found.second.slice(0, 4).join(', ')}. Normal for large sites; just after a change it means it is still spreading.`);
  }
  const sections = [];
  const page = found.page, cert = found.cert;
  if (page) sections.push({ title: 'The page', rows: [['Address', page.url], ['Answered', page.status], ['Title', page.title], ['Description', page.description], ['Preview image', page.image], ['Language', page.language], ['Icon', page.icon]].filter(x => x[1]) });
  if (page?.headers?.length) sections.push({ title: 'Response headers', rows: page.headers });
  if (cert) {
    sections.push({ title: 'Certificate', rows: [['Issued to', cert.subject], ['Issued by', cert.issuer], ['Valid from', cert.from], ['Valid until', cert.to], ['Problem', cert.problem]].filter(x => x[1]) });
    const left = Math.floor((Date.parse(cert.to) - Date.parse(found.checked)) / 86400000);
    say('certificate', cert.problem || left < 14 ? 'warn' : 'ok', cert.problem ? 'The certificate has a problem' : `Certificate valid until ${day(cert.to)}`, cert.problem || `${left} days left, from ${cert.issuer}`);
  }
  const records = Object.entries(r).flatMap(([type, list]) => (list ?? []).filter(x => x.type === type).map(x => [type, cut(x.data), x.ttl]));
  for (const x of of(r.A, 'CNAME')) records.unshift(['CNAME', x]);
  if (records.length) sections.push({ title: 'DNS records', rows: records.map(x => [x[0], x[1]]).slice(0, 80) });
  if (reg) sections.push({ title: `Registration of ${reg.name}`, rows: [['Registrar', reg.registrar], ['Registered', day(reg.registered)], ['Changed', day(reg.changed)], ['Expires', day(reg.expires)], ['Status', reg.status.join(', ')]].filter(x => x[1]) });
  else notes.push('The registry gave no registration details (not every ending publishes them).');
  const warnings = findings.filter(f => f.state === 'warn').length;
  return { ...base, summary: `${domain}: ${warnings ? `${warnings} thing${warnings === 1 ? '' : 's'} to look at` : 'nothing to worry about'}`, matches: findings.map(f => ({ id: f.id, label: f.title, detail: f.detail })), notes, view: { type: 'findings', ask: domain, checked: found.checked, findings, sections } };
}
