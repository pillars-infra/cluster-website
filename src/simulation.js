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

let pinnedPath = '';
let speed = reducedMotion.matches ? 0 : 1;
const state = {
  nodes: [],
  traces: [],
  charts: [],
  land: [],
  selectedNodeId: '',
  network: null,
  hoverLink: '',
};

// Shown only when the public snapshot has no geolocated nodes; the HUD labels them as illustrative.
const PREVIEW_NODES = [
  ['hkg', 'Hong Kong', 22.3, 114.2, 'gateway'],
  ['ctu', 'Chengdu', 30.6, 104.1, 'control'],
  ['sha', 'Shanghai', 31.2, 121.5, 'worker'],
  ['nrt', 'Tokyo', 35.7, 139.7, 'gateway'],
  ['sin', 'Singapore', 1.35, 103.8, 'worker'],
  ['bom', 'Mumbai', 19.1, 72.9, 'cache'],
  ['syd', 'Sydney', -33.9, 151.2, 'gateway'],
  ['fra', 'Frankfurt', 50.1, 8.7, 'control'],
  ['lhr', 'London', 51.5, -0.1, 'gateway'],
  ['jnb', 'Johannesburg', -26.2, 28.0, 'worker'],
  ['iad', 'Ashburn', 39.0, -77.5, 'gpu'],
  ['sjc', 'San Jose', 37.3, -121.9, 'gateway'],
  ['gru', 'São Paulo', -23.5, -46.6, 'worker'],
].map(([id, city, lat, lng, role]) => ({
  id: `preview-${id}`,
  name: `${city} ${role}`,
  city,
  role,
  lat,
  lng,
  load: 0,
}));

const PREVIEW_TRACES = [
  ['build', ['preview-sjc', 'preview-ctu', 'preview-sin', 'preview-hkg'], 'tr_pv_a91c3e'],
  ['infer', ['preview-lhr', 'preview-fra', 'preview-iad'], 'tr_pv_4be07d'],
  ['sync', ['preview-sha', 'preview-fra', 'preview-gru'], 'tr_pv_c2f815'],
  ['batch', ['preview-syd', 'preview-ctu', 'preview-bom', 'preview-jnb'], 'tr_pv_7d3a62'],
].map(([category, nodeHops, traceId], index) => ({
  traceId,
  timeBucket: `T-${String(index * 3).padStart(2, '0')}:${String((12 + index * 17) % 60).padStart(2, '0')}`,
  category,
  status: 'illustrative',
  forwardingStack: ['ingress', 'gateway', 'control-plane', 'worker', 'egress'],
  nodeHops,
  packetCount: 8400 + index * 2700,
  durationMs: 42 + index * 18,
}));

const colors = { sphere: '#0a0f0c', land: 'rgba(160, 196, 178, 0.5)', atmosphere: '#00b559', arc: '#43f38c', arcTail: '#ffd619' };

function roleColor(role) {
  if (role === 'control') return '#4fb8ff';
  if (role === 'gateway') return '#ffd619';
  if (role === 'gpu') return '#a58bff';
  if (role === 'cache') return '#7df5c4';
  return '#43f38c';
}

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

function derivedTraces(nodes) {
  if (nodes.length < 2) return [];
  const hub = nodes.find((node) => node.role === 'control') || nodes[0];
  return ['build', 'infer', 'sync', 'batch'].map((category, index) => {
    const from = nodes[index % nodes.length];
    const to = nodes[(index + 1) % nodes.length];
    return {
      traceId: `trace_demo_${index}`,
      timeBucket: `T-${String(index * 2).padStart(2, '0')}:${String((12 + index * 17) % 60).padStart(2, '0')}`,
      category,
      status: index === 3 ? 'streaming' : 'complete',
      forwardingStack: ['ingress', 'gateway', 'control-plane', 'worker', 'egress'],
      nodeHops: [from.id, hub.id, to.id].filter((id, hopIndex, hops) => id && hops.indexOf(id) === hopIndex),
      packetCount: 8400 + index * 2700,
      durationMs: 42 + index * 18,
    };
  }).filter((trace) => trace.nodeHops.length >= 2);
}

