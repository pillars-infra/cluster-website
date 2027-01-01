// Words, cards and lanes around the live stream. The home page and
// /network-live.html are the same markup (scripts/live-scenes.mjs).
// Every number covers the last ten seconds; without the stream, none is shown.
import { RESULT } from './live-feed.js';
import { LiveView, available } from './live-view.js';

const main = document.querySelector('[data-live-root]');
const copy = JSON.parse(main.dataset.copy);
const locale = document.documentElement.lang;
const $ = (name) => main.querySelector(`[data-live="${name}"]`);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const number = (n) => (n >= 1 || !n ? Math.round(n).toLocaleString(locale) : `<${(1).toLocaleString(locale)}`);
const millis = (ms) => new Intl.NumberFormat(locale, { style: 'unit', unit: 'millisecond', maximumFractionDigits: ms < 10 ? 1 : 0 }).format(ms);
const country = new Intl.DisplayNames(locale, { type: 'region' });
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });

const cards = new Map();
function name(id) {
  const node = view.feed.nodes.get(id);
  return node ? `${view.sites.get(node.site)?.name || ''} ${fill(copy[node.kind], { n: Number(id.split('-').pop()).toLocaleString(locale) })}`.trim() : '';
}

function card(node) {
  const button = el('button', 'machine');
  button.type = 'button';
  button.dataset.kind = node.kind;
  button.append(el('i', ''), el('b', ''), el('span', ''));
  button.addEventListener('click', () => { view.pick(node.id); render(view); });
  return button;
}

function machines(view, on, sums) {
  const nodes = on ? [...view.feed.nodes.values()] : [];
  for (const [box, mine] of [[$('mine'), true], [$('others'), false]]) {
    const all = nodes.filter((n) => (n.kind === 'home') === mine);
    const up = all.filter((n) => n.up).sort((a, b) => (a.kind === 'server' ? 0 : 1) - (b.kind === 'server' ? 0 : 1) || (a.id < b.id ? -1 : 1));
    for (const n of up) if (!cards.has(n.id)) cards.set(n.id, card(n));
    const wanted = up.map((n) => cards.get(n.id));
    if (wanted.length !== box.children.length || wanted.some((e, i) => box.children[i] !== e)) box.replaceChildren(...wanted);
    for (const n of up) {
      const e = cards.get(n.id);
      e.children[1].textContent = name(n.id);
      // No record at all means nobody could look, not that it is quiet.
      e.children[2].textContent = !(n.id in sums.out) && !(n.id in sums.into) ? '--' : fill(copy.traffic, { out: number(sums.out[n.id] || 0), in: number(sums.into[n.id] || 0) });
      e.setAttribute('aria-pressed', view.picked === n.id);
    }
    const away = all.length - up.length;
    $(mine ? 'mine-away' : 'others-away').textContent = away ? fill(copy.away, { n: away.toLocaleString(locale) }) : '';
  }
}

// A lane is one way through: a name, a rail with what passes now, and results.
const lanes = new Map();
function lane(box, key, title, results) {
  const id = `${box}|${key}`;
  let e = lanes.get(id);
  if (!e) {
    e = el('li', 'lane');
    e.append(el('b', ''), el('span', 'rail'), el('span', 'results'));
    for (const r of results) {
      const chip = el('span', 'result');
      chip.dataset.r = r;
      chip.append(el('i', ''), el('span', '', copy[r]), el('strong', ''));
      e.lastChild.append(chip);
    }
    lanes.set(id, e);
    $(box).append(e);
  }
  e.firstChild.textContent = title;
  return e;
}
function count(e, n = {}) {
  for (const chip of e.lastChild.children) {
    const value = n[chip.dataset.r] || 0;
    chip.lastChild.textContent = value.toLocaleString(locale);
    chip.classList.toggle('zero', !value);
  }
}
const DOOR = ['ok', 'no', 'none'], GATE = ['good', 'denied', 'failed'];
const door = (p) => lane('doors', p, copy[p], DOOR);
const gate = (id) => lane('served', id, name(id), GATE);

function pass(e, r, delay) {
  const rail = e.children[1];
  if (still.matches || rail.childElementCount > 25) return;
  setTimeout(() => {
    const dot = el('i', 'dot');
    dot.dataset.r = r;
    rail.append(dot);
    dot.animate([{ insetInlineStart: '0%' }, { insetInlineStart: '100%' }], { duration: 2400, easing: 'linear' }).onfinish = () => dot.remove();
  }, delay);
}

