const stages = document.querySelectorAll('[data-simulation="cluster"]');
const root = document.querySelector('[data-live-root]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function readCopy() {
  try {
    return JSON.parse(root?.dataset.copy || '{}');
  } catch (error) {
    return {};
  }
}

const copy = readCopy();

let speed = reducedMotion.matches ? 0 : 1;
const state = {
  nodes: [],
  charts: [],
  land: [],
  network: null,
  hoverLink: '',
};

const colors = { sphere: '#041110', land: '#326056', atmosphere: '#167b65' };

function layerRole(role) {
  if (role === 'control') return 'control';
  if (role === 'gateway') return 'gateway';
  return 'worker';
}

function nodeRoleFromSnapshot(node) {
  if (node.role === 'control-plane') return 'control';
  if (node.role === 'gpu' || node.nodeClass === 'gpu') return 'gpu';
  if (node.nodeClass === 'database') return 'cache';
  if (node.networking?.exposure === 'public') return 'gateway';
  return node.role || 'worker';
}

function publicNodes(snapshot) {
  return (snapshot?.anonymousNodes || [])
    .filter((node) => node.geo && Number.isFinite(Number(node.geo.lon)) && Number.isFinite(Number(node.geo.lat)))
    .map((node) => ({
      id: node.id,
      name: `${node.geo.label} ${node.nodeClass || node.role || 'node'}`,
      city: node.geo.label || '--',
      role: nodeRoleFromSnapshot(node),
      load: Math.round((node.podUsageRatio || 0) * 100),
      lng: Number(node.geo.lon),
      lat: Number(node.geo.lat),
    }));
}

// Network sites publish node counts as buckets ("4-10"); count the lower bound.
function nodeWeight(node) {
  return typeof node.nodes === 'string' ? (parseInt(node.nodes, 10) || 1) : 1;
}

function displayNodes() {
  return state.network?.sites?.length ? state.network.sites : state.nodes;
}

function countLabel(fmt, nodes) {
  const total = nodes.reduce((sum, node) => sum + nodeWeight(node), 0);
  return state.network?.sites?.length ? `${fmt.format(total)}+` : fmt.format(total);
}

function renderStats() {
  const nodes = displayNodes();
  const fmt = new Intl.NumberFormat(document.documentElement.lang || 'en');
  ['gateway', 'control', 'worker'].forEach((layer) => {
    const group = nodes.filter((node) => layerRole(node.role) === layer);
    document.querySelectorAll(`[data-role-count="${layer}"]`).forEach((target) => {
      target.textContent = nodes.length ? `${countLabel(fmt, group)} ${copy.nodesUnit || 'nodes'}` : '--';
    });
  });
}

