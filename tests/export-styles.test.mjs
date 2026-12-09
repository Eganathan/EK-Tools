import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../themes/tools/static/${file}`, import.meta.url), 'utf8');
const app = read('js/app.js');
const kept = new RegExp(app.match(/const RESULT_STYLES = \/(.*)\/;/)[1]);
// Families that are not part of a result: the form around it, shared buttons and fields, and on/off states.
const notAResult = new Set(['sim', 'ek', 'is', 'has']);

test('an exported image keeps the styles of every family of class a result is drawn with', () => {
  const families = new Map();
  for (const [, name] of app.matchAll(/class="([a-z]+)(?=[-" $])/g)) if (!notAResult.has(name)) families.set(name, true);
  const styles = read('css/site.css');
  const missing = [...families.keys()].filter(family => {
    const rules = [...styles.matchAll(new RegExp(`\\.${family}(?![a-z])[^{},]*(?=[{,])`, 'g'))].map(m => m[0]);
    // ".tool" alone is the box around a result, which the image does not draw.
    return !rules.filter(rule => !/^\.tool(\s|\[hidden\]|$)/.test(rule)).every(rule => kept.test(rule));
  });
  assert.deepEqual(missing, []);
});

test('the invisible hover lines of a diagram stay invisible', () => {
  assert.match('.hl-hit { fill:none }', kept);
});
