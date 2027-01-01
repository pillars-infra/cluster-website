// Who is signed in, and signing out, on every page. session.js comes from the released
// "My Pillars" files and holds the session; this file only shows it.
'use strict';
{
  const head = document.querySelector('[data-shell]');
  const at = (name) => head.querySelector(`[data-${name}]`);
  const [signIn, signOut, who, said, menu] = ['in', 'out', 'who', 'said', 'menu'].map(at);
  const session = typeof PillarsSession === 'undefined' ? null : PillarsSession;
  // "My Pillars" leads back to the page that the person came from.
  const page = new URL(signIn.href);
  page.hash = page.hash.replace(/home=.*/, `home=${location.pathname}`);
  signIn.href = who.href = page.href;

  const show = (now) => {
    signIn.hidden = !!now;
    signOut.hidden = who.hidden = !now;
    who.textContent = now ? now.account || new URL(now.network).host : '';
    who.title = now ? `${who.textContent} · ${new URL(now.network).host}` : '';
    if (now) said.hidden = true;
  };
  session?.watch(show);
  session?.ready.then(() => show(session.get()));
  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    const left = await session.signOut();
    signOut.disabled = false;
    if (!left) return;
    said.replaceChildren(left.told ? head.dataset.done : head.dataset.silent);
    if (left.provider?.name && left.provider.signOut) {
      const link = document.createElement('a');
      link.href = left.provider.signOut;
      link.rel = 'noreferrer';
      link.textContent = head.dataset.also.replace('{name}', left.provider.name);
      said.append(' ', link);
    }
    said.hidden = false;
  });

  const open = (yes) => { menu.setAttribute('aria-expanded', yes); head.toggleAttribute('data-open', yes); };
  const langs = head.querySelector('.langs');
  menu.addEventListener('click', () => { const yes = menu.getAttribute('aria-expanded') !== 'true'; if (langs) langs.open = false; open(yes); });
  langs?.addEventListener('toggle', () => { if (langs.open) open(false); });
  document.addEventListener('click', ({ target }) => { if (!head.contains(target) || target.closest('#site-menu a')) { open(false); if (langs) langs.open = false; } });
  document.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape') return;
    if (langs?.open) { langs.open = false; langs.querySelector('summary').focus(); } else if (head.hasAttribute('data-open')) { open(false); menu.focus(); }
  });

  // A script on this page could use the session, so none comes from another host
  // while somebody is signed in.
  (session?.ready ?? Promise.resolve()).then(() => {
    if (session?.get()) return;
    const load = (src, more = {}) => document.head.append(Object.assign(document.createElement('script'), { src, defer: true, ...more }));

    const counting = 'COUNTING_TOKEN';
    if (counting && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1') {
      load('https://static.cloudflareinsights.com/beacon.min.js');
      document.head.lastChild.dataset.cfBeacon = JSON.stringify({ token: counting, spa: false });
    }

    // The card opens from these links. When its host is down they lead nowhere, so they go.
    const inquiry = document.querySelectorAll('a[href^="https://re8ch.com/inquire?"]');
    if (inquiry.length) load('https://brand-assets.re8ch.com/dist/contact/v1/card.js?v=journey-20261223', { onerror: () => inquiry.forEach((link) => link.remove()) });
  });
}