const clock = (t) => new Date(t).toLocaleTimeString(locale);
const from = (e) => [e.cc && country.of(e.cc), e.ext].filter(Boolean).join(' ') || copy.unknown;
// The newest one, long enough on the page to be read.
const latest = {};
function newest(box, events, text) {
  const now = performance.now(), e = events.at(-1);
  if (!e || (latest[box] && now - latest[box] < 3500)) return;
  latest[box] = now;
  $(box).textContent = text(e);
}

function onBatch(batch) {
  const { doors, served } = batch;
  const start = Math.min(...[...(doors?.events || []), ...(served?.events || [])].map((e) => e.t));
  for (const e of doors?.events || []) pass(door(e.p), e.r, Math.min(e.t - start, 1000));
  for (const e of served?.events || []) if (name(e.to)) pass(gate(e.to), RESULT(e.code), Math.min(e.t - start, 1000));
  // Scans are what nobody expects to see; show one whenever there is one.
  const knocks = doors?.events || [], odd = knocks.filter((e) => e.p === 'other');
  newest('door-last', odd.length ? odd : knocks, (e) => `${clock(e.t)} · ${from(e)} → ${copy[e.p]} → ${copy[e.r]}`);
  const known = (served?.events || []).filter((e) => e.cc), away = (served?.events || []).filter((e) => e.to !== e.f);
  // The gateway sometimes records no duration; that is not "0 ms".
  newest('served-last', known.length ? known : away.length ? away : served?.events || [], (e) => `${clock(e.t)} · ${from(e)} → ${name(e.to)} → ${copy[RESULT(e.code)]} (${e.code})${e.ms ? `, ${millis(e.ms)}` : ''}`);
}

function onTrip(trip, step) {
  const list = $('steps');
  list.dataset.step = step;
  $('follow').textContent = trip ? fill(copy.follow, { t: clock(trip.t) }) : copy.quiet;
  const texts = trip ? [fill(copy.step1, { a: name(trip.f) }), fill(copy.step2, { b: name(trip.to) }), fill(copy.step3, { ms: millis(trip.ms) })] : ['', '', ''];
  texts.forEach((text, i) => { list.children[i].textContent = text; });
  for (const [id, e] of cards) {
    e.classList.toggle('from', trip?.f === id);
    e.classList.toggle('to', trip?.to === id && step > 1);
  }
}

function render(view) {
  const state = view.feed.state(), on = state === 'on';
  main.dataset.state = state;
  const sums = on ? view.feed.sums() : { links: [], out: {}, into: {}, doors: {}, served: {}, total: 0, lost: 0 };
  $('state').textContent = on ? `${copy.live} · ${clock(view.feed.last)} · ${`${number(sums.total)} ${copy.packets}`}` : state === 'off' ? copy.lost : copy.connecting;
  $('missed').textContent = sums.lost ? copy.missed : '';
  view.links = sums.links;
  machines(view, on, sums);
  for (const p of ['web', 'other']) count(door(p), sums.doors[p]);
  if (on) for (const id of Object.keys(sums.served)) if (name(id)) gate(id);
  for (const [id, e] of lanes) if (id.startsWith('served|')) count(e, sums.served[id.slice(7)]);
  if (!on) {
    for (const box of ['door-last', 'served-last']) $(box).textContent = '';
    main.querySelectorAll('.results strong').forEach((e) => { e.textContent = '--'; });
  }
}

let view;
if (!available) document.body.replaceChildren('Unknown Pilrs instance');
else {
  // The view renders while it is being made; the first picture comes right after.
  view = { feed: { nodes: new Map(), state: () => 'waiting' }, sites: new Map(), picked: '', pick() {} };
  view = new LiveView({
    scene: main.querySelector('.scene'),
    globe: main.querySelector('.globe-map'),
    colors: { ask: '#1fd67a', back: '#5aa9ff', wire: 'rgba(160, 170, 180, .28)', sphere: '#0a0f0c', land: '#7e9a8c', air: '#00b559' },
    cityName: (city) => copy.cityNames[city] || city,
    cards: () => cards,
    render, onBatch, onTrip,
  });
}