function publicTraces(snapshot, nodes) {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const rows = (snapshot?.anonymousTaskTraces || [])
    .map((trace) => ({
      traceId: trace.traceId,
      timeBucket: trace.timeBucket || 'T-00:00',
      category: trace.category || 'runtime',
      status: trace.status || 'observed',
      forwardingStack: Array.isArray(trace.forwardingStack) ? trace.forwardingStack : [],
      nodeHops: (trace.nodeHops || []).filter((id) => nodeIds.has(id)).slice(0, 8),
      packetCount: Number(trace.packetCount) || 0,
      durationMs: Number(trace.durationMs) || 0,
    }))
    .filter((trace) => trace.nodeHops.length >= 2);
  return rows.length ? rows : derivedTraces(nodes);
}

function allArcs() {
  const nodes = new Map(state.nodes.map((node) => [node.id, node]));
  const active = state.traces.find((trace) => trace.nodeHops.includes(state.selectedNodeId)) || state.traces[0];
  return state.traces.flatMap((trace) => trace.nodeHops.slice(0, -1).map((id, index) => {
    const from = nodes.get(id);
    const to = nodes.get(trace.nodeHops[index + 1]);
    if (!from || !to) return null;
    return {
      id: `${trace.traceId}-${index}`,
      active: trace.traceId === active?.traceId,
      from,
      to,
      startLat: from.lat,
      startLng: from.lng,
      endLat: to.lat,
      endLng: to.lng,
    };
  })).filter(Boolean);
}

