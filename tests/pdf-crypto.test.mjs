// Lock and unlock, checked by programs that did not write the files (Browser Tool Spec B-22, B-23): poppler reads what we lock, and we open files that
// Apple's PDF writer locked. The two Apple files in tests/fixtures were made with CoreGraphics (password secret123), one AES 128-bit, one old RC4 40-bit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../static/browser/_vendor/pdf-lib/pdf-lib.esm.min.js';
import { md5, rc4, hash2B, lockPdf, unlockPdf, lockInfo } from '../static/browser/_shared/pdf-crypto.mjs';
import { PdfProblem } from '../static/browser/_shared/pdf-ops.mjs';

const skip = spawnSync('pdfinfo', ['-v']).error && 'poppler is not installed';
const fx = name => new Uint8Array(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name)));
const run = (cmd, args, bytes, after = []) => { const dir = mkdtempSync(path.join(tmpdir(), 'crypt-')), f = path.join(dir, 'a.pdf'); writeFileSync(f, bytes); const r = spawnSync(cmd, [...args, f, ...after], { encoding: 'utf8' }); rmSync(dir, { recursive: true, force: true }); return { out: r.stdout, err: r.stderr, code: r.status }; };
const info = (b, pw, flag = '-upw') => run('pdfinfo', pw === undefined ? [] : [flag, pw], b);   // -upw gives the user password, -opw the owner password
const text = (b, pw) => run('pdftotext', pw === undefined ? [] : ['-upw', pw], b, ['-']).out.replace(/\s+/g, ' ').trim();
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
async function make(n = 3) { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); d.setTitle('Secret title'); for (let i = 1; i <= n; i++) d.addPage().drawText(`Secret page ${i}`, { x: 60, y: 600, size: 24, font: f }); return await d.save(); }   // saved with object streams, like a modern PDF

