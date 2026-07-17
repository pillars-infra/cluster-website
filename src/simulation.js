const stages = document.querySelectorAll('[data-simulation="cluster"]');

const state = {
  nodes: [],
  traces: [],
  charts: [],
  activeTraceId: '',
  selectedNodeId: '',
  activeScenario: 'latency',
  lensOpen: false,
  flowSpeed: 1,
  globeStyle: 'green',
  routeFocused: false,
  boundaries: [],
};

const EARTH_IMAGE = '/earth-night.jpg';
const BUMP_IMAGE = '/earth-topology.png';

const scenarios = {
  latency: { label: 'Low latency API', packets: 18420, category: 'build', eventIndex: 0 },
  gpu: { label: 'GPU inference', packets: 7320, category: 'infer', eventIndex: 1 },
  batch: { label: 'Batch queue', packets: 28100, category: 'batch', eventIndex: 3 },
};

function setText(selector, value) {
  document.querySelectorAll(selector).forEach((node) => { node.textContent = value; });
}

function roleColor(role) {
  if (state.globeStyle === 'cyan') {
    if (role === 'control') return '#61d8ff';
    if (role === 'gateway') return '#f9d94a';
    if (role === 'gpu') return '#b3a0ff';
    if (role === 'worker') return '#7df5ff';
    if (role === 'cache') return '#a4fff0';
    return '#eef6ff';
  }
  if (role === 'control') return '#1aa8ff';
  if (role === 'gateway') return '#ffd619';
  if (role === 'gpu') return '#8f6bff';
  if (role === 'worker') return '#43f38c';
  if (role === 'cache') return '#7df5c4';
  return '#eef6ff';
}

function flowColor() {
  return state.globeStyle === 'cyan' ? '#58d7ff' : '#43f38c';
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
    .filter((node) => node.geo && Number.isFinite(node.geo.lon) && Number.isFinite(node.geo.lat))
    .map((node) => ({
      id: node.id,
      name: `${node.geo.label} ${node.nodeClass || node.role || 'node'}`,
      role: nodeRoleFromSnapshot(node),
      nodeClass: node.nodeClass || node.role || 'runtime',
      load: Math.round((node.podUsageRatio || 0) * 100),
      pods: Math.round((node.podUsageRatio || 0) * (node.podCapacity || 0)),
      lng: Number(node.geo.lon),
      lat: Number(node.geo.lat),
      geo: node.geo,
      networking: node.networking || {},
    }));
}

