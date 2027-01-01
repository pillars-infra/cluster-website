// Opens every kind of page in a browser that can reach nothing but the site itself.
//   node scripts/check-standalone.mjs https://pilrs.org
// EXPECT: the commit that /version.txt must name. CHROME: the browser to use.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const site = new URL(process.argv[2] || 'https://pilrs.org').origin;
const somebody = 'https://login.somebody.example';
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const refused = new Map();
const live = new Set(['pillars-live.apps.re8ch.com', new URL(site).host]); // the customer's live data

if (process.env.EXPECT) {
  for (let i = 0; ; i++) {
    const live = await fetch(`${site}/version.txt?${Date.now()}`).then((r) => r.text()).catch(String);
    if (live.trim() === process.env.EXPECT) break;
    if (i > 11) throw new Error(`the site still serves another version: ${live.slice(0, 80)}`);
    await new Promise((done) => setTimeout(done, 5000));
  }
}

async function open(path, wait = 0, session) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (session) await context.addInitScript((value) => sessionStorage.setItem('pillars-session', value), JSON.stringify(session));
  const page = await context.newPage(), wrong = [], hosts = new Set();
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    // On localhost the pages ask for live data here; it still is a cluster's, not the site's.
    const own = url.origin === site && url.pathname !== '/api/public/live';
    if (own || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    hosts.add(url.host);
    refused.set(url.host, (refused.get(url.host) || new Set()).add(path));
    return route.abort();
  });
  page.on('pageerror', (error) => wrong.push(String(error)));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(site)) wrong.push(`${r.status()} ${r.url()}`); });
  const answer = await page.goto(site + path, { waitUntil: 'load' });
  await page.waitForTimeout(wait || 500);
  assert.equal(answer.status(), 200, path);
  assert.ok(await page.locator('h1:visible, #title:visible').count(), `${path} shows no heading`);
  assert.equal(await page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).length), 0, `${path} misses pictures`);
  assert.deepEqual(wrong, [], path);
  if (!session) assert.equal(await page.locator('a[href*="re8ch.com/inquire"]').count(), 0, `${path} keeps links to an inquiry page that is down`);
  return { page, hosts, close: () => context.close() };
}

const locales = ['en', 'zh-CN', 'ar'];
const paths = ['/', '/download', '/my/', ...locales.flatMap((l) => [`/${l}/`, `/${l}/download/`, `/updates/${l}/`]),
  ...['en', 'zh-CN'].flatMap((l) => [`/${l}/open/`, `/${l}/download/privacy/`, `/${l}/download/support/`])];
await Promise.all(paths.map(async (path) => (await open(path)).close()));

// Without the cluster that lends its live data, the pages say so and show no numbers.
const interrupted = { '/en/': /interrupted/, '/zh-CN/': /断开/, '/network-live.html': /断开/ };
await Promise.all(Object.entries(interrupted).map(async ([path, words]) => {
  const { page, close } = await open(path, 14000);
  assert.match(await page.locator('#state, [data-live="state"]').first().textContent(), words, path);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${path.replaceAll('/', '_')}.png` });
  await close();
}));

// While somebody is signed in, no page asks another host for a script.
const session = { network: somebody, secret: 'x', account: 'ada@somebody.example', since: Date.now(), expiresAt: new Date(Date.now() + 36e5).toISOString() };
await Promise.all(['/en/', '/zh-CN/', '/zh-CN/download/', '/updates/zh-CN/', '/network-live.html'].map(async (path) => {
  const { page, hosts, close } = await open(path, 1500, session);
  assert.ok(await page.getByText(session.account).first().isVisible(), `${path} shows the account`);
  assert.deepEqual([...hosts].filter((host) => !live.has(host)), [], `${path} while signed in`);
  await close();
}));
const known = new Set([...live, 'static.cloudflareinsights.com', 'brand-assets.re8ch.com']);
assert.deepEqual([...refused.keys()].filter((host) => !known.has(host)), [], 'hosts that nobody decided on');

// Sign-in goes to the network that the visitor names, whoever runs it.
for (const [lang, button] of [['en', 'Sign in with this network'], ['zh-CN', '用这个网络的账户登录']]) {
  const { page, close } = await open(`/my/#lang=${lang}&home=/${lang}/`);
  await page.route(`${somebody}/**`, (route) => route.fulfill(route.request().url().includes('/about')
    ? { json: { pillars: true, site: true, provider: 'https://id.somebody.example' }, headers: { 'access-control-allow-origin': site } }
    : { contentType: 'text/html', body: '<h1>somebody</h1>' }));
  await page.locator('input[name=network]').fill(somebody);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/my-${lang}.png` });
  await page.getByRole('button', { name: button }).click();
  await page.waitForURL(`${somebody}/.pillars/mine/site?**`);
  await close();
}

const mac = await (await fetch(`${site}/downloads/pillars-mac.json`)).json();
const file = await fetch(`${site}/downloads/${mac.file}`);
assert.equal((await file.arrayBuffer()).byteLength, mac.bytes, 'the download is complete');
assert.equal((await fetch(`${site}/no-such-page`)).status, 404);

await browser.close();
console.log(`${site}: ${paths.length + 3} pages and sign-in work without any other host. Refused requests:`);
for (const [host, pages] of refused) console.log(`  ${host}: ${[...pages].join(' ')}`);