test('MD5 and RC4 give the published test values', () => {
  const t = s => new TextEncoder().encode(s);
  assert.equal(hex(md5(t(''))), 'd41d8cd98f00b204e9800998ecf8427e'); assert.equal(hex(md5(t('abc'))), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(hex(md5(t('The quick brown fox jumps over the lazy dog'))), '9e107d9d372bb6826bd81d3542a419d6');
  assert.equal(hex(md5(new Uint8Array(1000).fill(97))), hex(md5(new Uint8Array(1000).fill(97))), 'long input works');
  assert.equal(hex(md5(t('12345678901234567890123456789012345678901234567890123456789012345678901234567890'))), '57edf4a22be3c955ac49da2e2107b67a');
  assert.equal(hex(rc4(t('Key'), t('Plaintext'))), 'bbf316e8d940af0ad3');
});
test('the revision 6 password hash is stable, depends on every input, and is 32 bytes', async () => {
  const t = s => new TextEncoder().encode(s), a = await hash2B(t('pw'), t('saltsalt')), b = await hash2B(t('pw'), t('saltsalt'));
  assert.equal(a.length, 32); assert.equal(hex(a), hex(b));
  assert.notEqual(hex(a), hex(await hash2B(t('pw2'), t('saltsalt')))); assert.notEqual(hex(a), hex(await hash2B(t('pw'), t('saltsal2')))); assert.notEqual(hex(a), hex(await hash2B(t('pw'), t('saltsalt'), t('x'))));
});
test('lock: poppler needs the password, reads it with the password, and sees AES 256-bit', { skip }, async () => {
  const plain = await make(), locked = (await lockPdf(L, plain, { password: 'open sesame' })).bytes;
  assert.match(info(locked, 'open sesame').out, /Encrypted:\s+yes .*algorithm:AES-256/); assert.match(info(locked, 'open sesame').out, /Pages:\s+3/); assert.match(info(locked, 'open sesame').out, /Title:\s+Secret title/);
  assert.equal(text(locked, 'open sesame'), 'Secret page 1 Secret page 2 Secret page 3');
  assert.notEqual(info(locked, 'wrong').code, 0, 'a wrong password must not open it'); assert.match(info(locked, 'wrong').err, /Incorrect password/);
  assert.notEqual(info(locked).code, 0, 'no password must not open it'); assert.ok(!hex(locked).includes(hex(new TextEncoder().encode('Secret title'))), 'the title is not readable in the file');
});
test('lock: the owner password also opens it, a non-Latin password works, and a missing password is refused', { skip }, async () => {
  const plain = await make(1);
  const two = (await lockPdf(L, plain, { password: 'user-pw', ownerPassword: 'owner-pw' })).bytes;
  assert.match(info(two, 'user-pw').out, /Pages:\s+1/); assert.match(info(two, 'owner-pw', '-opw').out, /Pages:\s+1/); assert.notEqual(info(two, 'wrong', '-opw').code, 0); assert.notEqual(info(two, 'owner-pw').code, 0, 'the owner password is not the user password');
  const hindi = (await lockPdf(L, plain, { password: 'पासवर्ड ✓' })).bytes; assert.match(info(hindi, 'पासवर्ड ✓').out, /Pages:\s+1/);
  await assert.rejects(lockPdf(L, plain, { password: '' }), PdfProblem);
});
test('lock then unlock: the text, the page count and the title come back, and nothing needs a password any more', { skip }, async () => {
  const plain = await make(), locked = (await lockPdf(L, plain, { password: 'pw1' })).bytes, open = (await unlockPdf(L, locked, 'pw1')).bytes;
  assert.equal(info(open).code, 0); assert.match(info(open).out, /Encrypted:\s+no/); assert.match(info(open).out, /Pages:\s+3/); assert.match(info(open).out, /Title:\s+Secret title/);
  assert.equal(text(open), 'Secret page 1 Secret page 2 Secret page 3');
  const owner = (await unlockPdf(L, (await lockPdf(L, plain, { password: 'a', ownerPassword: 'b' })).bytes, 'b')).bytes; assert.equal(text(owner), 'Secret page 1 Secret page 2 Secret page 3', 'the owner password unlocks too');
});
test('unlock: a wrong or missing password gets a message that says what to do, and nothing is returned', async () => {
  const locked = (await lockPdf(L, await make(1), { password: 'right' })).bytes;
  await assert.rejects(unlockPdf(L, locked, 'wrong'), e => e instanceof PdfProblem && /did not open the PDF/.test(e.message));
  await assert.rejects(unlockPdf(L, locked, ''), e => e instanceof PdfProblem && /needs a password/.test(e.message));
  await assert.rejects(unlockPdf(L, await make(1), 'x'), e => e instanceof PdfProblem && /not locked/.test(e.message));
  await assert.rejects(unlockPdf(L, new Uint8Array([1, 2, 3]), 'x'), PdfProblem);
});
test('unlock a file locked by Apple (AES 128-bit): the right password opens it and the pages come out readable by poppler', { skip }, async () => {
  const f = fx('apple-aes128-password-secret123.pdf'), i = await lockInfo(L, f);
  assert.equal(i.supported, true); assert.equal(i.R, 4);
  await assert.rejects(unlockPdf(L, f, 'nope'), /did not open/);
  const open = (await unlockPdf(L, f, 'secret123')).bytes;
  assert.match(info(open).out, /Encrypted:\s+no/); assert.match(info(open).out, /Pages:\s+5/);
  const words = b => text(b).split(' ').sort().join(' ');   // Apple redraws pages, which can change the order poppler reads a landscape page in, so compare the words
  assert.equal(words(open), words(fx('plain5.pdf')), 'the same text as the file before it was locked');
});
test('an older lock (RC4, 40-bit) is refused with a message that says so', async () => {
  const f = fx('apple-rc4-40bit-password-secret123.pdf'), i = await lockInfo(L, f);
  assert.equal(i.supported, false);
  await assert.rejects(unlockPdf(L, f, 'secret123'), e => e instanceof PdfProblem && /older kind of lock/.test(e.message) && /AES 128-bit and AES 256-bit/.test(e.message));
});
test('the original bytes are never changed', async () => {
  const plain = await make(1), copy = plain.slice(); const locked = (await lockPdf(L, plain, { password: 'x' })).bytes, lcopy = locked.slice();
  await unlockPdf(L, locked, 'x'); assert.deepEqual(plain, copy); assert.deepEqual(locked, lcopy);
});