function hashCode(value) {
  let hash = 0;
  for (let index = 0; index < String(value).length; index += 1) {
    hash = ((hash << 5) - hash) + String(value).charCodeAt(index);
    hash |= 0;
  }
  return hash;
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

function latencyColor(ms) {
  if (ms <= 60) return '#43f38c';
  if (ms <= 160) return '#4fb8ff';
  if (ms <= 300) return '#ffd619';
  return '#ff7a59';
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
  el.innerHTML = item.kind === 'link'
    ? `<span class="globe-label-box"><b>${item.text}</b><em>${item.value}</em></span>`
    : `<i class="globe-label-line"></i><span class="globe-label-box"><b>${item.text}</b><em>${item.value}</em></span>`;
  return el;
}

// Network mode: sites are anonymised city-level locations; each arc is a
// measured site-to-site path. Arc colour and pulse travel time are the
// measured p50, labels carry the same numbers, and hovering a path anywhere
// on the page lights the arc it belongs to.
function refreshNetworkGlobe(chart) {
  const frame = state.network;
  const sites = new Map(frame.sites.map((site) => [site.id, site]));
  const arcs = frame.links.map((link) => {
    const from = sites.get(link.from);
    const to = sites.get(link.to);
    if (!from || !to) return null;
    const span = Math.hypot(from.lat - to.lat, from.lng - to.lng);
    return { ...link, from, to, span, startLat: from.lat, startLng: from.lng, endLat: to.lat, endLng: to.lng };
  }).filter(Boolean);
  const anyRpm = arcs.some((arc) => arc.rpm > 0);
  arcs.forEach((arc) => { arc.weight = anyRpm ? (arc.rpm || 0) : 1; });
  const maxRpm = Math.max(1, ...arcs.map((arc) => arc.weight));
  const still = !speed;
  const focus = state.selectedNodeId;
  const hover = state.hoverLink;
  const lit = (arc) => (hover ? arc.id === hover : !focus || arc.from.id === focus || arc.to.id === focus);
  const touching = (site) => arcs.filter((arc) => arc.from.id === site.id || arc.to.id === site.id);
  const directions = labelDirections(frame.sites);
  const hovered = arcs.find((arc) => arc.id === hover);
  const labels = frame.sites.map((site) => {
    const p50 = median(touching(site).map((arc) => arc.p50Ms));
    const dim = hovered ? hovered.from.id !== site.id && hovered.to.id !== site.id : focus && focus !== site.id && !touching(site).some((arc) => arc.from.id === focus || arc.to.id === focus);
    return { kind: 'site', id: site.id, lat: site.lat, lng: site.lng, alt: 0.012, angle: directions.get(site.id), text: site.city, value: fmtMs(p50), color: p50 == null ? '#8aa0b8' : latencyColor(p50), dim };
  });
  chart.globe
    .pointsData(frame.sites)
    .pointColor((site) => roleColor(site.role))
    .pointRadius((site) => (site.id === focus ? 1.25 : 0.95))
    .pointAltitude((site) => (site.id === focus ? 0.03 : 0.012))
    .ringsData(still ? [] : frame.sites)
    .ringColor((site) => (t) => `${roleColor(site.role)}${Math.round((1 - t) * 200).toString(16).padStart(2, '0')}`)
    .ringMaxRadius(() => 3.2)
    .ringRepeatPeriod((site) => clamp((median(touching(site).map((arc) => arc.p50Ms)) || 60) * 40, 900, 4000))
    .arcsData(arcs.flatMap(arc => arc.reachability === 0 ? [arc] : [arc, { ...arc, track: true }]))
    .arcAltitudeAutoScale(null)
    .arcAltitude((arc) => Math.min(0.34, 0.045 + arc.span / 88))
    .arcColor((arc) => {
      const color = latencyColor(arc.p50Ms);
      if (arc.reachability === 0) return lit(arc) ? '#ff7948' : '#713827';
      if (arc.track) return lit(arc) ? '#278664' : '#12352e';
      return lit(arc) ? [color, `${color}cc`] : [`${color}30`, `${color}18`];
    })
    .arcStroke((arc) => arc.track ? 0.065 : (arc.id === hover ? 0.52 : 0.25 + 0.4 * Math.sqrt(arc.weight / maxRpm)))
    .arcDashLength(arc => arc.track ? 1 : 0.065)
    .arcDashGap((arc) => arc.track ? 0 : arc.reachability === 0 ? 0.05 : (arc.id === hover ? 0.18 : clamp(1.1 - 0.8 * Math.sqrt(arc.weight / maxRpm), 0.25, 1.1)))
    .arcDashInitialGap((arc) => arc.track ? 0 : (Math.abs(hashCode(arc.id)) % 100) / 100)
    .arcDashAnimateTime((arc) => (still || arc.track || arc.reachability === 0 ? 0 : clamp(arc.p50Ms * 40, 700, 6000) / speed))
    .arcLabel(() => '')
    .onArcClick(arc => window.dispatchEvent(new CustomEvent('pillars-select', { detail: arc.id })))
    .onArcHover((arc) => {
      if (pinnedPath) return;
      const next = arc?.id || '';
      if (next === state.hoverLink) return;
      state.hoverLink = next;
      window.dispatchEvent(new CustomEvent('pillars-network-hover', { detail: { id: next, source: 'globe' } }));
      state.charts.forEach(refreshGlobe);
    })
    .htmlElementsData(labels)
    .htmlLat('lat')
    .htmlLng('lng')
    .htmlAltitude('alt')
    .htmlElement(siteLabel)
    .pointLabel(() => '');
}

function refreshGlobe(chart) {
  if (state.network?.sites?.length) {
    refreshNetworkGlobe(chart);
    return;
  }
  chart.globe
    .htmlElementsData([])
    .pointLabel((node) => `<div class="globe-tip"><strong>${node.city}</strong><span>${node.role}${node.load ? ` · ${node.load}%` : ''}</span></div>`)
    .arcLabel((arc) => `${arc.from.city} → ${arc.to.city}`);
  const arcs = allArcs();
  const activeIds = new Set(arcs.filter((arc) => arc.active).flatMap((arc) => [arc.from.id, arc.to.id]));
  chart.globe
    .pointsData(state.nodes)
    .pointColor((node) => roleColor(node.role))
    .pointRadius((node) => (node.id === state.selectedNodeId ? 1.1 : activeIds.has(node.id) ? 0.85 : 0.65))
    .pointAltitude((node) => (activeIds.has(node.id) ? 0.02 : 0.008))
    .ringsData(state.nodes)
    .ringColor((node) => (t) => `${roleColor(node.role)}${Math.round((1 - t) * 200).toString(16).padStart(2, '0')}`)
    .ringMaxRadius((node) => (activeIds.has(node.id) ? 5 : 3.2))
    .ringRepeatPeriod((node) => 1400 + (Math.abs(hashCode(node.id)) % 1400))
    .arcsData(arcs)
    .arcColor((arc) => (arc.active ? [colors.arc, colors.arcTail] : [`${colors.arc}55`, `${colors.arcTail}55`]))
    .arcStroke((arc) => (arc.active ? 0.55 : 0.28))
    .arcDashLength((arc) => (arc.active ? 0.5 : 0.35))
    .arcDashGap((arc) => (arc.active ? 0.25 : 1.2))
    .arcDashInitialGap((arc) => (Math.abs(hashCode(arc.id)) % 100) / 100)
    .arcDashAnimateTime((arc) => (reducedMotion.matches ? 0 : arc.active ? 1800 : 3600));
}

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
    .particlesSize(1.6)
    .particlesSizeAttenuation(true)
    .pointLat('lat')
    .pointLng('lng')
    .pointResolution(16)
    .pointLabel((node) => `<div class="globe-tip"><strong>${node.city}</strong><span>${node.role}${node.load ? ` · ${node.load}%` : ''}</span></div>`)
    .onPointClick((node) => {
      if (state.network?.sites?.length) {
        state.selectedNodeId = state.selectedNodeId === node.id ? '' : node.id;
        window.dispatchEvent(new CustomEvent('pillars-network-focus', { detail: state.selectedNodeId }));
        state.charts.forEach(refreshGlobe);
        return;
      }
      state.selectedNodeId = node.id;
      state.charts.forEach(refreshGlobe);
    })
    .ringLat('lat')
    .ringLng('lng')
    .ringPropagationSpeed(1.6)
    .arcStartLat('startLat')
    .arcStartLng('startLng')
    .arcEndLat('endLat')
    .arcEndLng('endLng')
    .arcAltitudeAutoScale(0.42)
    .arcLabel((arc) => `${arc.from.city} → ${arc.to.city}`);

  const chart = { stage, target, globe, altitude: 1.55 };
  const controls = globe.controls();
  controls.enableZoom = false;
  controls.enableRotate = !window.matchMedia('(pointer: coarse)').matches;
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
  const liveNodes = publicNodes(snapshot);
  state.nodes = liveNodes.length ? liveNodes : PREVIEW_NODES;
  state.traces = liveNodes.length ? publicTraces(snapshot, liveNodes) : PREVIEW_TRACES;
  state.selectedNodeId = '';
  renderStats();
  state.charts.forEach(refreshGlobe);
}

