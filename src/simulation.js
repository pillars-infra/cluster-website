const stages = document.querySelectorAll('[data-simulation="cluster"]');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const colors = { green: '#00b559', blue: '#0a7fbe', yellow: '#ffd619', warning: '#f59e0b', ink: '#08111f' };

function theme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function rgba(hex, alpha) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function text(ctx, label, x, y, size = 12, color = null) {
  ctx.fillStyle = color || (theme() === 'dark' ? '#eef6ff' : '#08111f');
  ctx.font = `850 ${size}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y);
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function line(ctx, a, b, color = colors.green, alpha = .28) {
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 8]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function point(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function node(ctx, x, y, r, color, label, glow = true) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = glow ? 24 : 6;
  ctx.fillStyle = rgba(color, glow ? .9 : .34);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (label) text(ctx, label, x, y + r + 18, 12);
  ctx.restore();
}

function clear(ctx, w, h) {
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, theme() === 'dark' ? '#07111f' : '#ffffff');
  gradient.addColorStop(1, theme() === 'dark' ? '#0f2236' : '#f2fbf7');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = rgba(colors.green, theme() === 'dark' ? .09 : .06);
  for (let x = 0; x < w; x += 42) for (let y = 0; y < h; y += 42) ctx.fillRect(x, y, 1, 1);
}

function draw(ctx, w, h, time) {
  clear(ctx, w, h);
  const nodes = {
    internet: { x: w * .1, y: h * .48, label: 'User Request' },
    gateway: { x: w * .27, y: h * .48, label: 'Gateway' },
    fn: { x: w * .44, y: h * .34, label: 'Cloud Function' },
    control: { x: w * .52, y: h * .57, label: 'Control Plane' },
    service: { x: w * .88, y: h * .48, label: 'Service' },
  };
  const workers = Array.from({ length: 6 }, (_, i) => ({ x: w * (.66 + (i % 3) * .07), y: h * (.34 + Math.floor(i / 3) * .2), unhealthy: i === 4 }));
  const paths = [[nodes.internet, nodes.gateway], [nodes.gateway, nodes.fn], [nodes.gateway, nodes.control], [nodes.fn, nodes.control], ...workers.map((worker) => [nodes.control, worker]), ...workers.map((worker) => [worker, nodes.service])];
  paths.forEach(([a, b]) => line(ctx, a, b));
  const pulse = reduceMotion ? .72 : (time * .001) % 1;
  paths.forEach(([a, b], i) => {
    const p = point(a, b, (pulse + i * .08) % 1);
    node(ctx, p.x, p.y, 4.5, i < 4 ? colors.green : colors.blue, '', true);
  });
  Object.values(nodes).forEach((n) => node(ctx, n.x, n.y, n === nodes.control ? 24 + Math.sin(time * .004) * 5 : 18, n === nodes.control ? colors.blue : colors.green, n.label));
  workers.forEach((worker, i) => node(ctx, worker.x, worker.y, 15, worker.unhealthy ? colors.warning : colors.green, worker.unhealthy ? 'watch' : '', worker.unhealthy || ((time * .001 + i * .13) % 1) > .45));
  rounded(ctx, w * .08, h * .76, w * .32, 38, 19);
  ctx.strokeStyle = rgba(colors.blue, .36 + Math.sin(time * .006) * .12);
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'edge node flash: private-edge', w * .24, h * .785, 12, colors.blue);
}

function start(stage) {
  if (!stage) return;
  const canvas = stage.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const resize = () => {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const frame = (time = 0) => {
    const rect = canvas.getBoundingClientRect();
    draw(ctx, rect.width, rect.height, time);
    if (!reduceMotion) requestAnimationFrame(frame);
  };
  resize();
  stage.classList.add('simulation-ready');
  window.addEventListener('resize', resize);
  window.addEventListener('re8ch-theme-change', () => frame(0));
  frame();
}

stages.forEach(start);
