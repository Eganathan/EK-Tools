// The background-worker helper and the hashing job (Browser Tool Spec B-16, Appendix A). A fake Worker stands in for the browser's, so the messages, the
// cancel, the failure and the fall-back to the page can all be tried here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInWorker, serve } from '../static/browser/_shared/worker-call.mjs';
import { hashAll } from '../static/browser/hash-generator/work.mjs';
import { utf8 } from '../static/browser/_shared/hashes.mjs';

test('the hashing job: known hashes of "hello world", HMAC, NTLM only for text without a key, progress that only moves forward, and buffers as well as byte arrays', async () => {
  const seen = []; const r = await hashAll({ bytes: utf8('hello world'), ntlmOf: 'hello world' }, p => seen.push(p));
  const by = Object.fromEntries(r.rows.map(x => [x.label, x.hex]));
  assert.equal(by['MD5'], '5eb63bbbe01eeed093cb22bb8f5acdc3'); assert.equal(by['SHA-1'], '2aae6c35c94fcfb415dbe95f408b9ce91ee846ed'); assert.equal(by['SHA-256'], 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
  assert.equal(by['CRC-32'], '0d4a1185'); assert.ok(by['NTLM']); assert.equal(r.rows.length, 10 + 2);
  assert.ok(seen.length === 10 && seen.every((p, i) => i === 0 || p.fraction > seen[i - 1].fraction) && seen[0].label === 'MD5' && seen.at(-1).fraction < 1);
  const file = await hashAll({ bytes: utf8('hello world').buffer.slice(0) }); assert.equal(file.rows.find(x => x.label === 'MD5').hex, by['MD5']); assert.ok(!file.rows.some(x => x.label === 'NTLM'), 'no NTLM when no text is given');
  const keyed = await hashAll({ bytes: utf8('hello world'), key: 'key', ntlmOf: 'hello world' }); assert.ok(keyed.rows.every(x => x.label.startsWith('HMAC-')) && keyed.rows.length === 10, 'with a key: HMAC of each, and no CRC-32 or NTLM');
  assert.equal(keyed.rows[3].label, 'HMAC-SHA-256'); assert.equal(keyed.rows[3].hex.length, 64);
});

// A stand-in for the browser's Worker: it receives the message, then sends back what the test script tells it to.
function fakeWorker(script) {
  const made = []; globalThis.Worker = class { constructor(url, opts) { if (script.throwOnCreate) throw new Error('no workers here'); this.url = url; this.opts = opts; this.terminated = false; made.push(this); }
    postMessage(msg, transfer) { this.msg = msg; this.transfer = transfer; queueMicrotask(() => script.run?.(this)); } terminate() { this.terminated = true; } };
  return made;
}
test('runInWorker: sends the job as a module worker with the buffer transferred, reports progress, returns the answer and closes the worker', async () => {
  const made = fakeWorker({ run: w => { w.onmessage({ data: { type: 'progress', label: 'MD5', fraction: 0.5 } }); w.onmessage({ data: { type: 'done', rows: [1] } }); } });
  const buf = new ArrayBuffer(8), progress = [], r = await runInWorker(new URL('file:///x/worker.mjs'), { bytes: buf }, { transfer: [buf], onProgress: p => progress.push(p.label) });
  assert.deepEqual(r, { type: 'done', rows: [1] }); assert.deepEqual(progress, ['MD5']); assert.equal(made[0].opts.type, 'module'); assert.deepEqual(made[0].transfer, [buf]); assert.ok(made[0].terminated);
});
test('runInWorker: an error from the worker rejects with its message; cancel stops the worker', async () => {
  fakeWorker({ run: w => w.onmessage({ data: { type: 'error', message: 'out of memory' } }) });
  await assert.rejects(runInWorker('x', {}), /out of memory/);
  const made = fakeWorker({}); const job = runInWorker('x', {}); job.cancel(); assert.ok(made[0].terminated, 'cancel terminates the worker');
});
test('runInWorker: when the browser cannot start a worker, or it cannot load, the job runs on the page instead; with no fallback the failure says so', async () => {
  fakeWorker({ throwOnCreate: true }); const ran = [];
  assert.deepEqual(await runInWorker('x', { a: 1 }, { fallback: async (m, p) => { ran.push(m); p?.({}); return { rows: ['page'] }; } }), { rows: ['page'] }); assert.deepEqual(ran, [{ a: 1 }]);
  await assert.rejects(runInWorker('x', {}), e => e.unavailable === true && /could not start a background worker/.test(e.message));
  fakeWorker({ run: w => w.onerror({ message: 'failed to load' }) }); assert.deepEqual(await runInWorker('x', {}, { fallback: async () => ({ rows: ['page again'] }) }), { rows: ['page again'] });
  fakeWorker({ run: w => w.onerror({}) }); await assert.rejects(runInWorker('x', {}), e => e.unavailable === true);
  fakeWorker({ throwOnCreate: true }); await assert.rejects(runInWorker('x', {}, { fallback: async () => { throw new Error('page job failed'); } }), /page job failed/);
});
test('the worker file does nothing when it is loaded on a page or in a test', async () => {
  const before = globalThis.onmessage; await import('../static/browser/hash-generator/worker.mjs'); assert.equal(globalThis.onmessage, before, 'it must not take over the page');
  assert.doesNotThrow(() => serve(async () => ({})));
  delete globalThis.Worker;
});
