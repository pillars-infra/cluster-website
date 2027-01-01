// The stream, and the scene above it: machines at home stand outside the globe,
// the cluster is the globe, its other machines stand on the far side.
import { Feed } from './live-feed.js';

// INSTANCE_ROUTES
export const available = Boolean(SOURCE);
// Where each name sits around its site: Shanghai and Zhejiang are one degree apart.
const ANGLE = { Hunan: Math.PI, Hubei: 2.2, Shanghai: 0.5, Zhejiang: -0.35, Guangdong: -2.3 };
const LEG = 1900;   // a request takes milliseconds; here each way takes this long
const PAUSE = 500;
const REST = 2200;
export const TRIP = 2 * LEG + PAUSE + REST;
const STALE = 8000; // a trip older than this is not worth showing as "now"

const still = matchMedia('(prefers-reduced-motion: reduce)');
const phase = (age) => (age < LEG ? 1 : age < LEG + PAUSE ? 2 : 3);

function publicStream(take) {
  const source = new EventSource(SOURCE);
  source.onmessage = ({ data }) => take(JSON.parse(data));
  return source;
}

export class LiveView {
  // open(take): starts a stream and returns { close }; each message goes to take.
  // ready: wait for this before drawing the globe.
  // scene: holds the globe and the cards. cards(): node id -> element.
  // render(view): once a second. onBatch(batch): each reading. onTrip(trip, step).
  constructor({ scene, globe, colors, cityName = (city) => city, cards, render, onBatch = () => {}, onTrip = () => {}, open = publicStream, ready = null }) {
    Object.assign(this, { scene, element: globe, colors, cityName, cards, render, onBatch, onTrip, open });
    this.canvas = scene.querySelector('canvas.wires');
    this.feed = new Feed();
    this.sites = new Map();
    this.links = [];
    this.trips = [];
    this.picked = '';
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return this.disconnect();
      this.connect();
      this.render(this);
    });
    Promise.resolve(ready).then(() => fetch('/land-dots.json')).then((r) => r.json()).then((flat) => {
      const land = [];
      for (let i = 0; i + 1 < flat.length; i += 2) land.push([flat[i], flat[i + 1]]);
      this.boot(land);
    }).catch(() => this.boot([]));
    this.connect();
    this.render(this);
    setInterval(() => this.render(this), 1000);
    const frame = () => { this.draw(); requestAnimationFrame(frame); };
    frame();
  }

  connect() {
    if (this.source) return;
    this.feed = new Feed(); // coming back to the tab is a new connection, not an outage
    this.source = this.open((message) => {
      if (message.sites) {
        this.sites = new Map(message.sites.map((s) => [s.id, { ...s, name: this.cityName(s.city), angle: ANGLE[s.city] ?? 0.5 }]));
        this.globe?.htmlElementsData([...this.sites.values()]);
      }
      if (!this.feed.take(message)) return;
      this.trips.push(...(message.trips || []).map((t) => ({ ...t, seen: performance.now() })));
      if (!document.hidden) this.onBatch(message);
    });
  }

  disconnect() {
    this.source?.close();
    this.source = null;
    this.stop();
  }

  stop() {
    this.trips = [];
    this.trip = null;
    this.onTrip(null, 0);
  }

  pick(id) {
    this.picked = this.picked === id ? '' : id;
    this.trip = null;
  }

  // One real request at a time. Another machine than last time first, so that
  // the busiest pair does not hide the rest.
  next(now) {
    this.trips = this.trips.filter((t) => now - t.seen < STALE);
    const fits = this.trips.filter((t) => !this.picked || t.f === this.picked || t.to === this.picked);
    const pair = (t) => `${t.f}|${t.to}`;
    this.shown ??= new Map();
    fits.sort((a, b) => (this.shown.get(pair(a)) || 0) - (this.shown.get(pair(b)) || 0) || b.seen - a.seen);
    const trip = fits[0];
    if (!trip) return null;
    this.shown.set(pair(trip), now);
    this.trips = this.trips.filter((t) => t !== trip);
    return { ...trip, born: now };
  }

  // card -> where its site is on the globe -> the other site -> the other card
  path(f, to) {
    const box = this.scene.getBoundingClientRect(), g = this.element.getBoundingClientRect();
    const middle = { x: g.left + g.width / 2 - box.left, y: g.top + g.height / 2 - box.top };
    const edge = (id) => {
      const r = this.cards().get(id)?.getBoundingClientRect();
      if (!r?.width) return null;
      const beside = r.right <= g.left + 4 || r.left >= g.right - 4;
      const x = beside ? (r.left < g.left + g.width / 2 ? r.right : r.left) : r.left + r.width / 2;
      const y = beside ? r.top + r.height / 2 : (r.top < g.top + g.height / 2 ? r.bottom : r.top);
      return { x: x - box.left, y: y - box.top, beside };
    };
    const pin = (id) => {
      const s = this.sites.get(this.feed.nodes.get(id)?.site);
      const p = s && this.globe?.getScreenCoords(s.lat, s.lng, 0.01);
      return p ? { x: p.x + g.left - box.left, y: p.y + g.top - box.top } : middle;
    };
    const [a, b] = [edge(f), edge(to)];
    return a && b ? { a, b, p: pin(f), q: pin(to) } : null;
  }

  trace({ a, b, p, q }) {
    const bend = (e, d) => (e.beside ? [{ x: (e.x + d.x) / 2, y: e.y }, { x: (e.x + d.x) / 2, y: d.y }] : [{ x: e.x, y: (e.y + d.y) / 2 }, { x: d.x, y: (e.y + d.y) / 2 }]);
    return [[a, ...bend(a, p), p], [p, p, q, q], [q, ...bend(b, q).reverse(), b]];
  }

  point(curves, at) {
    // The stretch on the globe is short; give it a smaller share of the time.
    const shares = [0.45, 0.1, 0.45];
    let i = 0;
    while (i < 2 && at > shares[i]) at -= shares[i++];
    const t = Math.min(1, at / shares[i]), u = 1 - t, [a, b, c, d] = curves[i];
    const mix = (k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
    return { x: mix('x'), y: mix('y') };
  }

  draw() {
    const { canvas, scene, colors } = this;
    if (document.hidden || !canvas) return;
    const now = performance.now(), ratio = Math.min(devicePixelRatio || 1, 2), w = scene.clientWidth, h = scene.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) Object.assign(canvas, { width: Math.round(w * ratio), height: Math.round(h * ratio) });
    const c = canvas.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    if (this.feed.state() !== 'on') {
      if (this.trip || this.trips.length) this.stop();
      return;
    }
    if (!this.trip || now - this.trip.born > TRIP) {
      const trip = this.next(now);
      if (trip || this.trip) { this.trip = trip; this.step = 0; }
      if (!trip && this.idle !== true) this.onTrip(null, 0);
      this.idle = !trip;
    }
    const { trip } = this;
    const line = (curves, color, width) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (const [a, b, d, e] of curves) { c.moveTo(a.x, a.y); c.bezierCurveTo(b.x, b.y, d.x, d.y, e.x, e.y); }
      c.stroke();
    };
    const most = Math.max(...this.links.map((l) => l.rate), 1);
    for (const l of this.links) {
      const at = this.path(l.f, l.to);
      const off = this.picked && l.f !== this.picked && l.to !== this.picked;
      if (at && !off) line(this.trace(at), colors.wire, 1 + 2 * Math.sqrt(l.rate / most));
    }
    if (!trip) return;
    const age = now - trip.born, step = phase(age);
    if (step !== this.step) { this.step = step; this.onTrip(trip, step); }
    const at = this.path(trip.f, trip.to);
    if (!at || still.matches) return;
    const curves = this.trace(at), back = step === 3, color = back ? colors.back : colors.ask;
    line(curves, color, 2);
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
    const far = step === 1 ? ease(age / LEG) : back ? 1 - ease(Math.min(1, (age - LEG - PAUSE) / LEG)) : 1;
    const dot = this.point(curves, far);
    c.fillStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 18;
    c.beginPath();
    c.arc(dot.x, dot.y, 8, 0, 7);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(dot.x, dot.y, 3, 0, 7);
    c.fill();
  }

  boot(land) {
    const el = this.element, { colors } = this;
    try { this.globe = window.Globe({ animateIn: false })(el); } catch { return; } // the cards and lines work without it
    this.globe.backgroundColor('rgba(0,0,0,0)').showAtmosphere(true).atmosphereAltitude(0.09).atmosphereColor(colors.air)
      .particlesData([land]).particleLat((d) => d[0]).particleLng((d) => d[1]).particleAltitude(0.002).particlesSize(1.7).particlesColor(() => colors.land)
      .htmlLat('lat').htmlLng('lng').htmlAltitude(0.01).htmlElement(label).htmlElementsData([...this.sites.values()]);
    const material = this.globe.globeMaterial();
    material.color.set(colors.sphere);
    material.emissive?.set(colors.sphere);
    const controls = this.globe.controls();
    controls.enableZoom = false;
    controls.autoRotate = false;
    controls.enableRotate = !matchMedia('(pointer: coarse)').matches;
    if (!controls.enableRotate) el.querySelectorAll('canvas').forEach((x) => { x.style.touchAction = 'pan-y'; });
    this.globe.pointOfView({ lat: 24, lng: 113, altitude: 1.5 }, 0);
    const size = () => this.globe.width(el.clientWidth).height(el.clientWidth);
    new ResizeObserver(size).observe(el);
    size();
  }
}

function label(s) {
  const e = document.createElement('div');
  const x = Math.cos(s.angle) * 48;
  const y = -Math.sin(s.angle) * 40;
  e.className = 'city';
  for (const [k, v] of Object.entries({ dx: `${x}px`, dy: `${y}px`, len: `${Math.hypot(x, y)}px`, rot: `${Math.atan2(y, x)}rad`, tx: `${(Math.cos(s.angle) - 1) / 2 * 100}%` })) e.style.setProperty(`--${k}`, v);
  e.innerHTML = '<i></i><b></b>';
  e.lastChild.textContent = s.name;
  return e;
}
