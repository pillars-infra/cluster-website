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

const state = {
  nodes: [],
  traces: [],
  charts: [],
  land: [],
  activeTraceId: '',
  selectedNodeId: '',
  activeScenario: 'latency',
  region: 'all',
  preview: true,
  paused: reducedMotion.matches,
  network: null,
};

const scenarios = {
  latency: { label: 'Low latency API', packets: 18420, category: 'build' },
  gpu: { label: 'GPU inference', packets: 7320, category: 'infer' },
  batch: { label: 'Batch queue', packets: 28100, category: 'batch' },
};

const regions = {
  all: { pov: null },
  apac: { pov: { lat: 18, lng: 118 } },
  emea: { pov: { lat: 38, lng: 14 } },
  americas: { pov: { lat: 22, lng: -84 } },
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

function setText(selector, value) {
  document.querySelectorAll(selector).forEach((node) => { node.textContent = value; });
}

function isDark() {
  return document.documentElement.dataset.theme === 'dark';
}

function palette() {
  return isDark()
    ? { sphere: '#0d1a2b', land: 'rgba(148, 178, 214, 0.55)', atmosphere: '#3d7bd9', arc: '#43f38c', arcTail: '#ffd619' }
    : { sphere: '#ffffff', land: 'rgba(51, 65, 85, 0.34)', atmosphere: '#b6d2f5', arc: '#00a650', arcTail: '#0a7fbe' };
}

function roleColor(role) {
  const dark = isDark();
  if (role === 'control') return dark ? '#4fb8ff' : '#0a7fbe';
  if (role === 'gateway') return dark ? '#ffd619' : '#d99a00';
  if (role === 'gpu') return dark ? '#a58bff' : '#7b4dff';
  if (role === 'cache') return dark ? '#7df5c4' : '#0f9f8f';
  return dark ? '#43f38c' : '#00a650';
}

function layerRole(role) {
  if (role === 'control') return 'control';
  if (role === 'gateway') return 'gateway';
  return 'worker';
}

function regionOf(node) {
  if (node.lng > 60 || node.lng < -168) return 'apac';
  if (node.lng > -25) return 'emea';
  return 'americas';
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

function activeTrace() {
  const scenario = scenarios[state.activeScenario] || scenarios.latency;
  return state.traces.find((trace) => trace.traceId === state.activeTraceId)
    || state.traces.find((trace) => trace.category === scenario.category)
    || state.traces[0];
}

function nodeMap() {
  return new Map(state.nodes.map((node) => [node.id, node]));
}

function nodeName(id) {
  return nodeMap().get(id)?.name || String(id || '--').slice(-8);
}

function allArcs() {
  const nodes = nodeMap();
  const active = activeTrace();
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
  const preview = state.network?.sites?.length ? state.network.preview : state.preview;
  const regionCount = new Set(nodes.map((node) => node.city)).size;
  const fmt = new Intl.NumberFormat(document.documentElement.lang || 'en');
  setText('[data-stat="nodes"]', nodes.length ? countLabel(fmt, nodes) : '--');
  setText('[data-stat="regions"]', nodes.length ? fmt.format(regionCount) : '--');
  ['gateway', 'control', 'worker'].forEach((layer) => {
    const group = nodes.filter((node) => layerRole(node.role) === layer);
    setText(`[data-role-count="${layer}"]`, nodes.length ? `${countLabel(fmt, group)} ${copy.nodesUnit || 'nodes'}` : '--');
  });
  setText('[data-map-source]', preview ? (copy.hudPreview || 'Illustrative nodes') : (copy.hudLive || 'Live public snapshot'));
  document.querySelectorAll('.globe-stage').forEach((stage) => { stage.dataset.preview = preview ? 'true' : 'false'; });
}

function renderRegions() {
  const groups = ['apac', 'emea', 'americas'].map((key) => {
    const nodes = displayNodes().filter((node) => regionOf(node) === key);
    const cities = [...new Set(nodes.map((node) => node.city))];
    return { key, nodes, cities };
  });
  const names = { apac: copy.regionApac || 'Asia Pacific', emea: copy.regionEmea || 'Europe & Africa', americas: copy.regionAmericas || 'Americas' };
  document.querySelectorAll('[data-region-list]').forEach((target) => {
    target.innerHTML = groups.map((group) => {
      const shown = group.cities.slice(0, 6);
      const more = group.cities.length - shown.length;
      const roles = ['gateway', 'control', 'worker'].map((layer) => {
        const count = countLabel(new Intl.NumberFormat('en-US'), group.nodes.filter((node) => layerRole(node.role) === layer));
        const label = copy[`layer_${layer}`] || layer;
        return `<span class="role-chip" data-role="${layer}" title="${label}" aria-label="${label}: ${count}"><i class="role-dot"></i>${count}</span>`;
      }).join('');
      return `
        <button type="button" class="region-card ${state.region === group.key ? 'active' : ''}" data-region="${group.key}">
          <span class="region-card-head"><strong>${names[group.key]}</strong><span>${countLabel(new Intl.NumberFormat('en-US'), group.nodes)} ${copy.nodesUnit || 'nodes'}</span></span>
          <span class="region-cities">${shown.map((city) => `<span>${city}</span>`).join('')}${more > 0 ? `<span class="muted">+${more} ${copy.citiesMore || 'more'}</span>` : ''}${group.cities.length ? '' : '<span class="muted">--</span>'}</span>
          <span class="region-roles">${roles}</span>
        </button>`;
    }).join('');
  });
}

function renderTraceOverlay() {
  const trace = activeTrace();
  document.querySelectorAll('[data-trace-stack]').forEach((target) => {
    target.innerHTML = trace
      ? trace.forwardingStack.map((step) => `<span>${step}</span>`).join('')
      : '<span>snapshot unavailable</span>';
  });
  document.querySelectorAll('[data-trace-table]').forEach((target) => {
    target.innerHTML = state.traces.slice(0, 4).map((row) => {
      const from = nodeName(row.nodeHops[0]);
      const to = nodeName(row.nodeHops[row.nodeHops.length - 1]);
      return `
        <button class="trace-row ${row.traceId === trace?.traceId ? 'active' : ''}" type="button" data-trace-id="${row.traceId}">
          <span><strong>${row.category}</strong><small>${row.traceId.slice(-6)} · ${row.timeBucket}</small></span>
          <span>${from} → ${to}</span>
          <span>${row.durationMs}ms · ${new Intl.NumberFormat('en-US').format(row.packetCount)} pkt</span>
        </button>`;
    }).join('');
  });
}

function renderEventText() {
  const scenario = scenarios[state.activeScenario] || scenarios.latency;
  const trace = activeTrace();
  const selected = state.nodes.find((node) => node.id === state.selectedNodeId);
  setText('[data-event-title]', trace ? `${trace.category} trace ${trace.traceId.slice(-6)}` : 'Waiting for task trace');
  setText('[data-event-detail]', trace ? `${trace.nodeHops.length} hops · ${trace.durationMs}ms` : '--');
  setText('[data-map-selected]', selected ? `${selected.name}${selected.load ? ` · ${selected.load}%` : ''}` : '');
  setText('[data-map-packets]', `${new Intl.NumberFormat('en-US').format(trace?.packetCount || scenario.packets)} packets`);
  document.querySelectorAll('[data-scenario]').forEach((button) => {
    button.classList.toggle('active', button.dataset.scenario === state.activeScenario);
  });
  document.querySelectorAll('[data-log-stream]').forEach((stream) => {
    const rows = trace
      ? trace.forwardingStack.map((step, index) => `${trace.traceId.slice(0, 14)} ${step} hop#${index + 1}`)
      : ['snapshot unavailable'];
    stream.innerHTML = rows.map((line, index) => {
      const minute = String(index * 2).padStart(2, '0');
      const second = String((12 + index * 17) % 60).padStart(2, '0');
      return `<div class="log-line"><time>T-${minute}:${second}</time><span>${line}</span></div>`;
    }).join('');
  });
  renderTraceOverlay();
}

function renderAll() {
  renderStats();
  renderRegions();
  renderEventText();
  state.charts.forEach(refreshGlobe);
}

function applyTheme(chart) {
  const colors = palette();
  const material = chart.globe.globeMaterial();
  material.color.set(colors.sphere);
  if (material.emissive) {
    material.emissive.set(colors.sphere);
    material.emissiveIntensity = isDark() ? 0.35 : 0.6;
  }
  chart.globe
    .atmosphereColor(colors.atmosphere)
    .particlesColor(() => colors.land);
}

function latencyColor(ms) {
  const dark = isDark();
  if (ms <= 60) return dark ? '#43f38c' : '#00a650';
  if (ms <= 160) return dark ? '#4fb8ff' : '#0a7fbe';
  if (ms <= 300) return dark ? '#ffd619' : '#d99a00';
  return dark ? '#ff7a59' : '#d9480f';
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Network mode: sites are anonymised city-level locations; each arc is a
// measured site-to-site path. Pulse travel time encodes latency, pulse density
// and stroke encode request volume, ring cadence encodes site traffic.
function refreshNetworkGlobe(chart) {
  const frame = state.network;
  const sites = new Map(frame.sites.map((site) => [site.id, site]));
  const arcs = frame.links.map((link) => {
    const from = sites.get(link.from);
    const to = sites.get(link.to);
    if (!from || !to) return null;
    return { ...link, from, to, startLat: from.lat, startLng: from.lng, endLat: to.lat, endLng: to.lng };
  }).filter(Boolean);
  // Without a request-rate series every path gets the same mid density.
  const anyRpm = arcs.some((arc) => arc.rpm > 0);
  arcs.forEach((arc) => { arc.weight = anyRpm ? (arc.rpm || 0) : 1; });
  const maxRpm = Math.max(1, ...arcs.map((arc) => arc.weight));
  const siteRpm = new Map();
  arcs.forEach((arc) => {
    siteRpm.set(arc.from.id, (siteRpm.get(arc.from.id) || 0) + arc.weight);
    siteRpm.set(arc.to.id, (siteRpm.get(arc.to.id) || 0) + arc.weight);
  });
  const maxSite = Math.max(1, ...siteRpm.values());
  const still = reducedMotion.matches || state.paused;
  const focus = state.selectedNodeId;
  chart.globe
    .pointsData(frame.sites)
    .pointColor((site) => roleColor(site.role))
    .pointRadius((site) => (site.id === focus ? 1.1 : site.nodes === '1-3' ? 0.6 : 0.85))
    .pointAltitude((site) => (site.id === focus ? 0.03 : 0.01))
    .ringsData(still ? [] : frame.sites)
    .ringColor((site) => (t) => `${roleColor(site.role)}${Math.round((1 - t) * 220).toString(16).padStart(2, '0')}`)
    .ringMaxRadius((site) => 2.4 + 3 * ((siteRpm.get(site.id) || 0) / maxSite))
    .ringRepeatPeriod((site) => clamp(2600 - 1900 * ((siteRpm.get(site.id) || 0) / maxSite), 500, 2600))
    .arcsData(arcs)
    .arcColor((arc) => {
      const color = latencyColor(arc.p50Ms);
      const dim = focus && arc.from.id !== focus && arc.to.id !== focus;
      return dim ? [`${color}33`, `${color}22`] : [color, `${color}aa`];
    })
    .arcStroke((arc) => 0.18 + 0.5 * Math.sqrt(arc.weight / maxRpm))
    .arcDashLength(0.08)
    .arcDashGap((arc) => clamp(1.4 - 1.2 * Math.sqrt(arc.weight / maxRpm), 0.15, 1.4))
    .arcDashInitialGap((arc) => (Math.abs(hashCode(arc.id)) % 100) / 100)
    .arcDashAnimateTime((arc) => (still ? 0 : clamp(arc.p50Ms * 14, 700, 7000)))
    .arcLabel((arc) => `<div class="globe-tip"><strong>${arc.from.city} ⇄ ${arc.to.city}</strong><span>p50 ${arc.p50Ms} ms · p95 ${arc.p95Ms ?? '--'} ms</span><span>${arc.reachability == null ? '--' : (arc.reachability * 100).toFixed(2)}%${arc.rpm ? ` · ${new Intl.NumberFormat('en-US').format(arc.rpm)} req/min` : ''}</span></div>`)
    .pointLabel((site) => `<div class="globe-tip"><strong>${site.city}</strong><span>${site.clusterLabel || ''} · ${site.nodes} ${copy.nodesUnit || 'nodes'}</span></div>`);
}

function refreshGlobe(chart) {
  if (state.network?.sites?.length) {
    refreshNetworkGlobe(chart);
    return;
  }
  const colors = palette();
  chart.globe
    .pointLabel((node) => `<div class="globe-tip"><strong>${node.city}</strong><span>${node.role}${node.load ? ` · ${node.load}%` : ''}</span></div>`)
    .arcLabel((arc) => `${arc.from.city} → ${arc.to.city}`);
  const active = activeTrace();
  const activeIds = new Set(active?.nodeHops || []);
  const arcs = allArcs();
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
    .arcDashAnimateTime((arc) => (reducedMotion.matches || state.paused ? 0 : arc.active ? 1800 : 3600));
}

function setRegion(region) {
  state.region = regions[region] ? region : 'all';
  document.querySelectorAll('.region-switch [data-region]').forEach((button) => {
    button.classList.toggle('active', button.dataset.region === state.region);
  });
  document.querySelectorAll('.region-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.region === state.region);
  });
  state.charts.forEach((chart) => {
    if (state.region === 'all' && state.network?.sites?.length) {
      focusNetwork();
      return;
    }
    const pov = regions[state.region].pov;
    const controls = chart.globe.controls();
    controls.autoRotate = !pov && !reducedMotion.matches && !state.paused;
    if (pov) chart.globe.pointOfView({ ...pov, altitude: chart.altitude }, 1100);
  });
}

function start(stage) {
  const target = stage.querySelector('.globe-map');
  if (!target || !window.Globe) return;
  if (window.matchMedia('(max-width: 620px)').matches) {
    stage.classList.add('simulation-ready');
    return;
  }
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
      const trace = state.traces.find((row) => row.nodeHops.includes(node.id));
      if (trace) state.activeTraceId = trace.traceId;
      renderEventText();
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

  const chart = { stage, target, globe, altitude: 1.9 };
  const controls = globe.controls();
  controls.enableZoom = false;
  // Keep vertical page scroll on touch screens; the region switch still moves the globe.
  controls.enableRotate = !window.matchMedia('(pointer: coarse)').matches;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = !reducedMotion.matches;
  controls.autoRotateSpeed = 0.45;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  function resize() {
    const size = target.clientWidth;
    globe.width(size).height(size);
    chart.altitude = size < 420 ? 2.05 : 1.9;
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
  state.preview = liveNodes.length === 0;
  state.nodes = state.preview ? PREVIEW_NODES : liveNodes;
  state.traces = state.preview ? PREVIEW_TRACES : publicTraces(snapshot, liveNodes);
  state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
  state.selectedNodeId = '';
  renderAll();
}

document.addEventListener('click', (event) => {
  const regionButton = event.target.closest('[data-region]');
  if (regionButton) {
    const next = regionButton.dataset.region === state.region && regionButton.classList.contains('region-card') ? 'all' : regionButton.dataset.region;
    setRegion(next);
    if (regionButton.classList.contains('region-card')) document.getElementById('map')?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    return;
  }
  const motionButton = event.target.closest('[data-motion-toggle]');
  if (motionButton) {
    state.paused = !state.paused;
    motionButton.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    motionButton.textContent = state.paused ? (copy.motionResume || 'Resume routes') : (copy.motionPause || 'Pause routes');
    state.charts.forEach((chart) => {
      chart.globe.controls().autoRotate = !state.paused && !reducedMotion.matches && state.region === 'all';
      refreshGlobe(chart);
    });
    return;
  }
  const scenarioButton = event.target.closest('[data-scenario]');
  if (scenarioButton) {
    state.activeScenario = scenarios[scenarioButton.dataset.scenario] ? scenarioButton.dataset.scenario : 'latency';
    state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
    renderEventText();
    state.charts.forEach(refreshGlobe);
    return;
  }
  const traceRow = event.target.closest('[data-trace-id]');
  if (traceRow) {
    state.activeTraceId = traceRow.dataset.traceId;
    state.selectedNodeId = activeTrace()?.nodeHops[0] || '';
    renderEventText();
    state.charts.forEach(refreshGlobe);
  }
});

// Frame the globe on the measured sites: a regional footprint gets a closer,
// still view so its arcs are readable; a global one keeps the slow rotation.
function focusNetwork() {
  const sites = state.network?.sites || [];
  if (!sites.length || state.region !== 'all') return;
  const lats = sites.map((site) => site.lat);
  const lngs = sites.map((site) => site.lng);
  const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs));
  const pov = { lat: (Math.max(...lats) + Math.min(...lats)) / 2, lng: (Math.max(...lngs) + Math.min(...lngs)) / 2 };
  state.charts.forEach((chart) => {
    const regional = span < 60;
    chart.globe.controls().autoRotate = !regional && !reducedMotion.matches && !state.paused;
    chart.globe.pointOfView({ ...pov, altitude: regional ? clamp(span / 28, 0.55, 1.4) : chart.altitude }, reducedMotion.matches ? 0 : 1600);
  });
}

window.addEventListener('pillars-network-frame', (event) => {
  const first = !state.network || state.network.preview !== event.detail?.preview;
  state.network = event.detail || null;
  if (first) {
    renderStats();
    renderRegions();
    focusNetwork();
  }
  state.charts.forEach(refreshGlobe);
});

window.addEventListener('re8ch-live-snapshot', (event) => {
  if (event.detail?.product === 'cluster') applySnapshot(event.detail.snapshot);
});

window.addEventListener('re8ch-theme-change', () => {
  state.charts.forEach((chart) => {
    applyTheme(chart);
    refreshGlobe(chart);
  });
  renderRegions();
});

reducedMotion.addEventListener?.('change', () => {
  state.paused = reducedMotion.matches;
  document.querySelectorAll('[data-motion-toggle]').forEach((button) => {
    button.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    button.textContent = state.paused ? (copy.motionResume || 'Resume routes') : (copy.motionPause || 'Pause routes');
  });
  setRegion(state.region);
  state.charts.forEach(refreshGlobe);
});

document.querySelectorAll('[data-motion-toggle]').forEach((button) => {
  button.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
  button.textContent = state.paused ? (copy.motionResume || 'Resume routes') : (copy.motionPause || 'Pause routes');
});

applySnapshot(window.__re8chSnapshots?.cluster || null);

fetch('/land-dots.json?v=20261019-palm-globe-1')
  .then((response) => response.json())
  .catch(() => [])
  .then((flat) => {
    // Flat [lat, lng, lat, lng, ...] grid precomputed by scripts/generate-land-dots.py.
    for (let index = 0; index + 1 < flat.length; index += 2) state.land.push([flat[index], flat[index + 1]]);
    stages.forEach(start);
  });
