// Private questions from /LOCALE/contact/. They go to the form that INQUIRY_FORM names, a
// secret of this Worker, so the inbox can change without a change here. Nothing that a
// visitor writes is stored or logged by the site.
const products = {
  'pilrs.org': 'Pillars Cloud',
  'pbedge.org': 'Public Edge',
  'amocls.org': 'Among Clusters',
  'advfab.org': 'Advanced Fabrics',
};
const PATH = /^\/(en|zh-CN)\/contact\/$/;
const LIMIT = 40000;

export const isInquiry = (request) => request.method === 'POST' && PATH.test(new URL(request.url).pathname);

// Where the visitor came from: only a product site, and only the path of a page.
export function origin(url) {
  const asked = url.searchParams.get('site');
  const site = Object.hasOwn(products, asked) ? asked : 'pilrs.org';
  const page = (url.searchParams.get('page') || '/').split(/[?#]/)[0];
  return { site, page: /^\/(?!\/)[\p{L}\p{M}\d_./~-]{0,220}$/u.test(page) ? page : '/' };
}

export async function inquiry(request, env, send = fetch) {
  const url = new URL(request.url);
  const script = request.headers.get('Accept') === 'application/json';
  const answer = (status, part) => script
    ? new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
    : new Response(null, { status: 303, headers: { Location: `${url.pathname}#${part}`, 'Cache-Control': 'no-store' } });

  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) return new Response(null, { status: 415 });
  if (Number(request.headers.get('Content-Length')) > LIMIT) return new Response(null, { status: 413 });
  const text = await request.text();
  if (text.length > LIMIT) return new Response(null, { status: 413 });

  const form = new URLSearchParams(text);
  const email = (form.get('email') || '').trim();
  const message = (form.get('message') || '').trim();
  // People do not see the field "website", programs fill it in.
  if (form.get('website') || form.get('consent') !== 'yes' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || message.length < 3 || message.length > 2900) return answer(400, 'failed');

  const { site, page } = origin(url);
  const fields = { email, message, re8ch_product: products[site], re8ch_site: site, re8ch_page: page };
  try {
    const result = await send(env.INQUIRY_FORM, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: Object.entries(fields).map(([name, value]) => ({ objectTypeId: '0-1', name, value })),
        context: { pageUri: `https://${site}${page}`, pageName: products[site] },
      }),
      signal: AbortSignal.timeout(10000),
    });
    return result.ok ? answer(204, 'received') : answer(503, 'failed');
  } catch {
    return answer(503, 'failed');
  }
}
