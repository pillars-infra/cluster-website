// Public network view, drawn on the hero globe itself. Loads the anonymised
// network snapshot, writes the numbers into the globe's corners, draws a
// 24-hour strip whose bars are the same p50 values the arcs are coloured by,
// and lists every measured path as a chip that lights its arc on hover.
(() => {
  const root = document.querySelector('[data-network-root]');
  if (!root) return;
  const endpoint = root.dataset.endpoint || '/api/public/network.json';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let copy = {};
  try { copy = JSON.parse(document.querySelector('[data-live-root]')?.dataset.copy || '{}'); } catch (error) { copy = {}; }
  const locale = document.documentElement.lang || 'en';
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const SLOTS = 24;
  const state = { data: null, cursor: null, playing: false, timer: 0, hover: '' };

  const $ = (selector) => root.querySelector(selector);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (value) => (value == null ? '--' : `${(value * 100).toFixed(value >= 0.9995 ? 2 : 1)}%`);
  const ms = (value) => (value == null ? '--' : `${value < 100 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ms`);
  const tone = (value) => (value == null ? 'none' : value <= 60 ? 'fast' : value <= 160 ? 'mid' : value <= 300 ? 'slow' : 'far');
  const hourText = (iso, opts) => new Date(iso).toLocaleString(locale, opts || { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  async function fetchJson(url) {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  async function load() {
    let data = null;
    try {
      data = await fetchJson(endpoint);
      if (!data?.sites?.length || !data?.history?.t?.length) data = null;
    } catch (error) { data = null; }
    if (!data) {
      try {
        data = await fetchJson('/network-preview.json');
        data.preview = true;
      } catch (error) {
        root.dataset.state = 'unavailable';
        return;
      }
    }
    const labels = new Map((data.clusters || []).map((cluster) => [cluster.id, cluster.label]));
    const names = copy.cityNames || {};
    data.sites.forEach((site) => { site.clusterLabel = labels.get(site.cluster) || ''; site.city = names[site.city] || site.city; });
    data.cityOf = new Map(data.sites.map((site) => [site.id, site.city]));
    state.data = data;
    root.dataset.state = data.preview ? 'preview' : 'live';
    if (state.cursor !== null && state.cursor >= data.history.t.length) state.cursor = null;
    updateSites();
    loadFlows();
    render();
  }

  const lastIndex = () => state.data.history.t.length - 1;
  const index = () => state.cursor ?? lastIndex();
  const windowStart = () => Math.max(0, lastIndex() - SLOTS + 1);

  function frame(i) {
    const { data } = state;
    return {
      preview: Boolean(data.preview),
      hour: data.history.t[i],
      sites: data.sites,
      links: data.links.map((link) => ({
        id: link.id,
        from: link.from,
        to: link.to,
        p50Ms: link.history.p50Ms?.[i] ?? null,
        p95Ms: link.history.p95Ms?.[i] ?? null,
        reachability: link.history.reachability?.[i] ?? null,
        rpm: link.history.requestsPerMinute?.[i] ?? 0,
      })).filter((link) => link.p50Ms != null),
    };
  }

  function renderCorners() {
    const i = index();
    const h = state.data.history;
    $('[data-net="p50"]').textContent = ms(h.p50Ms?.[i]);
    $('[data-net="p50"]').dataset.tone = tone(h.p50Ms?.[i]);
    $('[data-net="p95"]').textContent = ms(h.p95Ms?.[i]);
    $('[data-net="reach"]').textContent = pct(h.reachability?.[i]);
    const live = state.data.links.filter((link) => link.history.p50Ms?.[i] != null).length;
    $('[data-net="paths"]').textContent = `${fmt.format(live)} ${copy.netPathsShort || 'paths'} · ${fmt.format(state.data.sites.length)} ${copy.netSitesShort || 'sites'}`;
    const when = hourText(h.t[i]);
    $('[data-net-when]').textContent = state.cursor === null ? `${copy.netLatest || 'Latest hour'} · ${when}` : when;
    $('[data-net-source]').textContent = state.data.preview ? (copy.netPreview || 'Illustrative data') : (copy.netLive || 'Measured, anonymised');
  }

  // One slot per hour of the last day. Hours not yet collected stay as faint
  // empty slots, so a young history reads as "filling up", not as a flat line.
  function renderStrip() {
    const h = state.data.history;
    const start = windowStart();
    const count = lastIndex() - start + 1;
    const offset = SLOTS - count;
    const max = Math.max(1, ...h.p95Ms.slice(start).filter((v) => v != null), ...h.p50Ms.slice(start).filter((v) => v != null));
    const W = 480; const H = 56; const gap = 3;
    const bw = (W - gap * (SLOTS - 1)) / SLOTS;
    const cur = index();
    let bars = '';
    for (let slot = 0; slot < SLOTS; slot += 1) {
      const x = (slot * (bw + gap)).toFixed(1);
      const k = start + slot - offset;
      if (slot < offset) {
        bars += `<rect class="slot empty" x="${x}" y="${H - 6}" width="${bw.toFixed(1)}" height="6" rx="1.5"></rect>`;
        continue;
      }
      const p50 = h.p50Ms[k]; const p95 = h.p95Ms?.[k]; const reach = h.reachability?.[k];
      const y50 = H - Math.max(4, (p50 / max) * (H - 8));
      const y95 = p95 == null ? y50 : H - Math.max(4, (p95 / max) * (H - 8));
      bars += `<g class="slot ${k === cur ? 'current' : ''}" data-tone="${tone(p50)}" data-k="${k}">`
        + `<rect class="p95" x="${x}" y="${y95.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - y95).toFixed(1)}" rx="1.5"></rect>`
        + `<rect class="p50" x="${x}" y="${y50.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - y50).toFixed(1)}" rx="1.5"></rect>`
        + (reach != null && reach < 0.995 ? `<circle class="warn" cx="${(Number(x) + bw / 2).toFixed(1)}" cy="4" r="2.5"></circle>` : '')
        + '</g>';
    }
    const first = hourText(h.t[start], { hour: '2-digit', minute: '2-digit' });
    const last = hourText(h.t[lastIndex()], { hour: '2-digit', minute: '2-digit' });
    const note = count < SLOTS && !state.data.preview
      ? `<span class="net-strip-note">${esc(copy.netSince || 'History since')} ${esc(hourText(h.t[0]))}</span>` : `<span>${esc(first)}</span>`;
    const strip = $('[data-net-strip]');
    strip.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg><div class="net-strip-axis">${note}<span>${esc(last)}</span></div>`;
    strip.setAttribute('aria-valuemin', String(start));
    strip.setAttribute('aria-valuemax', String(lastIndex()));
    strip.setAttribute('aria-valuenow', String(cur));
    strip.setAttribute('aria-valuetext', `${hourText(h.t[cur])} · p50 ${ms(h.p50Ms[cur])}`);
    strip.dataset.offset = String(offset);
  }

  const route = $('[data-route]');
  const overview = route.textContent;
  let pinned = '';
  let speed = reducedMotion.matches ? 0 : 1;

  const from = $('[data-from]');
  const via = $('[data-via]');
  const to = $('[data-to]');
  const send = $('[data-send]');
  const result = $('[data-result]');
  const log = $('[data-events]');
  let choosing = from;
  let echoEnabled = false;
  let flight = 0;
  let samples = [];
  let timer;
  let sampleIndex = 0;
  let activeHour;

  function updateSites() {
    const sites = state.data.sites;
    for (const field of [from, via, to]) {
      const previous = field.value;
      field.replaceChildren(...sites.map(site => new Option(site.city, site.id)));
      if (field === via) field.prepend(new Option('—', ''));
      if (state.data.cityOf.has(previous)) field.value = previous;
      else field.selectedIndex = field === to && sites.length > 1 ? 1 : 0;
    }
    updateDispatch();
  }

  function routeIds() {
    return [from.value, via.value, to.value].filter(Boolean);
  }

  function updateDispatch() {
    const ids = routeIds();
    const links = frame(index()).links;
    const valid = ids.length >= 2 && new Set(ids).size === ids.length && ids.slice(1).every((id, i) =>
      links.some(link => link.reachability > 0 &&
        ((link.from === ids[i] && link.to === id) || (link.to === ids[i] && link.from === id))));
    send.disabled = !echoEnabled || !valid || state.data.preview || state.cursor !== null || state.playing || (!speed && !reducedMotion.matches);
    if (state.data.preview || state.cursor !== null) {
      result.textContent = zh ? '仅最新实测视图可发包' : 'Select the latest measured hour to send';
      return;
    }
    if (!echoEnabled) {
      result.textContent = zh ? '回显服务未接入' : 'Echo service unavailable';
      return;
    }
    result.textContent = valid ? ids.map(id => state.data.cityOf.get(id)).join(' → ') : copy.blocked;
  }

  function cancelFlight() {
    ++flight;
    pending?.abort();
    pending = null;
    trace.hidden = true;
    window.dispatchEvent(new Event('pillars-cancel'));
    clearTimeout(timer);
    if (state.data) updateDispatch();
  }

  function pulse(detail) {
    window.dispatchEvent(new CustomEvent('pillars-packet', { detail }));
  }

  const trace = $('[data-trace]');
  const zh = locale.startsWith('zh');
  let pending;

  function showReceipt(receipt, rtt, token) {
    const { hops, local, requestId } = receipt;
    const city = id => state.data.cityOf.get(id);
    const steps = [];
    const label = local ? (zh ? '本机联调' : 'Loopback') : (zh ? '站点服务' : 'Site service');
    const replay = zh ? '回执回放' : 'Receipt replay';
    const head = document.createElement('div');
    head.className = 'receipt-head';
    head.textContent = label + ' · HTTP 200 · ' + rtt + ' ms RTT';
    const detail = document.createElement('div');
    detail.className = 'receipt-detail';
    detail.textContent = replay + '   #' + requestId.slice(0, 8) + '   UTC';
    detail.title = requestId;
    const list = document.createElement('ol');
    trace.replaceChildren(head, detail, list);
    trace.hidden = false;
    function add(kind, message, time, a, b) {
      const li = document.createElement('li');
      li.dataset.kind = kind;
      const action = document.createElement('b');
      action.textContent = kind;
      const path = document.createElement('span');
      path.textContent = message;
      const stamp = document.createElement('time');
      stamp.dateTime = time;
      stamp.textContent = time.slice(11, 23);
      li.append(action, path, stamp);
      list.append(li);
      steps.push({ li, a, b, kind });
    }
    hops.forEach((hop, i) => {
      const prev = hops[i - 1]?.site;
      add(i ? 'FWD' : 'REQ', (prev ? city(prev) : (zh ? '网关' : 'Edge')) + ' → ' + city(hop.site), hop.received, prev, hop.site);
    });
    for (let i = hops.length - 1; i >= 0; i--) {
      const hop = hops[i];
      const prev = hops[i - 1]?.site;
      add('ACK', city(hop.site) + ' → ' + (prev ? city(prev) : (zh ? '网关' : 'Edge')), hop.responded, hop.site, prev);
    }
    function advance(i) {
      if (flight !== token) return;
      if (i) steps[i - 1].li.classList.remove('current');
      if (i === steps.length) {
        send.disabled = false;
        result.textContent = copy.arrived + ' · ' + city(receipt.ack) + ' · ' + rtt + ' ms';
        return;
      }
      const { li, a, b, kind } = steps[i];
      li.classList.add('current');
      const duration = speed ? 1100 / speed : 0;
      if (a && b && speed) pulse({ from: a, to: b, manual: true, reply: kind === 'ACK', duration });
      timer = setTimeout(() => advance(i + 1), speed ? (a && b ? duration * 1.14 : 420 / speed) : 0);
    }
    advance(0);
  }

  send.addEventListener('click', async () => {
    const ids = routeIds();
    const token = ++flight;
    send.disabled = true;
    trace.hidden = true;
    result.textContent = zh ? '请求已发出 · 等待回执…' : 'Request sent · awaiting reply…';
    pending = new AbortController();
    const start = performance.now();
    try {
      const response = await fetch('/api/public/echo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ids),
        signal: AbortSignal.any([pending.signal, AbortSignal.timeout(8000)]),
      });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const receipt = await response.json();
      if (token !== flight) return;
      if (!receipt.requestId || receipt.ack !== ids.at(-1) || receipt.hops?.length !== ids.length ||
          !receipt.hops.every((hop, i) => hop.site === ids[i])) throw Error();
      const rtt = (performance.now() - start).toFixed(1);
      result.textContent = zh ? '已收到响应 · 逐跳回放' : 'Reply received · tracing hops';
      showReceipt(receipt, rtt, token);
    } catch (error) {
      if (token !== flight) return;
      trace.hidden = true;
      const code = /^HTTP \d{3}$/.test(error.message) ? ' · ' + error.message : '';
      result.textContent = (zh ? '未收到有效回执' : 'No valid receipt') + code;
      send.disabled = false;
    } finally {
      if (token === flight) pending = null;
    }
  });

  function editRoute() {
    if (pinned) pin('');
    cancelFlight();
  }

  for (const field of [from, via, to]) field.addEventListener('change', editRoute);
  window.addEventListener('pillars-site', ({ detail }) => {
    choosing.value = detail;
    choosing = choosing === from ? to : from;
    editRoute();
  });

  // External events expose country only. Omit geometry for unknown regions.
  const regions = { CN: [35,104], SG: [1,104], DE: [51,10], US: [39,-98], CA: [56,-106], MZ: [-18,35] };
  async function loadFlows() {
    try {
      const data = await fetchJson('/api/public/flows.json');
      samples = (data.events || []).map(row => ({
        ...row, time: Date.parse(row.t.endsWith('Z') ? row.t : row.t + 'Z'),
      })).sort((a, b) => a.time - b.time);
    } catch { samples = []; }
    if (state.data) selectHour();
  }

  let hourly = [];
  function selectHour() {
    activeHour = state.data.history.t[index()];
    const hour = Math.floor(Date.parse(activeHour) / 3600000);
    hourly = state.data.preview ? [] : samples.filter(row =>
      Math.floor(row.time / 3600000) === hour && state.data.cityOf.has(row.to) &&
      (state.data.cityOf.has(row.f) || (row.ext && ['in', 'out'].includes(row.d))));
    // Compress bursts while retaining the order of external transfers.
    const stride = Math.ceil(hourly.length / 40);
    hourly = hourly.filter((row, i) => row.ext || i % stride === 0);
    sampleIndex = 0;
    log.textContent = copy.events + ' · ' + hourly.length;
  }

  function showEvent() {
    if (!trace.hidden || pending || !speed || !hourly.length || state.playing || document.hidden) return;
    const row = hourly[sampleIndex++ % hourly.length];
    const coordinates = regions[row.cc];
    const region = coordinates && { lat: coordinates[0], lng: coordinates[1] };
    const external = row.cc ? '≈ ' + row.cc : 'WAN';
    const site = state.data.cityOf.get(row.to);
    const peer = row.f ? state.data.cityOf.get(row.f) : external;
    const outbound = row.d === 'out';
    const path = outbound ? [site, peer] : [peer, site];
    log.textContent = [copy.events, new Date(row.time).toLocaleTimeString(locale), row.k.toUpperCase(), path.join(' → ')].join(' · ');
    const endpoints = outbound ? { from: row.to, destination: region } : { from: row.f, origin: region, to: row.to };
    pulse({ ...endpoints, duration: 1050 / speed });
  }

  let replayTimer;

  function setSpeed(value) {
    speed = value;
    clearInterval(replayTimer);
    if (speed) replayTimer = setInterval(showEvent, 1650 / speed);
    cancelFlight();
    root.dataset.still = String(!speed);
    root.querySelectorAll('[data-speed]').forEach(button => {
      button.setAttribute('aria-pressed', Number(button.dataset.speed) === speed);
      button.disabled = reducedMotion.matches && Number(button.dataset.speed) > 0;
    });
    window.dispatchEvent(new CustomEvent('pillars-speed', { detail: speed }));
  }
  setSpeed(speed);
  reducedMotion.addEventListener('change', () => {
    stop();
    setSpeed(reducedMotion.matches ? 0 : 1);
    render();
  });

  function inspectPath() {
    const link = frame(index()).links.find(row => row.id === state.hover);
    const city = state.data.cityOf;
    route.textContent = link ? city.get(link.from) + ' ⇄ ' + city.get(link.to) : overview;
    const p50 = link ? link.p50Ms : state.data.history.p50Ms[index()];
    $('[data-reading="p50"]').textContent = ms(p50);
    $('[data-reading="p95"]').textContent = ms(link ? link.p95Ms : state.data.history.p95Ms?.[index()]);
    $('[data-reading="reach"]').textContent = pct(link ? link.reachability : state.data.history.reachability?.[index()]);
    $('.monitor').dataset.tone = link?.reachability === 0 ? 'far' : tone(p50);
    root.querySelectorAll('[data-link]').forEach(chip => {
      chip.classList.toggle('active', chip.dataset.link === state.hover);
      chip.setAttribute('aria-pressed', chip.dataset.link === pinned);
    });
  }

  function renderRail() {
    const i = index();
    const { data } = state;
    const rows = data.links
      .map((link) => ({ link, p50: link.history.p50Ms[i], reach: link.history.reachability?.[i] }))
      .filter((row) => row.p50 != null)
      .sort((a, b) => a.p50 - b.p50);
    $('[data-net-links]').innerHTML = rows.map((row) => `
      <li><button type="button" class="net-chip ${row.link.id === state.hover ? 'active' : ''}" data-link="${esc(row.link.id)}" data-tone="${row.reach === 0 ? 'far' : tone(row.p50)}">
        <span>${esc(data.cityOf.get(row.link.from))} ⇄ ${esc(data.cityOf.get(row.link.to))}</span>
        <strong>${ms(row.p50)}</strong>${row.reach != null && row.reach < 0.995 ? `<small>${pct(row.reach)}</small>` : ''}
      </button></li>`).join('');
  }

  function render() {
    if (!state.data) return;
    cancelFlight();
    if (activeHour !== state.data.history.t[index()]) selectHour();
    renderCorners();
    renderStrip();
    renderRail();
    $('[data-source]').textContent = $('[data-net-source]').textContent;
    $('[data-hour]').textContent = $('[data-net-when]').textContent;
    $('[data-reset]').textContent = '◎  ' + $('[data-net="paths"]').textContent;
    if (state.hover && !frame(index()).links.some(link => link.id === state.hover)) pin('');
    inspectPath();
    $('[data-net-live]').classList.toggle('active', state.cursor === null && !state.playing);
    $('[data-net-play]').textContent = state.playing ? (copy.netPause || 'Pause') : (copy.netReplay || 'Replay');
    $('[data-net-play]').disabled = lastIndex() < 1 || reducedMotion.matches;
    window.dispatchEvent(new CustomEvent('pillars-network-frame', { detail: frame(index()) }));
  }

  function setCursor(i) {
    const clamped = Math.max(windowStart(), Math.min(lastIndex(), i));
    state.cursor = clamped === lastIndex() && !state.playing ? null : clamped;
    render();
  }

  function stop() { state.playing = false; window.clearInterval(state.timer); }

  function play() {
    if (reducedMotion.matches || lastIndex() < 1) return;
    state.playing = true;
    state.cursor = windowStart();
    state.timer = window.setInterval(() => {
      if (state.cursor >= lastIndex()) { stop(); state.cursor = null; render(); return; }
      state.cursor += 1;
      render();
    }, 650);
    render();
  }

  function stripIndex(event) {
    const strip = $('[data-net-strip] svg');
    const box = strip.getBoundingClientRect();
    const slot = Math.floor(((event.clientX - box.left) / box.width) * SLOTS);
    return windowStart() + slot - Number($('[data-net-strip]').dataset.offset || 0);
  }

  function setHover(id, source) {
    if (id === state.hover) return;
    state.hover = id;
    inspectPath();
    if (source !== 'globe') window.dispatchEvent(new CustomEvent('pillars-network-hover', { detail: { id, source } }));
  }

  function pin(id) {
    pinned = id;
    const link = state.data.links.find(row => row.id === id);
    if (link) {
      from.value = link.from;
      to.value = link.to;
      via.value = '';
      cancelFlight();
    }
    setHover(id, 'rail');
    inspectPath();
    window.dispatchEvent(new CustomEvent('pillars-pin', { detail: id }));
  }
  window.addEventListener('pillars-select', event => pin(event.detail === pinned ? '' : event.detail));
  root.addEventListener('click', (event) => {
    const rate = event.target.closest('[data-speed]');
    if (rate) { setSpeed(Number(rate.dataset.speed)); if (state.data) inspectPath(); return; }
    if (!state.data) return;
    if (event.target.closest('[data-reset]')) {
      pin('');
      window.dispatchEvent(new Event('pillars-overview'));
      return;
    }
    if (event.target.closest('[data-net-live]')) { stop(); state.cursor = null; render(); return; }
    if (event.target.closest('[data-net-play]')) { if (state.playing) { stop(); render(); } else play(); return; }
    const chip = event.target.closest('[data-link]');
    if (chip) pin(pinned === chip.dataset.link ? '' : chip.dataset.link);
  });
  const strip = $('[data-net-strip]');
  strip.addEventListener('pointerdown', (event) => {
    if (!state.data) return;
    stop();
    strip.setPointerCapture(event.pointerId);
    setCursor(stripIndex(event));
  });
  strip.addEventListener('pointermove', (event) => {
    if (!state.data || !strip.hasPointerCapture(event.pointerId)) return;
    setCursor(stripIndex(event));
  });
  strip.addEventListener('keydown', (event) => {
    if (!state.data) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -SLOTS, End: SLOTS }[event.key];
    if (step == null) return;
    event.preventDefault();
    stop();
    setCursor(index() + step);
  });
  root.addEventListener('pointerover', (event) => {
    const chip = event.target.closest('[data-link]');
    if (!pinned && chip && event.pointerType !== 'touch') setHover(chip.dataset.link, 'rail');
  });
  $('[data-net-links]').addEventListener('pointerleave', (event) => { if (!pinned && event.pointerType !== 'touch') setHover('', 'rail'); });

  window.addEventListener('re8ch-theme-change', () => { if (state.data) render(); });

  fetchJson('/api/public/echo').then(info => {
    echoEnabled = info.enabled === true;
    if (state.data) updateDispatch();
  }).catch(() => {});
  load();
  window.setInterval(load, 300_000);
})();
