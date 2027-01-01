import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const languages = [
  'en', 'zh-CN', 'zh-TW', 'es', 'ar', 'hi', 'pt-BR', 'bn', 'ru', 'ja', 'fr', 'de', 'ko', 'id',
  'tr', 'vi', 'it', 'fa', 'ur', 'th', 'pl', 'nl', 'sw', 'ms', 'fil', 'uk', 'he',
];
const sections = (process.env.I18N_SECTIONS || '').split(',').map((item) => item.trim()).filter(Boolean);
const routeSections = ['', ...sections];
const indexNowKey = '4790e3784bdc45bf85e11ff304b3868f';

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exitCode = 1;
  }
}

function fileFor(locale, section) {
  return section ? join(dist, section, locale, 'index.html') : join(dist, locale, 'index.html');
}

for (const section of routeSections) {
  for (const locale of languages) {
    const file = fileFor(locale, section);
    assert(existsSync(file), `Missing ${section || 'home'} locale page: ${locale}`);
    if (!existsSync(file)) continue;
    const html = readFileSync(file, 'utf8');
    assert((html.match(/rel="canonical"/g) || []).length === 1, `Expected one canonical in ${file}`);
    assert((html.match(/rel="alternate"/g) || []).length === languages.length + 1, `Expected ${languages.length + 1} alternates in ${file}`);
    assert(html.includes('hreflang="x-default"'), `Missing x-default alternate in ${file}`);
  }
}

// The home page presents the product, not the customer's cluster it shows live.
for (const locale of languages) {
  const html = readFileSync(fileFor(locale, ''), 'utf8');
  for (const link of ['https://pbedge.org/', 'https://amocls.org/', 'https://advfab.org/', 'https://github.com/pillars-infra/network-gitops']) {
    assert(html.includes(`<h3><a href="${link}"`), `Home page ${locale} does not present ${link}`);
  }
  assert(html.match(/<a class="pill" href="([^"]+)"/)?.[1] === '#install', `Home page ${locale}: the first button must lead to the installation`);
  assert(/<a class="pill" href="https:\/\/pillars-infra\.github\.io\/network-gitops\/(?:zh\.html)?#start"/.test(html), `Home page ${locale} has no installer link`);
  assert(html.includes('id="whose-cluster"'), `Home page ${locale} does not say whose cluster is shown`);
}

// Every page shows who is signed in and can sign out, and starts no script of another host.
for (const file of readdirSync(dist, { recursive: true }).filter((name) => name.endsWith('.html') && !/^(index|404)\.html$|^my\/|\/account\//.test(name))) {
  const html = readFileSync(join(dist, file), 'utf8');
  for (const part of ['data-shell', 'data-out', '/my/session.js', '/shell.js', '/shell.css']) assert(html.includes(part), `${file} has no ${part}`);
  assert(!/<script[^>]+src="(?:https?:)?\/\//.test(html), `${file} starts a script of another host`);
}
for (const locale of languages) {
  assert(readFileSync(join(dist, locale, 'account/index.html'), 'utf8').includes(`/my/#lang=${locale}`), `The old account page ${locale} does not lead to the new one`);
}

const sitemapPath = join(dist, 'sitemap.xml');
assert(existsSync(sitemapPath), 'Missing sitemap.xml');
if (existsSync(sitemapPath)) {
  const sitemap = readFileSync(sitemapPath, 'utf8');
  assert(sitemap.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), 'Missing sitemap namespace');
  assert(sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'), 'Missing xhtml namespace');
  assert((sitemap.match(/hreflang="x-default"/g) || []).length >= routeSections.length, 'Missing sitemap x-default alternates');
}

const robotsPath = join(dist, 'robots.txt');
assert(existsSync(robotsPath), 'Missing robots.txt');
if (existsSync(robotsPath)) {
  const robots = readFileSync(robotsPath, 'utf8');
  assert(/Sitemap:\s*https?:\/\/.+\/sitemap\.xml/.test(robots), 'robots.txt does not point to sitemap.xml');
}

const indexNowKeyPath = join(dist, `${indexNowKey}.txt`);
assert(existsSync(indexNowKeyPath), 'Missing IndexNow key file');
if (existsSync(indexNowKeyPath)) {
  assert(readFileSync(indexNowKeyPath, 'utf8').trim() === indexNowKey, 'IndexNow key file content mismatch');
}

if (process.exitCode) process.exit(process.exitCode);
console.log(`Verified ${languages.length} locales across ${routeSections.length} route section(s).`);
