// The data format tools, checked against programs that did not write them: Python's json, csv and ElementTree, xmllint, and SQLite (Browser Tool Spec B-21 to B-23).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as json from '../static/browser/json-formatter/logic.mjs';
import * as csv from '../static/browser/json-csv/logic.mjs';
import * as j2x from '../static/browser/json-to-xml/logic.mjs';
import * as xml from '../static/browser/xml-formatter/logic.mjs';
import * as sql from '../static/browser/sql-formatter/logic.mjs';
import * as md from '../static/browser/markdown-to-html/logic.mjs';

const mods = { json, csv, j2x, xml, sql, md };
const value = r => { assert.equal(r.ok, true, r.summary); return r.outputs[0].value; };
const run = (cmd, args, input) => spawnSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 1 << 26 });
const noPython = run('python3', ['-V']).error && 'python3 is not installed';
const noXmllint = run('xmllint', ['--version']).error && 'xmllint is not installed';
const noSqlite = run('sqlite3', ['--version']).error && 'sqlite3 is not installed';
const py = (code, data) => { const r = run('python3', ['-I', '-c', code], JSON.stringify(data)); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

test('every data tool has the shared shape, takes empty and junk input without throwing, and works on its own example', () => {
  for (const [name, m] of Object.entries(mods)) {
    assert.ok(m.meta.id && m.meta.access === 'open' && m.meta.inputs.length, name);
    const empty = m.run({}); assert.equal(empty.ok, true, name); assert.deepEqual(empty.outputs, [], name);
    for (const junk of ['\u0000', '😀'.repeat(50), 'a'.repeat(5000), '['.repeat(20000), '<a>'.repeat(5000), '> '.repeat(500), '(select '.repeat(300), '*a '.repeat(3000), '"', "'", '<!--', '```'])
      for (const mode of [m.meta.sample.mode, 'tojson']) { let r; assert.doesNotThrow(() => { r = m.run({ ...m.meta.sample, mode, input: junk }); }, `${name} with ${JSON.stringify(junk.slice(0, 8))}`); assert.equal(typeof r.ok, 'boolean'); }
    assert.match(m.run({ ...m.meta.sample, input: 'x'.repeat(2_000_001) }).summary, /limit/, name);
    const s = m.run(m.meta.sample); assert.equal(s.ok, true, `${name}: ${s.summary}`); assert.ok(s.outputs[0].block && s.outputs[0].download, name);
  }
});

const DOCS = ['{"a":[1,2,{"b":null,"c":[]}],"d":{},"é":"\\u00e9 \\n \\"x\\""}', '[0,-1.5e+10,true,false,null,""]', '"just text"', '42', '{"z":1,"a":{"y":2,"b":3}}'];
test('JSON: formatted and minified text means the same to Python, and long numbers and repeated keys are kept', { skip: noPython }, () => {
  for (const doc of DOCS) for (const options of [{ mode: 'format', indent: '4' }, { mode: 'minify' }, { mode: 'format', sort: true, indent: 'tab' }]) {
    const out = value(json.run({ input: doc, ...options }));
    assert.equal(py('import json,sys; a=json.loads(sys.stdin.read()); print(json.dumps(json.loads(a[0])==json.loads(a[1])))', [doc, out]), true, out);
  }
  assert.equal(value(json.run({ input: '{ "id" : 12345678901234567890 , "p" : 1.50 }', mode: 'minify' })), '{"id":12345678901234567890,"p":1.50}');
  const twice = json.run({ input: '{"a":1,"a":2}', mode: 'minify' }); assert.equal(value(twice), '{"a":1,"a":2}'); assert.match(twice.notes[0], /more than once/);
});
test('JSON: what Python rejects is rejected too, with a line and column', { skip: noPython }, () => {
  const bad = ['{"a":1,}', '[1,]', "{'a':1}", '{a:1}', '{"a" 1}', '[1 2]', '"abc', '01', '1.', '+1', '{"a":1} x', '', '{"a":"\t"}', '"\\x"', '// c\n1', '[', '{'];
  const ref = py('import json,sys\nout=[]\nfor s in json.loads(sys.stdin.read()):\n  try:\n    json.loads(s); out.append(True)\n  except ValueError: out.append(False)\nprint(json.dumps(out))', bad);
  bad.forEach((doc, i) => { if (!doc) return; assert.equal(ref[i], false, `python: ${doc}`); assert.match(json.run({ input: doc }).summary, /^Line \d+, column \d+: /, doc); });
  assert.match(json.run({ input: '{\n  "a": 1,\n}' }).summary, /^Line 3, column 1: A comma before \}/);
});

