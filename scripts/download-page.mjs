import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appPageLinks } from './app-pages.mjs';
import { downloadCopy } from './download-copy.mjs';

export const macRelease = JSON.parse(readFileSync(new URL('./pillars-mac.json', import.meta.url), 'utf8'));
export const downloadPath = 'download/';
const repo = 'https://github.com/pillars-infra/among-clusters';
const icon = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.9 12.7V7.5L7.4 5.3M9.2 12.7V8.2M12.3 12.7V10.2"/><circle cx="9" cy="9" r="7.4" stroke-width="1.35"/></svg>';

// Only a notarized program opens on a stranger's Mac without a warning. Until the
// recorded package is one, the site is built without the page and links to it.
export const offersMac = macRelease.notarized === true || process.env.PREVIEW === '1';

export function assertRelease(release) {
  if (!/^[0-9a-f]{64}$/.test(release.sha256) || !/^Pillars-[0-9a-z.-]+\.zip$/.test(release.file)) throw new Error('scripts/pillars-mac.json is incomplete');
}

export function downloadText(locale) {
  return downloadCopy[locale] || downloadCopy.en;
}

// Publishes the package next to the pages, after checking it is the recorded one.
export async function publishMacRelease(outputDir, siteUrl) {
  assertRelease(macRelease);
  const answer = await fetch(macRelease.source);
  if (!answer.ok) throw new Error(`${macRelease.source} answered ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== macRelease.sha256 || bytes.length !== macRelease.bytes) throw new Error(`${macRelease.file} is not the recorded file: ${bytes.length} bytes, ${sha256}`);
  const folder = join(outputDir, 'downloads');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, macRelease.file), bytes);
  writeFileSync(join(folder, 'pillars-mac.json'), `${JSON.stringify({ ...macRelease, url: `${siteUrl}/downloads/${macRelease.file}` }, null, 2)}\n`);
}

export function renderDownloadMain(locale, escape) {
  const t = downloadText(locale);
  const e = escape;
  const r = { ...macRelease, size: `${(macRelease.bytes / 1e6).toFixed(1)} MB`, system: macRelease.minimumSystem.replace(/\.0$/, '') };
  const m = t.menu;
  const cards = (items) => items.map(([h, p]) => `<li><h3>${e(h)}</h3><p>${e(p)}</p></li>`).join('');
  const fallback = downloadCopy[locale] ? '' : ' lang="en" dir="ltr"';
  return `<main${fallback}>
      <header class="hero">
        <img class="app" src="/pillars-mac.png?v=1" width="128" height="128" alt="">
        <h1>${t.h1.map(e).join('<br>')}</h1>
        <p class="lede">${e(t.lead)}</p>
        <a class="get" href="/downloads/${r.file}" download>${e(t.button)}</a>
        <p class="facts">${e(t.facts(r))}<br>${e(t.early)}</p>
        <div class="desk" role="img" aria-label="${e(t.menuLabel)}">
          <div class="bar"><i>${icon}</i><b>${e(m.clock)}</b></div>
          <div class="menu">
            <span class="off">${e(m.state)}</span><span class="off">${e(m.computer)}</span><hr>
            <span>${e(m.share)}<b>›</b></span><span class="on">${e(m.service)}<b>›</b></span><hr>
            <span>${e(m.disconnect)}</span><span>${e(m.login)}</span><span>${e(m.quit)}</span>
          </div>
          <div class="menu sub"><span class="off">${e(m.sub[0])}</span><span class="on">${e(m.sub[1])}</span><span>${e(m.sub[2])}</span><hr><span>${e(m.sub[3])}</span></div>
        </div>
      </header>
      <section class="part alt"><div class="wrap"><h2>${e(t.stepsTitle)}</h2><ol class="three">${cards(t.steps)}</ol></div></section>
      <section class="part"><div class="wrap"><h2>${e(t.safeTitle)}</h2><p class="lede">${e(t.safeLead)}</p><ul class="three">${cards(t.safe)}</ul></div></section>
      <section class="part alt"><div class="wrap"><h2>${e(t.limitsTitle)}</h2><ul class="limits">${t.limits.map((x) => `<li>${e(x)}</li>`).join('')}</ul></div></section>
      <section class="part"><div class="wrap other">
        <div><h3>${e(t.otherTitle)}</h3><p>${e(t.windows)}</p><nav><a href="${repo}/releases">${e(t.cli)}</a><a href="${repo}/blob/main/docs/edge-node.md">${e(t.guide)}</a><a href="${repo}">${e(t.source)}</a>${appPageLinks(locale, e)}</nav></div>
        <div><h3>${e(t.check)}</h3><p>${e(t.signed(r))} SHA-256:</p><code>${r.sha256}</code><p style="margin-top:14px">${e(t.remove)}</p></div>
      </div></section>
    </main>`;
}

export function downloadData(locale, url, siteUrl) {
  return {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: macRelease.name, url,
    description: downloadText(locale).description, applicationCategory: 'UtilitiesApplication',
    operatingSystem: `macOS ${macRelease.minimumSystem}+`, softwareVersion: macRelease.version,
    downloadUrl: `${siteUrl}/downloads/${macRelease.file}`, fileSize: String(macRelease.bytes),
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: 'Pillars Cloud', url: siteUrl },
  };
}
