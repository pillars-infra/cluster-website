const stages = document.querySelectorAll('[data-simulation="cluster"]');

const state = {
  nodes: [],
  traces: [],
  paths: [],
  particles: [],
  labels: [],
  charts: [],
  activeTraceId: '',
  selectedNodeId: '',
  activeScenario: 'latency',
  lensScale: 3.6,
  lensSize: 220,
  lensOpen: false,
  flowSpeed: 1,
  globeStyle: 'green',
};

const TEXTURE_LONGITUDE_OFFSET = 0;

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

function nodeRoleFromSnapshot(node) {
  if (node.role === 'control-plane') return 'control';
  if (node.role === 'gpu' || node.nodeClass === 'gpu') return 'gpu';
  if (node.nodeClass === 'database') return 'cache';
  if (node.networking?.exposure === 'public') return 'gateway';
  return node.role || 'worker';
}

function lonLatToVector(lon, lat, radius = 1) {
  const phi = THREE.MathUtils.degToRad(lon + TEXTURE_LONGITUDE_OFFSET + 180);
  const theta = THREE.MathUtils.degToRad(90 - lat);
  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function globeRotationFor(lon, lat) {
  return {
    x: THREE.MathUtils.degToRad(lat),
    y: THREE.MathUtils.degToRad(-90 - lon - TEXTURE_LONGITUDE_OFFSET),
  };
}

function flowColor() {
  return state.globeStyle === 'cyan' ? 0x58d7ff : 0x43f38c;
}

function applyControls() {
  document.querySelectorAll('[data-simulation="cluster"]').forEach((stage) => {
    stage.dataset.globeStyle = state.globeStyle;
    stage.dataset.lensOpen = state.lensOpen ? 'true' : 'false';
  });
  setText('[data-flow-speed-value]', `${state.flowSpeed.toFixed(2)}x`);
}

function vectorToScreen(vector, camera, target) {
  const projected = vector.clone().project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * target.clientWidth,
    y: (-projected.y * 0.5 + 0.5) * target.clientHeight,
    visible: projected.z < 1,
  };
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
      lon: Number(node.geo.lon),
      lat: Number(node.geo.lat),
      geo: node.geo,
      networking: node.networking || {},
    }));
}

