const refreshMs = 60_000;
const colors = ['#0a7fbe', '#00b559', '#ffd619', '#f81018', '#6b7280'];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function getPathValue(source, path) {
  return path.split('.').reduce((current, key) => current && current[key] !== undefined ? current[key] : undefined, source);
}

function formatNumber(value, digits = 1) {
  return typeof value === 'number' && !Number.isNaN(value) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value) : '--';
}

function formatPercent(value) {
  return typeof value === 'number' && !Number.isNaN(value) ? `${Math.round(value * 100)}%` : '--';
}

function formatBytes(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '--';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: size >= 10 ? 0 : 1 }).format(size)} ${units[index]}`;
}

function shortTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function color(index) {
  return colors[index % colors.length];
}

function renderLineChart(target, series, config) {
  const width = 720;
  const height = 230;
  const pad = 26;
  const keys = config.keys;
  const values = series.flatMap((point) => keys.map((key) => Number(point[key] || 0)));
  const max = config.max ?? Math.max(...values, 1);
  const min = config.min ?? Math.min(0, ...values);
  const xStep = series.length > 1 ? (width - pad * 2) / (series.length - 1) : 0;
  const lines = keys.map((key, keyIndex) => {
    const points = series.map((point, index) => {
      const raw = Number(point[key] || 0);
      const x = pad + index * xStep;
      const y = height - pad - ((raw - min) / Math.max(max - min, 1)) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<polyline points="${points}" fill="none" stroke="${color(keyIndex)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
  }).join('');
  const dots = keys.map((key, keyIndex) => series.map((point, index) => {
    const raw = Number(point[key] || 0);
    const x = pad + index * xStep;
    const y = height - pad - ((raw - min) / Math.max(max - min, 1)) * (height - pad * 2);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${color(keyIndex)}"><title>${escapeHtml(key)} ${formatNumber(raw, 2)}</title></circle>`;
  }).join('')).join('');
  const ticks = series.map((point, index) => {
    if (index % Math.ceil(series.length / 4) !== 0 && index !== series.length - 1) return '';
    const x = pad + index * xStep;
    return `<text x="${x.toFixed(1)}" y="${height - 5}" text-anchor="middle">${escapeHtml(shortTime(point.t))}</text>`;
  }).join('');
  const legend = keys.map((key, index) => `<span><i style="background:${color(index)}"></i>${escapeHtml(key)}</span>`).join('');
  target.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(config.title)}"><g class="grid-lines"><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${height - pad}"></line><line x1="${pad}" y1="${height - pad}" x2="${width - pad}" y2="${height - pad}"></line><line x1="${pad}" y1="${height / 2}" x2="${width - pad}" y2="${height / 2}"></line></g>${lines}${dots}<g class="chart-ticks">${ticks}</g></svg><div class="chart-legend">${legend}</div>`;
}

function renderBarChart(target, rows) {
  const max = Math.max(...rows.map((row) => Number(row.value ?? row.count ?? 0)), 1);
  target.innerHTML = rows.map((row, index) => {
    const value = Number(row.value ?? row.count ?? 0);
    return `<div class="bar-row"><span>${escapeHtml(row.label || row.severity || row.id)}</span><div class="bar-track"><i style="width:${Math.max(3, value / max * 100)}%;background:${color(index)}"></i></div><b>${formatNumber(value)}</b></div>`;
  }).join('');
}

function renderMiniList(target, rows, type) {
  target.innerHTML = rows.map((row) => {
    const title = row.key || row.id;
    const mid = type === 'kind' ? `${formatNumber(row.workloads)} workloads` : `${formatNumber(row.nodes)} nodes`;
    const end = type === 'kind' ? formatPercent(row.readiness) : formatPercent(row.readiness);
    return `<div class="mini-row"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(mid)}</span><em>${escapeHtml(end)}</em></div>`;
  }).join('');
}

function renderRows(table, rows, columns, className) {
  table.querySelectorAll(`.${className}`).forEach((row) => row.remove());
  table.insertAdjacentHTML('beforeend', rows.map((row) => `<div class="${className}">${columns.map((column) => `<span>${escapeHtml(column(row))}</span>`).join('')}</div>`).join(''));
}

function renderSnapshot(root, snapshot) {
  root.querySelectorAll('[data-live-value]').forEach((node) => { node.textContent = formatNumber(getPathValue(snapshot, node.dataset.liveValue)); });
  root.querySelectorAll('[data-live-percent]').forEach((node) => { node.textContent = formatPercent(getPathValue(snapshot, node.dataset.livePercent)); });
  root.querySelectorAll('[data-live-bytes]').forEach((node) => { node.textContent = formatBytes(getPathValue(snapshot, node.dataset.liveBytes)); });
  root.querySelectorAll('[data-live-text]').forEach((node) => { node.textContent = getPathValue(snapshot, node.dataset.liveText) || '--'; });
  document.querySelectorAll('[data-live-updated]').forEach((node) => { node.textContent = snapshot.stale ? 'stale public snapshot' : `Updated ${new Date(snapshot.generatedAt).toLocaleString()}`; });

  renderLineChart(document.querySelector('[data-chart="resourceUsageTrend"]'), snapshot.charts?.resourceUsageTrend || [], { title: 'resource usage', keys: ['cpuRequestCores', 'cpuUsageCores'] });
  renderLineChart(document.querySelector('[data-chart="workloadHealthTrend"]'), snapshot.charts?.workloadHealthTrend || [], { title: 'workload health', keys: ['readyWorkloads', 'workloads', 'warningEvents'] });
  renderBarChart(document.querySelector('[data-chart="eventSeverityDistribution"]'), snapshot.charts?.eventSeverityDistribution || []);
  renderMiniList(document.querySelector('[data-list="nodePools"]'), snapshot.semanticGroups?.nodePools || [], 'pool');
  renderMiniList(document.querySelector('[data-list="workloadKinds"]'), snapshot.semanticGroups?.workloadKinds || [], 'kind');

  const namespaceTable = document.querySelector('[data-table="namespaces"]');
  const items = Array.isArray(snapshot.anonymousItems) ? snapshot.anonymousItems : [];
  const message = namespaceTable.querySelector('[data-live-message]');
  if (message) message.textContent = items.length ? '' : 'latest public snapshot unavailable';
  renderRows(namespaceTable, items, [
    (item) => item.id,
    (item) => formatNumber(item.workloads),
    (item) => formatNumber(item.readyWorkloads),
    (item) => formatPercent(item.quotaUsedRatio),
    (item) => item.health,
  ], 'live-row five');

  renderRows(document.querySelector('[data-table="nodes"]'), snapshot.anonymousNodes || [], [
    (item) => item.id,
    (item) => item.role,
    (item) => item.zoneHint,
    (item) => item.ready ? 'ready' : 'not ready',
    (item) => formatNumber(item.cpuRequestCores),
    (item) => formatBytes(item.memoryRequestBytes),
    (item) => formatPercent(item.podUsageRatio),
  ], 'live-row seven');

  renderRows(document.querySelector('[data-table="workloads"]'), snapshot.anonymousWorkloads || [], [
    (item) => item.id,
    (item) => item.kind,
    (item) => item.semanticRole,
    (item) => formatNumber(item.replicas),
    (item) => formatNumber(item.readyReplicas),
    (item) => formatNumber(item.restartCountLast24h),
    (item) => item.health,
  ], 'live-row seven');
}

async function loadLiveData(root) {
  try {
    const response = await fetch(root.dataset.endpoint, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    renderSnapshot(root, await response.json());
  } catch (error) {
    root.querySelectorAll('[data-live-value], [data-live-percent], [data-live-bytes], [data-live-text]').forEach((node) => { node.textContent = '--'; });
    const message = document.querySelector('[data-live-message]');
    if (message) message.textContent = 'latest public snapshot unavailable';
  }
}

document.querySelectorAll('[data-live-root]').forEach((root) => {
  loadLiveData(root);
  window.setInterval(() => loadLiveData(root), refreshMs);
});
