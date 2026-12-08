// The images below were read back by an independent scanner library (ZXing) on 8 December 2026. A changed hash means
// the drawn code changed: scan it again before accepting a new value.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { run, checkDigit } from '../static/tools/barcode/logic.mjs';

const data = JSON.parse(readFileSync(new URL('../static/tools/barcode/data.json', import.meta.url)));
const scanned = [
  [{"text": "https://eknath.dev"}, '9f5576d02987710c'],
  [{"text": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "level": "H"}, '57a266f6d31f8bb7'],
  [{"type": "code128", "text": "ABC12345678xyz"}, '5d140333815a79d8'],
  [{"type": "code39", "text": "CODE39", "check": "yes"}, '4f642758cba39088'],
  [{"type": "ean13", "text": "590123412345"}, '8eab0d1195a714c8'],
  [{"type": "ean8", "text": "9638507"}, 'bcff9e08f17765cb'],
  [{"type": "itf", "text": "1234567890123", "check": "yes"}, '7e5e1d2e05023df5'],
];

for (const [input, hash] of scanned) test(`barcode image is unchanged: ${input.type ?? 'qr'} ${input.text.slice(0, 20)}`, () => {
  assert.equal(createHash('sha256').update(run(data, input).view.svg).digest('hex').slice(0, 16), hash);
});

test('check digits', () => {
  assert.equal(checkDigit('590123412345'), '7');
  assert.equal(checkDigit('03600029145'), '2');
  assert.equal(checkDigit('9638507'), '4');
});

test('text in a barcode label cannot add markup', () => {
  assert.ok(!run(data, { type: 'code128', text: '<script>1</script>' }).view.svg.includes('<script>'));
});