function centerOf(nodes) {
  if (!nodes.length) return { lon: 105, lat: 30 };
  const lon = nodes.reduce((total, node) => total + node.lon, 0) / nodes.length;
  const lat = nodes.reduce((total, node) => total + node.lat, 0) / nodes.length;
  return { lon, lat };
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

function preferredTrace() {
  const scenario = scenarios[state.activeScenario] || scenarios.latency;
  return state.traces.find((trace) => trace.traceId === state.activeTraceId)
    || state.traces.find((trace) => trace.category === scenario.category)
    || state.traces[0];
}

function activeTrace() {
  return preferredTrace();
}

function preferredNode() {
  const trace = activeTrace();
  const firstHop = trace?.nodeHops?.[0];
  return state.nodes.find((node) => node.id === firstHop) || state.nodes[0];
}

function nodeName(id) {
  return state.nodes.find((node) => node.id === id)?.name || String(id || '--').slice(-8);
}

function buildPaths() {
  const nodeById = new Map(state.nodes.map((node) => [node.id, node]));
  const trace = activeTrace();
  if (!trace) return [];
  return trace.nodeHops.slice(0, -1)
    .map((id, index) => [nodeById.get(id), nodeById.get(trace.nodeHops[index + 1])])
    .filter(([from, to]) => from && to);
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

function traceExportRows() {
  return state.traces.map((trace) => ({
    traceId: trace.traceId,
    timeBucket: trace.timeBucket,
    category: trace.category,
    from: nodeName(trace.nodeHops[0]),
    to: nodeName(trace.nodeHops[trace.nodeHops.length - 1]),
    stack: trace.forwardingStack.join('>'),
    durationMs: trace.durationMs,
    packets: trace.packetCount,
    status: trace.status,
  }));
}

function downloadTrace(format) {
  const rows = traceExportRows();
  const body = format === 'csv'
    ? [
      ['traceId', 'timeBucket', 'category', 'from', 'to', 'stack', 'durationMs', 'packets', 'status'].join(','),
      ...rows.map((row) => [row.traceId, row.timeBucket, row.category, row.from, row.to, row.stack, row.durationMs, row.packets, row.status].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')),
    ].join('\n')
    : JSON.stringify(rows, null, 2);
  const blob = new Blob([body], { type: format === 'csv' ? 'text/csv' : 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `re8ch-cluster-task-traces.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}

function renderTraceOverlay() {
  const trace = activeTrace();
  document.querySelectorAll('[data-trace-stack]').forEach((target) => {
    target.innerHTML = trace
      ? trace.forwardingStack.map((step) => `<span>${step}</span>`).join('')
      : '<span>snapshot unavailable</span>';
  });
  document.querySelectorAll('[data-trace-table]').forEach((target) => {
    target.innerHTML = state.traces.slice(0, 5).map((row) => `
      <button class="trace-row ${row.traceId === state.activeTraceId ? 'active' : ''}" type="button" data-trace-id="${row.traceId}">
        <span>${row.traceId.slice(0, 12)}</span>
        <span>${row.timeBucket}</span>
        <span>${row.category}</span>
        <span>${nodeName(row.nodeHops[0])}</span>
        <span>${nodeName(row.nodeHops[row.nodeHops.length - 1])}</span>
        <span>${row.forwardingStack.join('>')}</span>
        <span>${row.durationMs}ms</span>
        <span>${new Intl.NumberFormat('en-US').format(row.packetCount)}</span>
        <span>${row.status}</span>
      </button>`).join('');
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

function drawWorldTexture(geoJson) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const x = (lon) => ((lon + 180) / 360) * canvas.width;
  const y = (lat) => ((90 - lat) / 180) * canvas.height;
  ctx.fillStyle = '#07111f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#13263a';
  ctx.strokeStyle = 'rgba(112,170,224,.55)';
  ctx.lineWidth = 1.2;
  for (const feature of geoJson.features || []) {
    const geometry = feature.geometry || {};
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates || [];
    for (const polygon of polygons) {
      for (const ring of polygon) {
        ctx.beginPath();
        ring.forEach(([lon, lat], index) => {
          const px = x(lon);
          const py = y(lat);
          if (index === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255,204,92,.55)';
  for (let i = 0; i < 1600; i += 1) {
    const lon = -130 + Math.random() * 270;
    const lat = -38 + Math.random() * 92;
    if (Math.random() < 0.45 && lon > -20 && lon < 80 && lat > 35) continue;
    ctx.fillRect(x(lon), y(lat), Math.random() * 1.5 + 0.4, Math.random() * 1.5 + 0.4);
  }
  ctx.globalCompositeOperation = 'source-over';
  return new THREE.CanvasTexture(canvas);
}

function makeNodeSprite(color) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 5, 64, 64, 58);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.22, color);
  gradient.addColorStop(0.48, `${color}77`);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 22, 0, Math.PI * 2);
  ctx.stroke();
  return new THREE.CanvasTexture(canvas);
}

function arcPoints(from, to) {
  const start = lonLatToVector(from.lon, from.lat, 1.03).normalize();
  const end = lonLatToVector(to.lon, to.lat, 1.03).normalize();
  const points = [];
  const angle = start.angleTo(end);
  const sinAngle = Math.sin(angle) || 1;
  for (let i = 0; i <= 80; i += 1) {
    const t = i / 80;
    const a = Math.sin((1 - t) * angle) / sinAngle;
    const b = Math.sin(t * angle) / sinAngle;
    const point = start.clone().multiplyScalar(a).add(end.clone().multiplyScalar(b)).normalize();
    const altitude = 1.04 + Math.sin(Math.PI * t) * Math.min(0.42, 0.12 + angle * 0.16);
    points.push(point.multiplyScalar(altitude));
  }
  return points;
}

function rebuildGlobe(stageState) {
  const { group, labelLayer, particleGroup, pathGroup } = stageState;
  group.rotation.set(0, 0, 0);
  while (pathGroup.children.length) pathGroup.remove(pathGroup.children[0]);
  while (particleGroup.children.length) particleGroup.remove(particleGroup.children[0]);
  stageState.nodeGroup.children.slice().forEach((child) => stageState.nodeGroup.remove(child));
  labelLayer.innerHTML = '';
  state.particles = [];
  state.labels = [];

  const center = centerOf(state.nodes);
  const rotation = globeRotationFor(center.lon, center.lat);
  group.rotation.y = rotation.y;
  group.rotation.x = rotation.x;
  const trace = activeTrace();
  state.selectedNodeId = trace?.nodeHops?.[0] || preferredNode()?.id || '';
  state.paths = buildPaths();

  for (const node of state.nodes) {
    const color = roleColor(node.role);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeNodeSprite(color),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    sprite.position.copy(lonLatToVector(node.lon, node.lat, 1.08));
    sprite.scale.setScalar(node.id === state.selectedNodeId ? 0.16 : 0.12);
    sprite.userData.node = node;
    stageState.nodeGroup.add(sprite);

    const label = document.createElement('button');
    label.type = 'button';
    label.className = `globe-label ${node.id === state.selectedNodeId ? 'active' : ''}`;
    label.innerHTML = `<strong>${node.name}</strong><span>${node.role} · ${node.load}% · AS${node.networking.asn || '--'}</span>`;
    label.addEventListener('click', () => {
      state.selectedNodeId = node.id;
      stageState.lensTarget = lonLatToVector(node.lon, node.lat, 1);
      renderEventText();
      rebuildGlobe(stageState);
    });
    labelLayer.appendChild(label);
    state.labels.push({ label, sprite, node });
  }

  for (const [from, to] of state.paths) {
    const points = arcPoints(from, to);
    pathGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({
      color: flowColor(),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    })));
    for (let i = 0; i < 4; i += 1) {
      const particle = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 12, 12),
        new THREE.MeshBasicMaterial({ color: i % 2 ? flowColor() : 0xffd619, transparent: true, opacity: 0.95 }),
      );
      particle.userData = { points, phase: i / 4, speed: 0.0012 + Math.random() * 0.0008 };
      particleGroup.add(particle);
      state.particles.push(particle);
    }
  }
  renderTraceOverlay();
}

async function start(stage) {
  const target = stage.querySelector('.globe-map');
  if (!target || !window.THREE) return;
  const geoJson = await fetch('/world.json?v=20260713-globe').then((response) => response.json());
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  target.appendChild(renderer.domElement);

  const lens = stage.querySelector('[data-globe-lens]');
  const lensRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  lensRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  lens.appendChild(lensRenderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0, 2.78);
  const lensCamera = new THREE.PerspectiveCamera(18, 1, 0.1, 20);

  const group = new THREE.Group();
  const pathGroup = new THREE.Group();
  const nodeGroup = new THREE.Group();
  const particleGroup = new THREE.Group();
  scene.add(group);
  group.add(pathGroup, nodeGroup, particleGroup);
  scene.add(new THREE.AmbientLight(0x7fb6ff, 1.35));
  const light = new THREE.DirectionalLight(0xffffff, 2.2);
  light.position.set(-2, 1.5, 3);
  scene.add(light);

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 96),
    new THREE.MeshPhongMaterial({
      map: drawWorldTexture(geoJson),
      color: 0x9ecbff,
      emissive: 0x071a2a,
      emissiveIntensity: 0.38,
      shininess: 18,
      transparent: true,
      opacity: 0.98,
    }),
  );
  group.add(earth, new THREE.Mesh(
    new THREE.SphereGeometry(1.035, 96, 96),
    new THREE.MeshBasicMaterial({ color: 0x1268f3, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, side: THREE.BackSide }),
  ));

  const labelLayer = stage.querySelector('[data-globe-labels]');
  const stageState = {
    group, nodeGroup, pathGroup, particleGroup, labelLayer, target, camera, lensCamera, renderer, lensRenderer, lens,
    lensTarget: lonLatToVector(centerOf(state.nodes).lon, centerOf(state.nodes).lat, 1),
  };
  state.charts.push(stageState);
  applyControls();
  rebuildGlobe(stageState);

  let dragging = false;
  let last = { x: 0, y: 0 };
  const raycaster = new THREE.Raycaster();
  target.addEventListener('pointerdown', (event) => {
    dragging = true;
    last = { x: event.clientX, y: event.clientY };
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    stage.style.setProperty('--lens-x', `${event.clientX - rect.left}px`);
    stage.style.setProperty('--lens-y', `${event.clientY - rect.top}px`);
    const pointer = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(earth)[0];
    if (hit) stageState.lensTarget = hit.point.clone().normalize();
    if (!dragging) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    group.rotation.y += dx * 0.005;
    group.rotation.x += dy * 0.003;
    group.rotation.x = Math.max(-1.1, Math.min(1.1, group.rotation.x));
    last = { x: event.clientX, y: event.clientY };
  });
  target.addEventListener('pointerup', () => { dragging = false; });
  target.addEventListener('wheel', (event) => {
    event.preventDefault();
    camera.position.z = Math.max(2.05, Math.min(4.2, camera.position.z + event.deltaY * 0.0016));
  }, { passive: false });

  stage.querySelector('[data-lens-toggle]')?.addEventListener('click', () => {
    state.lensOpen = !state.lensOpen;
    applyControls();
  });

  stage.querySelector('[data-flow-speed="slower"]')?.addEventListener('click', () => {
    state.flowSpeed = Math.max(0.25, state.flowSpeed - 0.25);
    applyControls();
  });
  stage.querySelector('[data-flow-speed="faster"]')?.addEventListener('click', () => {
    state.flowSpeed = Math.min(3, state.flowSpeed + 0.25);
    applyControls();
  });
  stage.querySelectorAll('[data-globe-style]').forEach((button) => {
    button.addEventListener('click', () => {
      state.globeStyle = button.dataset.globeStyle === 'cyan' ? 'cyan' : 'green';
      applyControls();
      rebuildGlobe(stageState);
    });
  });

  function resize() {
    const width = target.clientWidth;
    const height = target.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    stage.style.setProperty('--lens-size', `${state.lensSize}px`);
    stage.style.setProperty('--lens-scale', `"${state.lensScale.toFixed(1)}x"`);
    lensRenderer.setSize(state.lensSize, state.lensSize, false);
    lensCamera.aspect = 1;
    lensCamera.fov = 34 / state.lensScale;
    lensCamera.updateProjectionMatrix();
  }

  function animate() {
    for (const particle of state.particles) {
      const { points, speed } = particle.userData;
      particle.userData.phase = (particle.userData.phase + speed * 16 * state.flowSpeed) % 1;
      particle.position.copy(points[Math.floor(particle.userData.phase * (points.length - 1))]);
    }
    group.updateMatrixWorld(true);
    for (const item of state.labels) {
      const world = item.sprite.getWorldPosition(new THREE.Vector3());
      const facing = world.clone().normalize().dot(camera.position.clone().normalize()) > -0.08;
      const point = vectorToScreen(world, camera, target);
      item.label.style.transform = `translate(${point.x}px, ${point.y}px)`;
      item.label.style.opacity = point.visible && facing ? '1' : '0';
    }
    group.rotation.y += 0.00022 * Math.max(0.35, state.flowSpeed);
    renderer.render(scene, camera);
    if (state.lensOpen) {
      const targetPoint = stageState.lensTarget || lonLatToVector(centerOf(state.nodes).lon, centerOf(state.nodes).lat, 1);
      lensCamera.position.copy(targetPoint.clone().normalize().multiplyScalar(camera.position.z));
      lensCamera.lookAt(0, 0, 0);
      lensRenderer.render(scene, lensCamera);
    }
    requestAnimationFrame(animate);
  }

  resize();
  window.addEventListener('resize', resize);
  stage.classList.add('simulation-ready');
  requestAnimationFrame(animate);
}

function applyClusterSnapshot(snapshot) {
  const liveNodes = publicNodes(snapshot);
  state.nodes = liveNodes;
  state.traces = publicTraces(snapshot, liveNodes);
  state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
  state.selectedNodeId = preferredNode()?.id || '';
  renderEventText();
  for (const chart of state.charts) rebuildGlobe(chart);
}

document.querySelectorAll('[data-event-index]').forEach((button) => {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.eventIndex);
    state.activeScenario = Object.entries(scenarios).find(([, value]) => value.eventIndex === index)?.[0] || 'latency';
    state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
    renderEventText();
    for (const chart of state.charts) rebuildGlobe(chart);
  });
});

document.querySelectorAll('[data-scenario]').forEach((button) => {
  button.addEventListener('click', () => {
    state.activeScenario = scenarios[button.dataset.scenario] ? button.dataset.scenario : 'latency';
    state.activeTraceId = state.traces.find((trace) => trace.category === scenarios[state.activeScenario].category)?.traceId || state.traces[0]?.traceId || '';
    renderEventText();
    for (const chart of state.charts) rebuildGlobe(chart);
  });
});

document.addEventListener('click', (event) => {
  const traceRow = event.target.closest('[data-trace-id]');
  if (traceRow) {
    state.activeTraceId = traceRow.dataset.traceId;
    const trace = activeTrace();
    const node = state.nodes.find((item) => item.id === trace?.nodeHops[0]);
    if (node) {
      state.selectedNodeId = node.id;
      for (const chart of state.charts) chart.lensTarget = lonLatToVector(node.lon, node.lat, 1);
    }
    renderEventText();
    for (const chart of state.charts) rebuildGlobe(chart);
  }
  const exportButton = event.target.closest('[data-trace-export]');
  if (exportButton) downloadTrace(exportButton.dataset.traceExport);
});

window.addEventListener('re8ch-live-snapshot', (event) => {
  if (event.detail?.product === 'cluster') applyClusterSnapshot(event.detail.snapshot);
});

if (window.__re8chSnapshots?.cluster) applyClusterSnapshot(window.__re8chSnapshots.cluster);

renderEventText();
stages.forEach((stage) => {
  start(stage).catch(() => {
    stage.classList.remove('simulation-ready');
  });
});
