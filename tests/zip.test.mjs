// The zip writer is checked by a program that did not write it (Browser Tool Spec B-23): Python's zipfile reads the file back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { zipStore, uniqueNames, crc32 } from '../static/browser/_shared/zip.mjs';
const hasPython = !spawnSync('python3', ['-V']).error;
const read = (bytes) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'zip-')), f = path.join(dir, 'a.zip'); writeFileSync(f, bytes);
  const r = spawnSync('python3', ['-I', '-c', `import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({'bad':z.testzip(),'files':{i.filename:z.read(i).hex() for i in z.infolist()}}))`, f], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return JSON.parse(r.stdout);
};
test('crc32 matches the known value', () => assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926));
test('two files with the same name get different names', () => assert.deepEqual(uniqueNames(['a.jpg', 'b.jpg', 'a.jpg', 'a.jpg', 'c']), ['a.jpg', 'b.jpg', 'a (2).jpg', 'a (3).jpg', 'c']));
test('a zip of three files, one with a non-Latin name and one empty, reads back exactly', { skip: !hasPython && 'python3 is not installed' }, () => {
  const files = [{ name: 'photo-small.jpg', bytes: Uint8Array.from([1, 2, 3, 250, 255]) }, { name: 'छवि.png', bytes: new TextEncoder().encode('hello') }, { name: 'empty.txt', bytes: new Uint8Array(0) }];
  const out = read(zipStore(files, new Date(2026, 11, 12, 10, 30, 0)));
  assert.equal(out.bad, null);
  assert.deepEqual(Object.keys(out.files), ['photo-small.jpg', 'छवि.png', 'empty.txt']);
  assert.equal(out.files['photo-small.jpg'], '010203faff');
  assert.equal(out.files['छवि.png'], Buffer.from('hello').toString('hex'));
  assert.equal(out.files['empty.txt'], '');
});
test('duplicate names do not overwrite each other', { skip: !hasPython && 'python3 is not installed' }, () => {
  const out = read(zipStore([{ name: 'a.jpg', bytes: Uint8Array.of(1) }, { name: 'a.jpg', bytes: Uint8Array.of(2) }]));
  assert.deepEqual(Object.keys(out.files), ['a.jpg', 'a (2).jpg']);
  assert.equal(out.files['a (2).jpg'], '02');
});