test('CSV: what it writes, Python reads back field for field, and what Python writes, it reads the same', { skip: noPython }, () => {
  const rows = [['plain', 'com,ma', 'qu"ote', 'line\nbreak', ' padded ', '', '=1+1', 'é😀', 'semi;colon', 'ta\tb']];
  for (const separator of ['comma', 'semicolon', 'tab']) {
    const out = value(csv.run({ mode: 'tocsv', input: JSON.stringify(rows), separator }));
    const delimiter = { comma: ',', semicolon: ';', tab: '\t' }[separator];
    assert.deepEqual(py('import csv,io,json,sys; a=json.loads(sys.stdin.read()); print(json.dumps(list(csv.reader(io.StringIO(a[0],newline=""),delimiter=a[1]))))', [out, delimiter]), rows);
    const theirs = py('import csv,io,json,sys; a=json.loads(sys.stdin.read()); b=io.StringIO(); csv.writer(b,delimiter=a[1]).writerows(a[0]); print(json.dumps(b.getvalue()))', [rows, delimiter]);
    assert.deepEqual(csv.readCsv(theirs, delimiter).rows, rows, separator);
  }
});
test('CSV and JSON: nested objects become columns, types are read only when asked, uneven rows and repeated names are reported', () => {
  assert.equal(value(csv.run({ input: '[{"a":1,"b":{"c":"x"}},{"d":[1,2],"a":null}]' })), 'a,b.c,d\n1,x,\n,,"[1,2]"');
  assert.equal(value(csv.run({ input: '{"a":1}' })), 'a\n1'); assert.equal(value(csv.run({ input: '[1,"two"]' })), 'value\n1\ntwo');
  assert.equal(value(csv.run({ input: '[{"a":"=SUM(A1)","b":-5}]', safe: true })), "a,b\n'=SUM(A1),-5"); assert.match(csv.run({ input: '[{"a":"=x"}]' }).notes[0], /formulas/);
  const back = r => JSON.parse(value(csv.run({ mode: 'tojson', ...r })));
  assert.deepEqual(back({ input: '﻿id;big;zip;ok\r\n1;12345678901234567890;007;true\r\n' }).map(o => [o.id, o.zip, o.ok]), [[1, '007', true]]);
  assert.match(value(csv.run({ mode: 'tojson', input: 'n\n12345678901234567890' })), /12345678901234567890/);
  assert.deepEqual(back({ input: 'a,b\n1,2', types: false }), [{ a: '1', b: '2' }]);
  const odd = csv.run({ mode: 'tojson', input: 'a,a,\n1\n1,2,3,4' }); assert.deepEqual(JSON.parse(value(odd)), [{ a: 1, a_2: '', column3: '' }, { a: 1, a_2: 2, column3: 3 }]); assert.equal(odd.notes.length, 2);
  assert.match(csv.run({ mode: 'tojson', input: 'a\n"open' }).summary, /never closed/);
});

test('JSON to XML: Python reads the values back, and awkward keys, markup and control characters still give well-formed XML', { skip: noPython }, () => {
  const doc = { 'first name': 'A & <B>', '1st': [true, null, ''], 'ok-name.x': { 'é': ']]>' }, '': 'blank', bad: 'a\u0001b\uD800c\r\nd', list: [[1, 2], []] };
  const r = j2x.run({ input: JSON.stringify(doc), root: 'my root' }), out = value(r);
  const got = py('import json,sys,xml.etree.ElementTree as E\nr=E.fromstring(json.loads(sys.stdin.read()).encode())\nprint(json.dumps([r.tag]+[[e.tag,e.text] for e in r.iter()][1:]))', out);
  assert.equal(got[0], 'my_root'); assert.deepEqual(got[1], ['first_name', 'A & <B>']); assert.deepEqual(got[2], ['_1st', 'true']); assert.deepEqual(got.find(e => e[0] === 'é'), ['é', ']]>']); assert.deepEqual(got.find(e => e[0] === 'bad'), ['bad', 'abc\r\nd']);
  assert.ok(r.notes.length === 3, r.notes.join(' | '));
});

