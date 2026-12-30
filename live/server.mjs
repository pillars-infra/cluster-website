import { publishers } from "./policy.mjs";
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import config from './config.json' with {type:'json'};
import { MAX_BODY, authenticate, sanitizeBatch } from './protocol.mjs';

const PATH = '/api/public/live';
const MAX_VIEWERS = 1000;
const MAX_QUEUED = 32;
const KEEPALIVE = 15000;
const encoder = new TextEncoder();
const reply = (status, text) => new Response(text + '\n', { status, headers: { 'Cache-Control': 'no-store' } });

const handler = {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const hub = env.HUB;
    if (pathname === `${PATH}/publish`) {
      if (request.method !== 'POST') return reply(405, 'method not allowed');
      const source = await authenticate(request.headers.get('Authorization'), env.SOURCES);
      if (!source) return reply(401, 'unauthorized');
      if (!publishers.some(([target, owner]) => target === env.INSTANCE && owner === source.instance)) return reply(403, "wrong instance");
      const body = await request.arrayBuffer();
      if (body.byteLength > MAX_BODY) return reply(413, 'too large');
      let raw;
      try { raw = JSON.parse(new TextDecoder().decode(body)); } catch { return reply(400, 'invalid JSON'); }
      const batch = sanitizeBatch(raw, source.id, new Set(env.SITES.map((s) => s.id)));
      return Response.json(await hub.publish(source.id, batch));
    }
    if (pathname !== PATH) return reply(404, 'not found');
    if (request.method !== 'GET') return reply(405, 'method not allowed');
    return hub.fetch(request);
  },
};

export class PacketHub {
  viewers = new Set();
  last = {};

  async fetch() {
    if (this.viewers.size >= MAX_VIEWERS) return reply(503, 'busy');
    let viewer;
    const stream = new ReadableStream({
      start: (controller) => {
        viewer = controller;
        this.viewers.add(controller);
        this.send(controller, { type: 'hello', now: Date.now(), last: this.last, sites: this.env.SITES });
      },
      cancel: () => this.drop(viewer),
    }, { highWaterMark: MAX_QUEUED });
    this.timer ??= setInterval(() => this.broadcast({ type: 'alive', now: Date.now(), last: this.last }), KEEPALIVE);
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'Access-Control-Allow-Origin': '*',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  publish(cluster, batch) {
    const now = Date.now();
    // `last` is the last time the cluster could actually see its traffic.
    if (batch.ok) this.last[cluster] = now;
    this.broadcast({ type: 'packets', now, cluster, ...batch });
    return { viewers: this.viewers.size };
  }

  broadcast(message) {
    const chunk = encoder.encode(`data: ${JSON.stringify(message)}\n\n`);
    for (const viewer of [...this.viewers]) this.send(viewer, chunk);
  }

  send(viewer, message) {
    try {
      // A reader that fell this far behind is no longer live; it reconnects by itself.
      if (viewer.desiredSize <= 0) throw new Error('slow viewer');
      viewer.enqueue(message instanceof Uint8Array ? message : encoder.encode(`data: ${JSON.stringify(message)}\n\n`));
    } catch (error) {
      try { viewer.error(error); } catch { /* already closed */ }
      this.drop(viewer);
    }
  }

  drop(viewer) {
    this.viewers.delete(viewer);
    if (!this.viewers.size) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }
}

export function serve(settings = config) {
  const env = {...settings, HUB: new PacketHub()};
  env.HUB.env = env;
  return createServer(async (req, res) => {
    try {
      if (req.url === '/ready') return res.writeHead(200).end('ok');
      const chunks = [];
      let size = 0;
      if (req.method === 'POST') {
        for await (const chunk of req) {
          if ((size += chunk.length) > MAX_BODY) return res.writeHead(413).end();
          chunks.push(chunk);
        }
      }
      const request = new Request('http://localhost' + req.url, {
        headers: req.headers, method: req.method,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const response = await handler.fetch(request, env);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      const stream = Readable.fromWeb(response.body);
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy()).pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
}
if (import.meta.main) serve().listen(8080);
