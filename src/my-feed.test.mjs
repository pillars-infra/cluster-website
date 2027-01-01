import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY, batchOf } from './my-feed.js';

const at = (s) => new Date(Date.UTC(2027, 0, 1, 0, 0, s)).toISOString();
const mac = (more) => ({ name: 'mac', online: true, since: at(0), sent: 100, received: 50, ms: 9, events: [], ...more });
const visit = { id: 1, at: at(9), kind: 'visit', share: 'web', who: 'Li', status: 200, ms: 12 };

test('packets are what was added since the last answer, and each request is shown once', () => {
  const before = new Map(), known = new Map();
  const first = batchOf({ now: at(10), computers: [mac({ events: [visit] })] }, before, known);
  assert.deepEqual(first.links, []);
  assert.deepEqual(first.trips.map((t) => [t.f, t.to, t.ms]), [['who:Li', 'mac', 12]]);
  const next = batchOf({ now: at(12), computers: [mac({ sent: 130, received: 60, events: [visit, { id: 2, at: at(11), kind: 'report', ms: 9 }] })] }, before, known);
  assert.equal(next.ms, 2000);
  assert.deepEqual(next.links, [{ f: 'mac', to: ENTRY, n: 30 }, { f: ENTRY, to: 'mac', n: 10 }]);
  assert.deepEqual(next.trips.map((t) => [t.f, t.to]), [['mac', ENTRY]]);
  assert.deepEqual(next.nodes.map((n) => [n.id, n.n]), [[ENTRY, undefined], ['mac', undefined], ['who:Li', 1]]);
});
test('a new connection starts from zero, and old requests are not shown as now', () => {
  const before = new Map(), known = new Map();
  batchOf({ now: at(10), computers: [mac()] }, before, known);
  const again = batchOf({ now: at(40), computers: [mac({ since: at(39), sent: 3, received: 2, events: [visit] })] }, before, known);
  assert.deepEqual([again.links, again.trips], [[], []]);
  const off = batchOf({ now: at(41), computers: [{ name: 'mac', online: false, sent: 0, received: 0, ms: 0, events: [] }] }, before, known);
  assert.deepEqual([off.links, off.nodes[1].up], [[], false]);
});
