import test from 'node:test';
import assert from 'node:assert/strict';
import { Feed } from './live-feed.js';

const batch = (now, extra = {}) => ({ type: 'packets', now, ok: true, ms: 1000, lost: 0, events: [{ t: now }], routes: [
  { f: 'c1-b', to: 'c1-a', k: 'tcp', n: 30 }, { f: 'c1-a', to: 'c1-b', k: 'dns', n: 10 }, { d: 'out', to: 'c1-a', k: 'https', cc: 'US', n: 5 }], ...extra });

test('never shows live without a recent reading', () => {
  const feed = new Feed(100000);
  assert.equal(feed.state(0), 'waiting');
  feed.take({ type: 'hello', now: 100000, last: {}, sites: [] }, 100000);
  assert.equal(feed.state(100000), 'waiting');
  assert.deepEqual(feed.take(batch(101000, { ok: false }), 101000), [], 'a publisher that cannot see traffic draws nothing');
  assert.equal(feed.state(101000), 'waiting');
  assert.equal(feed.take(batch(102000), 102000).length, 1);
  assert.equal(feed.state(103000), 'on');
  assert.equal(feed.state(109000), 'off');
  const late = new Feed();
  late.take({ type: 'hello', now: 500000, last: { c1: 1000 }, sites: [] }, 500000);
  assert.equal(late.state(500000), 'off', 'the feed stopped before this page opened');
});

test('a feed that never answers is not connecting for ever', () => {
  const feed = new Feed(1000);
  assert.equal(feed.state(12000), 'waiting');
  assert.equal(feed.state(14000), 'off');
});

test('rates use full counts, both directions, and the server clock', () => {
  const feed = new Feed();
  feed.take(batch(1000000), 5000);
  feed.take(batch(1001000), 6000);
  const { total, routes } = feed.rates(6000);
  assert.equal(total, 45);
  assert.deepEqual(routes.map((r) => [r.id, r.rate]), [['c1-a|c1-b', 40], ['net', 5]]);
  assert.deepEqual(routes[0].mix, { svc: 30, ops: 10 });
  assert.deepEqual(routes[1].countries, { US: 5 });
  assert.equal(feed.rates(20000).routes.length, 0);
});
