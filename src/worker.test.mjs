import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanitizeNetwork } from './_worker.js';

const doc = (history) => ({
  schemaVersion: 'pillars-network-public-v1',
  generatedAt: '2026-12-24T19:00Z',
  clusters: [{ id: 'c1' }],
  sites: [
    { id: 'c1-a', cluster: 'c1', city: 'Hunan', lat: 28, lng: 113, nodes: '1-3', role: 'control' },
    { id: 'c1-b', cluster: 'c1', city: 'Hubei', lat: 31, lng: 114, nodes: '1-3', role: 'worker' },
  ],
  links: [{ from: 'c1-a', to: 'c1-b', history }],
  history: { t: ['2026-12-24T18:00Z', '2026-12-24T19:00Z'], ...history },
});

test('a missing reading stays missing and a measured zero stays zero', () => {
  const out = sanitizeNetwork(doc({ p50Ms: [21, null], p95Ms: [30, null], reachability: [0, null] }));
  for (const h of [out.links[0].history, out.history]) {
    assert.deepEqual(h.p50Ms, [21, null]);
    assert.deepEqual(h.p95Ms, [30, null]);
    assert.deepEqual(h.reachability, [0, null]);
  }
});

test('out-of-range and non-numeric readings are dropped, not zeroed', () => {
  const out = sanitizeNetwork(doc({ p50Ms: ['', -5], p95Ms: ['x', 1e9], reachability: [2, 1] }));
  assert.deepEqual(out.links[0].history.p50Ms, [null, null]);
  assert.deepEqual(out.links[0].history.p95Ms, [null, null]);
  assert.deepEqual(out.links[0].history.reachability, [null, 1]);
});
