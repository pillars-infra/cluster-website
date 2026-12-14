import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import worker from '../src/_worker.js';
import { siteServer } from './site.mjs';

const origin = 'http://127.0.0.1:4512';
const route = ['first', 'via', 'last'];
const secret = randomBytes(32).toString('hex');
function dispatch(env, ids = route, source = origin) {
  const body = JSON.stringify(ids);
  return worker.fetch(new Request(origin + '/api/public/echo', {
    method: 'POST', body,
    headers: { origin: source, 'content-type': 'application/json', 'content-length': String(body.length) },
  }), env);
}

test('only an authenticated chain of registered peers can confirm the request', async t => {
  const peers = {};
  const servers = [];
  for (const id of route.toReversed()) {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    peers[id] = 'http://127.0.0.1:' + server.address().port;
    servers.push(server);
    t.after(() => { server.close(); server.closeAllConnections(); });
  }
  for (const [i, id] of route.toReversed().entries()) {
    const handler = siteServer({ id, peers, secret, local: true }).listeners('request')[0];
    servers[i].on('request', handler);
  }
  const env = {
    ECHO_SECRET: secret, ECHO_ROUTES: JSON.stringify(['first>via>last', 'first>via']),
    ECHO_PEERS: JSON.stringify(peers), LOCAL_ECHO: true, ECHO_LIMIT: { limit: () => ({ success: true }) },
  };
  const response = await dispatch(env);
  assert.equal(response.status, 200);
  const receipt = await response.json();
  assert.equal(receipt.ack, 'last');
  assert.deepEqual(receipt.hops.map(hop => hop.site), route);
  assert.equal((await dispatch(env, ['first', 'via'])).status, 200);
  assert.equal((await dispatch(env, ['first', 'last'])).status, 400);
  assert.equal((await dispatch(env, ['first', 'first'])).status, 400);
  assert.equal((await dispatch(env, ['first', 'https://example.org'])).status, 400);
  assert.equal((await dispatch(env, route, 'https://example.org')).status, 403);
  assert.equal((await dispatch({})).status, 503);
  assert.equal((await dispatch({ ...env, LOCAL_ECHO: false })).status, 503);
  assert.equal((await dispatch({ ...env, ECHO_LIMIT: { limit: () => ({ success: false }) } })).status, 429);
  const packet = { requestId: randomUUID(), route, index: 2, expires: Date.now() + 5000 };
  const receive = async (key, data = packet) => (await fetch(peers.last + '/echo', {
    method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify(data),
  })).status;
  assert.equal(await receive('wrong'), 403);
  assert.equal(await receive(secret, { ...packet, expires: 0 }), 400);
  assert.equal(await receive(secret), 200);
  assert.equal(await receive(secret), 409);
  servers[0].close();
  servers[0].closeAllConnections();
  assert.equal((await dispatch(env)).status, 502);
});
