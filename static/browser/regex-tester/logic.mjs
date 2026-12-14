// Try a regular expression on some text: every match, its groups and its position, and what a replacement would give. This is JavaScript's flavour of regular expressions,
// which differs from PCRE, Python and others in small ways. The work runs in a background worker with a time limit, so a pattern that backtracks forever cannot freeze the page.
import { runInWorker } from '../_shared/worker-call.mjs';
export const meta = { id: 'regex-tester', access: 'open', sample: { pattern: '(?<user>[\\w.]+)@(?<host>[\\w.-]+\\.[a-z]{2,})', flags: 'gi', text: 'Write to ann@example.com or bob.smith@mail.example.org today.', replace: '$<user> at $<host>' }, inputs: [
  { name: 'pattern', label: 'Pattern (without the slashes)', type: 'text', placeholder: '\\d+' },
  { name: 'flags', label: 'Flags: g global, i ignore case, m multi-line, s dot matches newline, u unicode, y sticky', type: 'text', default: 'g' },
  { name: 'text', label: 'Text to search', type: 'textarea', rows: 6 },
  { name: 'replace', label: 'Replacement (optional): $1, $<name>, $& for the match', type: 'text' }] };
export const LIMITS = { text: 200000, pattern: 2000, matches: 500, ms: 2000 };
export function regexJob({ pattern, flags = '', text = '', replace = '' }) {   // plain, synchronous: runs in the worker or, without one, on the page
  const f = [...new Set(String(flags))].join('');
  if (!/^[dgimsuvy]*$/.test(f)) return { error: `"${f.replace(/[dgimsuvy]/g, '')}" is not a flag. The flags are d, g, i, m, s, u, v and y.` };
  let re; try { re = new RegExp(pattern, f.includes('g') || f.includes('y') ? f : f + 'g'); } catch (e) { return { error: e.message.replace(/^Invalid regular expression: /, '') }; }
  const matches = []; let m, lastIndex = -1;
  const global = f.includes('g'); re.lastIndex = 0;
  while ((m = re.exec(text)) !== null && matches.length < LIMITS.matches) {
    matches.push({ index: m.index, end: m.index + m[0].length, text: m[0], groups: [...m].slice(1).map(x => x ?? null), named: m.groups ? { ...m.groups } : null });
    if (!global) break;
    if (m[0] === '') re.lastIndex += /[uv]/.test(f) && text.codePointAt(re.lastIndex) > 0xFFFF ? 2 : 1;   // with u or v a step into the middle of a character goes back to its start, so step over all of it
    if (re.lastIndex > text.length) break;
  }
  let replaced = null; if (String(replace) !== '') { try { replaced = text.replace(new RegExp(pattern, f), replace); } catch (e) { return { error: e.message } } }
  return { matches, replaced, capped: matches.length >= LIMITS.matches };
}
export async function run(input = {}) {
  const { pattern = '', text = '' } = input;
  if (!String(pattern).length) return { ok: true, summary: 'Write a pattern to try on the text.', outputs: [] };
  if (String(pattern).length > LIMITS.pattern) return { ok: false, summary: `The pattern is longer than ${LIMITS.pattern} characters.` };
  if (String(text).length > LIMITS.text) return { ok: false, summary: `The text is longer than ${LIMITS.text.toLocaleString('en-US')} characters. Try a shorter piece.` };
  const job = runInWorker(new URL('./worker.mjs', import.meta.url), input, { fallback: async m => regexJob(m) });
  let timer; const limit = new Promise(res => { timer = setTimeout(() => { job.cancel(); res({ type: 'timeout' }); }, LIMITS.ms); });
  let r; try { r = await Promise.race([job, limit]); } catch (e) { return { ok: false, summary: e.message }; } finally { clearTimeout(timer); }
  if (r.type === 'timeout') return { ok: false, summary: `This took longer than ${LIMITS.ms / 1000} seconds, so it was stopped. A pattern with nested repeats, like (a+)+, can take exponential time on some text. Make it more specific.` };
  if (r.error) return { ok: false, summary: r.error };
  const out = [];
  r.matches.slice(0, 100).forEach((m, i) => {
    out.push({ label: `Match ${i + 1}`, value: m.text === '' ? '(empty)' : m.text, note: `at ${m.index}${m.end > m.index ? ' to ' + m.end : ''}` });
    m.groups.forEach((g, k) => out.push({ label: `  group ${k + 1}`, value: g === null ? '(did not take part)' : g === '' ? '(empty)' : g }));
    if (m.named) for (const [k, v] of Object.entries(m.named)) out.push({ label: `  ${k}`, value: v ?? '(did not take part)' });
  });
  if (r.replaced !== null && r.replaced !== undefined) out.push({ label: 'After replacing', value: r.replaced });
  return { ok: true, summary: r.matches.length ? `${r.matches.length}${r.capped ? '+' : ''} match${r.matches.length === 1 ? '' : 'es'}.` : 'No matches.', outputs: out, notes: r.capped ? [`Stopped at ${LIMITS.matches} matches.`] : [] };
}
