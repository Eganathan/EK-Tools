// The promise of a browser tool is that the file never leaves the device (Browser Tool Spec B-1, B-3). This test reads the code of every
// browser tool and fails if it could send anything: a network call, an address to load from, or code imported from elsewhere.
// Third-party code is kept in static/browser/_vendor/ and is not scanned here: it is listed in CREDITS and loaded only from our own site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../static/browser');

// Code with the comments taken out (strings are kept, so an address inside a string is still seen).
export function withoutComments(src) {
  let out = '', i = 0, str = null;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (str) { out += c; if (c === '\\') { out += src[i + 1] ?? ''; i += 2; continue; } if (c === str) str = null; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    out += c; i++;
  }
  return out;
}
export const problems = src => {
  const code = withoutComments(src), found = [];
  for (const [name, re] of [['fetch', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['WebSocket', /WebSocket/], ['EventSource', /EventSource/], ['an address (http or https)', /https?:\/\//], ['an import of code from elsewhere', /import\s*\(\s*['"`](?!\.\/|\.\.\/|\/)/], ['an import from a package or address', /^\s*import\b[^;]*from\s*['"](?!\.\/|\.\.\/|\/)/m], ['a script or image tag that loads a file', /<(?:script|img|iframe|link)\b[^>]*\bsrc\s*=\s*["']https?:/]]) if (re.test(code)) found.push(name);
  return found;
};
const files = dir => readdirSync(dir).flatMap(f => { const p = path.join(dir, f); return statSync(p).isDirectory() ? (f === '_vendor' ? [] : files(p)) : p.endsWith('.mjs') || p.endsWith('.js') ? [p] : []; });

test('the scanner itself catches what it is there to catch, and ignores comments', () => {
  assert.deepEqual(problems('fetch("/x", { body: bytes })'), ['fetch']);
  assert.deepEqual(problems('const u = "https://example.org/a"'), ['an address (http or https)']);
  assert.deepEqual(problems('navigator.sendBeacon("/l", data)'), ['sendBeacon']);
  assert.deepEqual(problems("import('https://cdn.example/x.js')"), ['an address (http or https)', 'an import of code from elsewhere']);
  assert.deepEqual(problems("import { x } from 'some-package';"), ['an import from a package or address']);
  assert.deepEqual(problems('// fetch(url) is not used here\n/* https://example.org */ const a = 1;'), []);
  assert.deepEqual(problems("import { x } from './local.mjs'; const y = await import('../_shared/ui.mjs');"), []);
});
for (const file of files(root)) {
  test(`${path.relative(root, file)}: no way to send a file or load code from elsewhere`, () => {
    assert.deepEqual(problems(readFileSync(file, 'utf8')), [], 'a browser tool must keep the file on the device');
  });
}
test('there are browser tools to check', () => assert.ok(files(root).length >= 10));