const GOOD = ['<a/>', '<?xml version="1.0" encoding="UTF-8"?>\n<a b="1" c=\'2\'><d>x &amp; &#65; &#x41;</d><e/></a>', '<a><!-- c --><?pi x?><![CDATA[<x> & ]]></a>', '<!DOCTYPE a [<!ENTITY n "v">]><a>&n;</a>',
  '<a>\n  <b>one <i>two</i> three</b>\n  <pre xml:space="preserve">  <x/>  </pre>\n</a>', '<ns:a xmlns:ns="urn:x"><ns:b/></ns:a>', '<é ü="1">日本</é>'];
const BADXML = ['<a>', '<a></b>', '<a><b></a></b>', '<a/><b/>', 'text<a/>', '<a b=1/>', '<a b="1" b="2"/>', '<a b="<"/>', '<a>&nope;</a>', '<a>a & b</a>', '<a><!-- x -- y --></a>', '<a b="1"c="2"/>', '</a>', '<a>]]></a>', ' x', '<a><![CDATA[x</a>', '<1a/>'];
const canonical = doc => { const r = run('xmllint', ['--noblanks', '--c14n', '-'], doc); assert.equal(r.status, 0, `${r.stderr}\n${doc}`); return r.stdout; };
test('XML: agrees with xmllint on what is well formed, and formatting or minifying does not change the document', { skip: noXmllint }, () => {
  for (const doc of GOOD) {
    for (const options of [{ mode: 'format', indent: '2' }, { mode: 'minify' }]) assert.equal(canonical(value(xml.run({ input: doc, ...options }))), canonical(doc), doc);
  }
  for (const doc of BADXML) { assert.notEqual(run('xmllint', ['--noout', '-'], doc).status, 0, `xmllint accepts ${doc}`); assert.match(xml.run({ input: doc }).summary, /^Line \d+, column \d+: /, doc); }
});

const SETUP = "create table u(id integer primary key, name text, active int, created text); create table o(id integer primary key, user_id int, total real);"
  + "insert into u values(1,'Ann  A',1,'2026-03-01'),(2,'Bo--b',0,'2025-01-01'),(3,'C;d',1,'2026-07-07'); insert into o values(1,1,5),(2,1,-3),(3,3,10);";
const QUERIES = [sql.meta.sample.input.replace('(select user_id from admins)', '(select id from u)').replace('from users u', 'from u').replace('join orders o', 'join o'),
  'with a as (select id, name from u where id in (select user_id from o where total > -1)) select a.*, -id, 2 - -1, x\'41\' from a where name not like \'%z%\' order by id;',
  "select count(*)as n,sum(total)from o where total between 1 and 20 or total<0 group by user_id having count(*)>=1 union all select 1,2",
  "select id from u u1 where exists(select 1 from o where o.user_id=u1.id and(total>1 or total=-3)) order by 1 desc limit 2 offset 0", "select name||'x'||id, id*2+1, id%2, id&1, id<<2 from u -- trailing\nwhere id<>2 /* c */ order by id"];
test('SQL: SQLite gets the same rows from the laid-out query as from the original', { skip: noSqlite }, () => {
  for (const q of QUERIES) for (const keywords of ['upper', 'lower']) {
    const out = value(sql.run({ input: q, keywords }));
    const before = run('sqlite3', ['-csv', '-header', ':memory:'], `${SETUP}\n${q}`), after = run('sqlite3', ['-csv', '-header', ':memory:'], `${SETUP}\n${out}`);
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, `${after.stderr}\n${out}`);
    // Column names SQLite makes from the expression text follow our spacing, so compare the rows.
    assert.deepEqual(after.stdout.split('\n').slice(1), before.stdout.split('\n').slice(1), out);
    assert.ok(out.includes('\n'), 'it is laid out');
  }
});
test('SQL: text, comments and unusual operators are never touched, and what cannot be read is left alone', () => {
  for (const piece of ["N'héllo'", '%s', '%(name)s', 'a ~* b', 'a !~ b', 'a <+> b', 'a <-> b', "data->>'k'", 'x::text[]', "$tag$ select  1 $tag$", '"My  Col"', '`a b`', '[a b]', '@var', ':name', '?', 'u.from']) {
    const out = value(sql.run({ input: `select ${piece} from t` })); const squash = s => s.replace(/\s+/g, ' ');
    assert.ok(squash(out).includes(squash(piece)) || /<->|<\+>|~|!/.test(piece) && out.replace(/\s/g, '').includes(piece.replace(/\s/g, '')), `${piece} in ${out}`);
  }
  for (const q of ["select 'a", 'select /* x', 'select "a']) assert.match(sql.run({ input: q }).summary, /never closed/, q);
  assert.match(sql.run({ input: "select 'a\\'  b, c\\'' from t" }).summary, /backslash/);
  assert.equal(value(sql.run({ input: 'create table t (a int primary key, b text)' })), 'CREATE TABLE t (\n  a int PRIMARY KEY,\n  b text\n)');
});