function applyTheme(chart) {
  const material = chart.globe.globeMaterial();
  material.color.set(colors.sphere);
  if (material.emissive) {
    material.emissive.set(colors.sphere);
    material.emissiveIntensity = 0.35;
  }
  chart.globe
    .atmosphereColor(colors.atmosphere)
    .particlesColor(() => colors.land);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function median(values) {
  const rows = values.filter((value) => value != null).sort((x, y) => x - y);
  if (!rows.length) return null;
  const mid = Math.floor(rows.length / 2);
  return rows.length % 2 ? rows[mid] : (rows[mid - 1] + rows[mid]) / 2;
}

function fmtMs(value) {
  if (value == null) return '--';
  return `${value < 100 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ms`;
}

// Push each site label outward from the footprint's centre, spreading labels
// that would point the same way (Shanghai and Zhejiang are one degree apart).
function labelDirections(sites) {
  const cLat = sites.reduce((sum, site) => sum + site.lat, 0) / sites.length;
  const cLng = sites.reduce((sum, site) => sum + site.lng, 0) / sites.length;
  const rows = sites.map((site) => ({ id: site.id, angle: Math.atan2(site.lat - cLat, site.lng - cLng) || 0 }))
    .sort((x, y) => x.angle - y.angle);
  const gap = Math.min(Math.PI / 3, (2 * Math.PI) / Math.max(1, rows.length));
  for (let pass = 0; pass < 4; pass += 1) {
    for (let index = 1; index < rows.length; index += 1) {
      const delta = rows[index].angle - rows[index - 1].angle;
      if (delta < gap) {
        rows[index - 1].angle -= (gap - delta) / 2;
        rows[index].angle += (gap - delta) / 2;
      }
    }
  }
  return new Map(rows.map((row) => [row.id, row.angle]));
}

function siteLabel(item) {
  const el = document.createElement('div');
  el.className = `globe-label${item.kind === 'link' ? ' is-link' : ''}${item.dim ? ' is-dim' : ''}`;
  const dx = Math.round(Math.cos(item.angle || 0) * 46);
  const dy = Math.round(-Math.sin(item.angle || 0) * 34);
  el.style.setProperty('--dx', `${dx}px`);
  el.style.setProperty('--dy', `${dy}px`);
  el.style.setProperty('--len', `${Math.max(0, Math.hypot(dx, dy) - 4)}px`);
  el.style.setProperty('--rot', `${Math.atan2(dy, dx)}rad`);
  el.style.setProperty('--tx', `${Math.round(((Math.cos(item.angle || 0) - 1) / 2) * 100)}%`);
  el.style.setProperty('--tone', item.color);
  el.innerHTML = '<i class="globe-label-line"></i><button type="button" class="globe-label-box"><b></b><em></em></button>';
  const button = el.querySelector('button');
  button.querySelector('b').textContent = item.text;
  button.querySelector('em').textContent = item.value;
  button.onclick = () => window.dispatchEvent(new CustomEvent('pillars-site', { detail: item.id }));
  return el;
}

// Reserve one existing land sample per site. The track and the label share
// that exact coordinate, even where two city centres are very close.
function alignSites(chart, sites) {
  if (chart.source === sites) return;
  chart.source = sites;
  const used = new Set();
  chart.sites = new Map();
  for (const site of sites) {
    let best = 2;
    let sample;
    for (const dot of state.land) {
      if (used.has(dot)) continue;
      const distance = Math.hypot(dot[0] - site.lat, (dot[1] - site.lng) * Math.cos(site.lat * Math.PI / 180));
      if (distance < best) { best = distance; sample = dot; }
    }
    const point = sample || [site.lat, site.lng];
    used.add(point);
    chart.sites.set(site.id, { ...site, lat: point[0], lng: point[1] });
  }
  const land = state.land.filter(dot => !used.has(dot));
  chart.globe.particlesData([land, [...used]])
    .particlesColor(group => group === land ? colors.land : '#94ffe2')
    .particlesSize(group => group === land ? 1.35 : 3.1);
}

function drawTracks(chart) {
  chart.globe.arcsData([...chart.tracks, ...chart.packets]);
}

function refreshGlobe(chart) {
  const frame = state.network;
  if (!frame) return;
  alignSites(chart, frame.sites);
  const sites = [...chart.sites.values()];
  const directions = labelDirections(sites);
  chart.tracks = frame.links.filter(link => chart.sites.has(link.from) && chart.sites.has(link.to))
    .map(link => ({ ...link, a: chart.sites.get(link.from), b: chart.sites.get(link.to) }));
  const active = chart.tracks.find(track => track.id === state.hoverLink);
  const labels = sites.map(site => {
    const links = frame.links.filter(link => link.from === site.id || link.to === site.id);
    const dim = active && active.from !== site.id && active.to !== site.id;
    return { id: site.id, lat: site.lat, lng: site.lng, alt: .003, angle: directions.get(site.id),
      text: site.city, value: fmtMs(median(links.map(link => link.p50Ms))), color: '#86eacf', dim };
  });
  chart.globe.htmlElementsData(labels);
  drawTracks(chart);
}

window.addEventListener('pillars-packet', ({ detail }) => {
  for (const chart of state.charts) {
    const from = chart.sites?.get(detail.from) || detail.origin;
    const to = chart.sites?.get(detail.to) || detail.destination;
    if (!from || !to || !speed) continue;
    // Globe.gl counts relative distance down from 1 at the source.
    // An initial gap of 1 therefore reveals the head there first.
    const packet = { a: from, b: to, duration: detail.duration, manual: detail.manual, reply: detail.reply };
    chart.packets.add(packet);
    drawTracks(chart);
    setTimeout(() => {
      if (chart.packets.delete(packet)) drawTracks(chart);
    }, detail.duration * 1.14);
  }
});

function start(stage) {
  const target = stage.querySelector('.globe-map');
  if (!target || !window.Globe) return;
  const globe = window.Globe({ animateIn: !reducedMotion.matches })(target)
    .backgroundColor('rgba(0,0,0,0)')
    .showAtmosphere(true)
    .atmosphereAltitude(0.14)
    .particlesData([state.land])
    .particleLat((dot) => dot[0])
    .particleLng((dot) => dot[1])
    .particleAltitude(0.002)
    .particlesSize(1.35)
    .particlesSizeAttenuation(false)
    .arcStartLat(row => row.a.lat).arcStartLng(row => row.a.lng)
    .arcEndLat(row => row.b.lat).arcEndLng(row => row.b.lng)
    .arcStartAltitude(.003).arcEndAltitude(.003)
    .arcAltitude(({ a, b }) => Math.min(.28, .018 + Math.hypot(a.lat - b.lat, a.lng - b.lng) / 130))
    .arcsTransitionDuration(0)
    .arcColor(row => {
      if (row.duration) return row.reply ? '#9bdcff' : row.manual ? '#caffeb' : '#74ffcd';
      if (row.reachability === 0) return '#825646';
      return row.id === state.hoverLink ? '#5bd3ac' : '#24564e';
    })
    .arcStroke(row => row.duration ? (row.manual ? .36 : .19) : null)
    .arcDashLength(row => row.duration ? .14 : row.reachability === 0 ? .055 : 1)
    .arcDashGap(row => row.duration ? 3 : row.reachability === 0 ? .06 : 0)
    .arcDashInitialGap(row => row.duration ? 1 : 0)
    .arcDashAnimateTime(row => row.duration || 0)
    .onArcClick(row => {
      if (row.id) window.dispatchEvent(new CustomEvent('pillars-select', { detail: row.id }));
    })
    .htmlLat('lat').htmlLng('lng').htmlAltitude('alt').htmlElement(siteLabel);

  const chart = { stage, target, globe, altitude: 1.55, tracks: [], packets: new Set() };
  const controls = globe.controls();
  controls.enableZoom = false;
  controls.enableRotate = true;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = !reducedMotion.matches;
  controls.autoRotateSpeed = 0.45;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  function resize() {
    const size = target.clientWidth;
    globe.width(size).height(size);
    chart.altitude = size < 420 ? 1.7 : 1.55;
  }

  resize();
  window.addEventListener('resize', resize);
  globe.pointOfView({ lat: 22, lng: 105, altitude: chart.altitude }, 0);
  state.charts.push(chart);
  applyTheme(chart);
  refreshGlobe(chart);
  focusNetwork();
  stage.classList.add('simulation-ready');
}

function applySnapshot(snapshot) {
  state.nodes = publicNodes(snapshot);
  renderStats();
  state.charts.forEach(refreshGlobe);
}

// Face the measured sites but keep the whole sphere in view: the footprint
// sits a little below centre so the lifted arcs read against open sky.
function focusNetwork(overview = false) {
  const sites = state.network?.sites || [];
  if (!sites.length) return;
  const lats = sites.map((site) => site.lat);
  const lngs = sites.map((site) => site.lng);
  const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs));
  const pov = { lat: median(lats) - 3, lng: median(lngs) };
  state.charts.forEach((chart) => {
    chart.globe.controls().autoRotate = span >= 60 && !!speed;
    chart.globe.pointOfView({ ...pov, altitude: !overview && span < 20 ? .76 : chart.altitude }, speed ? 1200 : 0);
  });
}

