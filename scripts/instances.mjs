import { production, development } from '../live/policy.mjs';

const urls = {
  re8ch: 'https://pillars-live.apps.re8ch.com/api/public/live',
  sandbox: 'http://127.0.0.1:18081/api/public/live',
};

export function instanceCard(locale, lab) {
  const zh = locale.startsWith('zh');
  const options = (lab ? development : production).map(id =>
    `<option value="${id}">${id === 're8ch' ? 'RE8CH' : 'Local · kind'}</option>`).join('');
  return `<h2>${zh ? '服务实例' : 'Service instance'}</h2>
    <form action="${lab ? '/network-live.html' : '/network-live'}">
      <label for="instance">${zh ? '公开网络实时视图 · 只读' : 'Public live network · Read only'}</label>
      <div class="actions">
        <select style="padding:10px;border-radius:8px;font:inherit" name="instance" id="instance">${options}</select>
        <button class="button primary" type="submit">${zh ? '打开实时视图' : 'Open live view'}</button>
      </div>
    </form>
    <p class="status">${zh ? '选择实例不会改变登录方式或授予管理权限。' : 'Selecting an instance leaves sign-in and permissions unchanged.'}</p>`;
}

export function feedSource(lab) {
  const entries = (lab ? development : production).map(id => [id, urls[id]]);
  return `const feeds = new Map(${JSON.stringify(entries)});
const instance = ['/network-live', '/network-live.html'].includes(location.pathname)
  ? new URLSearchParams(location.search).get('instance') : null;
const SOURCE = instance === null && /^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname)
  ? '/api/public/live' : feeds.get(instance ?? 're8ch');`;
}
