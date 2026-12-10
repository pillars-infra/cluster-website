// Generates src/network-preview.json: an ILLUSTRATIVE dataset in the public
// network schema. It is shown only when /api/public/network.json has no data,
// and the page labels it as illustrative. Numbers are synthetic.
import { writeFileSync } from 'node:fs';

const HOURS = 168;
let seed = 20261210;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

// City-level centroids only (rounded to 1 degree). No node names or addresses.
const sites = [
  ['cn-east', 'c1', 'Shanghai', 31, 121, '4-10', 'control'],
  ['cn-south', 'c1', 'Guangzhou', 23, 113, '1-3', 'worker'],
  ['cn-central', 'c1', 'Changsha', 28, 113, '1-3', 'gateway'],
  ['us-west', 'c2', 'Los Angeles', 34, -118, '1-3', 'gateway'],
  ['eu-central', 'c2', 'Falkenstein', 50, 12, '1-3', 'worker'],
  ['eu-north', 'c2', 'Helsinki', 60, 25, '1-3', 'control'],
  ['sea', 'c2', 'Kuala Lumpur', 3, 102, '1-3', 'gateway'],
].map(([id, cluster, city, lat, lng, nodes, role]) => ({ id, cluster, city, lat, lng, nodes, role }));

const pairs = [
  ['cn-east', 'cn-south', 28], ['cn-east', 'cn-central', 22], ['cn-south', 'cn-central', 18],
  ['cn-east', 'us-west', 138], ['cn-south', 'sea', 46], ['us-west', 'eu-central', 142],
  ['eu-central', 'eu-north', 26], ['eu-north', 'sea', 178], ['sea', 'us-west', 172], ['cn-east', 'eu-central', 196],
];

const now = new Date();
now.setUTCMinutes(0, 0, 0);
const t = Array.from({ length: HOURS }, (_, i) => new Date(now.getTime() - (HOURS - 1 - i) * 3600_000).toISOString().replace(':00.000Z', 'Z'));
const diurnal = (i) => 0.65 + 0.35 * Math.sin(((i % 24) / 24) * Math.PI * 2 - Math.PI / 2) * -1;
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

const links = pairs.map(([from, to, base]) => {
  const p50 = t.map((_, i) => round(base * (1 + 0.06 * diurnal(i) + rand() * 0.05)));
  const p95 = p50.map((v) => round(v * (1.18 + rand() * 0.12)));
  const reach = t.map(() => round(0.9985 + rand() * 0.0015, 4));
  const rpm = t.map((_, i) => Math.round((900 + rand() * 300) * diurnal(i) * (base < 60 ? 3 : 1)));
  return { id: `${from}~${to}`, from, to, history: { p50Ms: p50, p95Ms: p95, reachability: reach, requestsPerMinute: rpm } };
});

const avg = (rows) => rows.reduce((a, b) => a + b, 0) / rows.length;
const history = {
  t,
  p50Ms: t.map((_, i) => round(avg(links.map((l) => l.history.p50Ms[i])))),
  p95Ms: t.map((_, i) => round(avg(links.map((l) => l.history.p95Ms[i])))),
  reachability: t.map((_, i) => round(avg(links.map((l) => l.history.reachability[i])), 4)),
  requestsPerMinute: t.map((_, i) => links.reduce((s, l) => s + l.history.requestsPerMinute[i], 0)),
};

const out = {
  schemaVersion: 'pillars-network-public-v1',
  preview: true,
  generatedAt: now.toISOString(),
  step: '1h',
  clusters: [{ id: 'c1', label: 'Cluster 1' }, { id: 'c2', label: 'Cluster 2' }],
  sites,
  links,
  history,
};
writeFileSync(new URL('../src/network-preview.json', import.meta.url), JSON.stringify(out));
console.log(`wrote ${sites.length} sites, ${links.length} links, ${HOURS} hours`);
