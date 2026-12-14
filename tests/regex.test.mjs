// The regex tester, cross-checked with Python for patterns that both flavours read the same way (Browser Tool Spec B-21 to B-23).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as rx from '../static/browser/regex-tester/logic.mjs';

const skip = spawnSync('python3', ['-V']).error && 'python3 is not installed';
const py = (code, input = '') => JSON.parse(spawnSync('python3', ['-I', '-c', code], { input, encoding: 'utf8', maxBuffer: 1 << 27 }).stdout);

test('the shared shape: open access, a helpful empty answer, a working example, and no crash on junk', async () => {
  const { meta, run } = rx;
  assert.equal(meta.access, 'open'); assert.equal(meta.id, 'regex-tester');
  const empty = await run({}); assert.equal(empty.ok, true); assert.deepEqual(empty.outputs, []);
  const s = await run(meta.sample); assert.equal(s.ok, true, s.summary); assert.ok(s.outputs.length);
  for (const junk of ['\u0000', '😀'.repeat(30), '%', '(', '{{', '$$$']) { const r = await run({ ...meta.sample, pattern: junk }); assert.equal(typeof r.ok, 'boolean', JSON.stringify(junk.slice(0, 4))); }
});

test('an empty match on characters outside the basic plane moves on by a whole character', () => {
  for (const flags of ['gu', 'gv']) assert.deepEqual(rx.regexJob({ pattern: 'x*', flags, text: '😀a😀' }).matches.map(m => m.index), [0, 2, 3, 5], flags);
});

test('regex tester: matches, spans and groups are the same as Python for portable patterns, flags and replacement work, and errors say what is wrong', { skip }, async () => {
  const cases = [['\\d+', 'a1 b22 c333'], ['[a-z]+@[a-z]+\\.com', 'x ann@site.com y bob@web.com'], ['(\\w+)\\s(\\w+)', 'hello world foo bar'], ['a*', 'baac'], ['^\\s*$', ''], ['(a)|(b)', 'abc'], ['\\bcat\\b', 'cat concat cat.'], ['(?:ab)+', 'ababab ab'], ['é+', 'caféé'], ['.', 'a\nb'], ['(\\d{3})-(\\d{4})', 'call 555-1234 or 555-9876']];
  const ref = py(`import re,json,sys; d=json.load(sys.stdin); print(json.dumps([[[m.start(),m.end(),m.group(0),list(m.groups())] for m in re.finditer(p,t)] for p,t in d]))`, JSON.stringify(cases));
  for (const [i, [pattern, text]] of cases.entries()) { const r = rx.regexJob({ pattern, flags: 'g', text }); assert.deepEqual(r.matches.map(m => [m.index, m.end, m.text, m.groups.map(g => g ?? null)]), ref[i], `/${pattern}/ on ${JSON.stringify(text)}`); }
  const named = rx.regexJob({ pattern: '(?<user>\\w+)@(?<host>\\w+)', flags: '', text: 'ann@site', replace: '$<host>:$<user>' }); assert.equal(named.matches.length, 1); assert.deepEqual(named.matches[0].named, { user: 'ann', host: 'site' }); assert.equal(named.replaced, 'site:ann');
  assert.equal(rx.regexJob({ pattern: 'a', flags: '', text: 'aaa' }).matches.length, 1, 'without g, only the first'); assert.equal(rx.regexJob({ pattern: 'A', flags: 'gi', text: 'aA' }).matches.length, 2); assert.equal(rx.regexJob({ pattern: '^b', flags: 'gm', text: 'a\nb' }).matches.length, 1); assert.equal(rx.regexJob({ pattern: 'a.b', flags: 's', text: 'a\nb' }).matches.length, 1);
  assert.equal(rx.regexJob({ pattern: '(\\d+)', flags: 'g', text: 'a1b22', replace: '<$1>' }).replaced, 'a<1>b<22>'); assert.equal(rx.regexJob({ pattern: 'a', flags: 'g', text: 'a'.repeat(1000) }).matches.length, 500); assert.equal(rx.regexJob({ pattern: 'a', flags: 'g', text: 'a'.repeat(1000) }).capped, true);
  assert.match(rx.regexJob({ pattern: '(', flags: 'g', text: 'x' }).error, /Unterminated group|parenthes/i); assert.match(rx.regexJob({ pattern: 'a', flags: 'gx', text: 'x' }).error, /"x" is not a flag/); assert.match(rx.regexJob({ pattern: '[z-a]', flags: '', text: 'x' }).error, /range/i);
  const r = await rx.run({ pattern: '(?<n>\\d+)', flags: 'g', text: 'a1 b22', replace: '#' }); assert.equal(r.summary, '2 matches.'); assert.equal(r.outputs.at(-1).value, 'a# b#'); assert.ok(r.outputs.some(o => o.label === '  n' && o.value === '22'));
  assert.equal((await rx.run({ pattern: 'zzz', flags: 'g', text: 'abc' })).summary, 'No matches.'); assert.match((await rx.run({ pattern: '(' , text: 'x' })).summary, /./); assert.match((await rx.run({ pattern: 'a'.repeat(3000), text: 'x' })).summary, /longer than 2000/); assert.match((await rx.run({ pattern: 'a', text: 'x'.repeat(300000) })).summary, /longer than 200,000/);
});