function centerOf(nodes) {
  if (!nodes.length) return { lng: 105, lat: 30 };
  const lng = nodes.reduce((total, node) => total + node.lng, 0) / nodes.length;
  const lat = nodes.reduce((total, node) => total + node.lat, 0) / nodes.length;
  return { lng, lat };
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
      workloadRole: category === 'infer' ? 'worker' : 'runtime',
      packetCount: 8400 + index * 2700,
      durationMs: 42 + index * 18,
      derived: true,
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
      workloadRole: trace.workloadRole || 'runtime',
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

function preferredNode() {
  const trace = activeTrace();
  const firstHop = trace?.nodeHops?.[0];
  return state.nodes.find((node) => node.id === firstHop) || state.nodes[0];
}

function nodeName(id) {
  return state.nodes.find((node) => node.id === id)?.name || String(id || '--').slice(-8);
}

function nodeById() {
  return new Map(state.nodes.map((node) => [node.id, node]));
}

function traceArcs() {
  const nodes = nodeById();
  const trace = activeTrace();
  if (!trace) return [];
  return trace.nodeHops.slice(0, -1)
    .map((id, index) => {
      const from = nodes.get(id);
      const to = nodes.get(trace.nodeHops[index + 1]);
      if (!from || !to) return null;
      return {
        id: `${trace.traceId}-${index}`,
        traceId: trace.traceId,
        from,
        to,
        startLat: from.lat,
        startLng: from.lng,
        endLat: to.lat,
        endLng: to.lng,
        color: flowColor(),
      };
    })
    .filter(Boolean);
}

function eventText() {
  const trace = activeTrace();
  const source = state.nodes.length ? 'Live K3S public snapshot' : 'Snapshot unavailable';
  const route = trace ? `${trace.nodeHops.length} hops / ${trace.forwardingStack.join(' > ')}` : '--';
  const logRows = trace
    ? trace.forwardingStack.map((step, index) => `${trace.timeBucket} ${trace.traceId.slice(0, 12)} ${step} hop#${index + 1}`)
    : ['snapshot unavailable'];
  return [{
    title: trace ? `${trace.category} trace ${trace.traceId.slice(-6)}` : 'Waiting for task trace',
    detail: `${source}: ${route}`,
    logs: logRows,
  }];
}

function compactTraceRow(row) {
  const from = nodeName(row.nodeHops[0]);
  const to = nodeName(row.nodeHops[row.nodeHops.length - 1]);
  return `
    <button class="trace-row ${row.traceId === state.activeTraceId ? 'active' : ''}" type="button" data-trace-id="${row.traceId}">
      <span><strong>${row.category}</strong><small>${row.traceId.slice(-6)} · ${row.timeBucket}</small></span>
      <span>${from} -> ${to}</span>
      <span>${row.durationMs}ms · ${new Intl.NumberFormat('en-US').format(row.packetCount)} pkt</span>
    </button>`;
}

function renderTraceOverlay() {
  const trace = activeTrace();
  document.querySelectorAll('[data-trace-stack]').forEach((target) => {
    target.innerHTML = trace
      ? trace.forwardingStack.map((step) => `<span>${step}</span>`).join('')
      : '<span>snapshot unavailable</span>';
  });
  document.querySelectorAll('[data-trace-table]').forEach((target) => {
    target.innerHTML = state.traces.slice(0, 4).map(compactTraceRow).join('');
  });
}

function renderEventText() {
  const scenario = scenarios[state.activeScenario] || scenarios.latency;
  const active = eventText()[0];
  const selected = preferredNode();
  setText('[data-event-title]', active.title);
  setText('[data-event-detail]', active.detail);
  setText('[data-map-selected]', selected ? `${selected.name} selected for ${scenario.label}` : 'Snapshot unavailable');
  setText('[data-map-packets]', `${new Intl.NumberFormat('en-US').format((activeTrace()?.packetCount || scenario.packets))} packets`);
  document.querySelectorAll('[data-event-index]').forEach((button) => {
    button.classList.toggle('active', Number(button.dataset.eventIndex) === scenario.eventIndex);
  });
  document.querySelectorAll('[data-scenario]').forEach((button) => {
    button.classList.toggle('active', button.dataset.scenario === state.activeScenario);
  });
  document.querySelectorAll('[data-log-stream]').forEach((stream) => {
    stream.innerHTML = active.logs.map((line, index) => {
      const minute = String(index * 2).padStart(2, '0');
      const second = String((12 + index * 17) % 60).padStart(2, '0');
      return `<div class="log-line"><time>T-${minute}:${second}</time><span>${line}</span></div>`;
    }).join('');
  });
  renderTraceOverlay();
}

function applyControls() {
  document.querySelectorAll('[data-simulation="cluster"]').forEach((stage) => {
    stage.dataset.globeStyle = state.globeStyle;
    stage.dataset.lensOpen = state.lensOpen ? 'true' : 'false';
  });
  setText('[data-flow-speed-value]', `${state.flowSpeed.toFixed(2)}x`);
}

function focusGlobe(chart, node = preferredNode()) {
  const center = node || centerOf(state.nodes);
  chart.globe.pointOfView({
    lat: center.lat,
    lng: center.lng,
    altitude: state.lensOpen ? 0.45 : 0.8,
  }, 900);
}

function refreshGlobe(chart) {
  const activeNodeIds = new Set(activeTrace()?.nodeHops || []);
  const arcs = traceArcs();
  const rings = state.routeFocused
    ? state.nodes.filter((node) => activeNodeIds.has(node.id))
    : [];

  chart.globe
    .pointsData(state.nodes)
    .pointColor((node) => activeNodeIds.has(node.id) ? roleColor(node.role) : `${roleColor(node.role)}aa`)
    .pointRadius((node) => (node.id === state.selectedNodeId ? 0.18 : 0.105))
    .pointAltitude((node) => (activeNodeIds.has(node.id) ? 0.035 : 0.015))
    .arcsData(arcs)
    .arcColor((arc) => [arc.color, state.globeStyle === 'cyan' ? '#f9d94a' : '#ffd619'])
    .arcStroke(state.routeFocused ? 0.55 : 0.32)
    .arcAltitudeAutoScale(0.34)
    .arcDashLength(state.routeFocused ? 0.08 : 0)
    .arcDashGap(state.routeFocused ? 0.028 : 1)
    .arcDashInitialGap((arc) => Math.abs(hashCode(arc.id)) % 1000)
    .arcDashAnimateTime(Math.max(700, 4200 / state.flowSpeed))
    .ringsData(rings)
    .ringColor((node) => () => roleColor(node.role))
    .ringMaxRadius(2.8)
    .ringPropagationSpeed(1.45)
    .ringRepeatPeriod(900);

  focusGlobe(chart);
  renderTraceOverlay();
}

function hashCode(value) {
  let hash = 0;
  for (let index = 0; index < String(value).length; index += 1) {
    hash = ((hash << 5) - hash) + String(value).charCodeAt(index);
    hash |= 0;
  }
  return hash;
}

function start(stage) {
  const target = stage.querySelector('.globe-map');
  if (!target || !window.Globe) return;
  const shell = stage.closest('[data-live-root]') || stage.closest('.simulation-stage') || stage;
  const globe = window.Globe()(target)
    .backgroundColor('rgba(0,0,0,0)')
    .globeImageUrl(EARTH_IMAGE)
    .bumpImageUrl(BUMP_IMAGE)
    .showAtmosphere(true)
    .atmosphereColor('#58d7ff')
    .atmosphereAltitude(0.16)
    .pointLat('lat')
    .pointLng('lng')
    .pointResolution(18)
    .pointLabel((node) => `${node.name}<br>${node.role} · ${node.load}%`)
    .onPointClick((node) => {
      state.selectedNodeId = node.id;
      state.routeFocused = true;
      const trace = state.traces.find((row) => row.nodeHops.includes(node.id));
      if (trace) state.activeTraceId = trace.traceId;
      renderEventText();
      state.charts.forEach((chart) => refreshGlobe(chart));
    })
    .arcStartLat('startLat')
    .arcStartLng('startLng')
    .arcEndLat('endLat')
    .arcEndLng('endLng')
    .arcAltitudeAutoScale(0.34)
    .arcLabel((arc) => `${arc.from.name} -> ${arc.to.name}`)
    .polygonGeoJsonGeometry((feature) => feature.geometry)
    .polygonCapColor(() => 'rgba(0,0,0,0)')
    .polygonSideColor(() => 'rgba(0,0,0,0)')
    .polygonStrokeColor((feature) => feature.properties?.adcode ? 'rgba(171,255,232,0.42)' : 'rgba(103,211,255,0.62)')
    .polygonAltitude(() => 0.003)
    .polygonsTransitionDuration(0);

  const controls = globe.controls();
  controls.autoRotate = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 145;
  controls.maxDistance = 420;

  const chart = { stage, target, globe };
  state.charts.push(chart);

  stage.querySelector('[data-lens-toggle]')?.addEventListener('click', () => {
    state.lensOpen = !state.lensOpen;
    applyControls();
    focusGlobe(chart);
  });

  shell.querySelector('[data-flow-speed="slower"]')?.addEventListener('click', () => {
    state.flowSpeed = Math.max(0.25, state.flowSpeed - 0.25);
    applyControls();
    state.charts.forEach((item) => refreshGlobe(item));
  });
  shell.querySelector('[data-flow-speed="faster"]')?.addEventListener('click', () => {
    state.flowSpeed = Math.min(3, state.flowSpeed + 0.25);
    applyControls();
    state.charts.forEach((item) => refreshGlobe(item));
  });
  shell.querySelectorAll('[data-globe-style]').forEach((button) => {
    button.addEventListener('click', () => {
      state.globeStyle = button.dataset.globeStyle === 'cyan' ? 'cyan' : 'green';
      applyControls();
      state.charts.forEach((item) => refreshGlobe(item));
    });
  });

  function resize() {
    globe.width(target.clientWidth).height(target.clientHeight);
  }

  resize();
  window.addEventListener('resize', resize);
  stage.classList.add('simulation-ready');
  refreshGlobe(chart);
}

function applyClusterSnapshot(snapshot) {
  const liveNodes = publicNodes(snapshot);
  state.nodes = liveNodes;
  state.traces = publicTraces(snapshot, liveNodes);
  state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
  state.selectedNodeId = preferredNode()?.id || '';
  state.routeFocused = false;
  renderEventText();
  state.charts.forEach((chart) => refreshGlobe(chart));
}

document.querySelectorAll('[data-event-index]').forEach((button) => {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.eventIndex);
    state.activeScenario = Object.entries(scenarios).find(([, value]) => value.eventIndex === index)?.[0] || 'latency';
    state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
    state.routeFocused = true;
    renderEventText();
    state.charts.forEach((chart) => refreshGlobe(chart));
  });
});

