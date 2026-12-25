import { Feed, CATEGORY, routeId } from './live-feed.js';

const SOURCE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/api/public/live' : 'https://pilrs.org/api/public/live';
const CITY = { Hunan: ['湖南', Math.PI], Hubei: ['湖北', 2.2], Shanghai: ['上海', 0.5], Zhejiang: ['浙江', -0.35], Guangdong: ['广东', -2.3] };
const COUNTRY = { SG: [1, 104], CN: [35, 104], US: [39, -98], DE: [51, 10], CA: [56, -106], FI: [64, 26], MY: [4, 102], AU: [-25, 134], JP: [36, 138], KR: [36, 128], HK: [22, 114], TW: [24, 121], IN: [21, 78], GB: [54, -2], FR: [46, 2], NL: [52, 5], IE: [53, -8], SE: [62, 15], PL: [52, 19], RU: [60, 90], BR: [-10, -55], ZA: [-29, 24], ID: [-2, 118], TH: [15, 101], VN: [16, 106], TR: [39, 35], IT: [42, 12], ES: [40, -4], CH: [47, 8] };
const MIX = { svc: '服务调用', ops: '管理和检查', net: '公网往来' };
const DOTS_PER_BATCH = 24;
const FLIGHT = 1500;

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const countryName = new Intl.DisplayNames('zh-CN', { type: 'region' });
let feed = new Feed();
let sites = new Map();
let picked = '';
let packets = [];
let shown = [];
let globe = null;
let source = null;

const css = (name) => {
  const probe = document.createElement('i');
  probe.style.color = `var(--${name})`;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
};
let colors = {};
const readColors = () => { for (const k of ['svc', 'ops', 'net', 'sphere', 'land', 'air', 'dim']) colors[k] = css(k); };
const fade = (color, alpha) => color.replace('rgb(', 'rgba(').replace(')', `,${alpha})`);
const perSecond = (n) => (n >= 10 ? Math.round(n).toLocaleString('zh-CN') : n >= 1 ? n.toFixed(1) : '不到 1');

function connect() {
  if (source) return;
  feed = new Feed(); // coming back to the tab is a new connection, not an outage
  source = new EventSource(SOURCE);
  source.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const events = feed.take(message);
    if (message.sites) {
      sites = new Map(message.sites.map((s) => [s.id, { ...s, name: CITY[s.city]?.[0] || s.city, angle: CITY[s.city]?.[1] ?? 0.5 }]));
      paint();
    }
    play(events, message.ms);
  };
}
function disconnect() {
  source?.close();
  source = null;
  packets = [];
}

// Replays one second of packets with their real spacing, right after it arrives.
function play(events, ms) {
  if (still.matches || document.hidden || !events.length) return;
  const step = Math.ceil(events.length / DOTS_PER_BATCH);
  const start = Math.min(...events.map((e) => e.t));
  events.filter((_, i) => i % step === 0).forEach((e) => setTimeout(fire, Math.min(e.t - start, ms), e));
}

function fire(e) {
  const id = routeId(e);
  const category = e.f ? CATEGORY(e.k) : 'net';
  const site = sites.get(e.to);
  if (!site || !source) return;
  let a, b, reverse;
  if (e.f) {
    [a, b] = [sites.get(e.f), site];
    reverse = e.f > e.to;
  } else {
    const [lat, lng] = COUNTRY[e.cc] || [];
    const world = lat === undefined ? null : { lat, lng };
    reverse = e.d === 'in';
    [a, b] = reverse ? [world, site] : [site, world];
  }
  const rail = document.querySelector(`.lane[data-id="${CSS.escape(id)}"] .rail`);
  if (rail) {
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.dataset.c = category;
    rail.append(dot);
    const [from, to] = reverse ? ['100%', '0%'] : ['0%', '100%'];
    dot.animate([{ left: from }, { left: to }], { duration: FLIGHT, easing: 'linear' }).onfinish = () => dot.remove();
  }
  if (a && b) packets.push({ a, b, id, category, born: performance.now() });
}

function row(route) {
  const li = document.createElement('li');
  const [left, right] = route.ends ? route.ends.map((id) => sites.get(id)?.name || id) : ['站点', '公网'];
  li.innerHTML = '<button class="lane" aria-expanded="false"><b></b><span class="rail"></span><b></b><span class="num"><strong></strong><span></span></span></button><div class="more" hidden></div>';
  const button = li.firstChild;
  button.dataset.id = route.id;
  button.children[0].textContent = left;
  button.children[2].textContent = right;
  return li;
}

