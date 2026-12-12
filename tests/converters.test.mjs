// The text converters, checked against Python (base64, urllib, html, unicodedata, colorsys, int and format) on many inputs, and against known values (Browser Tool Spec B-21, B-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as b64 from '../static/browser/base64-text/logic.mjs';
import * as url from '../static/browser/url-encoder/logic.mjs';
import * as html from '../static/browser/html-entities/logic.mjs';
import * as kase from '../static/browser/case-converter/logic.mjs';
import * as slug from '../static/browser/slugify-text/logic.mjs';
import * as bin from '../static/browser/text-binary/logic.mjs';
import * as nato from '../static/browser/nato-alphabet/logic.mjs';
import * as uni from '../static/browser/unicode-text/logic.mjs';
import * as roman from '../static/browser/roman-numerals/logic.mjs';
import * as base from '../static/browser/base-converter/logic.mjs';
import * as color from '../static/browser/color-converter/logic.mjs';
import * as temp from '../static/browser/temperature-converter/logic.mjs';

const mods = { b64, url, html, kase, slug, bin, nato, uni, roman, base, color, temp };
const out = (m, input) => m.run(input).outputs?.map(o => o.value) ?? [];
const one = (m, input) => out(m, input)[0];
const skip = spawnSync('python3', ['-V']).error && 'python3 is not installed';
const py = code => JSON.parse(spawnSync('python3', ['-I', '-c', code], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);

test('every converter has the shared shape: meta with an id, an access label and inputs, a run that never throws, and a helpful answer for empty input', () => {
  for (const [name, m] of Object.entries(mods)) {
    assert.ok(m.meta.id && ['open', 'secret'].includes(m.meta.access) && m.meta.inputs.length, name);
    for (const i of m.meta.inputs) assert.ok(i.name && i.label && ['textarea', 'text', 'select', 'number', 'checkbox'].includes(i.type), `${name}.${i.name}`);
    const empty = m.run({}); assert.equal(empty.ok, true, `${name}: empty input is not an error`); assert.deepEqual(empty.outputs, [], name);
    for (const junk of ['\u0000', '😀'.repeat(50), 'a'.repeat(5000), '%', '&#;', '-0x', '$$$']) { let r; assert.doesNotThrow(() => { r = m.run({ ...m.meta.sample, input: junk }); }, `${name} with ${JSON.stringify(junk.slice(0, 6))}`); assert.equal(typeof r.ok, 'boolean'); }
    const s = m.run(m.meta.sample); assert.equal(s.ok, true, `${name}: its own example works`); assert.ok(s.outputs.length, name);
  }
});
test('Base64: the same as Python for random bytes in both alphabets, text with any script, missing padding and line breaks, and clear errors', { skip }, () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255;
  const cases = Array.from({ length: 60 }, (_, n) => Uint8Array.from({ length: n * 3 + (n % 4) }, rnd));
  const ref = py(`import base64,json; d=${JSON.stringify(cases.map(c => [...c]))}; print(json.dumps([[base64.b64encode(bytes(x)).decode(), base64.urlsafe_b64encode(bytes(x)).decode().rstrip('=')] for x in d]))`);
  cases.forEach((c, i) => { assert.equal(b64.encode(c), ref[i][0]); assert.equal(b64.encode(c, true), ref[i][1]); assert.deepEqual([...b64.decode(ref[i][0])], [...c]); assert.deepEqual([...b64.decode(ref[i][1])], [...c], 'URL-safe without padding'); });
  assert.equal(one(b64, { mode: 'encode', input: 'Hello, नमस्ते! ✓' }), Buffer.from('Hello, नमस्ते! ✓').toString('base64'), 'text in any script, as UTF-8');
  assert.equal(one(b64, { mode: 'decode', input: 'SGVs\nbG8' }), 'Hello', 'a line break and missing padding are fine');
  assert.equal(b64.run({ mode: 'decode', input: '/w==' }).outputs[0].label, 'Bytes (hex)', 'bytes that are not text are shown as hex');
  assert.match(b64.run({ mode: 'decode', input: 'a$b' }).summary, /not Base64/); assert.match(b64.run({ mode: 'decode', input: 'abcde' }).summary, /not complete/);
});
test('URL encoding: the same as Python for the unreserved set, decodes back, and a bad % sequence is explained', { skip }, () => {
  const samples = ['name=Ann & Bob/50% café', '日本語 ✓', "it's (a) test*!~", 'a b+c', '', '/path/to?x=1&y=2#z'];
  const ref = py(`import urllib.parse as u,json; print(json.dumps([u.quote(s, safe="-_.!~*'()") for s in ${JSON.stringify(samples)}]))`);
  samples.forEach((s, i) => { if (s) { assert.equal(one(url, { mode: 'encode', scope: 'part', input: s }), ref[i]); assert.equal(one(url, { mode: 'decode', scope: 'part', input: ref[i] }), s); } });
  assert.equal(one(url, { mode: 'encode', scope: 'whole', input: 'https://x.org/a b?q=é&r=1#top' }), 'https://x.org/a%20b?q=%C3%A9&r=1#top');
  assert.equal(one(url, { mode: 'decode', scope: 'part', input: 'a+b%20c' }), 'a b c'); assert.equal(one(url, { mode: 'decode', scope: 'whole', input: 'a+b%20c' }), 'a+b c');
  assert.match(url.run({ mode: 'decode', input: '%E0%A4%A' }).summary, /not valid percent-encoding/); assert.match(url.run({ mode: 'decode', input: '%' }).summary, /not valid/);
});
test('HTML entities: escapes the five characters, numbers every non-ASCII character on request, and unescapes numbers (like Python) and common names', { skip }, () => {
  assert.equal(one(html, { mode: 'escape', input: `<a href="x">Tom & Jerry's</a>` }), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
  assert.equal(one(html, { mode: 'escapeall', input: 'café 😀' }), 'caf&#233; &#128512;');
  const nums = ['&#169;', '&#xA9;', '&#x1F600;', '&#0;', '&#xD800;', '&#1114112;', '&amp;lt;', '&#65;&#66;'];
  const ref = py(`import html,json; print(json.dumps([html.unescape(s) for s in ${JSON.stringify(nums)}]))`);
  nums.forEach((s, i) => { if (!/#0;|#xD800|#1114112/.test(s)) assert.equal(html.unescapeHtml(s), ref[i], s); }); assert.equal(html.unescapeHtml('&#0;&#xD800;&#1114112;'), '���', 'impossible code points become the replacement character');
  assert.equal(html.unescapeHtml('&copy; &eacute;&hellip; &nbsp;|&lt;b&gt;'), '© é…  |<b>'); assert.equal(one(html, { mode: 'unescape', input: 'a &madeup; b' }), 'a &madeup; b'); assert.equal(html.run({ mode: 'unescape', input: 'a &madeup; b' }).notes.length, 1);
  for (const s of ['<script>alert(1)</script>', '"\'&<>', 'é😀 & ©']) assert.equal(html.unescapeHtml(html.escapeHtml(s)), s, 'escape then unescape returns the text');
});
test('case converter: every style, on words split at spaces, symbols, camelCase and acronyms', () => {
  assert.deepEqual(kase.words('HTTPServerError in user_profile-page.v2'), ['HTTP', 'Server', 'Error', 'in', 'user', 'profile', 'page', 'v', '2']);
  const get = t => Object.fromEntries(kase.run({ input: t }).outputs.map(o => [o.label, o.value]));
  const g = get('Hello big_world-Wide HTTPServer');
  assert.equal(g.camelCase, 'helloBigWorldWideHttpServer'); assert.equal(g.PascalCase, 'HelloBigWorldWideHttpServer'); assert.equal(g.snake_case, 'hello_big_world_wide_http_server'); assert.equal(g.CONSTANT_CASE, 'HELLO_BIG_WORLD_WIDE_HTTP_SERVER');
  assert.equal(g['kebab-case'], 'hello-big-world-wide-http-server'); assert.equal(g['Train-Case'], 'Hello-Big-World-Wide-Http-Server'); assert.equal(g['dot.case'], 'hello.big.world.wide.http.server'); assert.equal(g['path/case'], 'hello/big/world/wide/http/server');
  assert.equal(g['lower case'], 'hello big_world-wide httpserver'); assert.equal(g['UPPER CASE'], 'HELLO BIG_WORLD-WIDE HTTPSERVER');
  assert.equal(get('the end. next one! and so on?')['Sentence case'], 'The end. Next one! And so on?'); assert.equal(get('the lord of the rings')['Title Case'], 'The Lord Of The Rings');
  assert.equal(get('Hello World')['sWAP cASE'], 'hELLO wORLD'); assert.equal(get('hello')['aLtErNaTiNg'], 'hElLo'); assert.equal(get('ÉCOLE élève')['camelCase'], 'écoleÉlève', 'accented letters are letters');
  assert.equal(get('version2Beta')['snake_case'], 'version_2_beta');
});
test('slug: accents, ligatures and symbols, separators, a length limit that never ends on a separator', () => {
  assert.equal(slug.slugify('Crème brûlée & Café — 10 Tips for Naïve Users!'), 'creme-brulee-and-cafe-10-tips-for-naive-users');
  assert.equal(slug.slugify('Straße Œuvre Ærø', {}), 'strasse-oeuvre-aero'); assert.equal(slug.slugify('A  B--C', { sep: '_', lower: false }), 'A_B_C'); assert.equal(slug.slugify('a b', { sep: '' }), 'ab');
  assert.equal(slug.slugify('hello wonderful world', { max: 12 }), 'hello-wonder'); assert.equal(slug.slugify('hello wonderful world', { max: 6 }), 'hello', 'no dangling separator');
  assert.equal(slug.slugify('  ---  '), ''); assert.match(slug.run({ input: 'नमस्ते' }).summary, /Nothing left/); assert.match(slug.run({ input: 'नमस्ते x' }).notes[0] ?? 'none', /dropped|none/);
});
test('text and bytes: the same as Python in binary, hex, decimal and octal, with UTF-8, and a clear message for what is wrong', { skip }, () => {
  const texts = ['Hi', 'é', 'नमस्ते', '😀 ok', 'a\nb'];
  const ref = py(`import json; t=${JSON.stringify(texts)}; print(json.dumps([[' '.join(format(b,'08b') for b in s.encode()), ' '.join(format(b,'02x') for b in s.encode()), ' '.join(format(b,'03d') for b in s.encode()), ' '.join(format(b,'03o') for b in s.encode())] for s in t]))`);
  texts.forEach((t, i) => ['2', '16', '10', '8'].forEach((b, k) => { const enc = one(bin, { mode: 'to', base: b, input: t }); assert.equal(enc, ref[i][k], `${t} base ${b}`); assert.equal(one(bin, { mode: 'from', base: b, input: enc }), t, `back from base ${b}`); }));
  assert.equal(one(bin, { mode: 'from', base: '16', input: '48 69' }), 'Hi'); assert.equal(one(bin, { mode: 'from', base: '16', input: '0x48,0x69' }), 'Hi'); assert.equal(one(bin, { mode: 'from', base: '16', input: '4869' }), 'Hi', 'one long run is cut into bytes'); assert.equal(one(bin, { mode: 'from', base: '2', input: '0100100001101001' }), 'Hi');
  assert.match(bin.run({ mode: 'from', base: '2', input: '0102' }).summary, /not binary/); assert.match(bin.run({ mode: 'from', base: '10', input: '300' }).summary, /at most 255/); assert.match(bin.run({ mode: 'from', base: '16', input: 'ff fe' }).summary, /not valid UTF-8/);
});
test('NATO alphabet: letters, digits, spoken digits, marks, accents, and what is left out', () => {
  assert.equal(one(nato, { input: 'Ab-7' }), 'Alfa bravo Dash Seven'); assert.equal(one(nato, { input: 'A 1', spoken: true }), 'Alfa / Wun'); assert.equal(one(nato, { input: 'é' }), 'echo');
  assert.equal(nato.run({ input: 'ab☃' }).notes.length, 1); assert.deepEqual(nato.spell('Zz').map(p => p.word), ['Zulu', 'Zulu']); assert.equal(nato.run({ input: 'X' }).outputs[1].value, 'X X-ray');
});
test('Unicode: code points, UTF-8 and UTF-16 as Python sees them, the kind of each character, and building text back', { skip }, () => {
  const text = 'Aé₹😀́ ٣-\n';
  const ref = py(`import json,unicodedata as u; s=${JSON.stringify(text)}; print(json.dumps([[ord(c), c.encode('utf-8').hex(' ').upper(), c.encode('utf-16-be').hex(' ',2).upper(), u.category(c)] for c in s]))`);
  const rows = uni.inspect(text); assert.equal(rows.length, ref.length);
  const label = { Lu: 'capital letter', Ll: 'small letter', Sc: 'currency symbol', So: 'symbol', Mn: 'combining mark', Zs: 'space', Nd: 'digit', Pd: 'dash', Cc: 'control character', Lo: 'other letter' };
  ref.forEach(([cp, u8, u16, cat], i) => { assert.equal(rows[i].cp, cp); assert.equal(rows[i].utf8, u8); assert.equal(rows[i].utf16, u16.replace(/ (?=[0-9A-F]{2}( |$))/g, '')); assert.equal(rows[i].kind, label[cat] ?? rows[i].kind, `kind of U+${cp.toString(16)}`); });
  assert.equal(one(uni, { mode: 'build', input: 'U+1F600 U+0041 e9 \\u{20B9} &#x41;' }), '😀Aé₹A'); assert.match(uni.run({ mode: 'build', input: 'U+D800' }).summary, /not a valid code point/); assert.match(uni.run({ mode: 'build', input: 'zz' }).summary, /not a valid code point/);
  assert.match(uni.run({ input: 'a😀' }).summary, /2 characters, 5 bytes in UTF-8, 3 UTF-16 units/);
});
test('Roman numerals: every number from 1 to 3999 goes there and back, the known ones are right, and non-standard writing is refused with the right form', () => {
  for (let n = 1; n <= 3999; n++) assert.equal(roman.fromRoman(roman.toRoman(n)), n);
  assert.deepEqual([4, 9, 14, 40, 90, 400, 1994, 2026, 3999].map(roman.toRoman), ['IV', 'IX', 'XIV', 'XL', 'XC', 'CD', 'MCMXCIV', 'MMXXVI', 'MMMCMXCIX']);
  assert.match(roman.run({ input: 'IIII' }).summary, /not written the standard way. 4 is IV/); assert.match(roman.run({ input: 'VX' }).summary, /standard way/); assert.match(roman.run({ input: 'ABC' }).summary, /only the letters/);
  assert.match(roman.run({ input: '0' }).summary, /1 to 3999/); assert.match(roman.run({ input: '4000' }).summary, /1 to 3999/); assert.match(roman.run({ input: '-5' }).summary, /digits only/); assert.equal(one(roman, { input: ' mmxxvi ' }), '2026');
});
test('number bases: the same as Python for random numbers in every base from 2 to 36, with prefixes, signs and numbers far larger than 2^53', { skip }, () => {
  let seed = 99; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  const cases = Array.from({ length: 80 }, (_, i) => ({ n: (BigInt(rnd()) ** BigInt(1 + (i % 5))) * (i % 7 === 0 ? -1n : 1n), b: 2 + (i % 35) }));
  const ref = py(`import json; d=${JSON.stringify(cases.map(c => [c.n.toString(), c.b]))}
D='0123456789abcdefghijklmnopqrstuvwxyz'
def f(n,b):
    s='-' if n<0 else ''; n=abs(n); o=''
    while True:
        o=D[n%b]+o; n//=b
        if n==0: break
    return s+o
print(json.dumps([f(int(n),b) for n,b in d]))`);
  cases.forEach((c, i) => { assert.equal(base.format(c.n, c.b), ref[i]); assert.equal(base.parse(ref[i], c.b), c.n); });
  assert.equal(base.parse('0xFF', 16), 255n); assert.equal(base.parse('-0b101', 2), -5n); assert.equal(base.parse('1_000', 10), 1000n); assert.equal(base.parse('zz', 36), 1295n);
  const r = base.run({ input: '255', from: '10' }).outputs.map(o => o.value); assert.deepEqual(r, ['255', '11111111', '377', 'FF', '7V', '73']);
  assert.match(base.run({ input: '12', from: '2' }).summary, /"2" is not a digit in base 2/); assert.match(base.run({ input: 'g', from: '16' }).summary, /not a digit in base 16/); assert.ok(base.run({ input: '9'.repeat(40), from: '10' }).notes.length);
});
test('colour: known conversions, HSL the same as Python colorsys on random colours, formats, alpha, and WCAG contrast', { skip }, () => {
  const c = color.run({ input: '#3b82f6' }).outputs.map(o => o.value); assert.deepEqual(c.slice(0, 3), ['#3b82f6', 'rgb(59, 130, 246)', 'hsl(217.2, 91.2%, 59.8%)']);
  assert.deepEqual(color.parseColor('#abc'), { r: 170, g: 187, b: 204, a: 1 }); assert.deepEqual(color.parseColor('rgb(10 20 30 / 50%)'), { r: 10, g: 20, b: 30, a: 0.5 }); assert.deepEqual(color.parseColor('hsl(120, 100%, 25%)'), { r: 0, g: 128, b: 0, a: 1 });
  assert.deepEqual(color.parseColor('Teal'), { r: 0, g: 128, b: 128, a: 1 }); assert.equal(one(color, { input: '#11223380' }), '#11223380'); assert.equal(color.run({ input: 'rgba(0,0,0,.25)' }).outputs[0].value, '#00000040');
  assert.ok(Math.abs(color.contrast({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }) - 21) < 1e-9); assert.equal(color.run({ input: '#fff' }).outputs[3].value, '1.00 : 1, fails'); assert.match(color.run({ input: '#000' }).outputs[3].value, /21.00 : 1, passes AAA/);
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255;
  const cols = Array.from({ length: 300 }, () => ({ r: rnd(), g: rnd(), b: rnd() }));
  const ref = py(`import colorsys,json; d=${JSON.stringify(cols.map(c => [c.r, c.g, c.b]))}; print(json.dumps([[x*360, y*100, z*100] for x,z,y in (colorsys.rgb_to_hls(r/255,g/255,b/255) for r,g,b in d)]))`);
  const hueGap = (x, y) => { const d = Math.abs(x - y) % 360; return Math.min(d, 360 - d); };   // the shortest way round the colour wheel
  cols.forEach((col, i) => {
    const h = color.rgbToHsl(col), [rh, rs, rl] = ref[i];
    assert.ok(Math.abs(h.s - rs) < 0.06 && Math.abs(h.l - rl) < 0.06, `saturation and lightness of ${JSON.stringify(col)}: ${h.s}, ${h.l} against ${rs}, ${rl}`);
    if (rs > 0.5) assert.ok(hueGap(h.h, rh) < 0.06, `hue of ${JSON.stringify(col)}: ${h.h} against ${rh}`);   // a grey has no hue
    const back = color.hslToRgb(rh, rs, rl); assert.ok(Math.abs(back.r - col.r) <= 1 && Math.abs(back.g - col.g) <= 1 && Math.abs(back.b - col.b) <= 1, `round trip ${JSON.stringify(col)}`);
  });
  assert.match(color.run({ input: 'nonsense' }).summary, /not a colour I can read/); assert.match(color.run({ input: '#12' }).summary, /not a colour/);
});
test('temperature: the fixed points of every scale, both ways, and the limit of absolute zero', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  near(temp.convert(100, 'C', 'F'), 212); near(temp.convert(-40, 'C', 'F'), -40); near(temp.convert(0, 'K', 'C'), -273.15); near(temp.convert(0, 'C', 'K'), 273.15); near(temp.convert(98.6, 'F', 'C'), 37); near(temp.convert(100, 'C', 'Re'), 80); near(temp.convert(0, 'C', 'R'), 491.67); near(temp.convert(212, 'F', 'R'), 671.67);
  for (const u of ['C', 'F', 'K', 'R', 'Re']) for (const v of [0, 37.5, 300]) near(temp.convert(temp.convert(v, 'C', u), u, 'C'), v);
  assert.deepEqual(out(temp, { input: '37', unit: 'C' }), ['37 °C', '98.6 °F', '310.15 K', '558.27 °R', '29.6 °Ré']); assert.equal(one(temp, { input: '98.6°F', unit: 'F' }), '37 °C');
  assert.match(temp.run({ input: '-300', unit: 'C' }).summary, /below absolute zero/); assert.match(temp.run({ input: 'abc' }).summary, /as a number/); assert.equal(one(temp, { input: '21,5', unit: 'C' }), '21.5 °C', 'a decimal comma is fine');
});
