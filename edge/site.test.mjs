import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {publicPath} from './site.mjs';

test('only public assets and locale routes are selected', () => {
  for (const path of ['/','/en','/zh-CN/','/en/account/','/zh-CN/download/','/en/download','/en/download/privacy/','/zh-CN/download/support','/en/open/','/zh-CN/open','/open.js','/my/','/my/my.js','/my/session.js','/shell.js','/shell.css','/download','/download.css','/pillars-mac.png','/downloads/pillars-mac.json','/downloads/Pillars-0.1.0-alpha.4.zip','/downloads/pillars-windows.json','/downloads/Pillars-0.1.0-alpha.7-setup.exe','/updates/ar/','/network-live.html','/api/public/flows.json']) assert.ok(publicPath(path),path);
  for (const path of ['/login','/re8ch','/re8ch/','/re8ch/control','/api','/api/user','/auth/callback','//example.org','/en/private','/downloads/','/downloads/other.zip','/downloads/setup.exe','/downloads/Pillars-1/../x.zip','/en/downloads/','/en/download/other','/en/account/privacy','/open','/en/open/x','/my/other','/my/../login']) assert.ok(!publicPath(path),path);
});
test('the live pages can load their own scripts', () => {
  for (const path of ['/network-live.js','/home-live.js','/live-view.js','/live-feed.js']) assert.ok(publicPath(path),path);
});
test('preserve service requests and isolate public headers', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url,options]);
    return new Response(null,{status:302,headers:{Location:'https://cluster.re8ch.com/en/', 'Set-Cookie':'x=y'}});
  });
  const discovery = new Request('https://pilrs.org/re8ch');
  await worker.fetch(discovery);
  assert.equal(calls[0][0],discovery);
  const req = new Request('https://pilrs.org/?token=private',{headers:{Cookie:'test=1',Authorization:'test'}});
  const result = await worker.fetch(req);
  assert.equal(calls[1][0].href,'https://cluster.re8ch.com/');
  assert.equal(calls[1][1].headers.has('Cookie'),false);
  assert.equal(calls[1][1].headers.has('Authorization'),false);
  assert.equal(result.headers.get('Location'),'https://pilrs.org/en/');
  assert.equal(result.headers.has('Set-Cookie'),false);
});
