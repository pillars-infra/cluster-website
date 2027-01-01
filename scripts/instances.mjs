import { production, development } from '../live/policy.mjs';

const urls = {
  re8ch: 'https://pillars-live.apps.re8ch.com/api/public/live',
  sandbox: 'http://127.0.0.1:18081/api/public/live',
};

export function feedSource(lab) {
  const entries = (lab ? development : production).map(id => [id, urls[id]]);
  return `const feeds = new Map(${JSON.stringify(entries)});
const instance = ['/network-live', '/network-live.html'].includes(location.pathname)
  ? new URLSearchParams(location.search).get('instance') : null;
const SOURCE = instance === null && /^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname)
  ? '/api/public/live' : feeds.get(instance ?? 're8ch');`;
}
