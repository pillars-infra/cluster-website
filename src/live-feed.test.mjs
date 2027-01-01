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
  assert.equal(feed.take(batch(101000, { ok: false }), 101000), false, 'a publisher that cannot see traffic draws nothing');
  assert.equal(feed.state(101000), 'waiting');
  assert.equal(feed.take(batch(102000), 102000), true);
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

test('sums use full counts, the last ten seconds and the server clock', () => {
  const feed = new Feed();
  const steps = { nodes: [{ id: 'h1', site: 'c1-a', kind: 'home', up: true }], links: [{ f: 'h1', to: 's1', n: 30 }, { f: 's1', to: 'h1', n: 10 }],
    doors: { n: [{ p: 'web', r: 'ok', n: 3 }, { p: 'other', r: 'none', n: 2 }], events: [] },
    served: { n: [{ to: 's1', code: 200, n: 4 }, { to: 's1', code: 302, n: 1 }, { to: 's1', code: 404, n: 2 }, { to: 'h1', code: 503, n: 1 }], events: [] } };
  feed.take(batch(1000000, steps), 5000);
  feed.take(batch(1001000, steps), 6000);
  const sums = feed.sums(6000);
  assert.equal(sums.total, 45); // between machines, and 5 from the internet; sites are in the links already
  assert.deepEqual([sums.out, sums.into], [{ h1: 30, s1: 10 }, { s1: 30, h1: 10 }]);
  assert.deepEqual(sums.links, [{ f: 'h1', to: 's1', rate: 30 }, { f: 's1', to: 'h1', rate: 10 }]);
  assert.deepEqual(sums.doors, { web: { ok: 6 }, other: { none: 4 } });
  assert.deepEqual(sums.served, { s1: { good: 10, denied: 4 }, h1: { failed: 2 } });
  assert.equal(feed.nodes.get('h1').kind, 'home');
  assert.deepEqual(feed.sums(20000).links, []);
});