// Face the measured sites but keep the whole sphere in view: the footprint
// sits a little below centre so the lifted arcs read against open sky.
function focusNetwork() {
  const sites = state.network?.sites || [];
  if (!sites.length) return;
  const lats = sites.map((site) => site.lat);
  const lngs = sites.map((site) => site.lng);
  const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs));
  const pov = { lat: median(lats) - 6, lng: median(lngs) };
  state.charts.forEach((chart) => {
    chart.globe.controls().autoRotate = span >= 60 && !!speed;
    chart.globe.pointOfView({ ...pov, altitude: chart.altitude }, speed ? 1200 : 0);
  });
}

window.addEventListener('pillars-speed', event => {
  speed = event.detail;
  state.charts.forEach(chart => {
    if (!speed) chart.globe.controls().autoRotate = false;
    refreshGlobe(chart);
  });
});

window.addEventListener('pillars-pin', event => {
  pinnedPath = event.detail;
  state.selectedNodeId = '';
  const link = state.network?.links.find(row => row.id === pinnedPath);
  if (!link) { focusNetwork(); return; }
  const [a, b] = state.network.sites.filter(site => [link.from, link.to].includes(site.id));
  if (!a || !b) return;
  const delta = ((b.lng - a.lng + 540) % 360) - 180;
  const altitude = clamp(Math.hypot(delta, b.lat - a.lat) / 14, .56, 2);
  state.charts.forEach(({ globe }) => {
    globe.controls().autoRotate = false;
    globe.pointOfView({ lat: (a.lat + b.lat) / 2 - altitude * 10, lng: a.lng + delta / 2 + (Math.abs(delta) < 3 ? 6 : 0), altitude }, speed ? 850 : 0);
  });
});

window.addEventListener('pillars-network-hover', (event) => {
  if (event.detail?.source === 'globe') return;
  state.hoverLink = event.detail?.id || '';
  state.charts.forEach(refreshGlobe);
});

window.addEventListener('pillars-network-frame', (event) => {
  const first = !state.network || state.network.preview !== event.detail?.preview;
  state.network = event.detail || null;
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
