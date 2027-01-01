import test from 'node:test';
import assert from 'node:assert/strict';
import { inquiry, isInquiry, origin } from './inquiry.mjs';

const env = { INQUIRY_FORM: 'https://inbox.example/form' };
const good = { email: 'ada@example.com', message: 'How do I start?', consent: 'yes' };
const ask = (fields, { url = 'https://pilrs.org/en/contact/?site=pbedge.org&page=/wiki/', headers = {} } = {}) => new Request(url, {
  method: 'POST', body: new URLSearchParams(fields), headers: { Origin: 'https://pilrs.org', Accept: 'application/json', ...headers },
});

test('a question reaches the inbox with the product and page it came from', async () => {
  let sent;
  const send = async (to, { body }) => { sent = { to, ...JSON.parse(body) }; return new Response('{}'); };
  assert.equal((await inquiry(ask(good), env, send)).status, 204);
  assert.equal(sent.to, env.INQUIRY_FORM);
  assert.deepEqual(Object.fromEntries(sent.fields.map(({ name, value }) => [name, value])), {
    email: good.email, message: good.message, re8ch_product: 'Public Edge', re8ch_site: 'pbedge.org', re8ch_page: '/wiki/',
  });
  const plain = await inquiry(ask(good, { headers: { Accept: 'text/html' } }), env, send);
  assert.deepEqual([plain.status, plain.headers.get('Location')], [303, '/en/contact/#received']);
});

test('the visitor is told when the inbox did not take the question', async () => {
  for (const send of [async () => new Response('', { status: 500 }), async () => { throw new Error('down'); }]) {
    assert.equal((await inquiry(ask(good), env, send)).status, 503);
    assert.equal((await inquiry(ask(good, { headers: { Accept: 'text/html' } }), env, send)).headers.get('Location'), '/en/contact/#failed');
  }
  assert.equal((await inquiry(ask(good), {})).status, 503);
});

test('incomplete, automatic, foreign and oversized requests go nowhere', async () => {
  const send = async () => assert.fail('sent');
  for (const wrong of [{ consent: '' }, { email: 'ada' }, { message: 'x' }, { message: 'x'.repeat(2901) }, { website: 'spam' }]) {
    assert.equal((await inquiry(ask({ ...good, ...wrong }), env, send)).status, 400);
  }
  assert.equal((await inquiry(ask(good, { headers: { Origin: 'https://elsewhere.example' } }), env, send)).status, 403);
  assert.equal((await inquiry(ask(good, { headers: { 'Content-Type': 'text/plain' } }), env, send)).status, 415);
  assert.equal((await inquiry(ask({ ...good, message: 'x'.repeat(50000) }), env, send)).status, 413);
});

test('only the two pages take questions, and a strange origin counts as the home page', () => {
  assert.ok(isInquiry(ask(good)));
  assert.ok(!isInquiry(new Request('https://pilrs.org/en/contact/')));
  assert.ok(!isInquiry(ask(good, { url: 'https://pilrs.org/my/' })));
  assert.deepEqual(origin(new URL('https://pilrs.org/en/contact/?site=evil.example&page=//evil.example')), { site: 'pilrs.org', page: '/' });
  assert.deepEqual(origin(new URL('https://pilrs.org/en/contact/?site=constructor&page=/a?token=1')), { site: 'pilrs.org', page: '/a' });
});
