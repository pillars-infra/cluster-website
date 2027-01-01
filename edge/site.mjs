// pilrs.org: the files of this repository, served by this Worker itself. Nothing here
// asks another host for a page, so the site stays up when any customer's cluster is gone.
import app from '../src/_worker.js';

// Discovery of instances is another product's service on the same name.
const discovery = (path) => path === '/re8ch' || path.startsWith('/re8ch/');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method) || discovery(url.pathname)) return fetch(request);
    return app.fetch(request, { ASSETS: env.ASSETS });
  },
};
