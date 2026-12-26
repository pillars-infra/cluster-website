import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './site.mjs';
import { authConfig } from './auth.mjs';

const issuer = 'https://idp.example/auth/v1';
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const env = {
  AUTH_DEFAULT_SOURCE: 're8ch',
  AUTH_SOURCES: JSON.stringify({ re8ch: { issuer, clientId: 'pillars' }, other: { issuer: 'https://other.example', clientId: 'x' } }),
  AUTH_CLIENT_SECRETS: JSON.stringify({ re8ch: 's:cret', other: 'y' }),
  AUTH_COOKIE_KEY: Buffer.alloc(32, 7).toString('base64url'),
};
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'k1' };

async function idToken(claims, header = {}) {
  const text = `${b64({ alg: 'ES256', kid: 'k1', ...header })}.${b64(claims)}`;
  return `${text}.${Buffer.from(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, Buffer.from(text))).toString('base64url')}`;
}

// An identity source that answers with the given claims, and records what it was sent.
function source(t, change = {}) {
  const seen = { discovery: 0 };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const address = url.url ?? String(url);
    if (address.endsWith('/.well-known/openid-configuration')) {
      return Response.json({ issuer: address.replace('/.well-known/openid-configuration', ''), authorization_endpoint: `${issuer}/oauth/authorize`, token_endpoint: `${issuer}/oauth/token`, jwks_uri: `${issuer}/jwks` });
    }
    if (address === `${issuer}/jwks`) return Response.json({ keys: [jwk] });
    if (address === `${issuer}/oauth/token`) {
      seen.token = { form: new URLSearchParams(options.body), authorization: options.headers.Authorization };
      const claims = { iss: issuer, aud: 'pillars', sub: 'u1', exp: Date.now() / 1000 + 300, nonce: seen.nonce, email: 'a@example.org', email_verified: true, name: 'Ann', ...change.claims };
      return Response.json({ access_token: 'TOKEN', id_token: change.token ? await change.token(claims) : await idToken(claims) });
    }
    seen.passed = address;
    return new Response('discovery', { status: 404 });
  });
  return seen;
}

const jar = (response) => response.headers.getSetCookie().filter((c) => !c.includes('Max-Age=0')).map((c) => c.split(';')[0]).join('; ');
const get = (path, cookie = '', options = {}) => worker.fetch(new Request(`https://pilrs.org${path}`, { headers: { Cookie: cookie, ...options.headers }, method: options.method }), options.env ?? env);

async function begin(seen, path = '/auth/start?source=re8ch&return_to=/en/account/') {
  const response = await get(path);
  const to = new URL(response.headers.get('Location'));
  seen.nonce = to.searchParams.get('nonce');
  return { response, to, state: to.searchParams.get('state'), cookie: jar(response) };
}

test('without a source the default one is named in the address', async (t) => {
  source(t);
  const response = await get('/auth/start?return_to=/en/account/');
  assert.equal(response.headers.get('Location'), 'https://pilrs.org/auth/start?source=re8ch&return_to=%2Fen%2Faccount%2F');
  assert.equal((await get('/auth/start?source=evil')).status, 400);
  assert.equal((await get('/auth/start?source=constructor')).status, 400);
});

