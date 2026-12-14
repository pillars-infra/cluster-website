const PRODUCT = 'cluster';
const ENDPOINTS = new Map([
  ['/api/public/cluster.json', 'cluster.json'],
  ['/api/public/catalog.json', 'catalog.json'],
]);

const NETWORK_PATH = '/api/public/network.json';
const NETWORK_SOURCE = 'https://pillars-infra.github.io/network-gitops/customer-network/network.json';
const FLOWS_PATH = '/api/public/flows.json';
const FLOWS_SOURCE = 'https://pillars-infra.github.io/network-gitops/customer-network/flows.json';
const NETWORK_SCHEMA = 'pillars-network-public-v1';
const MAX_SITES = 64;
const MAX_LINKS = 256;
const MAX_POINTS = 24 * 7;
const ROLES = new Set(['gateway', 'control', 'worker']);
const NODE_BUCKETS = new Set(['1-3', '4-10', '11-50', '51+']);
const SLUG = /^[a-z0-9][a-z0-9-]{0,31}$/;
const HOUR = /^\d{4}-\d{2}-\d{2}T\d{2}:00Z$/;

function num(value, min, max, digits) {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function series(values, min, max, digits, length) {
  if (!Array.isArray(values) || values.length !== length) return null;
  return values.map((value) => num(value, min, max, digits));
}

function text(value, max = 40) {
  return typeof value === 'string' && /^[\p{L}\p{N} .,'-]{1,40}$/u.test(value) ? value.slice(0, max) : null;
}

function hourOf(value) {
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime()) ? date : new Date();
  valid.setUTCMinutes(0, 0, 0);
  return valid.toISOString().replace(':00.000Z', 'Z');
}

// Rebuilds the public network document from an allowlist. Anything not named
// here (IPs, hostnames, node names, namespaces, exact counts) is dropped even
// if the upstream document carries it. Coordinates are rounded to 1 degree.
export function sanitizeNetwork(raw) {
  if (!raw || raw.schemaVersion !== NETWORK_SCHEMA) throw new Error('unexpected schema');
  const t = (raw.history?.t || []).filter((value) => HOUR.test(value)).slice(-MAX_POINTS);
  const len = t.length;
  const clusters = (raw.clusters || []).slice(0, 16)
    .filter((c) => SLUG.test(c?.id))
    .map((c, index) => ({ id: c.id, label: `Cluster ${index + 1}` }));
  const clusterIds = new Set(clusters.map((c) => c.id));
  const sites = (raw.sites || []).slice(0, MAX_SITES)
    .filter((s) => SLUG.test(s?.id) && clusterIds.has(s.cluster))
    .map((s) => ({
      id: s.id,
      cluster: s.cluster,
      city: text(s.city) || '--',
      lat: num(s.lat, -90, 90, 0),
      lng: num(s.lng, -180, 180, 0),
      nodes: NODE_BUCKETS.has(s.nodes) ? s.nodes : '1-3',
      role: ROLES.has(s.role) ? s.role : 'worker',
    }))
    .filter((s) => s.lat !== null && s.lng !== null);
  const siteIds = new Set(sites.map((s) => s.id));
  const links = (raw.links || []).slice(0, MAX_LINKS)
    .filter((l) => siteIds.has(l?.from) && siteIds.has(l?.to) && l.from !== l.to)
    .map((l) => ({
      id: `${l.from}~${l.to}`,
      from: l.from,
      to: l.to,
      history: {
        p50Ms: series(l.history?.p50Ms?.slice(-len), 0, 60000, 1, len),
        p95Ms: series(l.history?.p95Ms?.slice(-len), 0, 60000, 1, len),
        reachability: series(l.history?.reachability?.slice(-len), 0, 1, 4, len),
        requestsPerMinute: series(l.history?.requestsPerMinute?.slice(-len), 0, 1e9, 0, len),
      },
    }))
    .filter((l) => l.history.p50Ms && l.history.reachability);
  const h = raw.history || {};
  return {
    schemaVersion: NETWORK_SCHEMA,
    preview: false,
    generatedAt: hourOf(raw.generatedAt),
    step: '1h',
    clusters,
    sites,
    links,
    history: {
      t,
      p50Ms: series(h.p50Ms?.slice(-len), 0, 60000, 1, len),
      p95Ms: series(h.p95Ms?.slice(-len), 0, 60000, 1, len),
      reachability: series(h.reachability?.slice(-len), 0, 1, 4, len),
      requestsPerMinute: series(h.requestsPerMinute?.slice(-len), 0, 1e9, 0, len),
    },
  };
}

async function networkResponse(request, env) {
  const source = env.NETWORK_PUBLIC_URL || NETWORK_SOURCE;
  try {
    const upstream = await fetch(source, { cf: { cacheTtl: 300, cacheEverything: true }, headers: { Accept: 'application/json' } });
    if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
    const body = sanitizeNetwork(await upstream.json());
    if (!body.sites.length) throw new Error('no public sites');
    return jsonResponse(request, body, { headers: { 'cache-control': 'public, max-age=300, stale-while-revalidate=900' } });
  } catch (error) {
    return jsonResponse(request, {
      schemaVersion: NETWORK_SCHEMA,
      stale: true,
      generatedAt: new Date().toISOString(),
      reason: 'public network snapshot unavailable',
      sites: [],
      links: [],
    });
  }
}

const FLOW_KINDS = new Set(['control', 'tcp', 'udp', 'icmp', 'health', 'dns', 'https', 'http', 'db', 'cache', 'tunnel', 'telemetry', 'mail']);
const FLOW_ID = /^c\d{1,2}-[a-z0-9-]{1,40}$/;
const FLOW_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z?$/;
const FLOW_EXT = /^(\d{1,3}\.){3}0\/24$/;

export function sanitizeFlows(raw) {
  const clusters = (Array.isArray(raw?.clusters) ? raw.clusters : []).slice(0, 8)
    .filter((c) => /^c\d{1,2}$/.test(c?.id)).map((c) => ({ id: c.id, live: Boolean(c.live) }));
  const sites = (Array.isArray(raw?.sites) ? raw.sites : []).slice(0, 64)
    .filter((s) => FLOW_ID.test(s?.id) && Number.isFinite(s.lat) && Number.isFinite(s.lng))
    .map((s) => ({ id: s.id, cluster: String(s.cluster).slice(0, 4), city: String(s.city || '').slice(0, 40),
      lat: Math.round(s.lat), lng: Math.round(s.lng), role: String(s.role || '').slice(0, 16) }));
  const known = new Set(sites.map((s) => s.id));
  const events = (Array.isArray(raw?.events) ? raw.events : []).slice(-20000).flatMap((e) => {
    if (!FLOW_TIME.test(e?.t) || !FLOW_KINDS.has(e.k) || !known.has(e.to)) return [];
    const out = { t: e.t, k: e.k, to: e.to };
    if (known.has(e.f)) out.f = e.f;
    else if (FLOW_EXT.test(e.ext)) { out.ext = e.ext; if (/^[A-Z]{2}$/.test(e.cc)) out.cc = e.cc; if (e.d === 'in' || e.d === 'out') out.d = e.d; }
    else return [];
    return [out];
  });
  return { schemaVersion: 'pillars-network-flows-public-v1', generatedAt: String(raw?.generatedAt || '').slice(0, 24), clusters, sites, events };
}

async function flowsResponse(request, env) {
  try {
    const upstream = await fetch(env.FLOWS_PUBLIC_URL || FLOWS_SOURCE, { cf: { cacheTtl: 300, cacheEverything: true }, headers: { Accept: 'application/json' } });
    if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
    return jsonResponse(request, sanitizeFlows(await upstream.json()), { headers: { 'cache-control': 'public, max-age=300, stale-while-revalidate=900' } });
  } catch (error) {
    return jsonResponse(request, { schemaVersion: 'pillars-network-flows-public-v1', stale: true, clusters: [], sites: [], events: [] });
  }
}

const allowedOrigins = new Set([
  'https://re8ch.com',
  'https://www.re8ch.com',
  'https://image.re8ch.com',
  'https://image-website-16t.pages.dev',
  'https://cluster.re8ch.com',
  'https://cluster-website-6cl.pages.dev',
  'https://observable.re8ch.com',
  'https://observable-website.pages.dev',
  'https://anysiteonearth.re8ch.com',
  'https://ledger.re8ch.com',
  'https://anycam.re8ch.com',
  'https://phonaid.com',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  const headers = {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function staleSnapshot(product, reason = 'latest public snapshot unavailable') {
  return {
    schemaVersion: '2026-06-public-product-data-v1',
    product,
    generatedAt: new Date().toISOString(),
    ttlSeconds: 60,
    stale: true,
    sourceWindow: 'unavailable',
    summary: {},
    quality: { status: 'unavailable', reason },
    anonymousItems: [],
  };
}

function jsonResponse(request, body, init = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    ...init,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=60, stale-while-revalidate=600',
      ...corsHeaders(request),
      ...(init.headers || {}),
    },
  });
}

// The browser chooses a reviewed route, never a target URL or payload.
async function echo(request, env) {
  const reply = (status, value = {}) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
  const configured = env.ECHO_ROUTES && env.ECHO_PEERS && env.ECHO_LIMIT?.limit && env.ECHO_SECRET?.length >= 32;
  if (request.method === 'GET') return reply(200, { enabled: Boolean(configured), local: env.LOCAL_ECHO === true });
  if (request.method !== 'POST') return reply(405);
  const origin = new URL(request.url).origin;
  if (request.headers.get('origin') !== origin || request.headers.get('content-type') !== 'application/json') return reply(403);
  if (!request.headers.has('content-length') || Number(request.headers.get('content-length')) > 256) return reply(413);
  if (!configured) return reply(503);
  const local = new URL(origin).hostname === '127.0.0.1' && env.LOCAL_ECHO === true;
  try {
    const { success } = await env.ECHO_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'shared' });
    if (!success) return reply(429);
    const route = await request.json().catch(() => null);
    const routes = JSON.parse(env.ECHO_ROUTES);
    if (!Array.isArray(route) || ![2, 3].includes(route.length) || !route.every(id => typeof id === 'string' && SLUG.test(id)) ||
        new Set(route).size !== route.length || !Array.isArray(routes) || !routes.includes(route.join('>'))) return reply(400);
    const peers = JSON.parse(env.ECHO_PEERS);
    if (!route.every(id => Object.hasOwn(peers, id))) return reply(400);
    const target = new URL(peers[route[0]]);
    if (target.origin !== peers[route[0]] || (target.protocol !== 'https:' &&
        !(local && target.protocol === 'http:' && target.hostname === '127.0.0.1'))) return reply(503);
    const requestId = crypto.randomUUID();
    const response = await fetch(target.origin + '/echo', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5500),
      headers: { authorization: 'Bearer ' + env.ECHO_SECRET, 'content-type': 'application/json' },
      body: JSON.stringify({ requestId, route, index: 0, expires: Date.now() + 8000 }),
    });
    if (!response.ok) return reply(502);
    const receipt = await response.json();
    if (receipt.requestId !== requestId || receipt.ack !== route.at(-1) || receipt.hops?.length !== route.length ||
        !receipt.hops.every((hop, i) => hop.site === route[i] && Number.isFinite(Date.parse(hop.received)) &&
          Number.isFinite(Date.parse(hop.responded)))) return reply(502);
    const hops = receipt.hops.map(({ site, received, responded }) => ({
      site, received: new Date(received).toISOString(), responded: new Date(responded).toISOString(),
    }));
    return reply(200, { requestId, ack: receipt.ack, hops, local });
  } catch { return reply(502); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/public/echo') return echo(request, env);
    if (url.pathname === NETWORK_PATH) {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
      if (request.method === 'GET') return networkResponse(request, env);
    }
    if (url.pathname === FLOWS_PATH && request.method === 'GET') return flowsResponse(request, env);
    if (request.method === 'OPTIONS' && ENDPOINTS.has(url.pathname)) {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const key = ENDPOINTS.get(url.pathname);
    if (!key || request.method !== 'GET') {
      return env.ASSETS.fetch(request);
    }

    if (!env.PRODUCT_PUBLIC_DATA) {
      return jsonResponse(request, staleSnapshot(key === 'catalog.json' ? 'catalog' : PRODUCT, 'R2 binding unavailable'));
    }

    try {
      const object = await env.PRODUCT_PUBLIC_DATA.get(key);
      if (!object) {
        return jsonResponse(request, staleSnapshot(key === 'catalog.json' ? 'catalog' : PRODUCT, 'snapshot object unavailable'));
      }

      return new Response(object.body, {
        headers: {
          'content-type': object.httpMetadata?.contentType || 'application/json; charset=utf-8',
          'cache-control': 'public, max-age=60, stale-while-revalidate=600',
          ...corsHeaders(request),
        },
      });
    } catch (error) {
      return jsonResponse(request, staleSnapshot(key === 'catalog.json' ? 'catalog' : PRODUCT, error?.message || 'snapshot read failed'));
    }
  },
};
