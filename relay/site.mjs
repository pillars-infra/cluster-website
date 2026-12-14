import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

export function siteServer({ id, peers, secret, local = false }) {
  if (!secret || secret.length < 32 || !peers[id]) throw Error('Missing site configuration');
  const endpoints = new Map(Object.entries(peers).map(([site, address]) => {
    const url = new URL(address);
    if (url.origin !== address || (url.protocol !== 'https:' && !(local && url.hostname === '127.0.0.1' && url.protocol === 'http:'))) {
      throw Error('Invalid peer origin');
    }
    return [site, url.origin + '/echo'];
  }));
  const expected = Buffer.from('Bearer ' + secret);
  const seen = new Map();
  let busy = 0;
  return createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
    function reply(status, data = {}) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    }
    const auth = Buffer.from(req.headers.authorization || '');
    if (req.method !== 'POST' || req.url !== '/echo') return reply(404);
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) return reply(403);
    if (!(Number(req.headers['content-length']) <= 512)) return reply(413);
    if (busy >= 8) return reply(429);
    busy++;
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      let packet;
      try { packet = JSON.parse(body); } catch { return reply(400); }
      const { requestId, route, index, expires } = packet || {};
      const now = Date.now();
      if (!Array.isArray(route) || ![2, 3].includes(route.length) || !route.every(site => endpoints.has(site)) ||
          new Set(route).size !== route.length || !Number.isInteger(index) || route[index] !== id ||
          typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/.test(requestId) ||
          !Number.isSafeInteger(expires) || expires <= now || expires > now + 15000) return reply(400);
      for (const [key, until] of seen) if (until <= now) seen.delete(key);
      if (seen.has(requestId)) return reply(409);
      if (seen.size >= 256) return reply(429);
      seen.set(requestId, expires);
      const received = new Date().toISOString();
      const next = route[index + 1];
      let downstream = [];
      if (next) {
        const response = await fetch(endpoints.get(next), {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(Math.min(4500, expires - now)),
          headers: { authorization: req.headers.authorization, 'content-type': 'application/json' },
          body: JSON.stringify({ requestId, route, index: index + 1, expires }),
        });
        if (!response.ok) return reply(502);
        const receipt = await response.json();
        if (receipt.requestId !== requestId || receipt.ack !== route.at(-1) ||
            receipt.hops?.length !== route.length - index - 1 ||
            !receipt.hops.every((hop, i) => hop.site === route[index + i + 1])) return reply(502);
        downstream = receipt.hops;
      }
      reply(200, { requestId, ack: route.at(-1), hops: [
        { site: id, received, responded: new Date().toISOString() }, ...downstream,
      ] });
    } catch { reply(502); } finally { busy--; }
  });
}