test('a person signs in, is recognised and signs out', async (t) => {
  const seen = source(t);
  const { response, to, state, cookie } = await begin(seen);
  assert.equal(to.searchParams.get('redirect_uri'), 'https://pilrs.org/auth/callback/re8ch');
  assert.equal(to.searchParams.get('code_challenge_method'), 'S256');
  assert.match(response.headers.getSetCookie()[0], /^__Host-pillars-login=.*; Path=\/; Secure; HttpOnly; SameSite=Lax/);
  const back = await get(`/auth/callback/re8ch?code=c1&state=${state}`, cookie);
  assert.equal(back.headers.get('Location'), 'https://pilrs.org/en/account/');
  assert.equal(seen.token.authorization, `Basic ${btoa('pillars:s%3Acret')}`);
  const digest = await crypto.subtle.digest('SHA-256', Buffer.from(seen.token.form.get('code_verifier')));
  assert.equal(Buffer.from(digest).toString('base64url'), to.searchParams.get('code_challenge'));
  assert.ok(!back.headers.getSetCookie().join().includes('TOKEN'));
  const session = jar(back);
  assert.deepEqual((await (await get('/auth/session', session)).json()).user, { source: 're8ch', subject: 'u1', name: 'Ann', email: 'a@example.org' });
  const changed = { ...env, AUTH_SOURCES: env.AUTH_SOURCES.replace(issuer, 'https://new.example') };
  assert.equal((await (await get('/auth/session', session, { env: changed })).json()).user, null);
  assert.equal((await get('/auth/logout', session, { method: 'POST', headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await get('/auth/logout', session)).status, 405);
  const out = await get('/auth/logout', session, { method: 'POST', headers: { Origin: 'https://pilrs.org' } });
  assert.equal(out.status, 204);
  assert.match(out.headers.getSetCookie()[0], /^__Host-pillars-session=;.*Max-Age=0/);
});

test('a source without a client secret is a public client', async (t) => {
  const seen = source(t);
  const { state, cookie } = await begin(seen);
  const response = await get(`/auth/callback/re8ch?code=c&state=${state}`, cookie, { env: { ...env, AUTH_CLIENT_SECRETS: undefined } });
  assert.match(jar(response), /^__Host-pillars-session=/);
  assert.equal(seen.token.authorization, undefined);
  assert.equal(seen.token.form.get('client_id'), 'pillars');
  assert.ok(seen.token.form.get('code_verifier'));
});

test('answers that do not fit the sign-in are refused', async (t) => {
  const seen = source(t);
  const { state, cookie } = await begin(seen);
  const swapped = cookie.replace('pillars-login', 'pillars-session');
  for (const [path, jarred] of [
    [`/auth/callback/re8ch?code=c&state=wrong`, cookie], [`/auth/callback/re8ch?code=c&state=${state}`, ''],
    [`/auth/callback/other?code=c&state=${state}`, cookie], [`/auth/callback/re8ch?code=c&state=${state}&iss=https://other.example`, cookie],
    [`/auth/callback/re8ch?error=access_denied&state=${state}`, cookie], [`/auth/callback/re8ch?code=c&state=${state}`, `${cookie}; ${cookie}`],
  ]) {
    const response = await get(path, jarred);
    assert.match(response.headers.get('Location'), /\?login=failed$/, path);
    assert.equal(jar(response), '', path);
  }
  assert.equal(seen.token, undefined);
  assert.equal((await (await get('/auth/session', swapped)).json()).user, null);
});

test('ID tokens that are not for this sign-in are refused', async (t) => {
  const cases = {
    issuer: { claims: { iss: 'https://other.example' } }, audience: { claims: { aud: 'someone' } }, party: { claims: { aud: ['pillars', 'x'], azp: 'x' } },
    nonce: { claims: { nonce: 'old' } }, expired: { claims: { exp: 1 } }, 'no expiry': { claims: { exp: undefined } }, nobody: { claims: { sub: undefined } },
    unsigned: { token: async (claims) => `${b64({ alg: 'none' })}.${b64(claims)}.` },
    forged: { token: async (claims) => { const [h, , s] = (await idToken(claims)).split('.'); return `${h}.${b64({ ...claims, sub: 'admin' })}.${s}`; } },
    key: { token: (claims) => idToken(claims, { kid: 'k2' }) },
  };
  for (const [name, change] of Object.entries(cases)) await t.test(name, async (inner) => {
    const seen = source(inner, change);
    const { state, cookie } = await begin(seen);
    const response = await get(`/auth/callback/re8ch?code=c&state=${state}`, cookie);
    assert.equal(response.headers.get('Location'), 'https://pilrs.org/en/account/?login=failed');
    assert.equal(jar(response), '');
  });
});

test('an address the source does not vouch for is left out', async (t) => {
  const seen = source(t, { claims: { email_verified: false } });
  const { state, cookie } = await begin(seen);
  const session = jar(await get(`/auth/callback/re8ch?code=c&state=${state}`, cookie));
  assert.equal((await (await get('/auth/session', session)).json()).user.email, null);
});

test('people only return to pages of this site', async (t) => {
  for (const path of ['//evil.example', 'https://evil.example/', '/\\evil.example', '/auth/start']) {
    const seen = source(t);
    const { state, cookie } = await begin(seen, `/auth/start?source=re8ch&return_to=${encodeURIComponent(path)}`);
    const response = await get(`/auth/callback/re8ch?code=c&state=${state}`, cookie);
    assert.equal(response.headers.get('Location'), 'https://pilrs.org/', path);
    t.mock.restoreAll();
  }
});

test('without complete settings nothing changes', async (t) => {
  for (const change of [{ AUTH_DEFAULT_SOURCE: '' }, { AUTH_DEFAULT_SOURCE: 'none' }, { AUTH_CLIENT_SECRETS: '{' }, { AUTH_COOKIE_KEY: 'AAAA' }, { AUTH_SOURCES: undefined }]) {
    assert.equal(authConfig({ ...env, ...change }), null);
  }
  const seen = source(t);
  assert.equal((await get('/auth/session', '', { env: {} })).status, 404);
  assert.equal(seen.passed, 'https://pilrs.org/auth/session');
});
