// A simple, honest estimate of how hard a password is to guess. It finds the cheapest way to "explain" the password as pieces (a common password, a keyboard run,
// a sequence, a repeat, a year, or random characters) and counts the bits that costs, then turns bits into guesses and into times for four kinds of attacker.
// It is a heuristic, much simpler than the well-known zxcvbn. Its list of common passwords is short, so a long passphrase of ordinary words is NOT recognised as words and
// looks stronger than it is. The password stays on this device.
export const meta = { id: 'password-strength', access: 'secret', sample: { password: 'Summer2024!' }, inputs: [
  { name: 'password', label: 'Password', type: 'text', secret: true, placeholder: 'type it here: nothing is sent anywhere' }] };
const COMMON = 'password 123456 123456789 12345678 12345 1234567 1234567890 qwerty abc123 password1 111111 iloveyou admin welcome monkey login letmein dragon football baseball master sunshine princess shadow trustno1 000000 qazwsx passw0rd hello freedom whatever michael jennifer superman batman starwars cheese computer internet secret summer winter flower hunter soccer ranger harley thomas hockey jordan charlie matrix tigger pepper ginger buster killer andrew cookie liverpool ashley nicole jessica qwertyuiop asdfgh zxcvbn google apple orange banana london america lovely samsung hotdog nothing monday friday spring autumn mustang yankees chelsea arsenal changeme default guest root test user pass'.split(' ');
const RANK = new Map(COMMON.map((w, i) => [w, i + 1]));
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', 'abcdefghijklmnopqrstuvwxyz'], LEET = { '@': 'a', '4': 'a', '3': 'e', '1': 'l', '!': 'i', '0': 'o', '$': 's', '5': 's', '7': 't', '+': 't', '8': 'b' };
export const poolSize = pw => (/[a-z]/.test(pw) ? 26 : 0) + (/[A-Z]/.test(pw) ? 26 : 0) + (/\d/.test(pw) ? 10 : 0) + (/[ -\/:-@\[-`{-~]/.test(pw) ? 33 : 0) + (/[^\x00-\x7f]/.test(pw) ? 100 : 0) || 1;
const log2 = Math.log2;
function pieceBits(seg, pool) {   // the cheapest explanation of one piece, or null
  const low = seg.toLowerCase(), out = [];
  const caseBits = seg === low ? 0 : seg === seg.toUpperCase() ? 1 : seg === seg[0].toUpperCase() + seg.slice(1).toLowerCase() ? 1 : log2(seg.length) + 1;
  const plain = RANK.get(low); if (plain) out.push({ bits: log2(plain) + 1 + caseBits, kind: 'a very common password or word' });
  const unleet = [...low].map(c => LEET[c] ?? c).join(''), subs = [...low].filter(c => LEET[c]).length;
  if (subs && RANK.get(unleet)) out.push({ bits: log2(RANK.get(unleet)) + 1 + caseBits + Math.min(subs, 3), kind: 'a common word with look-alike symbols (like @ for a)' });
  if (seg.length >= 3) {
    if (new Set(seg).size === 1) out.push({ bits: log2(pool) + log2(seg.length), kind: 'the same character repeated' });
    for (const row of ROWS) for (const r of [row, [...row].reverse().join('')]) if (r.includes(low)) out.push({ bits: log2(30) + log2(seg.length), kind: row === ROWS[4] ? 'letters in alphabet order' : row === ROWS[3] ? 'digits in order' : 'a run along the keyboard' });
    const codes = [...seg].map(c => c.codePointAt(0)), step = codes[1] - codes[0];
    if (Math.abs(step) === 1 && codes.every((c, i) => i === 0 || c - codes[i - 1] === step)) out.push({ bits: log2(26) + 1 + log2(seg.length), kind: 'a sequence' });
    if (/^(19|20)\d\d$/.test(seg)) out.push({ bits: log2(120), kind: 'a year' });
    for (let b = 1; b <= seg.length / 2; b++) if (seg.length % b === 0 && seg.slice(0, b).repeat(seg.length / b) === seg && b > 0) { const blk = [...seg.slice(0, b)].length * log2(pool); out.push({ bits: Math.min(blk, 40) + log2(seg.length / b), kind: 'a short block repeated' }); break; }
  }
  if (/^\d{4}$/.test(seg) && !/^(19|20)/.test(seg)) out.push({ bits: log2(10000) - 0.5, kind: 'four digits' });
  return out.length ? out.reduce((a, b) => (a.bits <= b.bits ? a : b)) : null;
}
export function analyse(pw) {
  const chars = [...pw], n = chars.length, pool = poolSize(pw), best = Array(n + 1).fill(Infinity), from = Array(n + 1).fill(null); best[0] = 0;
  for (let j = 1; j <= n; j++) for (let i = 0; i < j; i++) {
    const seg = chars.slice(i, j).join(''), brute = { bits: (j - i) * log2(pool), kind: 'random characters' }, p = (j - i >= 2 ? pieceBits(seg, pool) : null) ?? brute, c = brute.bits < p.bits ? brute : p;
    if (best[i] + c.bits < best[j]) { best[j] = best[i] + c.bits; from[j] = { i, seg, ...c }; }
  }
  const parts = []; for (let j = n; j > 0; j = from[j].i) parts.unshift(from[j]);
  const merged = []; for (const p of parts) { const last = merged.at(-1); if (last && last.kind === 'random characters' && p.kind === 'random characters') { last.seg += p.seg; last.bits += p.bits; } else merged.push({ ...p }); }
  return { bits: n ? best[n] : 0, length: n, pool, parts: merged };
}
export const RATES = [['An online attack that is slowed down (100 guesses an hour)', 100 / 3600], ['An online attack with no limit (1,000 a second)', 1e3], ['A stolen database with a slow hash such as bcrypt (10,000 a second)', 1e4], ['A stolen database with a fast hash such as MD5 (10 billion a second)', 1e10]];
export function duration(seconds) {
  if (seconds < 1) return 'less than a second'; const u = [[60, 'second'], [60, 'minute'], [24, 'hour'], [30.44, 'day'], [12, 'month'], [100, 'year']]; let v = seconds, name = 'second';
  for (let i = 0; i < u.length; i++) { name = u[i][1]; if (v < u[i][0]) break; v /= u[i][0]; if (i === u.length - 1) return v < 1e3 ? `${Math.round(v)} centuries` : v < 1e6 ? 'thousands of centuries' : 'millions of centuries or more'; }
  const r = Math.round(v); return `${r} ${name}${r === 1 ? '' : 's'}`;
}
export const level = bits => (bits < 28 ? ['Very weak', 0] : bits < 40 ? ['Weak', 1] : bits < 60 ? ['Fair', 2] : bits < 80 ? ['Good', 3] : ['Strong', 4]);
export function run({ password = '' } = {}) {
  if (!String(password).length) return { ok: true, summary: 'Type a password to see how hard it is to guess.', outputs: [] };
  const a = analyse(String(password)), [label] = level(a.bits), guesses = 2 ** a.bits, notes = [], hasUpper = /[A-Z]/.test(password), hasSym = /[^A-Za-z0-9]/.test(password);
  if (a.length < 12) notes.push('Longer is the best single improvement: aim for 14 characters or more.');
  if (a.parts.some(p => p.kind !== 'random characters')) notes.push('Parts of it follow a pattern an attacker tries first (listed above). Replace those parts with random ones.');
  if (!/[^A-Za-z]/.test(password) && a.length >= 12 && !a.parts.some(p => p.kind.startsWith('a very common'))) notes.push('This is all letters. If it is made of ordinary words (a passphrase), it is weaker than the number shows, because this tool knows only a short list of words. Four or more random words are still a good choice.');
  if (!hasUpper && !hasSym && a.length < 16) notes.push('Mixing capitals, digits and symbols helps a little; length helps much more.');
  notes.push('Do not reuse a password. A password manager can make and keep a random one for each site.');
  return { ok: true, summary: `${label}: about ${Math.round(a.bits)} bits, which is roughly ${guesses < 1e6 ? Math.round(guesses).toLocaleString('en-US') : guesses.toExponential(1).replace('e+', ' × 10^')} guesses.`, outputs: [
    { label: 'How it was read', value: a.parts.map(p => `“${p.seg}”: ${p.kind}`).join('\n') },
    ...RATES.map(([name, rate]) => ({ label: name.split(' (')[0], value: `${duration(guesses / 2 / rate)} on average`, note: `(${name.match(/\((.*)\)/)?.[1] ?? ''})` })).map(o => ({ label: o.label, value: o.value }))], notes };
}
