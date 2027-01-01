// The answers of somebody's own network, for the scene on "My Pillars".
export const ENTRY = 'entry';
const RECENT = 8000;     // an older request is not "now"
const REMEMBER = 600000; // how long somebody stays on the page after their last request
const person = (event) => `who:${event.who || ''}`;

// What the network counted since the last answer, in the form of the public stream.
export function batchOf(answer, before, known, now = Date.parse(answer.now)) {
  const batch = { type: 'packets', ok: true, now, ms: 0, lost: 0, routes: [], links: [], trips: [], nodes: [{ id: ENTRY, kind: 'server', up: true }] };
  for (const c of answer.computers) {
    batch.nodes.push({ id: c.name, kind: 'home', up: c.online });
    const last = before.get(c.name), same = last && last.since === c.since;
    before.set(c.name, { since: c.since, sent: c.sent, received: c.received, event: c.events.at(-1)?.id || 0, now });
    if (!c.online) continue;
    if (same) {
      batch.ms = Math.max(batch.ms, now - last.now);
      batch.links.push({ f: c.name, to: ENTRY, n: c.sent - last.sent }, { f: ENTRY, to: c.name, n: c.received - last.received });
    }
    for (const e of c.events) {
      const t = Date.parse(e.at);
      if (e.kind !== 'report') {
        const who = person(e), p = known.get(who) || { n: 0, t: 0 };
        if (!same || e.id > last.event) known.set(who, { n: p.n + 1, t: Math.max(p.t, t) });
      }
      if ((same && e.id <= last.event) || now - t > RECENT) continue;
      batch.trips.push(e.kind === 'report' ? { f: c.name, to: ENTRY, t, ms: e.ms, kind: e.kind } : { f: person(e), to: c.name, t, ms: e.ms, kind: e.kind, share: e.share, status: e.status });
    }
  }
  for (const [id, p] of known) {
    if (now - p.t > REMEMBER) known.delete(id);
    else batch.nodes.push({ id, kind: 'cloud', up: true, n: p.n });
  }
  return batch;
}
