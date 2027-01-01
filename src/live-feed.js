// The live feed: connection, honest freshness, and rolling counts.
// Nothing here falls back to recorded or sample data.
export const FRESH = 6000; // without a reading for this long the picture is not live
const WINDOW = 10000;
const PATIENCE = 12000; // how long a first connection may take

// What a status code means to somebody who never saw one.
export const RESULT = (code) => (code < 400 ? 'good' : code < 500 ? 'denied' : 'failed');

export class Feed {
  constructor(now = Date.now()) {
    this.since = now;
    this.batches = [];
    this.nodes = new Map();
    this.offset = 0; // server clock minus this browser's clock
    this.last = 0;
  }

  // Returns true when the message holds something new to draw.
  take(message, now = Date.now()) {
    this.offset = message.now - now;
    for (const at of Object.values(message.last || {})) this.last = Math.max(this.last, at);
    if (message.type !== 'packets' || !message.ok) return false;
    this.last = Math.max(this.last, message.now);
    this.batches.push(message);
    if (message.nodes?.length) this.nodes = new Map(message.nodes.map((n) => [n.id, n]));
    return true;
  }

  // waiting: still connecting. off: the data stopped, or never came.
  state(now = Date.now()) {
    if (!this.last) return now - this.since > PATIENCE ? 'off' : 'waiting';
    return now + this.offset - this.last > FRESH ? 'off' : this.batches.length ? 'on' : 'waiting';
  }

  // The last ten seconds. Packets are per second, requests are counted.
  sums(now = Date.now()) {
    this.batches = this.batches.filter((b) => b.now > now + this.offset - WINDOW);
    const seconds = this.batches.reduce((sum, b) => sum + b.ms, 0) / 1000 || 1;
    const links = new Map(), out = {}, into = {}, doors = {}, served = {};
    const add = (table, key, n) => { table[key] = (table[key] || 0) + n; };
    let total = 0;
    for (const b of this.batches) {
      for (const r of b.routes) if (r.d) total += r.n / seconds;
      for (const { f, to, n } of b.links || []) {
        const key = `${f}|${to}`;
        links.set(key, { f, to, rate: (links.get(key)?.rate || 0) + n / seconds });
        add(out, f, n / seconds);
        add(into, to, n / seconds);
        total += n / seconds;
      }
      for (const { p, r, n } of b.doors?.n || []) add(doors[p] ??= {}, r, n);
      for (const { to, code, n } of b.served?.n || []) add(served[to] ??= {}, RESULT(code), n);
    }
    return { total, lost: this.batches.reduce((sum, b) => sum + b.lost, 0), links: [...links.values()], out, into, doors, served };
  }
}
