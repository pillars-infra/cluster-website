// Public network view: loads the anonymised network snapshot, renders the
// history chart and path table, and feeds the globe one frame at a time
// (latest hour by default, or any hour the visitor scrubs to or replays).
(() => {
  const root = document.querySelector('[data-network-root]');
  if (!root) return;
  const endpoint = root.dataset.endpoint || '/api/public/network.json';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let copy = {};
  try { copy = JSON.parse(document.querySelector('[data-live-root]')?.dataset.copy || '{}'); } catch (error) { copy = {}; }
  const locale = document.documentElement.lang || 'en';
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const fmt1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const state = { data: null, range: 24, cursor: null, playing: false, focus: '', timer: 0, ticker: 0, served: 0 };

  const $ = (selector) => root.querySelector(selector);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (value) => (value == null ? '--' : `${(value * 100).toFixed(value >= 0.9995 ? 2 : 1)}%`);
  const ms = (value) => (value == null ? '--' : `${fmt1.format(value)} ms`);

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
    data.sites.forEach((site) => { site.clusterLabel = labels.get(site.cluster) || ''; });
    data.cityOf = new Map(data.sites.map((site) => [site.id, site.city]));
    state.data = data;
    root.dataset.state = data.preview ? 'preview' : 'live';
    if (state.cursor !== null && state.cursor >= data.history.t.length) state.cursor = null;
    render();
  }

  function lastIndex() { return state.data.history.t.length - 1; }
  function index() { return state.cursor ?? lastIndex(); }
  function windowStart() { return Math.max(0, lastIndex() - state.range + 1); }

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

  function emit() {
    window.dispatchEvent(new CustomEvent('pillars-network-frame', { detail: frame(index()) }));
  }

  function hasRpm() {
    return (state.data.history.requestsPerMinute || []).some((v) => v != null);
  }

  function renderKpis() {
    const i = index();
    const h = state.data.history;
    const rpm = hasRpm();
    root.querySelectorAll('[data-net-needs="rpm"]').forEach((node) => { node.hidden = !rpm; });
    root.querySelectorAll('[data-net-needs="no-rpm"]').forEach((node) => { node.hidden = rpm; });
    const live = state.data.links.filter((link) => link.history.p50Ms?.[i] != null).length;
    const paths = root.querySelector('[data-net="paths"]');
    if (paths) paths.textContent = `${fmt.format(live)} · ${fmt.format(state.data.sites.length)}`;
    const since = $('[data-net-since]');
    if (since) {
      const short = h.t.length < state.range;
      since.hidden = !short || state.data.preview;
      if (short) since.textContent = `${copy.netSince || 'History since'} ${new Date(h.t[0]).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    }
    root.querySelector('[data-net="p50"]').textContent = ms(h.p50Ms?.[i]);
    root.querySelector('[data-net="p95"]').textContent = ms(h.p95Ms?.[i]);
    root.querySelector('[data-net="reach"]').textContent = pct(h.reachability?.[i]);
    root.querySelector('[data-net="rpm"]').textContent = h.requestsPerMinute?.[i] == null ? '--' : fmt.format(h.requestsPerMinute[i]);
    const hour = new Date(h.t[i]);
    const when = hour.toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    $('[data-net-when]').textContent = state.cursor === null ? `${copy.netLatest || 'Latest hour'} · ${when}` : when;
    $('[data-net-source]').textContent = state.data.preview ? (copy.netPreview || 'Illustrative data') : (copy.netLive || 'Measured, anonymised');
  }

  function path(values, x, y) {
    return values.map((value, k) => (value == null ? null : `${x(k).toFixed(1)},${y(value).toFixed(1)}`)).filter(Boolean).join(' ');
  }

  function renderChart() {
    const h = state.data.history;
    const start = windowStart();
    const end = lastIndex();
    const slice = (key) => (h[key] || []).slice(start, end + 1);
    const p50 = slice('p50Ms');
    const p95 = slice('p95Ms');
    const rpm = slice('requestsPerMinute');
    const reach = slice('reachability');
    const W = 960; const H = 240; const pad = { l: 44, r: 12, t: 14, b: 58 };
    const n = Math.max(1, p50.length - 1);
    const maxMs = Math.max(1, ...p95.filter((v) => v != null), ...p50.filter((v) => v != null)) * 1.15;
    const maxRpm = Math.max(1, ...rpm.filter((v) => v != null));
    const x = (k) => pad.l + (k / n) * (W - pad.l - pad.r);
    const y = (v) => pad.t + (1 - v / maxMs) * (H - pad.t - pad.b - 34);
    const barTop = H - pad.b + 6;
    const barH = 30;
    const bw = Math.max(1, (W - pad.l - pad.r) / (n + 1) - 1);
    const band = p95.length ? `${path(p95, x, y)} ${p50.map((v, k) => `${x(p50.length - 1 - k).toFixed(1)},${y(p50[p50.length - 1 - k] ?? 0).toFixed(1)}`).join(' ')}` : '';
    const ticks = [0, 0.5, 1].map((f) => Math.round(maxMs * f));
    const cursorK = index() - start;
    const label = (k) => new Date(h.t[start + k]).toLocaleString(locale, state.range > 24 ? { month: 'numeric', day: 'numeric' } : { hour: '2-digit', minute: '2-digit' });
    const xTicks = [0, Math.round(n / 2), n];
    $('[data-net-chart]').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(copy.netChartLabel || 'Latency and request history')}">
        ${ticks.map((t) => `<g class="grid"><line x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"></line><text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text></g>`).join('')}
        <text class="axis-unit" x="${pad.l + 4}" y="${y(ticks[2]) - 4}">ms</text>
        <polygon class="band" points="${band}"></polygon>
        <polyline class="p95" points="${path(p95, x, y)}"></polyline>
        <polyline class="p50" points="${path(p50, x, y)}"></polyline>
        ${rpm.filter((v) => v != null).length === 0 ? '' : rpm.map((v, k) => v == null ? '' : `<rect class="bar ${reach[k] != null && reach[k] < 0.995 ? 'warn' : ''}" x="${(x(k) - bw / 2).toFixed(1)}" y="${(barTop + barH - (v / maxRpm) * barH).toFixed(1)}" width="${bw.toFixed(1)}" height="${((v / maxRpm) * barH).toFixed(1)}"></rect>`).join('')}
        ${xTicks.map((k) => `<text class="xtick" x="${x(k)}" y="${H - 6}" text-anchor="${k === 0 ? 'start' : k === n ? 'end' : 'middle'}">${esc(label(k))}</text>`).join('')}
        <line class="cursor" x1="${x(cursorK)}" x2="${x(cursorK)}" y1="${pad.t}" y2="${barTop + barH}"></line>
        <circle class="cursor-dot" cx="${x(cursorK)}" cy="${y(p50[cursorK] ?? 0)}" r="5"></circle>
        <rect class="hit" x="${pad.l}" y="0" width="${W - pad.l - pad.r}" height="${H}" data-net-hit></rect>
      </svg>`;
    const scrub = $('[data-net-scrub]');
    scrub.min = String(start);
    scrub.max = String(end);
    scrub.value = String(index());
  }

  function spark(values) {
    const rows = values.filter((v) => v != null);
    if (rows.length < 2) return '';
    const max = Math.max(...rows); const min = Math.min(...rows);
    const pts = rows.map((v, k) => `${((k / (rows.length - 1)) * 100).toFixed(1)},${(22 - ((v - min) / Math.max(1e-9, max - min)) * 20).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"></polyline></svg>`;
  }

  function renderLinks() {
    const i = index();
    const start = windowStart();
    const { data } = state;
    const rows = data.links
      .filter((link) => !state.focus || link.from === state.focus || link.to === state.focus)
      .map((link) => ({ link, p50: link.history.p50Ms[i], p95: link.history.p95Ms?.[i], reach: link.history.reachability?.[i], rpm: link.history.requestsPerMinute?.[i] }))
      .filter((row) => row.p50 != null)
      .sort((a, b) => a.p50 - b.p50);
    $('[data-net-links]').innerHTML = rows.map((row) => `
      <li class="net-link" data-latency="${row.p50 <= 60 ? 'fast' : row.p50 <= 160 ? 'mid' : row.p50 <= 300 ? 'slow' : 'far'}">
        <span class="net-pair"><i class="pulse-dot" style="--pulse:${Math.max(0.6, Math.min(4, row.p50 / 60)).toFixed(2)}s"></i>${esc(data.cityOf.get(row.link.from))} ⇄ ${esc(data.cityOf.get(row.link.to))}</span>
        <span class="net-num"><strong>${ms(row.p50)}</strong><small>p95 ${ms(row.p95)}</small></span>
        <span class="net-num"><strong>${pct(row.reach)}</strong>${row.rpm == null ? '' : `<small>${fmt.format(row.rpm)} req/min</small>`}</span>
        <span class="net-spark">${spark(row.link.history.p50Ms.slice(start, lastIndex() + 1))}</span>
      </li>`).join('') || `<li class="net-link muted">--</li>`;
    const focusCity = state.focus ? data.cityOf.get(state.focus) : '';
    $('[data-net-focus]').textContent = focusCity ? `${copy.netFocus || 'Paths touching'} ${focusCity}` : (copy.netAllPaths || 'All measured paths');
    $('[data-net-clear]').hidden = !state.focus;
  }

  // Requests served this hour, advanced in real time at the measured rate of
  // the latest hour. It is an estimate from the hourly rate, labelled as such.
  function tick() {
    const h = state.data?.history;
    const target = $('[data-net="served"]');
    if (!h || !target || !hasRpm()) return;
    const rate = h.requestsPerMinute?.[lastIndex()] || 0;
    const minute = new Date().getUTCMinutes() + new Date().getUTCSeconds() / 60;
    state.served = Math.round(rate * minute);
    target.textContent = fmt.format(state.served);
  }

  function render() {
    if (!state.data) return;
    renderKpis();
    renderChart();
    renderLinks();
    root.querySelectorAll('[data-net-range]').forEach((button) => button.classList.toggle('active', Number(button.dataset.netRange) === state.range));
    $('[data-net-live]').classList.toggle('active', state.cursor === null);
    $('[data-net-play]').textContent = state.playing ? (copy.netPause || 'Pause') : (copy.netReplay || 'Replay');
    tick();
    emit();
  }

  function setCursor(i) {
    const clamped = Math.max(windowStart(), Math.min(lastIndex(), i));
    state.cursor = clamped === lastIndex() && !state.playing ? null : clamped;
    render();
  }

  function stop() {
    state.playing = false;
    window.clearInterval(state.timer);
  }

  function play() {
    if (reducedMotion.matches) return;
    state.playing = true;
    state.cursor = windowStart();
    const stepMs = state.range > 24 ? 90 : 420;
    state.timer = window.setInterval(() => {
      if (state.cursor >= lastIndex()) {
        stop();
        state.cursor = null;
        render();
        return;
      }
      state.cursor += 1;
      render();
    }, stepMs);
    render();
  }

  root.addEventListener('click', (event) => {
    const range = event.target.closest('[data-net-range]');
    if (range) { stop(); state.range = Number(range.dataset.netRange); state.cursor = null; render(); return; }
    if (event.target.closest('[data-net-live]')) { stop(); state.cursor = null; render(); return; }
    if (event.target.closest('[data-net-play]')) { if (state.playing) { stop(); render(); } else play(); return; }
    if (event.target.closest('[data-net-clear]')) { state.focus = ''; render(); }
  });
  root.addEventListener('input', (event) => {
    if (event.target.matches('[data-net-scrub]')) { stop(); state.hovering = false; setCursor(Number(event.target.value)); }
  });
  root.addEventListener('pointermove', (event) => {
    const hit = event.target.closest('[data-net-hit]');
    if (!hit || state.playing || event.pointerType === 'touch') return;
    state.hovering = true;
    const box = hit.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setCursor(windowStart() + Math.round(ratio * (lastIndex() - windowStart())));
  });
  $('[data-net-chart]').addEventListener('pointerleave', () => {
    if (!state.hovering || state.playing) return;
    state.hovering = false;
    state.cursor = null;
    render();
  });

  window.addEventListener('pillars-network-focus', (event) => { state.focus = event.detail || ''; if (state.data) renderLinks(); });
  window.addEventListener('re8ch-theme-change', () => { if (state.data) emit(); });

  load();
  window.setInterval(load, 300_000);
  state.ticker = window.setInterval(tick, 1000);
})();
