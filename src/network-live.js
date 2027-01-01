import { available, FLIGHT, LiveView, rate } from './live-view.js';

const CITY = { Hunan: '湖南', Hubei: '湖北', Shanghai: '上海', Zhejiang: '浙江', Guangdong: '广东' };
const MIX = { svc: '服务调用', ops: '管理和检查', net: '公网往来' };

const $ = (id) => document.getElementById(id);
const countryName = new Intl.DisplayNames('zh-CN', { type: 'region' });
const perSecond = (n) => rate(n, 'zh-CN', '不到 ');
const css = (name) => {
  const probe = document.createElement('i');
  probe.style.color = `var(--${name})`;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
};

function row(route, sites) {
  const li = document.createElement('li');
  const [left, right] = route.ends ? route.ends.map((id) => sites.get(id)?.name || id) : ['站点', '公网'];
  li.innerHTML = '<button class="lane" aria-expanded="false"><b></b><span class="rail"></span><b></b><span class="num"><strong></strong><span></span></span></button><div class="more" hidden></div>';
  const button = li.firstChild;
  button.dataset.id = route.id;
  button.children[0].textContent = left;
  button.children[2].textContent = right;
  return li;
}

function render(view) {
  const { feed } = view;
  const state = feed.state();
  document.documentElement.dataset.live = state;
  const clock = (t) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
  if (state !== 'on') {
    $('state').textContent = state === 'off' ? '实时数据断开了，正在等它恢复' : '正在连接集群';
    $('title').textContent = state === 'off' && feed.last ? `最后一次收到数据是 ${new Date(feed.last).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })} ${clock(feed.last)}` : '还没有收到实时数据';
    $('gap').textContent = '';
    $('lanes').replaceChildren();
    view.routes([]);
    return;
  }
  const { total, routes, lost } = feed.rates();
  $('state').textContent = `实时，${clock(feed.last)}`;
  $('title').textContent = total ? `现在每秒${lost ? '至少' : ''} ${perSecond(total)} 个数据包` : '现在没有跨地区的数据包';
  $('gap').textContent = lost ? `线越粗，数据包越多。有的机器太忙，最近 10 秒漏记了 ${lost.toLocaleString('zh-CN')} 条，所以这里只会少算，不会多算。` : '线越粗，数据包越多。数字是最近 10 秒的平均。';
  const list = $('lanes');
  view.routes(routes);
  // Keep rows where they are while someone reads them; reorder only when the set changes.
  const known = new Map([...list.children].map((li) => [li.firstChild.dataset.id, li]));
  if (routes.length !== known.size || routes.some((r) => !known.has(r.id))) list.replaceChildren(...routes.map((r) => known.get(r.id) || row(r, view.sites)));
  const max = Math.max(...routes.map((r) => r.rate), 1);
  for (const r of routes) {
    const button = list.querySelector(`[data-id="${CSS.escape(r.id)}"]`);
    const [, rail, , num] = button.children;
    rail.style.setProperty('--w', `${Math.max(2, 14 * Math.sqrt(r.rate / max)).toFixed(1)}px`);
    num.children[0].textContent = perSecond(r.rate);
    num.children[1].textContent = '个/秒';
    const on = r.id === view.picked;
    button.setAttribute('aria-expanded', on);
    const more = button.nextElementSibling;
    more.hidden = !on;
    if (!on) continue;
    const parts = r.ends ? Object.entries(r.mix).map(([c, n]) => `${MIX[c]} ${perSecond(n)}`)
      : Object.entries(r.countries).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([c, n]) => `${countryName.of(c)} ${perSecond(n)}`);
    more.textContent = parts.length ? `每秒：${parts.join('，')}。${r.ends ? '' : '国家按 IP 段推算。'}` : '来源国家查不到。';
  }
  list.classList.toggle('picked', Boolean(view.picked));
}

function onPacket(id, category, reverse) {
  const rail = document.querySelector(`.lane[data-id="${CSS.escape(id)}"] .rail`);
  if (!rail) return;
  const dot = document.createElement('i');
  dot.className = 'dot';
  dot.dataset.c = category;
  rail.append(dot);
  const [from, to] = reverse ? ['100%', '0%'] : ['0%', '100%'];
  dot.animate([{ left: from }, { left: to }], { duration: FLIGHT, easing: 'linear' }).onfinish = () => dot.remove();
}

if (!available) {
  document.body.replaceChildren('Unknown Pilrs instance');
} else {
  const view = new LiveView({
    element: $('globe'),
    colors: () => Object.fromEntries(['svc', 'ops', 'net', 'sphere', 'land', 'air', 'dim'].map((k) => [k, css(k)])),
    cityName: (city) => CITY[city] || city,
    render,
    onPacket,
    noGlobe: '这台设备不能显示 3D 地球，线路照常可用。',
  });

  $('lanes').addEventListener('click', (e) => {
    const button = e.target.closest('.lane');
    if (!button) return;
    view.pick(view.picked === button.dataset.id ? '' : button.dataset.id);
    render(view);
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => view.recolor());
}
