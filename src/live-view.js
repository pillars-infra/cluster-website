// What the home page and the full-screen page share: the packet stream, and a
// globe that draws each packet once, right after it arrives.
import { Feed, CATEGORY, routeId } from './live-feed.js';

const SOURCE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/api/public/live' : 'https://pillars-live.apps.re8ch.com/api/public/live';
// Where each name sits around its site: Shanghai and Zhejiang are one degree apart.
const ANGLE = { Hunan: Math.PI, Hubei: 2.2, Shanghai: 0.5, Zhejiang: -0.35, Guangdong: -2.3 };
const COUNTRY = { SG: [1, 104], CN: [35, 104], US: [39, -98], DE: [51, 10], CA: [56, -106], FI: [64, 26], MY: [4, 102], AU: [-25, 134], JP: [36, 138], KR: [36, 128], HK: [22, 114], TW: [24, 121], IN: [21, 78], GB: [54, -2], FR: [46, 2], NL: [52, 5], IE: [53, -8], SE: [62, 15], PL: [52, 19], RU: [60, 90], BR: [-10, -55], ZA: [-29, 24], ID: [-2, 118], TH: [15, 101], VN: [16, 106], TR: [39, 35], IT: [42, 12], ES: [40, -4], CH: [47, 8] };
const DOTS_PER_BATCH = 24;
export const FLIGHT = 1500;

const still = matchMedia('(prefers-reduced-motion: reduce)');
const fade = (color, alpha) => color.replace('rgb(', 'rgba(').replace(')', `,${alpha})`);

export function rate(n, locale, under) {
  const digits = n >= 10 ? 0 : 1;
  return n >= 1 ? n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }) : `${under}${(1).toLocaleString(locale)}`;
}

