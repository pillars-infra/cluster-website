import test from 'node:test';
import assert from 'node:assert/strict';
import { commandsFor, parseOpen } from './open.js';

test('a complete link, and one with only what is required', () => {
  assert.deepEqual(parseOpen('?name=demo&port=3000&who=everyone&hours=48'), { name: 'demo', port: 3000, who: 'everyone', hours: 48, unknown: false });
  assert.deepEqual(parseOpen('?name=a&port=80'), { name: 'a', port: 80, who: 'link', hours: 24, unknown: false });
  assert.deepEqual(parseOpen(''), { empty: true });
  assert.deepEqual(parseOpen('?utm_source=x'), { empty: true });
});
test('values that are not valid are refused, each with its reason', () => {
  for (const [search, problems] of [
    ['?name=demo', ['port']], ['?port=3000', ['name']], ['?name=Demo&port=3000', ['name']],
    ['?name=a;rm%20-rf&port=3000', ['name']], ['?name=a%0Aid&port=3000', ['name']], ['?name=a%0A&port=3000', ['name']], ['?name=-a&port=3000', ['name']],
    [`?name=${'a'.repeat(41)}&port=3000`, ['name']], ['?name=a&port=0', ['port']], ['?name=a&port=65536', ['port']],
    ['?name=a&port=3e3', ['port']], ['?name=a&port=22', ['control']], ['?name=a&port=6443', ['control']],
    ['?name=a&port=3000&who=all', ['who']], ['?name=a&port=3000&hours=169', ['hours']], ['?name=a&port=3000&hours=0', ['hours']],
    ['?name=a&port=3000&port=22', ['twice']],
  ]) assert.deepEqual(parseOpen(search).problems, problems, search);
  assert.equal(parseOpen('?name=a&port=3000&password=x').unknown, true);
});
test('commands hold only checked values', () => {
  assert.match(commandsFor(parseOpen('?name=demo&port=3000')), /\namong-node share demo 3000\namong-node link demo$/);
  assert.match(commandsFor(parseOpen('?name=demo&port=3000&who=everyone&hours=48')), /among-node publish demo --for 48h$/);
});
