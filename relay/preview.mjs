import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { once } from 'node:events';
import { siteServer } from './site.mjs';
import worker from '../src/_worker.js';

const root = resolve('dist');
async function publicSnapshot(file) {
  try { return await readFile(root + '/api/public/' + file, 'utf8'); }
  catch {
    const response = await fetch('https://cluster.re8ch.com/api/public/' + file, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error('Public snapshot unavailable');
    return response.text();
  }
}
const network = await publicSnapshot('network.json');
const flows = await publicSnapshot('flows.json');
const snapshot = JSON.parse(network);
const ids = snapshot.sites.map(site => site.id);
const secret = randomBytes(32).toString('hex');
const peers = Object.fromEntries(ids.map((id, i) => [id, 'http://127.0.0.1:' + (4610 + i)]));
const routes = [];
for (const from of ids) for (const to of ids) {
  if (from === to) continue;
  const up = (a,b) => snapshot.links.some(link => link.history.reachability.at(-1) > 0 &&
    ((link.from === a && link.to === b) || (link.from === b && link.to === a)));
  if (up(from, to)) routes.push([from, to].join('>'));
  for (const via of ids) if (up(from, via) && up(via, to)) routes.push([from, via, to].join('>'));
}
for (const id of ids) {
  const server = siteServer({ id, peers, secret, local: true });
  server.listen(Number(new URL(peers[id]).port), '127.0.0.1');
  await once(server, 'listening');
}
let recent = [];
const env = {
  LOCAL_ECHO: true, ECHO_ROUTES: JSON.stringify(routes), ECHO_PEERS: JSON.stringify(peers), ECHO_SECRET: secret,
  ECHO_LIMIT: { limit() {
    recent = recent.filter(time => Date.now() - time < 60000);
    if (recent.length >= 20) return { success: false };
    recent.push(Date.now());
    return { success: true };
  } },
};
const types = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1:4512');
    if (req.headers.host !== url.host || url.origin !== 'http://127.0.0.1:4512') { res.writeHead(403).end(); return; }
    if (['/api/public/network.json', '/api/public/flows.json'].includes(url.pathname)) {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(url.pathname.endsWith('flows.json') ? flows : network);
      return;
    }
    if (url.pathname === '/api/public/echo') {
      const request = new Request(url, { method: req.method, headers: req.headers,
        body: req.method === 'POST' ? req : undefined, duplex: 'half' });
      const response = await worker.fetch(request, env);
      res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
      return;
    }
    const file = resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + '/') || file.endsWith('_worker.js')) throw Error();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(data);
  } catch { res.writeHead(404).end(); }
}).listen(4512, '127.0.0.1', () => console.log('http://127.0.0.1:4512/zh-CN/'));
