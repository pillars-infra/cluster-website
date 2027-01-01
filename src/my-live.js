// "My Pillars" with the scene of the home page: your computers outside the globe,
// and the requests that reach them now. The network answers once a second, only to
// the session of whoever signed in here. Nothing is kept and nothing is made up.
import { fill, makeCards } from './live-cards.js';
import { ENTRY, batchOf } from './my-feed.js';
import { LiveView } from './live-view.js';

/* global Pillars */
const TEXTS = 'MY_TEXTS'; // filled in by scripts/build.mjs
const { stage, call } = Pillars.site;
const words = () => TEXTS[Pillars.language] || TEXTS.en;

let view, kit, seen, people;
const forget = () => { seen = new Map(); people = new Map(); };
forget();

function name(id) {
  const { copy } = words();
  return id === ENTRY ? copy.entry : id.startsWith('who:') ? id.slice(4) || copy.someone : id;
}

function open(take) {
  let timer, closed = false;
  const ask = async () => {
    let wait = 1000;
    try {
      const answer = await call('live');
      if (closed) return;
      stage.hidden = !answer.computers.length;
      take(batchOf(answer, seen, people));
    } catch (error) {
      if (closed) return;
      if (error.status === 401) { forget(); stage.hidden = true; }
      // A network with an older relay cannot say; the rest of the page still works.
      if (error.status === 422 || error.status === 400) { stage.hidden = true; return; }
      wait = error.status === 401 ? 1000 : 3000;
    }
    timer = setTimeout(ask, wait);
  };
  ask();
  return { close: () => { closed = true; clearTimeout(timer); } };
}

function steps(trip) {
  const { copy } = words(), ms = kit.millis(trip.ms);
  if (trip.kind === 'report') return [fill(copy.step1, { a: name(trip.f) }), fill(copy.step2, { b: name(trip.to) }), fill(copy.report3, { ms })];
  const text = trip.kind === 'visit' ? copy.visit1 : copy.connection1;
  return [fill(text, { a: name(trip.f), share: trip.share }), fill(trip.kind === 'visit' ? copy.visit2 : copy.step2, { b: name(trip.to), code: trip.status }), fill(copy.visit3, { ms })];
}

function label() {
  const { copy, locale } = words(), root = kit.root;
  root.lang = locale;
  const set = (selector, text) => { root.querySelector(selector).textContent = text; };
  set('.side.mine h3', copy.homeTitle);
  set('.side.others h3', copy.otherTitle);
  set('.cluster-name', copy.cluster);
  set('#whose-cluster', copy.customer);
  root.querySelector('.globe-map').setAttribute('aria-label', copy.globeLabel);
}

function render(now) {
  view = now; // the first picture is drawn while the view is being made
  const { copy } = words(), state = now.feed.state(), on = state === 'on';
  if (kit.language !== Pillars.language) { kit.language = Pillars.language; label(); }
  kit.root.dataset.state = state;
  const sums = on ? now.feed.sums() : { links: [], out: {}, into: {}, total: 0 };
  kit.$('state').textContent = on ? `${copy.live} · ${kit.clock(now.feed.last)} · ${kit.number(sums.total)} ${copy.packets}` : state === 'off' ? copy.lost : copy.connecting;
  now.links = sums.links;
  kit.machines(on, sums);
}

// The styles of the public page stay inside this box, and those of My Pillars outside.
const shadow = stage.attachShadow({ mode: 'open' });
for (const href of ['/stage.css', '/pillars.css', '/my-live.css']) shadow.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${href}?v=ASSET_VERSION` }));
const root = document.createElement('div');
root.dataset.liveRoot = '';
root.innerHTML = TEXTS.scene;
shadow.append(root);

// The globe is large, so it is fetched only for somebody who has computers to show.
const shown = new Promise((done) => new MutationObserver(() => { if (!stage.hidden) done(); }).observe(stage, { attributes: true, attributeFilter: ['hidden'] }));
const globe = shown.then(() => new Promise((done) => {
  const script = Object.assign(document.createElement('script'), { src: '/globe.gl.min.js?v=ASSET_VERSION', onload: done, onerror: done });
  document.head.append(script);
}));
kit = { root, ...makeCards({
  root, words, name, steps, view: () => view, render: () => render(view),
  detail: (node, sums) => (node.kind === 'cloud' ? fill(words().copy.asked, { n: node.n.toLocaleString(words().locale) }) : kit.traffic(node.id, sums)),
}) };
view = new LiveView({
  scene: root.querySelector('.scene'), globe: root.querySelector('.globe-map'), ready: globe,
  colors: { ask: '#1fd67a', back: '#5aa9ff', wire: 'rgba(160, 170, 180, .28)', sphere: '#0a0f0c', land: '#7e9a8c', air: '#00b559' },
  cards: () => kit.cards, render, onTrip: kit.onTrip, open,
});
