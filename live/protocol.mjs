// What a cluster may publish, and how it proves who it is. No Cloudflare
// imports here, so plain `node --test` covers all of it.
export const AUDIENCE = 'https://pilrs.org/api/public/live';
export const MAX_BODY = 128 * 1024;
const MAX_EVENTS = 120;
const MAX_ROUTES = 400;
const MAX_NODES = 60;
const MAX_STEPS = 40;
const MAX_TOKEN_LIFE = 2 * 3600;
const KINDS = new Set(['control', 'tcp', 'udp', 'icmp', 'health', 'dns', 'https', 'http', 'db', 'cache', 'tunnel', 'telemetry', 'mail']);
const SITE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PREFIX = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}0\/24$/;
const NODE = /^(.+)-(home|server|cloud)-([1-9]\d?)$/;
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
  const list = (x, most) => (Array.isArray(x) ? x : []).slice(0, most);
  const node = (id) => {
    const [, at, kind, n] = (typeof id === 'string' && NODE.exec(id)) || [];
    return site(at) ? { id: `${site(at)}-${kind}-${n}`, site: site(at), kind } : null;
  };
  // A packet older than a minute is not live any more.
  const time = (x) => {
    const t = Date.parse(x?.t);
    return t > now - 60000 && t < now + 5000 ? t : 0;
  };
  const origin = (x) => ({ ...(COUNTRY.test(x.cc) && { cc: x.cc }), ...(PREFIX.test(x.ext) && { ext: x.ext }) });
  const took = (x) => (x.ms >= 0 && x.ms < 600000 ? { ms: Math.round(x.ms * 100) / 100 } : null);
  const ends = (x) => {
    const to = site(x?.to);
    if (!to || !KINDS.has(x.k)) return null;
    const f = site(x.f);
    if (f) return f === to ? null : { f, to, k: x.k };
    if (x.f !== undefined || (x.d !== 'in' && x.d !== 'out')) return null;
    return { d: x.d, to, k: x.k, ...(COUNTRY.test(x.cc) && { cc: x.cc }) };
  };
  const routes = list(raw?.routes, MAX_ROUTES).flatMap((r) => {
    const e = ends(r);
    const n = count(r?.n);
    return e && n ? [{ ...e, n }] : [];
  });
  const events = list(raw?.events, MAX_EVENTS).flatMap((x) => {
    const e = ends(x);
    const t = time(x);
    if (!e || !t) return [];
    if (!e.f && PREFIX.test(x.ext)) e.ext = x.ext;
    return [{ t, ...e }];
  });
  const nodes = list(raw?.nodes, MAX_NODES).flatMap((x) => (node(x?.id) ? [{ ...node(x.id), up: x.up === true }] : []));
  const links = list(raw?.links, MAX_ROUTES).flatMap((x) => {
    const [f, to] = [node(x?.f), node(x?.to)];
    return f && to && f.id !== to.id && count(x.n) ? [{ f: f.id, to: to.id, n: x.n }] : [];
  });
  const trips = list(raw?.trips, MAX_STEPS).flatMap((x) => {
    const [f, to] = [node(x?.f), node(x?.to)];
    return time(x) && f?.kind === 'home' && to && f.id !== to.id && KINDS.has(x.k) && took(x)
      ? [{ t: time(x), f: f.id, to: to.id, k: x.k, ...took(x), got: x.got === true }] : [];
  });
  const door = (x) => (['web', 'other'].includes(x?.p) && ['ok', 'no', 'none'].includes(x.r) ? { p: x.p, r: x.r } : null);
  const result = (x) => (node(x?.to) && Number.isInteger(x.code) && x.code >= 100 && x.code < 600 ? { to: node(x.to).id, code: x.code } : null);
  const steps = (x, what, more) => ({
    n: list(x?.n, MAX_ROUTES).flatMap((y) => (what(y) && count(y.n) ? [{ ...what(y), n: y.n }] : [])),
    events: list(x?.events, MAX_STEPS).flatMap((y) => (what(y) && time(y) && more(y) ? [{ t: time(y), ...what(y), ...more(y), ...origin(y) }] : [])),
  });
  const doors = steps(raw?.doors, door, (x) => (node(x.to) ? { to: node(x.to).id } : null));
  const served = steps(raw?.served, result, (x) => (node(x.f) && took(x) ? { f: node(x.f).id, ...took(x) } : null));
  const ms = Number(raw?.ms);
  return { ok: raw?.ok === true, ms: ms >= 100 && ms <= 60000 ? Math.round(ms) : 1000, lost: count(raw?.lost), routes, events, nodes, links, trips, doors, served };
}