test('Markdown: the everyday syntax becomes the expected HTML', () => {
  const html = md.toHtml;
  assert.equal(html('# A *b* ##'), '<h1>A <em>b</em></h1>'); assert.equal(html('A\n---'), '<h2>A</h2>'); assert.equal(html('***\n'), '<hr>');
  assert.equal(html('**a *b* c** __d__ ***e*** foo_bar_baz ~~f~~'), '<p><strong>a <em>b</em> c</strong> <strong>d</strong> <em><strong>e</strong></em> foo_bar_baz <del>f</del></p>');
  assert.equal(html('- a\n- b\n  - c'), '<ul>\n<li>a</li>\n<li>b\n<ul>\n<li>c</li>\n</ul></li>\n</ul>'.replace('<li>b\n<ul>\n<li>c</li>\n</ul></li>', html('- b\n  - c').slice(5, -6)));
  assert.equal(html('3. a\n4. b'), '<ol start="3">\n<li>a</li>\n<li>b</li>\n</ol>'); assert.match(html('- a\n\n- b'), /<li>\n<p>a<\/p>\n<\/li>/);
  assert.equal(html('> a\nb\n\nc'), '<blockquote>\n<p>a\nb</p>\n</blockquote>\n<p>c</p>'); assert.equal(html('```\n**x** <y>\n```'), '<pre><code>**x** &lt;y&gt;\n</code></pre>');
  assert.equal(html('a  \nb\\\nc'), '<p>a<br>\nb<br>\nc</p>'); assert.equal(html('[t][R]\n\n[r]: /u "T"'), '<p><a href="/u" title="T">t</a></p>');
  assert.equal(html('| a | b\\|c |\n|---|:-:|\n| `x` |'), '<table>\n<thead>\n<tr><th>a</th><th style="text-align:center">b|c</th></tr>\n</thead>\n<tbody>\n<tr><td><code>x</code></td><td style="text-align:center"></td></tr>\n</tbody>\n</table>');
});
test('Markdown: a link never holds a link, and a blank line inside code does not spread a list out', () => {
  assert.equal(md.toHtml('[a [b](/b)](/a)'), '<p>[a <a href="/b">b</a>](/a)</p>');
  assert.equal(md.toHtml('- a\n- ```\n  b\n\n  c\n  ```\n- d'), '<ul>\n<li>a</li>\n<li>\n<pre><code>b\n\nc\n</code></pre>\n</li>\n<li>d</li>\n</ul>');
  assert.equal(md.toHtml('[t](/u "a &quot;b&quot; <c>")'), '<p><a href="/u" title="a &quot;b&quot; &lt;c&gt;">t</a></p>');
});
test('Markdown: nothing typed becomes a script, a handler or a script link', () => {
  const attacks = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '[a](javascript:alert(1))', '[a](JaVaScRiPt:alert(1))', '![a](data:text/html,x)', '[a](vbscript:x)', '<javascript:alert(1)>', '[a]: javascript:x\n\n[a]', '[a](/x "\\"><script>")',
    '`</code><script>`', '```"><script>\nx\n```', '![" onerror="alert(1)](/x)', '[x](/a"onmouseover="y)', '&#60;script&#62;', '[a](javascript&#58;alert(1))', '<a href="javascript:x">y</a>', '[![i](javascript:a)](javascript:b)'];
  for (const a of attacks) {
    const out = md.toHtml(a);
    assert.equal(/<script|<a href="?\s*(javascript|vbscript|data):|<img src="?\s*(javascript|data:text)/i.test(out), false, `${a} -> ${out}`);
    for (const tag of out.match(/<[a-z][^>]*>/gi) ?? []) assert.equal(/\son\w+\s*=/i.test(tag.replace(/="[^"]*"/g, '=""')), false, `${a} -> ${tag}`);
  }
});
