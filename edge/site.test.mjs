import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './site.mjs';

test('pages come from the files of the site, only discovery goes elsewhere', async (t) => {
  const passed = [];
  t.mock.method(globalThis, 'fetch', async (request) => { passed.push(new URL(request.url).pathname); return new Response('service'); });
  const ASSETS = { fetch: async (request) => new Response(`file ${new URL(request.url).pathname}`) };
  const get = async (path, options) => (await worker.fetch(new Request(`https://pilrs.org${path}`, options), { ASSETS })).text();
  for (const path of ['/', '/zh-CN/', '/my/session.js', '/updates/ar/', '/re8chx']) assert.equal(await get(path), `file ${path}`);
  assert.deepEqual(passed, []);
  ASSETS.fetch = async () => new Response('<h1>page</h1>', { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'no-cache' } });
  const page = await worker.fetch(new Request('https://pilrs.org/en/'), { ASSETS });
  assert.equal(page.headers.get('Cache-Control'), 'no-cache, no-transform');
  for (const path of ['/re8ch', '/re8ch/control']) assert.equal(await get(path), 'service');
  await get('/en/', { method: 'POST' });
  assert.deepEqual(passed, ['/re8ch', '/re8ch/control', '/en/']);
});
