// The home page: the same live packets as /network-live.html, on the hero globe.
// Every number is a ten-second average of the live stream; without it, none is shown.
import { LiveView, rate } from './live-view.js';

const main = document.querySelector('[data-live-root]');
const copy = JSON.parse(main.dataset.copy);
const locale = document.documentElement.lang;
const all = (name) => main.querySelectorAll(`[data-live="${name}"]`);
const put = (name, text) => all(name).forEach((e) => { e.textContent = text; });
const chips = main.querySelector('[data-live="routes"]');

function chip(route, sites) {
  const li = document.createElement('li');
  li.innerHTML = '<button type="button" class="net-chip" aria-pressed="false"><i></i><span></span><strong></strong></button>';
  const button = li.firstChild;
  button.dataset.id = route.id;
  button.children[1].textContent = route.ends ? route.ends.map((id) => sites.get(id)?.name || id).join(' ⇄ ') : copy.internet;
  return li;
}

function render(view) {
  const state = view.feed.state();
  main.dataset.state = state;
  put('state', state === 'on' ? `${copy.live} · ${new Date(view.feed.last).toLocaleTimeString(locale)}` : state === 'off' ? copy.lost : copy.connecting);
  const { total, routes, lost } = state === 'on' ? view.feed.rates() : { total: null, routes: [], lost: 0 };
  view.routes(routes);
  put('packets', total === null ? '--' : rate(total, locale, '<'));
  put('paths', total === null ? '--' : routes.filter((r) => r.ends).length.toLocaleString(locale));
  put('countries', total === null ? '--' : Object.keys(routes.find((r) => !r.ends)?.countries || {}).length.toLocaleString(locale));
  put('missed', lost ? copy.missed : '');
  const known = new Map([...chips.children].map((li) => [li.firstChild.dataset.id, li]));
  if (routes.length !== known.size || routes.some((r) => !known.has(r.id))) chips.replaceChildren(...routes.map((r) => known.get(r.id) || chip(r, view.sites)));
  for (const { firstChild: button } of chips.children) {
    const route = routes.find((r) => r.id === button.dataset.id);
    button.dataset.c = Object.entries(route.mix).sort((x, y) => y[1] - x[1])[0][0];
    button.children[2].textContent = `${rate(route.rate, locale, '<')}/s`;
    button.setAttribute('aria-pressed', route.id === view.picked);
  }
}

const view = new LiveView({
  element: main.querySelector('.globe-map'),
  colors: () => ({ svc: 'rgb(0, 168, 84)', ops: 'rgb(57, 135, 229)', net: 'rgb(217, 89, 38)', sphere: '#0a0f0c', land: '#7e9a8c', air: '#00b559', dim: 'rgb(152, 152, 157)' }),
  cityName: (city) => copy.cityNames[city] || city,
  render,
});

chips.addEventListener('click', (event) => {
  const button = event.target.closest('.net-chip');
  if (!button) return;
  view.pick(view.picked === button.dataset.id ? '' : button.dataset.id);
  render(view);
});