// element: where the globe goes. colors(): rgb() strings svc, ops, net, sphere,
// land, air, dim. render(view): called once a second. onPacket(id, category,
// reverse): called for every packet drawn. noGlobe: text when WebGL is missing.
export class LiveView {
  constructor({ element, colors, cityName = (city) => city, render, onPacket = () => {}, noGlobe = '' }) {
    Object.assign(this, { element, readColors: colors, cityName, render, onPacket, noGlobe });
    this.colors = colors();
    this.feed = new Feed();
    this.sites = new Map();
    this.picked = '';
    this.packets = [];
    this.mesh = [];
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return this.disconnect();
      this.connect();
      this.render(this);
    });
    fetch('/land-dots.json').then((r) => r.json()).then((flat) => {
      const land = [];
      for (let i = 0; i + 1 < flat.length; i += 2) land.push([flat[i], flat[i + 1]]);
      this.boot(land);
    }).catch(() => this.boot([]));
    this.connect();
    this.render(this);
    setInterval(() => this.render(this), 1000);
    setInterval(() => this.draw(), 120);
  }

  connect() {
    if (this.source) return;
    this.feed = new Feed(); // coming back to the tab is a new connection, not an outage
    this.source = new EventSource(SOURCE);
    this.source.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      const events = this.feed.take(message);
      if (message.sites) {
        this.sites = new Map(message.sites.map((s) => [s.id, { ...s, name: this.cityName(s.city), angle: ANGLE[s.city] ?? 0.5 }]));
        this.paint();
      }
      this.play(events, message.ms);
    };
  }

  disconnect() {
    this.source?.close();
    this.source = null;
    this.packets = [];
  }

  // Replays one second of packets with their real spacing, right after it arrives.
  play(events, ms) {
    if (still.matches || document.hidden || !events.length) return;
    const step = Math.ceil(events.length / DOTS_PER_BATCH);
    const start = Math.min(...events.map((e) => e.t));
    events.filter((_, i) => i % step === 0).forEach((e) => setTimeout(() => this.fire(e), Math.min(e.t - start, ms)));
  }

  fire(e) {
    const site = this.sites.get(e.to);
    if (!site || !this.source) return;
    const id = routeId(e);
    const category = e.f ? CATEGORY(e.k) : 'net';
    let a, b, reverse;
    if (e.f) {
      [a, b] = [this.sites.get(e.f), site];
      reverse = e.f > e.to;
    } else {
      const [lat, lng] = COUNTRY[e.cc] || [];
      const world = lat === undefined ? null : { lat, lng };
      reverse = e.d === 'in';
      [a, b] = reverse ? [world, site] : [site, world];
    }
    this.onPacket(id, category, reverse);
    if (a && b) this.packets.push({ a, b, id, category, born: performance.now() });
  }

  // The lines under the packets. No routes: nothing is live, so nothing is drawn.
  routes(routes) {
    if (!routes.length) this.packets = [];
    if (this.picked && !routes.some((r) => r.id === this.picked)) this.pick('');
    const max = Math.max(...routes.map((r) => r.rate), 1);
    this.mesh = routes.filter((r) => r.ends?.every((id) => this.sites.has(id)))
      .map((r) => ({ a: this.sites.get(r.ends[0]), b: this.sites.get(r.ends[1]), id: r.id, weight: r.rate / max, mesh: true }));
  }

  pick(id) {
    this.picked = id;
    this.paint();
  }

  draw() {
    const now = performance.now();
    this.packets = this.packets.filter((p) => now - p.born < FLIGHT);
    this.globe?.arcsData(this.mesh.concat(this.packets.filter((p) => !this.picked || p.id === this.picked)));
  }

  recolor() {
    this.colors = this.readColors();
    this.paint();
  }

  paint() {
    if (!this.globe) return;
    const { colors, picked } = this;
    const material = this.globe.globeMaterial();
    material.color.set(colors.sphere);
    material.emissive?.set(colors.sphere);
    this.globe.atmosphereColor(colors.air).particlesColor(() => colors.land)
      .arcColor((d) => (d.mesh ? fade(colors.dim, picked && picked !== d.id ? 0.12 : 0.5) : colors[d.category]))
      .htmlElementsData([...this.sites.values()].map((s) => ({ ...s, off: picked && picked !== 'net' && !picked.split('|').includes(s.id) })));
  }

  boot(land) {
    const el = this.element;
    try { this.globe = window.Globe({ animateIn: false })(el); } catch { el.textContent = this.noGlobe; return; }
    this.globe.backgroundColor('rgba(0,0,0,0)').showAtmosphere(true).atmosphereAltitude(0.09)
      .particlesData([land]).particleLat((d) => d[0]).particleLng((d) => d[1]).particleAltitude(0.002).particlesSize(1.7)
      .arcStartLat((d) => d.a.lat).arcStartLng((d) => d.a.lng).arcEndLat((d) => d.b.lat).arcEndLng((d) => d.b.lng)
      .arcAltitude((d) => Math.min(0.42, 0.07 + Math.hypot(d.a.lat - d.b.lat, d.a.lng - d.b.lng) / 70)).arcsTransitionDuration(0)
      .arcStroke((d) => (d.mesh ? 0.18 + 0.5 * Math.sqrt(d.weight) : 0.95)).arcDashLength((d) => (d.mesh ? 1 : 0.22)).arcDashGap((d) => (d.mesh ? 0 : 3))
      .arcDashInitialGap((d) => (d.mesh ? 0 : 1)).arcDashAnimateTime((d) => (d.mesh ? 0 : FLIGHT))
      .htmlLat('lat').htmlLng('lng').htmlAltitude(0.01).htmlElement(label);
    const controls = this.globe.controls();
    controls.enableZoom = false;
    controls.autoRotate = false;
    controls.enableRotate = !matchMedia('(pointer: coarse)').matches;
    if (!controls.enableRotate) el.querySelectorAll('canvas').forEach((c) => { c.style.touchAction = 'pan-y'; });
    this.globe.pointOfView({ lat: 22, lng: 112, altitude: 1.62 }, 0);
    const size = () => this.globe.width(el.clientWidth).height(el.clientWidth);
    new ResizeObserver(size).observe(el);
    size();
    this.paint();
  }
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
