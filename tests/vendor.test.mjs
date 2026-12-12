// Third-party code must be on our own site, pinned, licensed, listed, and unable to use the network (Browser Tool Spec B-5 to B-7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = path.join(root, 'static/browser/_vendor'), credits = readFileSync(path.join(vendor, 'CREDITS.md'), 'utf8');
const libs = readdirSync(vendor).filter(f => statSync(path.join(vendor, f)).isDirectory());
for (const lib of libs) {
  const files = readdirSync(path.join(vendor, lib));
  test(`${lib}: licence present, every code file listed with its exact size and hash, and no way to use the network`, () => {
    assert.ok(files.some(f => /^licen[cs]e/i.test(f)), 'a licence file is missing');
    for (const f of files.filter(f => /\.(m?js)$/.test(f))) {
      const bytes = readFileSync(path.join(vendor, lib, f));
      const row = credits.split('\n').find(l => l.includes(`${lib}/${f}`));
      assert.ok(row, `${lib}/${f} is not listed in CREDITS.md`);
      assert.ok(row.includes(createHash('sha256').update(bytes).digest('hex')), `${lib}/${f} changed: update its hash and version in CREDITS.md`);
      assert.ok(row.includes(bytes.length.toLocaleString('en-US')), `${lib}/${f} size in CREDITS.md is wrong`);
      const code = bytes.toString('utf8');
      for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /EventSource/, /^import\b/m, /\bimport\s*\(/, /sourceMappingURL/]) assert.ok(!bad.test(code), `${lib}/${f} contains ${bad}`);
    }
  });
}
test('there is third-party code to check, and the credits say what was changed', () => { assert.ok(libs.length >= 1); assert.match(credits, /What we changed/); });
test('only PDF tool pages load a library, and only when needed (a dynamic import, never at the top of a page)', () => {
  const dir = path.join(root, 'static/browser');
  for (const tool of readdirSync(dir).filter(f => !f.startsWith('_'))) for (const f of readdirSync(path.join(dir, tool)).filter(f => f.endsWith('.mjs'))) {
    const src = readFileSync(path.join(dir, tool, f), 'utf8');
    assert.ok(!/^\s*import\b[^;]*_vendor/m.test(src), `${tool}/${f} imports a library at the top; load it on demand`);
  }
});
test('the public credits page names every library in the credits file, with its version and licence', () => {
  const page = readFileSync(path.join(root, 'content/browser-credits.md'), 'utf8');
  for (const row of credits.split('\n').filter(l => /^\| .*\/.*\.m?js\)/.test(l))) {
    const [name, version, licence] = row.split('|').slice(1, 4).map(c => c.trim());
    const lib = name.replace(/\s*\(.*$/, '');
    const line = page.split('\n').find(l => l.startsWith(`| ${lib} `));
    assert.ok(line, `${lib} is missing from the public credits page`);
    assert.ok(line.includes(version) && line.includes(licence.replace(/\s*\(.*$/, '')), `${lib}: version or licence differs from CREDITS.md`);
  }
});