function render() {
  const state = feed.state();
  document.documentElement.dataset.live = state;
  const clock = (t) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
  if (state !== 'on') {
    $('state').textContent = state === 'off' ? '实时数据断开了，正在等它恢复' : '正在连接集群';
    $('title').textContent = state === 'off' ? `最后一次收到数据是 ${new Date(feed.last).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })} ${clock(feed.last)}` : '还没有收到实时数据';
    $('gap').textContent = '';
    $('lanes').replaceChildren();
    shown = [];
    packets = [];
    return;
  }
  const { total, routes, lost } = feed.rates();
  $('state').textContent = `实时，${clock(feed.last)}`;
  $('title').textContent = total ? `现在每秒${lost ? '至少' : ''} ${perSecond(total)} 个数据包` : '现在没有跨地区的数据包';
  $('gap').textContent = lost ? `线越粗，数据包越多。有的机器太忙，最近 10 秒漏记了 ${lost.toLocaleString('zh-CN')} 条，所以这里只会少算，不会多算。` : '线越粗，数据包越多。数字是最近 10 秒的平均。';
  const list = $('lanes');
  // Keep rows where they are while someone reads them; reorder only when the set changes.
  const known = new Map([...list.children].map((li) => [li.firstChild.dataset.id, li]));
  if (routes.length !== known.size || routes.some((r) => !known.has(r.id))) list.replaceChildren(...routes.map((r) => known.get(r.id) || row(r)));
  const max = Math.max(...routes.map((r) => r.rate), 1);
  for (const r of routes) {
    const button = list.querySelector(`[data-id="${CSS.escape(r.id)}"]`);
    const [, rail, , num] = button.children;
    rail.style.setProperty('--w', `${Math.max(2, 14 * Math.sqrt(r.rate / max)).toFixed(1)}px`);
    num.children[0].textContent = perSecond(r.rate);
    num.children[1].textContent = '个/秒';
    const on = r.id === picked;
    button.setAttribute('aria-expanded', on);
    const more = button.nextElementSibling;
    more.hidden = !on;
    if (!on) continue;
    const parts = r.ends ? Object.entries(r.mix).map(([c, n]) => `${MIX[c]} ${perSecond(n)}`)
      : Object.entries(r.countries).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([c, n]) => `${countryName.of(c)} ${perSecond(n)}`);
    more.textContent = parts.length ? `每秒：${parts.join('，')}。${r.ends ? '' : '国家按 IP 段推算。'}` : '来源国家查不到。';
  }
  if (picked && !routes.some((r) => r.id === picked)) picked = '';
  list.classList.toggle('picked', Boolean(picked));
  shown = routes.filter((r) => r.ends?.every((id) => sites.has(id))).map((r) => ({ a: sites.get(r.ends[0]), b: sites.get(r.ends[1]), id: r.id, weight: r.rate / max, mesh: true }));
}

function draw() {
  if (!globe) return;
  const now = performance.now();
  packets = packets.filter((p) => now - p.born < FLIGHT);
  globe.arcsData(shown.concat(packets.filter((p) => !picked || p.id === picked)));
}

function paint() {
  if (!globe) return;
  globe.globeMaterial().color.set(colors.sphere);
  globe.globeMaterial().emissive?.set(colors.sphere);
  globe.atmosphereColor(colors.air).particlesColor(() => colors.land)
    .arcColor((d) => (d.mesh ? fade(colors.dim, picked && picked !== d.id ? 0.12 : 0.5) : colors[d.category]))
    .htmlElementsData([...sites.values()].map((s) => ({ ...s, off: picked && picked !== 'net' && !picked.split('|').includes(s.id) })));
}

function label(s) {
  const e = document.createElement('div');
  const x = Math.cos(s.angle) * 48;
  const y = -Math.sin(s.angle) * 40;
  e.className = `city${s.off ? ' off' : ''}`;
  for (const [k, v] of Object.entries({ dx: `${x}px`, dy: `${y}px`, len: `${Math.hypot(x, y)}px`, rot: `${Math.atan2(y, x)}rad`, tx: `${(Math.cos(s.angle) - 1) / 2 * 100}%` })) e.style.setProperty(`--${k}`, v);
  e.innerHTML = '<i></i><b></b>';
  e.lastChild.textContent = s.name;
  return e;
}

function boot(land) {
  const el = $('globe');
  try { globe = window.Globe({ animateIn: false })(el); } catch { el.textContent = '这台设备不能显示 3D 地球，线路照常可用。'; return; }
  globe.backgroundColor('rgba(0,0,0,0)').showAtmosphere(true).atmosphereAltitude(0.09)
    .particlesData([land]).particleLat((d) => d[0]).particleLng((d) => d[1]).particleAltitude(0.002).particlesSize(1.7)
    .arcStartLat((d) => d.a.lat).arcStartLng((d) => d.a.lng).arcEndLat((d) => d.b.lat).arcEndLng((d) => d.b.lng)
    .arcAltitude((d) => Math.min(0.42, 0.07 + Math.hypot(d.a.lat - d.b.lat, d.a.lng - d.b.lng) / 70)).arcsTransitionDuration(0)
    .arcStroke((d) => (d.mesh ? 0.18 + 0.5 * Math.sqrt(d.weight) : 0.95)).arcDashLength((d) => (d.mesh ? 1 : 0.22)).arcDashGap((d) => (d.mesh ? 0 : 3))
    .arcDashInitialGap((d) => (d.mesh ? 0 : 1)).arcDashAnimateTime((d) => (d.mesh ? 0 : FLIGHT))
    .htmlLat('lat').htmlLng('lng').htmlAltitude(0.01).htmlElement(label);
  const controls = globe.controls();
  controls.enableZoom = false;
  controls.autoRotate = false;
  controls.enableRotate = !matchMedia('(pointer: coarse)').matches;
  if (!controls.enableRotate) el.querySelectorAll('canvas').forEach((c) => { c.style.touchAction = 'pan-y'; });
  globe.pointOfView({ lat: 22, lng: 112, altitude: 1.62 }, 0);
  const size = () => globe.width(el.clientWidth).height(el.clientWidth);
  new ResizeObserver(size).observe(el);
  size();
  paint();
}

$('lanes').addEventListener('click', (e) => {
  const button = e.target.closest('.lane');
  if (!button) return;
  picked = picked === button.dataset.id ? '' : button.dataset.id;
  render();
  paint();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return disconnect();
  connect();
  render();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); paint(); });
readColors();
fetch('/land-dots.json').then((r) => r.json()).then((flat) => {
  const land = [];
  for (let i = 0; i + 1 < flat.length; i += 2) land.push([flat[i], flat[i + 1]]);
  boot(land);
}).catch(() => boot([]));
connect();
render();
setInterval(render, 1000);
setInterval(draw, 120);
