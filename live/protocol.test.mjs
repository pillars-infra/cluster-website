import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { AUDIENCE, authenticate, sanitizeBatch } from './protocol.mjs';

const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const { privateKey, publicKey } = pair();
const now = Date.parse('2026-12-25T00:00:00Z');
const source = { id: 'c1', issuer: 'https://k8s.example', subject: 'system:serviceaccount:kube-system:live', keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] };
const good = { iss: source.issuer, sub: source.subject, aud: [AUDIENCE], iat: now / 1000 - 10, exp: now / 1000 + 600 };
const token = (claims = {}, header = {}, key = privateKey) => {
  const body = [{ alg: 'RS256', kid: 'k1', ...header }, { ...good, ...claims }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  return `Bearer ${body}.${sign('sha256', Buffer.from(body), key).toString('base64url')}`;
};

test('only the registered cluster identity may publish', async () => {
  assert.equal(await authenticate(token(), [source], now), source);
  const refused = {
    'no header': undefined, garbage: 'Bearer a.b.c', 'other audience': token({ aud: ['https://kubernetes.default.svc'] }),
    'other account': token({ sub: 'system:serviceaccount:default:x' }), 'other issuer': token({ iss: 'https://x' }),
    expired: token({ exp: now / 1000 - 1 }), 'long lived': token({ exp: now / 1000 + 86400 * 365 }), 'no expiry': token({ exp: undefined }),
    'other key': token({}, {}, pair().privateKey), 'unknown kid': token({}, { kid: 'k2' }), 'alg none': token({}, { alg: 'none' }),
  };
  for (const [name, header] of Object.entries(refused)) assert.equal(await authenticate(header, [source], now), null, name);
  assert.equal(await authenticate(token(), [], now), null, 'no sources configured');
});

const nothing = { nodes: [], links: [], trips: [], doors: { n: [], events: [] }, served: { n: [], events: [] } };

test('a batch is rebuilt from the allowlist', () => {
  const sites = new Set(['c1-a', 'c1-b']);
  const t = new Date(now - 500).toISOString();
  const out = sanitizeBatch({
    ok: true, ms: 1000, node: 'secret-node',
    routes: [{ f: 'a', to: 'b', k: 'tcp', n: 7, pod: 'x' }, { f: 'a', to: 'a', k: 'tcp', n: 1 }, { f: 'zz', to: 'b', k: 'tcp', n: 1 },
      { d: 'out', to: 'a', k: 'https', cc: 'US', n: 2, ext: '8.8.8.8' }, { f: 'a', to: 'b', k: 'tcp', n: -1 }],
    events: [{ t, f: 'a', to: 'b', k: 'dns', ip: '10.0.0.1' }, { t, d: 'in', to: 'b', k: 'https', cc: 'US', ext: '8.8.8.0/24' },
      { t, d: 'in', to: 'b', k: 'https', ext: '8.8.8.8' }, { t: new Date(now - 3600e3).toISOString(), f: 'a', to: 'b', k: 'tcp' }, null],
  }, 'c1', sites, now);
  assert.deepEqual(out, {
    ok: true, ms: 1000, lost: 0,
    routes: [{ f: 'c1-a', to: 'c1-b', k: 'tcp', n: 7 }, { d: 'out', to: 'c1-a', k: 'https', cc: 'US', n: 2 }],
    events: [{ t: now - 500, f: 'c1-a', to: 'c1-b', k: 'dns' }, { t: now - 500, d: 'in', to: 'c1-b', k: 'https', cc: 'US', ext: '8.8.8.0/24' },
      { t: now - 500, d: 'in', to: 'c1-b', k: 'https' }],
    ...nothing,
  });
  assert.deepEqual(sanitizeBatch(null, 'c1', sites, now), { ok: false, ms: 1000, lost: 0, routes: [], events: [], ...nothing });
});

test('the steps of a request are rebuilt from the allowlist too', () => {
  const t = new Date(now - 500).toISOString();
  const [home, cloud] = ['a-home-1', 'b-cloud-2'];
  const out = sanitizeBatch({
    ok: true, ms: 1000,
    nodes: [{ id: home, up: true, name: 'secret' }, { id: cloud, kind: 'x' }, { id: 'zz-home-1' }, { id: 'a-secret-1' }, { id: 7 }, null],
    links: [{ f: home, to: cloud, n: 3, ip: '10.0.0.1' }, { f: home, to: home, n: 3 }, { f: home, to: 'real-name', n: 3 }],
    trips: [{ t, f: home, to: cloud, k: 'db', ms: 4.256, got: 1, port: 5432 }, { t, f: cloud, to: home, k: 'db', ms: 1 }, { t, f: home, to: cloud, k: 'db' }, { t: 'old', f: home, to: cloud, k: 'db', ms: 1 }],
    doors: { n: [{ p: 'web', r: 'ok', n: 2 }, { p: 23, r: 'ok', n: 2 }], events: [{ t, to: home, p: 'other', r: 'none', ext: '8.8.8.8', cc: 'US', port: 23 }] },
    served: { n: [{ to: home, code: 200, n: 4 }, { to: home, code: '200', n: 4 }], events: [{ t, f: cloud, to: home, code: 404, ms: 2, ext: '8.8.8.0/24', path: '/secret' }, { t, to: home, code: 404, ms: 2 }] },
  }, 'c1', new Set(['c1-a', 'c1-b']), now);
  const at = { t: now - 500 };
  assert.deepEqual(out, {
    ok: true, ms: 1000, lost: 0, routes: [], events: [],
    nodes: [{ id: 'c1-a-home-1', site: 'c1-a', kind: 'home', up: true }, { id: 'c1-b-cloud-2', site: 'c1-b', kind: 'cloud', up: false }],
    links: [{ f: 'c1-a-home-1', to: 'c1-b-cloud-2', n: 3 }],
    trips: [{ ...at, f: 'c1-a-home-1', to: 'c1-b-cloud-2', k: 'db', ms: 4.26, got: false }],
    doors: { n: [{ p: 'web', r: 'ok', n: 2 }], events: [{ ...at, p: 'other', r: 'none', to: 'c1-a-home-1', cc: 'US' }] },
    served: { n: [{ to: 'c1-a-home-1', code: 200, n: 4 }], events: [{ ...at, to: 'c1-a-home-1', code: 404, f: 'c1-b-cloud-2', ms: 2, ext: '8.8.8.0/24' }] },
  });
});
