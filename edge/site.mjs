// The discovery Worker remains the Custom Domain origin for every non-site request.
const origin = 'https://cluster.re8ch.com';
const locales = new Set('en zh-CN zh-TW es ar hi pt-BR bn ru ja fr de ko id tr vi it fa ur th pl nl sw ms fil uk he'.split(' '));
const files = new Set((
  '/ /index.html /favicon.ico /favicon-32x32.png /apple-touch-icon.png /brand-icon.png ' +
  '/stage.css /pillars.css /download.css /pillars-mac.png /download /downloads/pillars-mac.json /downloads/pillars-windows.json /client.js /globe.gl.min.js ' +
  '/land-dots.json /network-live.html /network-live ' +
  '/my/ /my/index.html /my/app.css /my/common.js /my/mine.js /my/my.js /my/session.js /shell.js /shell.css ' +
  '/network-live.js /home-live.js /live-view.js /live-feed.js /open.js ' +
  '/robots.txt /sitemap.xml /llms.txt /4790e3784bdc45bf85e11ff304b3868f.txt ' +
  '/api/public/network.json /api/public/flows.json /api/public/cluster.json /api/public/catalog.json'
).split(' '));

export function publicPath(path) {
  if (files.has(path) || path === '/updates' || path.startsWith('/updates/') ||
      /^\/downloads\/Pillars-[0-9a-z.-]+(?:\.zip|-setup\.exe)$/.test(path)) return true;
  const [, lang, ...parts] = path.split('/');
  return locales.has(lang) && /^(?:index\.html|(?:account|open|download(?:\/(?:privacy|support))?)(?:\/(?:index\.html)?)?)?$/.test(parts.join('/'));
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!['GET','HEAD'].includes(request.method)) return fetch(request);
    if (!publicPath(url.pathname)) {
      const service = await fetch(request);
      if (service.status !== 404 || !request.headers.get('Accept')?.includes('text/html') ||
          /^\/(?:re8ch|api|login|auth|oauth|callback|account|control|\.well-known)(?:\/|$)/i.test(url.pathname)) return service;
      const missing = await fetch(origin + '/missing-public-page', {method: request.method});
      return missing.status === 404 ? missing : service;
    }
    const target = new URL(origin);
    target.pathname = url.pathname;
    const version = url.searchParams.get('v');
    if (version && /^[a-zA-Z0-9._-]{1,80}$/.test(version)) target.searchParams.set('v', version);
    const headers = new Headers();
    for (const key of ['Accept','Accept-Language','If-None-Match','If-Modified-Since']) {
      if (request.headers.has(key)) headers.set(key, request.headers.get(key));
    }
    const response = await fetch(target, {method: request.method, headers, redirect:'manual'});
    const output = new Response(response.body, response);
    output.headers.delete('Set-Cookie');
    const location = output.headers.get('Location');
    if (location) {
      const next = new URL(location, target);
      if (next.origin === origin) {
        next.host = url.host;
        output.headers.set('Location', next.href);
      }
    }
    return output;
  }
};
