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
  });
  assert.deepEqual(sanitizeBatch(null, 'c1', sites, now), { ok: false, ms: 1000, lost: 0, routes: [], events: [] });
});
