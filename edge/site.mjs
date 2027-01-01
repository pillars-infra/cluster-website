// pilrs.org: the files of this repository, served by this Worker itself. Nothing here
// asks another host for a page, so the site stays up when any customer's cluster is gone.
import app from '../src/_worker.js';
import { inquiry, isInquiry } from './inquiry.mjs';

// Discovery of instances is another product's service on the same name.
const discovery = (path) => path === '/re8ch' || path.startsWith('/re8ch/');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (isInquiry(request)) return inquiry(request, env);
    if (!['GET', 'HEAD'].includes(request.method) || discovery(url.pathname)) return fetch(request);
    const page = await app.fetch(request, { ASSETS: env.ASSETS });
    if (!page.headers.get('Content-Type')?.startsWith('text/html')) return page;
    // Cloudflare can add a counting script to pages by itself, also while somebody is
    // signed in. no-transform keeps pages as they are; shell.js counts when it may.
    const kept = new Response(page.body, page);
    kept.headers.append('Cache-Control', 'no-transform');
    return kept;
  },
};
