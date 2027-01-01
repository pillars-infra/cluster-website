import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// "My Pillars" is built and released by among-clusters. This site only names the release.
export const myRelease = JSON.parse(readFileSync(new URL('./my-pillars.json', import.meta.url), 'utf8'));
export const myPath = 'my/';
export const myFiles = ['app.css', 'common.js', 'index.html', 'mine.js', 'my.js', 'session.js'];

// Publishes the released files after checking they are the recorded ones. Only the page
// itself gets one more script, which draws the live scene of this site (src/my-live.js).
export async function publishMyPage(outputDir, script) {
  const answer = await fetch(myRelease.source);
  if (!answer.ok) throw new Error(`${myRelease.source} answered ${answer.status}`);
  unpackMyPage(Buffer.from(await answer.arrayBuffer()), myRelease, join(outputDir, myPath));
  const page = join(outputDir, myPath, 'index.html');
  writeFileSync(page, withScript(readFileSync(page, 'utf8'), script));
}

export function unpackMyPage(bytes, release, folder) {
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== release.sha256 || bytes.length !== release.bytes) throw new Error(`My Pillars ${release.version} is not the recorded file: ${bytes.length} bytes, ${sha256}`);
  const work = mkdtempSync(join(tmpdir(), 'my-pillars-'));
  try {
    execFileSync('tar', ['-xzf', '-', '-C', work], { input: bytes });
    const found = readdirSync(work).sort();
    // The edge serves exactly these, so another file would be missing on the live site.
    if (found.join() !== myFiles.join()) throw new Error(`My Pillars ${release.version} holds ${found.join(', ')}`);
    mkdirSync(folder, { recursive: true });
    for (const file of found) writeFileSync(join(folder, file), readFileSync(join(work, file)));
  } finally { rmSync(work, { recursive: true, force: true }); }
}

export function withScript(html, script) {
  if (html.split('</body>').length !== 2) throw new Error('My Pillars has no place for the live scene');
  return html.replace('</body>', `<script type="module" src="${script}"></script>\n</body>`);
}