document.querySelectorAll('[data-scenario]').forEach((button) => {
  button.addEventListener('click', () => {
    state.activeScenario = scenarios[button.dataset.scenario] ? button.dataset.scenario : 'latency';
    state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
    state.routeFocused = true;
    renderEventText();
    state.charts.forEach((chart) => refreshGlobe(chart));
  });
});

document.addEventListener('click', (event) => {
  const traceRow = event.target.closest('[data-trace-id]');
  if (traceRow) {
    state.activeTraceId = traceRow.dataset.traceId;
    state.routeFocused = true;
    const trace = activeTrace();
    const node = state.nodes.find((item) => item.id === trace?.nodeHops[0]);
    if (node) state.selectedNodeId = node.id;
    renderEventText();
    state.charts.forEach((chart) => refreshGlobe(chart));
  }
});

window.addEventListener('re8ch-live-snapshot', (event) => {
  if (event.detail?.product === 'cluster') applyClusterSnapshot(event.detail.snapshot);
});

fetch('/china-provinces.json?v=20260718-globe')
  .then((response) => response.json())
  .catch(() => ({ features: [] }))
  .then((provinces) => {
  state.boundaries = (provinces.features || [])
    .filter((feature) => feature.geometry && feature.geometry.coordinates && feature.geometry.coordinates.length);
  stages.forEach((stage) => {
    start(stage);
  });
  state.charts.forEach((chart) => {
    chart.globe.polygonsData(state.boundaries);
    refreshGlobe(chart);
  });
});

if (window.__re8chSnapshots?.cluster) applyClusterSnapshot(window.__re8chSnapshots.cluster);

renderEventText();
