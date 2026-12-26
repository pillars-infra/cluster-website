// Sign-in for pilrs.org. The browser never sees a token: this Worker talks to the
// identity source and keeps only who signed in, sealed in a cookie for this host.
// Every sign-in names its source; AUTH_SOURCES decides which ones exist.

const site = 'https://pilrs.org';
const attemptCookie = '__Host-pillars-login';
const sessionCookie = '__Host-pillars-session';
const attemptSeconds = 600;
const sessionSeconds = 12 * 3600;
const clockSkew = 60;
const discovered = new Map();
const encoder = new TextEncoder();

const toBase64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64url = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const random = () => toBase64url(crypto.getRandomValues(new Uint8Array(32)));
const now = () => Math.floor(Date.now() / 1000);
const own = (object, key) => (Object.hasOwn(object, key) ? object[key] : undefined);

// Returns null unless everything is set, so the routes stay as they were before.
// A source without a client secret is a public client, which PKCE protects.
export function authConfig(env = {}) {
  try {
    const sources = JSON.parse(env.AUTH_SOURCES);
    const secrets = JSON.parse(env.AUTH_CLIENT_SECRETS || '{}');
    const key = fromBase64url(env.AUTH_COOKIE_KEY);
    const complete = Object.entries(sources).every(([id, source]) => /^[a-z0-9-]{1,32}$/.test(id) &&
      new URL(source.issuer).protocol === 'https:' && source.clientId);
    if (!complete || key.length !== 32 || !own(sources, env.AUTH_DEFAULT_SOURCE)) return null;
    return { sources, secrets, key, defaultSource: env.AUTH_DEFAULT_SOURCE };
  } catch { return null; }
}

async function sealKey(config, use) {
  return crypto.subtle.importKey('raw', config.key, 'AES-GCM', false, [use]);
}

// The purpose is authenticated too, so one cookie cannot be used as the other.
async function seal(config, purpose, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) },
    await sealKey(config, 'encrypt'), encoder.encode(JSON.stringify(value)));
  return `${toBase64url(iv)}.${toBase64url(data)}`;
}

async function unseal(config, purpose, request) {
  const found = (request.headers.get('Cookie') || '').split(/;\s*/).filter((part) => part.startsWith(`${purpose}=`));
  if (found.length !== 1) return null;
  try {
    const [iv, data] = found[0].slice(purpose.length + 1).split('.').map(fromBase64url);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) },
      await sealKey(config, 'decrypt'), data);
    const value = JSON.parse(new TextDecoder().decode(plain));
    return value.exp > now() ? value : null;
  } catch { return null; }
}

