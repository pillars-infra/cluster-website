// The live packet feed: connection, honest freshness, and rolling counts.
// Nothing here falls back to recorded or sample data.
export const FRESH = 6000; // without a reading for this long the picture is not live
const WINDOW = 10000;
const PATIENCE = 12000; // how long a first connection may take

export const CATEGORY = (kind) => (['tcp', 'https', 'http', 'db', 'cache', 'mail'].includes(kind) ? 'svc' : 'ops');
export const routeId = (e) => (e.f ? [e.f, e.to].sort().join('|') : 'net');

export class Feed {
  constructor(now = Date.now()) {
    this.since = now;
    this.batches = [];
    this.sites = [];
    this.offset = 0; // server clock minus this browser's clock
    this.last = 0;
  }

  // Returns the packets to draw, or an empty list.
  take(message, now = Date.now()) {
    this.offset = message.now - now;
    if (message.sites) this.sites = message.sites;
    for (const at of Object.values(message.last || {})) this.last = Math.max(this.last, at);
    if (message.type !== 'packets' || !message.ok) return [];
    this.last = Math.max(this.last, message.now);
    this.batches.push(message);
    return message.events;
  }

  // waiting: still connecting. off: the data stopped, or never came.
  state(now = Date.now()) {
    if (!this.last) return now - this.since > PATIENCE ? 'off' : 'waiting';
    return now + this.offset - this.last > FRESH ? 'off' : this.batches.length ? 'on' : 'waiting';
  }

  // Packets per second by route over the last ten seconds, from full counts.
  rates(now = Date.now()) {
    this.batches = this.batches.filter((b) => b.now > now + this.offset - WINDOW);
    const seconds = this.batches.reduce((sum, b) => sum + b.ms, 0) / 1000 || 1;
    const routes = new Map();
    let total = 0;
    for (const r of this.batches.flatMap((b) => b.routes)) {
      const id = routeId(r);
      const route = routes.get(id) || { id, ends: r.f ? [r.f, r.to].sort() : null, rate: 0, mix: {}, countries: {} };
      const rate = r.n / seconds;
      route.rate += rate;
      const c = r.f ? CATEGORY(r.k) : 'net';
      route.mix[c] = (route.mix[c] || 0) + rate;
      if (r.cc) route.countries[r.cc] = (route.countries[r.cc] || 0) + rate;
      routes.set(id, route);
      total += rate;
    }
    return { total, lost: this.batches.reduce((sum, b) => sum + b.lost, 0), routes: [...routes.values()].sort((a, b) => b.rate - a.rate) };
  }
}
