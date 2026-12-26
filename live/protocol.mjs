// What a cluster may publish, and how it proves who it is. No Cloudflare
// imports here, so plain `node --test` covers all of it.
export const AUDIENCE = 'https://pilrs.org/api/public/live';
export const MAX_BODY = 128 * 1024;
const MAX_EVENTS = 120;
const MAX_ROUTES = 400;
const MAX_TOKEN_LIFE = 2 * 3600;
const KINDS = new Set(['control', 'tcp', 'udp', 'icmp', 'health', 'dns', 'https', 'http', 'db', 'cache', 'tunnel', 'telemetry', 'mail']);
const SITE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PREFIX = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}0\/24$/;
const COUNTRY = /^[A-Z]{2}$/;

const bytes = (part) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (part) => JSON.parse(new TextDecoder().decode(bytes(part)));

// Returns the source a Kubernetes service account token belongs to, or null.
export async function authenticate(header, sources, now = Date.now()) {
  try {
    const [h, p, s, extra] = /^Bearer (\S+)$/.exec(header || '')[1].split('.');
    if (extra !== undefined) return null;
    const { alg, kid } = json(h);
    const claims = json(p);
    if (alg !== 'RS256') return null;
    const source = sources.find((x) => x.issuer === claims.iss && x.subject === claims.sub);
    const jwk = source?.keys.find((k) => k.kid === kid && k.kty === 'RSA');
    if (!jwk) return null;
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const seconds = now / 1000;
    if (!audience.some((a) => a === AUDIENCE) || !(claims.exp > seconds) || !(claims.iat <= seconds + 60) ||
        claims.exp - claims.iat > MAX_TOKEN_LIFE) return null;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, algorithm, false, ['verify']);
    return await crypto.subtle.verify(algorithm, key, bytes(s), new TextEncoder().encode(`${h}.${p}`)) ? source : null;
  } catch {
    return null;
  }
}

// Rebuilds a batch from an allowlist; anything not named here is dropped.
export function sanitizeBatch(raw, cluster, sites, now = Date.now()) {
  const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  const site = (id) => {
    const full = SITE.test(id) ? `${cluster}-${id}` : '';
    return sites.has(full) ? full : null;
  };
  const ends = (x) => {
    const to = site(x?.to);
    if (!to || !KINDS.has(x.k)) return null;
    const f = site(x.f);
    if (f) return f === to ? null : { f, to, k: x.k };
    if (x.f !== undefined || (x.d !== 'in' && x.d !== 'out')) return null;
    return { d: x.d, to, k: x.k, ...(COUNTRY.test(x.cc) && { cc: x.cc }) };
  };
  const routes = (Array.isArray(raw?.routes) ? raw.routes : []).slice(0, MAX_ROUTES).flatMap((r) => {
    const e = ends(r);
    const n = count(r?.n);
    return e && n ? [{ ...e, n }] : [];
  });
  const events = (Array.isArray(raw?.events) ? raw.events : []).slice(0, MAX_EVENTS).flatMap((x) => {
    const e = ends(x);
    const t = Date.parse(x?.t);
    // A packet older than a minute is not live any more.
    if (!e || !(t > now - 60000) || t > now + 5000) return [];
    if (!e.f && PREFIX.test(x.ext)) e.ext = x.ext;
    return [{ t, ...e }];
  });
  const ms = Number(raw?.ms);
  return { ok: raw?.ok === true, ms: ms >= 100 && ms <= 60000 ? Math.round(ms) : 1000, lost: count(raw?.lost), routes, events };
}