window.addEventListener('pillars-overview', () => focusNetwork(true));
window.addEventListener('pillars-cancel', () => {
  for (const chart of state.charts) {
    for (const packet of chart.packets) {
      if (packet.manual) chart.packets.delete(packet);
    }
    drawTracks(chart);
  }
});

window.addEventListener('pillars-speed', event => {
  speed = event.detail;
  state.charts.forEach(chart => {
    if (!speed) {
      chart.globe.controls().autoRotate = false;
      chart.packets.clear();
    }
    refreshGlobe(chart);
  });
});

window.addEventListener('pillars-pin', event => {
  const pinnedPath = event.detail;
  const link = state.network?.links.find(row => row.id === pinnedPath);
  if (!link) { focusNetwork(); return; }
  const [a, b] = state.network.sites.filter(site => [link.from, link.to].includes(site.id));
  if (!a || !b) return;
  const delta = ((b.lng - a.lng + 540) % 360) - 180;
  const altitude = clamp(Math.hypot(delta, b.lat - a.lat) / 14, .56, 2);
  state.charts.forEach(({ globe }) => {
    globe.controls().autoRotate = false;
    globe.pointOfView({ lat: (a.lat + b.lat) / 2 - altitude * 3, lng: a.lng + delta / 2 + (Math.abs(delta) < 3 ? 6 : 0), altitude }, speed ? 850 : 0);
  });
});

window.addEventListener('pillars-network-hover', (event) => {
  state.hoverLink = event.detail?.id || '';
  state.charts.forEach(refreshGlobe);
});

window.addEventListener('pillars-network-frame', (event) => {
  const first = !state.network || state.network.preview !== event.detail?.preview;
  if (state.network?.hour !== event.detail.hour) state.charts.forEach(chart => chart.packets.clear());
  state.network = event.detail;
  if (first) {
    renderStats();
    focusNetwork();
  }
  state.charts.forEach(refreshGlobe);
});

reducedMotion.addEventListener?.('change', () => state.charts.forEach(refreshGlobe));

applySnapshot(null);
fetch('/api/public/cluster.json', { headers: { Accept: 'application/json' } })
  .then((response) => (response.ok ? response.json() : null))
  .catch(() => null)
  .then((snapshot) => { if (snapshot) applySnapshot(snapshot); });

fetch('/land-dots.json?v=20261019-palm-globe-1')
  .then((response) => response.json())
  .catch(() => [])
  .then((flat) => {
    // Flat [lat, lng, lat, lng, ...] grid precomputed by scripts/generate-land-dots.py.
    for (let index = 0; index + 1 < flat.length; index += 2) state.land.push([flat[index], flat[index + 1]]);
    stages.forEach(start);
  });
