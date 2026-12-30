import test from 'node:test';
import assert from 'node:assert/strict';
import { feedSource, instanceCard } from '../scripts/instances.mjs';
import { publishers } from './policy.mjs';
import config from './config.json' with {type:'json'};

test('only reviewed streams are available in production', () => {
  assert.doesNotMatch(instanceCard('en', false) + feedSource(false), /sandbox|18081/);
  assert.ok(instanceCard("en", false).includes('action="/network-live"'));
  assert.match(instanceCard('zh-CN', true), /value="sandbox"/);
  assert.match(feedSource(true), /127.0.0.1:18081/);
});

test('each registered source has a grant for its own hub only', () => {
  for (const source of config.SOURCES) {
    assert.deepEqual(publishers.filter(([, owner]) => owner === source.instance),
      [[config.INSTANCE, source.instance]]);
  }
});
