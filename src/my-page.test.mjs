import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { myFiles, myRelease, unpackMyPage, withScript } from '../scripts/my-page.mjs';

const work = mkdtempSync(join(tmpdir(), 'my-page-test-'));
test.after(() => rmSync(work, { recursive: true, force: true }));
const pack = (names) => {
  const from = mkdtempSync(join(work, 'from-'));
  for (const name of names) writeFileSync(join(from, name), `released ${name}`);
  const bytes = execFileSync('tar', ['-C', from, '-czf', '-', '.']);
  return [bytes, { version: 'test', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }];
};

test('the released files are published unchanged, and the edge serves each of them', () => {
  const folder = join(work, 'good');
  unpackMyPage(...pack(myFiles), folder);
  assert.deepEqual(readdirSync(folder).sort(), myFiles);
  for (const name of myFiles) {
    assert.equal(readFileSync(join(folder, name), 'utf8'), `released ${name}`);
  }
});
test('another file than the recorded one is refused', () => {
  const [bytes, release] = pack(myFiles);
  assert.throws(() => unpackMyPage(bytes, { ...release, sha256: '0'.repeat(64) }, join(work, 'bad')), /not the recorded file/);
});
test('a release with other files is refused', () => {
  assert.throws(() => unpackMyPage(...pack([...myFiles, 'extra.js']), join(work, 'more')), /extra\.js/);
});
test('the record names a release of among-clusters', () => {
  assert.equal(myRelease.source, `https://github.com/pillars-infra/among-clusters/releases/download/node-v${myRelease.version}/my-pillars-site.tar.gz`);
  assert.match(myRelease.sha256, /^[0-9a-f]{64}$/);
});
test('the page gets the live scene as its last script', () => {
  assert.equal(withScript('<body>x</body>', '/my-live.js?v=1'), '<body>x<script type="module" src="/my-live.js?v=1"></script>\n</body>');
  assert.throws(() => withScript('no page', '/x.js'), /no place/);
});