const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`;

function answer(status, body, { location, cookies = [] } = {}) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  if (location) headers.set('Location', location);
  for (const value of cookies) headers.append('Set-Cookie', value);
  if (body !== null) headers.set('Content-Type', 'application/json');
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
}

async function getJson(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  if (response.status !== 200) throw new Error(`the identity source answered ${response.status}`);
  return response.json();
}

async function discover(source) {
  const known = discovered.get(source.issuer);
  if (known?.until > now()) return known.found;
  const found = await getJson(`${source.issuer.replace(/\/$/, '')}/.well-known/openid-configuration`);
  if (found.issuer !== source.issuer) throw new Error('the discovery document names another issuer');
  for (const name of ['authorization_endpoint', 'token_endpoint', 'jwks_uri']) {
    if (new URL(found[name]).protocol !== 'https:') throw new Error(`${name} is not https`);
  }
  discovered.set(source.issuer, { found, until: now() + 3600 });
  return found;
}

const algorithms = {
  ES256: [{ name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' }, 'EC'],
  RS256: [{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, 'RSASSA-PKCS1-v1_5', 'RSA'],
};

async function verifyIdToken(token, source, endpoints, nonce) {
  const [head, body, signature] = token.split('.');
  const parse = (part) => JSON.parse(new TextDecoder().decode(fromBase64url(part)));
  const header = parse(head);
  const algorithm = own(algorithms, header.alg);
  if (!algorithm) throw new Error('the ID token uses another algorithm');
  const { keys } = await getJson(endpoints.jwks_uri);
  const jwk = keys.find((key) => key.kid === header.kid && key.kty === algorithm[2]);
  if (!jwk) throw new Error('the ID token names an unknown key');
  const { kty, crv, x, y, n, e } = jwk;
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y, n, e }, algorithm[0], false, ['verify']);
  if (!await crypto.subtle.verify(algorithm[1], key, fromBase64url(signature), encoder.encode(`${head}.${body}`))) throw new Error('the ID token has a wrong signature');
  const claims = parse(body);
  const audience = [claims.aud].flat();
  if (claims.iss !== source.issuer) throw new Error('the ID token comes from another issuer');
  if (!audience.includes(source.clientId) || (audience.length > 1 && claims.azp !== source.clientId)) throw new Error('the ID token is for another client');
  if (!(claims.exp > now() - clockSkew)) throw new Error('the ID token has expired');
  if (claims.nonce !== nonce) throw new Error('the ID token belongs to another sign-in');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('the ID token names nobody');
  return claims;
}

function returnPath(value) {
  try {
    const url = new URL(value || '/', site);
    return url.origin === site && !url.pathname.startsWith('/auth/') ? url.pathname : '/';
  } catch { return '/'; }
}

const redirectUri = (id) => `${site}/auth/callback/${id}`;
const failed = (back) => `${site}${back}?login=failed`;

async function start(config, url) {
  const back = returnPath(url.searchParams.get('return_to'));
  const id = url.searchParams.get('source');
  if (!id) {
    const named = new URLSearchParams({ source: config.defaultSource, return_to: back });
    return answer(302, null, { location: `${site}/auth/start?${named}` });
  }
  const source = own(config.sources, id);
  if (!source) return answer(400, { error: 'unknown_source' });
  let endpoints;
  try { endpoints = await discover(source); } catch (error) {
    console.error('sign-in cannot start', id, error.message);
    return answer(302, null, { location: failed(back) });
  }
  const attempt = { source: id, back, state: random(), nonce: random(), verifier: random(), exp: now() + attemptSeconds };
  const challenge = toBase64url(await crypto.subtle.digest('SHA-256', encoder.encode(attempt.verifier)));
  const location = new URL(endpoints.authorization_endpoint);
  for (const [name, value] of Object.entries({
    response_type: 'code', client_id: source.clientId, redirect_uri: redirectUri(id), scope: 'openid profile email',
    state: attempt.state, nonce: attempt.nonce, code_challenge: challenge, code_challenge_method: 'S256',
  })) location.searchParams.set(name, value);
  return answer(302, null, { location: location.href, cookies: [cookie(attemptCookie, await seal(config, attemptCookie, attempt), attemptSeconds)] });
}

async function callback(config, request, url, id) {
  const attempt = await unseal(config, attemptCookie, request);
  const forget = cookie(attemptCookie, '', 0);
  const query = url.searchParams;
  const source = own(config.sources, id);
  // The source comes from the sealed cookie; the address and the answer must agree with it.
  if (!attempt || !source || attempt.source !== id || query.get('state') !== attempt.state ||
      (query.has('iss') && query.get('iss') !== source.issuer)) {
    return answer(302, null, { location: failed('/'), cookies: [forget] });
  }
  try {
    if (!query.get('code')) throw new Error('no code');
    const endpoints = await discover(source);
    const secret = own(config.secrets, id);
    const credentials = secret && btoa([source.clientId, secret].map(encodeURIComponent).join(':'));
    const token = await getJson(endpoints.token_endpoint, {
      method: 'POST',
      headers: { ...(secret && { Authorization: `Basic ${credentials}` }), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: query.get('code'), redirect_uri: redirectUri(id), code_verifier: attempt.verifier, ...(!secret && { client_id: source.clientId }) }).toString(),
    });
    const claims = await verifyIdToken(token.id_token, source, endpoints, attempt.nonce);
    const text = (value) => (typeof value === 'string' ? value.slice(0, 200) : null);
    const session = {
      source: id, issuer: source.issuer, subject: claims.sub, name: text(claims.name),
      email: claims.email_verified === true ? text(claims.email) : null, exp: now() + sessionSeconds,
    };
    return answer(302, null, { location: site + attempt.back, cookies: [forget, cookie(sessionCookie, await seal(config, sessionCookie, session), sessionSeconds)] });
  } catch (error) {
    console.error('sign-in failed', id, error.message);
    return answer(302, null, { location: failed(attempt.back), cookies: [forget] });
  }
}

async function session(config, request) {
  const value = await unseal(config, sessionCookie, request);
  // A source that was removed or replaced no longer vouches for anyone.
  const valid = value && own(config.sources, value.source)?.issuer === value.issuer;
  return answer(200, {
    sources: Object.keys(config.sources), defaultSource: config.defaultSource,
    user: valid ? { source: value.source, subject: value.subject, name: value.name, email: value.email } : null,
  });
}

// Returns undefined for requests that are not about signing in here.
export async function handleAuth(request, env) {
  const url = new URL(request.url);
  const returning = /^\/auth\/callback\/([a-z0-9-]{1,32})$/.exec(url.pathname);
  if (!returning && !['/auth/start', '/auth/session', '/auth/logout'].includes(url.pathname)) return undefined;
  const config = authConfig(env);
  if (!config || url.host !== new URL(site).host) return undefined;
  if (url.protocol !== 'https:') return answer(400, { error: 'https_required' });
  const method = url.pathname === '/auth/logout' ? 'POST' : 'GET';
  if (request.method !== method) return answer(405, { error: 'method_not_allowed' });
  if (returning) return callback(config, request, url, returning[1]);
  if (url.pathname === '/auth/start') return start(config, url);
  if (url.pathname === '/auth/session') return session(config, request);
  if (request.headers.get('Origin') !== site) return answer(403, { error: 'wrong_origin' });
  return answer(204, null, { cookies: [cookie(sessionCookie, '', 0)] });
}
