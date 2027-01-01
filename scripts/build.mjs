import { spawnSync } from 'node:child_process';
import { instanceCard, feedSource } from './instances.mjs';
const lab = !process.env.CI && process.argv.includes('--local-instances');
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeCopy } from './home-copy.mjs';
import { liveCopy } from './live-copy.mjs';
import { downloadData, downloadPath, downloadText, macRelease, offersMac, offersWindows, publishReleases, renderDownloadMain, windowsRelease } from './download-page.mjs';
import { openGuide, openLocales, openPath, openText, renderOpenMain } from './open-page.mjs';
import { myCard, publishMyPage } from './my-page.mjs';
import { appPageLocales, appPageText, appPages, renderAppPageMain } from './app-pages.mjs';

const root = process.cwd();
const sourceDir = join(root, 'src');
const isChina = process.argv.includes('--china') || process.env.BRAND_ASSETS_REGION === 'zh';
const outputDir = join(root, isChina ? 'dist-cn' : 'dist');
const brandAssetsBaseUrl = (process.env.BRAND_ASSETS_BASE_URL || 'https://brand-assets.re8ch.com').replace(/\/+$/, '');
const sharedShellRelease = { navigator: '20261231-cf27760', footer: '20261226-d33b5de' };
const sharedShellAsset = (component, filename) => `${brandAssetsBaseUrl}/dist/${component}/${sharedShellRelease[component]}/${filename}`;
const siteUrl = (process.env.SITE_URL || (isChina ? 'https://cn.cluster.re8ch.com' : 'https://pilrs.org')).replace(/\/+$/, '');
const rtlLocales = new Set(['ar', 'fa', 'ur', 'he']);
const assetVersion = '20261230-product-1';
const indexNowKey = '4790e3784bdc45bf85e11ff304b3868f';
const analyticsConfig = {
  enabled: !isChina,
  siteId: 'pillars-cloud',
  brand: 'Pillars Cloud',
  ga4MeasurementId: process.env.ANALYTICS_GA4_MEASUREMENT_ID || '',
  cloudflareToken: process.env.ANALYTICS_CLOUDFLARE_WEB_ANALYTICS_TOKEN || '',
  posthogToken: process.env.ANALYTICS_POSTHOG_PROJECT_TOKEN || '',
  posthogHost: 'https://metrics.re8ch.com',
};

const languages = [
  ['en', 'English'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['es', 'Español'], ['ar', 'العربية'],
  ['hi', 'हिन्दी'], ['pt-BR', 'Português'], ['bn', 'বাংলা'], ['ru', 'Русский'], ['ja', '日本語'],
  ['fr', 'Français'], ['de', 'Deutsch'], ['ko', '한국어'], ['id', 'Indonesia'], ['tr', 'Türkçe'],
  ['vi', 'Tiếng Việt'], ['it', 'Italiano'], ['fa', 'فارسی'], ['ur', 'اردو'], ['th', 'ไทย'],
  ['pl', 'Polski'], ['nl', 'Nederlands'], ['sw', 'Kiswahili'], ['ms', 'Melayu'], ['fil', 'Filipino'],
  ['uk', 'Українська'], ['he', 'עברית'],
];

const product = {
  id: 'cluster',
  name: 'Pillars Cloud',
  iconPath: '/brand-icon.png',
  pngPath: '/brand-icon.png',
  endpoint: '/api/public/cluster.json',
  emailSubject: 'Pillars Cloud',
  accent: '#00b559',
};

const localized = {
  es: ['Capa de entrega runtime', 'El tráfico entra al clúster y encuentra el runtime correcto.', 'Superficie localizada para compilación, entrega, programación y salud del runtime Pillars Cloud.'],
  ar: ['طبقة تسليم التشغيل', 'تدخل الحركة إلى العنقود ثم تجد بيئة التشغيل المناسبة.', 'سطح منتج محلي للبناء والتسليم والجدولة وإشارات الصحة في Pillars Cloud.'],
  hi: ['रनटाइम डिलीवरी लेयर', 'ट्रैफिक क्लस्टर में आता है और सही runtime खोजता है.', 'Pillars Cloud runtime layer के build, delivery, scheduling और health signals के लिए स्थानीयकृत product surface.'],
  'pt-BR': ['Camada de entrega runtime', 'O tráfego entra no cluster e encontra o runtime certo.', 'Superfície localizada para build, entrega, agendamento e sinais de saúde do runtime Pillars Cloud.'],
  bn: ['রানটাইম ডেলিভারি স্তর', 'ট্রাফিক ক্লাস্টারে ঢুকে সঠিক runtime খুঁজে পায়।', 'Pillars Cloud runtime স্তরের build, delivery, scheduling ও health signal-এর localized product surface।'],
  ru: ['Слой доставки runtime', 'Трафик входит в кластер и находит правильный runtime.', 'Локализованная продуктовая поверхность для сборки, доставки, планирования и health-сигналов Pillars Cloud runtime.'],
  fr: ['Couche de livraison runtime', 'Le trafic entre dans le cluster puis trouve le bon runtime.', 'Surface produit localisée pour build, livraison, planification et signaux de santé du runtime Pillars Cloud.'],
  de: ['Runtime-Auslieferungsschicht', 'Traffic gelangt in den Cluster und findet die passende Runtime.', 'Lokalisierte Produktfläche für Build, Delivery, Scheduling und Health-Signale der Pillars Cloud Runtime.'],
  ko: ['런타임 전달 계층', '트래픽이 클러스터에 들어와 올바른 런타임을 찾습니다.', 'Pillars Cloud 런타임 계층의 빌드, 전달, 스케줄링, 상태 신호를 설명하는 현지화 제품 화면입니다.'],
  id: ['Lapisan pengiriman runtime', 'Trafik masuk ke cluster lalu menemukan runtime yang tepat.', 'Permukaan produk lokal untuk build, delivery, scheduling, dan sinyal kesehatan runtime Pillars Cloud.'],
  tr: ['Runtime teslim katmanı', 'Trafik kümeye girer ve doğru runtime yolunu bulur.', 'Pillars Cloud runtime katmanında build, teslim, zamanlama ve sağlık sinyalleri için yerelleştirilmiş ürün yüzeyi.'],
  vi: ['Lớp phân phối runtime', 'Lưu lượng vào cluster rồi tìm đúng runtime.', 'Bề mặt sản phẩm bản địa hóa cho build, delivery, scheduling và tín hiệu sức khỏe runtime Pillars Cloud.'],
  it: ['Livello di consegna runtime', 'Il traffico entra nel cluster e trova il runtime corretto.', 'Superficie prodotto localizzata per build, delivery, scheduling e segnali di salute del runtime Pillars Cloud.'],
  fa: ['لایه تحویل runtime', 'ترافیک وارد کلاستر می‌شود و runtime درست را پیدا می‌کند.', 'سطح محصول بومی‌سازی‌شده برای build، delivery، scheduling و سیگنال‌های سلامت runtime در Pillars Cloud.'],
  ur: ['رن ٹائم ڈلیوری لیئر', 'ٹریفک کلسٹر میں داخل ہو کر درست runtime تلاش کرتا ہے۔', 'Pillars Cloud runtime layer کے build، delivery، scheduling اور health signals کے لیے مقامی product surface۔'],
  th: ['ชั้นส่งมอบ runtime', 'ทราฟฟิกเข้าสู่คลัสเตอร์แล้วพบ runtime ที่ถูกต้อง', 'หน้าผลิตภัณฑ์ที่แปลสำหรับ build, delivery, scheduling และสัญญาณสุขภาพของ runtime Pillars Cloud'],
  pl: ['Warstwa dostarczania runtime', 'Ruch wchodzi do klastra i znajduje właściwy runtime.', 'Zlokalizowana powierzchnia produktu dla build, delivery, scheduling i sygnałów zdrowia runtime Pillars Cloud.'],
  nl: ['Runtime-leveringslaag', 'Verkeer komt het cluster binnen en vindt de juiste runtime.', 'Gelokaliseerd productoppervlak voor build, delivery, scheduling en gezondheidssignalen van Pillars Cloud runtime.'],
  sw: ['Tabaka la uwasilishaji runtime', 'Trafiki huingia kwenye cluster na kupata runtime sahihi.', 'Uso wa bidhaa uliotafsiriwa kwa build, delivery, scheduling na ishara za afya za runtime ya Pillars Cloud.'],
  ms: ['Lapisan penghantaran runtime', 'Trafik masuk ke cluster dan menemui runtime yang betul.', 'Permukaan produk setempat untuk build, delivery, scheduling dan isyarat kesihatan runtime Pillars Cloud.'],
  fil: ['Runtime delivery layer', 'Papasok ang traffic sa cluster at hahanapin ang tamang runtime.', 'Localized product surface para sa build, delivery, scheduling, at health signals ng Pillars Cloud runtime.'],
  uk: ['Шар доставки runtime', 'Трафік входить у кластер і знаходить правильний runtime.', 'Локалізована продуктова поверхня для build, delivery, scheduling і health-сигналів runtime Pillars Cloud.'],
  he: ['שכבת מסירת runtime', 'התעבורה נכנסת לקלאסטר ומוצאת את ה-runtime הנכון.', 'משטח מוצר מקומי ל-build, delivery, scheduling ואותות בריאות של runtime Pillars Cloud.'],
};

function htmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function jsonAttr(value) {
  return htmlEscape(JSON.stringify(value));
}

function openProviderPicker(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const chain = event.composedPath();
  const nav = chain.find(node => node.localName === 're8ch-navigator');
  const link = chain.find(node => node.localName === 'a' && node.dataset.authState === 'signed-out');
  if (!nav || !link || link.origin !== location.origin || link.pathname !== '/auth/start') return;
  const account = nav.getAttribute('site-account');
  if (!account || !/^\/[a-zA-Z-]+\/account\/$/.test(account)) return;
  event.preventDefault();
  if (location.pathname === account) {
    document.querySelector('[data-auth-choices] input:checked, [data-auth-login]')?.focus();
  } else location.assign(account);
}

// The pinned shell hides both account links below 471px. Keep the menu link
// visible across session re-renders without changing the shared shell for other products.
function mobileAccountLink() {
  if (!('adoptedStyleSheets' in Document.prototype)) return;
  const style = new CSSStyleSheet();
  style.replaceSync('@media(max-width:470px){.re8ch-nav__panel[data-open] a.re8ch-nav__action[data-auth-state]{display:inline-flex;min-height:40px;align-items:center}}');
  for (const nav of document.querySelectorAll('re8ch-navigator[site-account]')) {
    const root = nav.shadowRoot;
    if (!root) continue;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, style];
    // Also send keyboard activation and open-in-new-tab through the picker.
    const routeLogin = () => {
      for (const link of root.querySelectorAll('a[data-auth-state="signed-out"]')) {
        if (link.origin === location.origin && link.pathname === '/auth/start') link.href = nav.getAttribute('site-account');
      }
    };
    routeLogin();
    new MutationObserver(routeLogin).observe(root, {childList:true, subtree:true});
  }
}

function sharedAssetLoader() {
  return [
    new URL(siteUrl).hostname === 'pilrs.org' ? `<script>document.addEventListener('click', ${openProviderPicker.toString()}, true);window.addEventListener('DOMContentLoaded', ${mobileAccountLink.toString()})</script>` : '',
    `<script src="${brandAssetsBaseUrl}/UI/re8ch-product-system/v1/re8ch-product-system.js" defer></script>`,
    `<script src="${sharedShellAsset('navigator', 're8ch-navigator.js')}" defer></script>`,
    `<script src="${sharedShellAsset('footer', 're8ch-footer.js')}" defer></script>`,
  ].join('');
}

function faviconLinks() {
  return `<link rel="icon" href="/favicon.ico?v=github-20261218" sizes="any">
    <link rel="icon" href="/favicon-32x32.png?v=github-20261218" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=github-20261218" sizes="180x180">`;
}

function localeUrl(locale, path = '') {
  return `${siteUrl}/${locale}/${path}`.replace(/\/+$/, '/');
}

function accountPath(locale) {
  return `/${locale}/account/`;
}

function accountUrl(locale) {
  return `${siteUrl}${accountPath(locale)}`;
}

function authStartUrl(locale) {
  return new URL(siteUrl).hostname === 'pilrs.org'
    ? 'https://bzops.net/login/?client=pilrs-web&amp;lang=' + encodeURIComponent(locale)
    : 'https://auth.re8ch.com/#home';
}

// pilrs.org signs people in itself. Where that is off, and on the other hosts of
// this build, /auth/session does not answer and the link leads to User Hub.
function accountAuthScript() {
  return `(${async function () {
    const at = (name) => document.querySelector(`[data-auth-${name}]`);
    const login = at('login');
    const logout = at('logout');
    let state = null;
    try {
      const response = await fetch('/auth/session', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (response.ok) state = await response.json();
    } catch { /* then sign-in is not offered here */ }
    if (!state?.defaultSource) {
      at('status').textContent = 'Sign-in status unavailable';
      return;
    }
    const pilrs = location.hostname === 'pilrs.org';
    if (pilrs && state.defaultSource === 'biziops') {
      login.href = '/auth/start?' + new URLSearchParams({source:'biziops',return_to:location.pathname});
    } else if (!pilrs) {
      login.href = '/auth/start?' + new URLSearchParams({return_to:location.pathname});
    }
    const { user } = state;
    const failed = new URLSearchParams(location.search).get('login') === 'failed';
    at('status').textContent = user ? 'Signed in' : failed ? 'Sign-in did not work. Please try again.' : 'Signed out';
    if (!user) {
      for (const key of ['name','email','provider','subject']) at(key).parentElement.classList.add('hidden');
      // A session source identifies a backend route, not a product IdP.
      at('choices').hidden = !pilrs;
      return;
    }
    at('email').textContent = user.email || '--';
    at('name').textContent = user.name || '--';
    at('provider').textContent = pilrs ? 'BiziOps · bzops.net' : user.source;
    at('subject').textContent = user.subject;
    login.classList.add('hidden');
    logout.classList.remove('hidden');
    logout.addEventListener('click', async () => {
      const response = await fetch('/auth/logout', { method: 'POST' }).catch(() => null);
      if (response?.ok) location.replace(location.pathname);
      else at('status').textContent = 'Sign-out did not work. Please try again.';
    });
  }.toString()})();`;
}

function alternateLinks(path = '', written = languages.map(([code]) => code)) {
  return [
    `<link rel="alternate" hreflang="x-default" href="${localeUrl('en', path)}">`,
    ...written.map((code) => `<link rel="alternate" hreflang="${code}" href="${localeUrl(code, path)}">`),
  ].join('\n    ');
}

function languageOptions(path = '') {
  return languages.map(([code, label]) => ({ label, value: code, href: `/${code}/${path}` }));
}

const contactHref = 'mailto:contact@re8ch.com?subject=Pillars%20Cloud';
const repoUrl = 'https://github.com/pillars-infra';
const productLinks = ['https://pbedge.org/', 'https://amocls.org/', 'https://advfab.org/', `${repoUrl}/network-gitops`];

function installUrl(locale) {
  return `https://pillars-infra.github.io/network-gitops/${locale.startsWith('zh') ? 'zh.html' : ''}#start`;
}

function homeFor(locale) {
  if (homeCopy[locale]) return homeCopy[locale];
  const [shortTitle, heroTitle, heroLead] = localized[locale];
  return { ...homeCopy.en, title: `Pillars Cloud | ${shortTitle}`, description: heroLead, h1: [heroTitle], lead: heroLead, leadStrong: '' };
}

function lines(parts) {
  return parts.map(htmlEscape).join('<br>');
}

function pageLinks(locale) {
  const t = homeFor(locale);
  return [
    { label: t.nav.overview, href: `/${locale}/` },
    { label: t.nav.products, href: `/${locale}/#products` },
    { label: t.install, href: `/${locale}/#install` },
    { label: t.nav.network, href: `/${locale}/#network` },
    { label: t.nav.layers, href: `/${locale}/#layers` },
    { label: t.nav.privacy, href: `/${locale}/#privacy` },
    { label: t.nav.live, href: '/network-live.html' },
    ...(offersMac ? [{ label: downloadText(locale).nav, href: `/${locale}/${downloadPath}` }] : []),
  ];
}

const cityNames = {
  'zh-CN': { Guangdong: '广东', Hubei: '湖北', Hunan: '湖南', Shanghai: '上海', Zhejiang: '浙江', Beijing: '北京', 'Hong Kong': '香港' },
  'zh-TW': { Guangdong: '廣東', Hubei: '湖北', Hunan: '湖南', Shanghai: '上海', Zhejiang: '浙江', Beijing: '北京', 'Hong Kong': '香港' },
};

function renderPage(locale) {
  const t = homeFor(locale);
  const dir = rtlLocales.has(locale) ? 'rtl' : 'ltr';
  const live = liveCopy[locale];
  const clientCopy = {
    live: live.live, connecting: live.connecting, lost: live.lost, missed: live.missed, internet: live.internet,
    cityNames: cityNames[locale] || {},
  };
  const layers = [t.layerGateway, t.layerControl, t.layerWorker];
  return `<!doctype html>
<html lang="${htmlEscape(locale)}" dir="${dir}" data-product="${product.id}" data-theme="dark" data-theme-lock="dark">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${htmlEscape(t.title)}</title>
    <meta name="description" content="${htmlEscape(t.description)}">
    <meta name="theme-color" content="#000000">
    <meta property="og:url" content="${localeUrl(locale)}">
    <meta property="og:site_name" content="${product.name}">
    <link rel="canonical" href="${localeUrl(locale)}">
    <link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">
    ${alternateLinks()}
    ${faviconLinks()}
    <link rel="stylesheet" href="/stage.css?v=${assetVersion}">
    <link rel="stylesheet" href="/pillars.css?v=${assetVersion}">
    <link rel="stylesheet" href="${sharedShellAsset('navigator', 're8ch-navigator.css')}">
    <link rel="stylesheet" href="${sharedShellAsset('footer', 're8ch-footer.css')}">
    ${sharedAssetLoader()}
  <script defer src="https://brand-assets.re8ch.com/dist/contact/v1/card.js?v=journey-20261223"></script>
</head>
  <body class="stage" data-product="${product.id}">
    <re8ch-navigator product="${product.id}" site-account="${accountPath(locale)}" locale="${locale}" theme="dark" home-href="/${locale}/" links='${jsonAttr(pageLinks(locale))}' language-options='${jsonAttr(languageOptions())}' language-mode="available" extra-actions='${jsonAttr([])}'></re8ch-navigator>
    <main data-live-root data-copy="${jsonAttr(clientCopy)}">
      <header class="hero">
        <div class="hero-copy">
          <p class="eyebrow">${product.name}</p>
          <h1>${lines(t.h1)}</h1>
          <p class="lede">${htmlEscape(t.lead)}${t.leadStrong ? ` <b>${htmlEscape(t.leadStrong)}</b>` : ''}</p>
          <div class="ctas"><a class="pill" href="#install">${htmlEscape(t.install)}</a><a class="more" href="${repoUrl}" rel="noopener">${htmlEscape(t.source)}</a>${offersMac ? `<a class="more" href="/${locale}/${downloadPath}">${htmlEscape(downloadText(locale).button)}</a>` : ''}</div>
          ${feedback(locale, contactHref)}
        </div>
        <div class="globe-stage">
          <div class="globe-map" role="img" aria-label="${htmlEscape(live.globeLabel)}"></div>
          <p class="note" role="status"><i class="live-dot" aria-hidden="true"></i> <span data-live="state">${htmlEscape(live.connecting)}</span></p>
          <p class="note" id="whose-cluster">${htmlEscape(t.customer)}</p>
          <ol class="net-rail" data-live="routes"></ol>
          <ul class="net-keys">${['svc', 'ops', 'net'].map((c) => `<li data-c="${c}"><i></i>${htmlEscape(live[c])}</li>`).join('')}</ul>
        </div>
      </header>

      <section class="chapter" id="products">
        <h2>${htmlEscape(t.productsTitle)}</h2>
        <p class="lede">${htmlEscape(t.productsLead)}</p>
        <ul class="figure four">${t.products.map(([h, p], i) => `<li><h3><a href="${productLinks[i]}" rel="noopener">${htmlEscape(h)}</a></h3><p>${htmlEscape(p)}</p></li>`).join('')}</ul>
      </section>

      <section class="chapter paper" id="install">
        <h2>${htmlEscape(t.runTitle)}</h2>
        <p class="lede">${htmlEscape(t.runLead)} <b>${htmlEscape(t.runStrong)}</b></p>
        <ol class="figure trio">${t.run.map(([h, p]) => `<li><strong>${htmlEscape(h)}</strong><p>${htmlEscape(p)}</p></li>`).join('')}</ol>
        <div class="ctas"><a class="pill" href="${installUrl(locale)}" rel="noopener">${htmlEscape(t.install)}</a></div>
        <p class="run-note">${htmlEscape(t.runNote)}</p>
      </section>

      <section class="chapter" id="network">
        <h2>${lines(live.netTitle)}</h2>
        <p class="lede">${htmlEscape(live.netLead)}</p>
        <div class="figure readings">
${['packets', 'paths', 'countries'].map((name) => `            <div><strong data-live="${name}">--</strong><span>${htmlEscape(live[name])}</span></div>`).join('\n')}
        </div>
        <p class="note" data-live="missed"></p>
        <p class="note"><a class="more" href="/network-live.html">${htmlEscape(t.liveLink)}</a></p>
      </section>

      <section class="chapter" id="layers">
        <h2>${htmlEscape(t.layersTitle)}</h2>
        <p class="lede">${htmlEscape(t.layersLead)}</p>
        <ol class="figure track">${layers.map((name) => `<li><strong>${htmlEscape(name)}</strong></li>`).join('')}</ol>
      </section>

      <section class="chapter paper" id="privacy">
        <h2>${htmlEscape(t.privacyTitle)}</h2>
        <p class="lede">${htmlEscape(t.privacyLead)} <b>${htmlEscape(t.privacyStrong)}</b></p>
        <div class="figure trio">${t.privacy.map(([h, p]) => `<div><strong>${htmlEscape(h)}</strong><p>${htmlEscape(p)}</p></div>`).join('')}</div>
      </section>

      <section class="end">
        <h2>${lines(t.finalTitle)}</h2>
        <div class="ctas"><a class="pill" href="${installUrl(locale)}" rel="noopener">${htmlEscape(t.install)}</a><a class="more" href="${repoUrl}" rel="noopener">${htmlEscape(t.details)}</a><a class="more" href="https://re8ch.com/inquire?site=pilrs.org&amp;page=/${locale}/">${htmlEscape(t.contact)}</a></div>
      </section>
    </main>
    <re8ch-footer active-product="${product.id}" locale="${locale}" language-options='${jsonAttr(languageOptions())}' language-mode="available" brand-logo="${brandAssetsBaseUrl}/SVG/logo.svg"></re8ch-footer>
    <script src="/client.js?v=journey-20261223" defer></script>
    <script src="/globe.gl.min.js?v=${assetVersion}" defer></script>
    <script src="/home-live.js" type="module"></script>
  </body>
</html>`;
}


function renderAccountPage(locale) {
  const dir = rtlLocales.has(locale) ? 'rtl' : 'ltr';
  const links = pageLinks(locale);
  return `<!doctype html>
<html lang="${htmlEscape(locale)}" dir="${dir}" data-product="${product.id}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Account | ${product.name}</title>
    <meta name="description" content="Identity provider and service link status for ${product.name}.">
    <meta name="theme-color" content="#06101c">
    <link rel="canonical" href="${accountUrl(locale)}">
    <link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">
    ${alternateLinks('account/')}
    ${faviconLinks()}
    <link rel="stylesheet" href="${sharedShellAsset('navigator', 're8ch-navigator.css')}">
    <link rel="stylesheet" href="${sharedShellAsset('footer', 're8ch-footer.css')}">
    ${sharedAssetLoader()}
    <style>:root{color-scheme:light;--ink:#06101f;--muted:#56647a;--line:#dce4ef;--soft:#f6f8fb;--paper:#fff;--accent:${product.accent}}*{box-sizing:border-box}body{margin:0;background:var(--soft);color:var(--ink);font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:0}.shell{min-height:100svh}.account{margin:0 auto;max-width:1040px;padding:clamp(84px,10vw,126px) clamp(18px,5vw,56px) 48px}.eyebrow{color:var(--accent);font-size:13px;font-weight:950;text-transform:uppercase}h1{font-size:clamp(42px,7vw,78px);line-height:.95;margin:16px 0}.lead{color:#26354a;font-size:clamp(19px,2.5vw,26px);font-weight:800;line-height:1.25;max-width:760px}.grid{display:grid;gap:16px;grid-template-columns:minmax(0,1.05fr) minmax(280px,.95fr);margin-top:30px}.card{background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:22px}.card h2{font-size:22px;margin:0 0 14px}.kv{display:grid;gap:10px}.kv div{border-top:1px solid var(--line);display:grid;gap:4px;padding-top:10px}.kv span{color:var(--muted);font-size:12px;font-weight:900;text-transform:uppercase}.kv strong{font-size:16px;overflow-wrap:anywhere}.button{align-items:center;border:1px solid var(--line);border-radius:8px;color:var(--ink);display:inline-flex;font-weight:900;justify-content:center;min-height:44px;padding:0 16px;text-decoration:none}.primary{background:var(--ink);border-color:var(--ink);color:#fff}[data-auth-choices] label{display:flex;gap:10px;align-items:center;padding:14px;border-radius:10px;border:1px solid var(--line);cursor:pointer;margin-bottom:6px}[data-auth-choices] label:has(:checked){border-color:#2563eb;background:#eff6ff}[data-auth-choices] input{accent-color:#2563eb;width:18px;height:18px}[data-auth-choices] small{color:var(--muted);margin-inline-start:auto}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.hidden,.kv div.hidden{display:none}.status{background:#edf9f2;border:1px solid #bfe8cd;border-radius:8px;color:#14532d;font-weight:900;margin-top:16px;padding:12px 14px}@media(max-width:820px){.grid{grid-template-columns:1fr}}</style>
  </head>
  <body>
    <div class="shell">
      <re8ch-navigator product="${product.id}" site-account="${accountPath(locale)}" locale="${locale}" home-href="/${locale}/" links='${jsonAttr(links)}' language-options='${jsonAttr(languageOptions('account/'))}' language-mode="available" extra-actions='${jsonAttr([])}'></re8ch-navigator>
      <main class="account">
        <p class="eyebrow">Account</p>
        <h1>${product.name} account</h1>
        <p class="lead">Choose an identity provider to access your ${product.name} services.</p>
        <div class="grid">
          <section class="card">
            <h2>Identity</h2>
            <div class="kv">
              <div><span>Status</span><strong data-auth-status>Checking session</strong></div>
              <div><span>Email</span><strong data-auth-email>--</strong></div>
              <div><span>Name</span><strong data-auth-name>--</strong></div>
              <div><span>${new URL(siteUrl).hostname === 'pilrs.org' ? 'Sign-in service' : 'Provider'}</span><strong data-auth-provider>--</strong></div>
              <div><span>Subject</span><strong data-auth-subject>--</strong></div>
            </div>
            <fieldset data-auth-choices hidden style="padding:0;border:0;margin:20px 0 0;min-width:0">
              <legend style="font-weight:700;margin-bottom:8px">Identity provider</legend>
              ${new URL(siteUrl).hostname === 'pilrs.org' ? '<label><input type="radio" name="idp" value="biziops" checked>BiziOps<small>bzops.net</small></label>' : ''}
            </fieldset>
            <div class="actions">
              <a class="button primary" data-auth-login href="${authStartUrl(locale)}">Sign in</a>
              <button class="button hidden" data-auth-logout type="button">Sign out</button>
            </div>
          </section>
          <aside class="card">
            ${new URL(siteUrl).hostname === 'pilrs.org' ? instanceCard(locale, lab) : `
            <h2>Service Link</h2>
            <div class="kv">
              <div><span>Service</span><strong>${product.id}</strong></div>
              <div><span>Data Plane</span><strong>Public cluster snapshots stay anonymous</strong></div>
              <div><span>Access Scope</span><strong>Operational identity, support, and future service requests</strong></div>
            </div>
            <p class="status">This account is shared at the identity layer. Product data remains service-local.</p>
`}
          </aside>
        </div>
        ${myCard(locale)}
      </main>
      <re8ch-footer active-product="${product.id}" locale="${locale}" language-options='${jsonAttr(languageOptions('account/'))}' language-mode="available" brand-logo="${brandAssetsBaseUrl}/SVG/logo.svg"></re8ch-footer>
    </div>
    <script>${accountAuthScript()}</script>
  </body>
</html>`;
}

// The pages about the app share one frame.
function renderAppFrame(locale, { path, title, description, main, data = '', languages: written }) {
  const url = localeUrl(locale, path);
  const options = written ? languageOptions(path).filter(({ value }) => written.includes(value)) : languageOptions(path);
  return `<!doctype html>
<html lang="${htmlEscape(locale)}" dir="${rtlLocales.has(locale) ? 'rtl' : 'ltr'}" data-product="${product.id}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${htmlEscape(title)}</title>
    <meta name="description" content="${htmlEscape(description)}">
    <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${htmlEscape(title)}">
    <meta property="og:description" content="${htmlEscape(description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${siteUrl}/pillars-mac.png">
    <meta property="og:site_name" content="${product.name}">
    <link rel="canonical" href="${url}">
    <link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">
    ${alternateLinks(path, written)}
    ${faviconLinks()}
    <link rel="stylesheet" href="/download.css?v=${macRelease.version}-${windowsRelease.version}-4">
    <link rel="stylesheet" href="${sharedShellAsset('navigator', 're8ch-navigator.css')}">
    <link rel="stylesheet" href="${sharedShellAsset('footer', 're8ch-footer.css')}">
    ${sharedAssetLoader()}${data && `
    <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`}
  </head>
  <body>
    <re8ch-navigator product="${product.id}" site-account="${accountPath(locale)}" locale="${locale}" theme="auto" home-href="/${locale}/" links='${jsonAttr(pageLinks(locale))}' language-options='${jsonAttr(options)}' language-mode="available" extra-actions='${jsonAttr([])}'></re8ch-navigator>
    ${main}
    <re8ch-footer active-product="${product.id}" locale="${locale}" language-options='${jsonAttr(options)}' language-mode="available" brand-logo="${brandAssetsBaseUrl}/SVG/logo.svg"></re8ch-footer>
    <script src="/client.js?v=journey-20261223" defer></script>
  </body>
</html>`;
}

function renderDownloadPage(locale) {
  const { title, description } = downloadText(locale);
  return renderAppFrame(locale, { path: downloadPath, title, description, main: renderDownloadMain(locale, htmlEscape), data: downloadData(locale, localeUrl(locale, downloadPath), siteUrl) });
}

function renderAppPage(locale, page) {
  const { title, description } = appPageText(locale, page);
  return renderAppFrame(locale, { path: appPages[page], title, description, main: renderAppPageMain(locale, page, htmlEscape), languages: appPageLocales });
}

function renderOpenPage(locale) {
  const { title, description } = openText(locale);
  return renderAppFrame(locale, { path: openPath, title, description, main: renderOpenMain(locale, htmlEscape, siteUrl), languages: openLocales });
}

function renderIndex() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="0; url=/en/"><title>${product.name}</title><link rel="canonical" href="${localeUrl('en')}"><link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">${alternateLinks()}${faviconLinks()}</head><body><p><a href="/en/">${product.name}</a></p></body></html>`;
}

// The date of the last change to the site source. A shallow clone does not know
// it, and a date that is not true is worse for crawlers than none.
function lastChange() {
  const git = (...args) => spawnSync('git', args, { encoding: 'utf8' }).stdout?.trim();
  const date = git('rev-parse', '--is-shallow-repository') === 'false' ? git('log', '-1', '--format=%cs', '--', 'src', 'scripts') : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}

function renderSitemap() {
  const changed = lastChange();
  const urls = [];
  const all = languages.map(([code]) => code);
  const pages = [['', all], ...(offersMac ? [[downloadPath, all], ...Object.values(appPages).map((path) => [path, appPageLocales]), [openPath, openLocales]] : []), ['account/', all]];
  for (const [path, written] of pages) {
    const alternates = [
      ...written.map((code) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${localeUrl(code, path)}"/>`),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${localeUrl('en', path)}"/>`,
    ].join('\n');
    for (const code of written) {
      urls.push(`  <url>\n    <loc>${localeUrl(code, path)}</loc>\n${changed ? `    <lastmod>${changed}</lastmod>\n` : ''}${alternates}\n    <changefreq>weekly</changefreq>\n    <priority>${path ? '0.6' : code === 'en' ? '0.9' : '0.8'}</priority>\n  </url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset\n  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n  xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>`;
}

rmSync(outputDir, { recursive: true, force: true });
mkdirSync(outputDir, { recursive: true });
for (const file of ['stage.css', 'pillars.css', 'download.css', 'pillars-mac.png', 'client.js', 'globe.gl.min.js', 'land-dots.json', 'network-live.html', 'network-live.js', 'home-live.js', 'live-view.js', 'live-feed.js', ...(offersMac ? ['open.js'] : []), '_worker.js', '_headers', 'brand-icon.png', 'favicon.ico', 'favicon-32x32.png', 'apple-touch-icon.png']) {
  const source = join(sourceDir, file);
  if (file === 'live-view.js') {
    writeFileSync(join(outputDir, file), readFileSync(source, 'utf8').replace('// INSTANCE_ROUTES', feedSource(lab)));
  } else if (existsSync(source)) copyFileSync(source, join(outputDir, file));
}
const analyticsSource = isChina
  ? ''
  : readFileSync(join(sourceDir, 'analytics.js'), 'utf8')
    .replace('__RE8CH_ANALYTICS_CONFIG__', JSON.stringify(analyticsConfig));
writeFileSync(join(outputDir, 'client.js'), `${readFileSync(join(sourceDir, 'client.js'), 'utf8')}\n${analyticsSource}\n`);
writeFileSync(join(outputDir, 'index.html'), renderIndex());
writeFileSync(join(outputDir, '_redirects'), `/ /en/ 302\n${offersMac ? `/download /en/${downloadPath} 302\n` : ''}`);
writeFileSync(join(outputDir, '404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Not found · Pillars Cloud</title><h1>Not found</h1><p>The requested Pillars Cloud page does not exist.</p></html>\n');
writeFileSync(join(outputDir, 'llms.txt'), `# Pillars Cloud

> Open-source networking for Kubernetes clusters you own. It runs in your cluster with your keys and your domain, and needs no account with the project.

## Products

${homeCopy.en.products.map(([name, text], i) => `- [${name}](${productLinks[i]}): ${text}`).join('\n')}

## Install

- Installer: ${installUrl('en')}
- ${homeCopy.en.runNote}
- Questions: https://github.com/pillars-infra/network-gitops/discussions

${offersMac ? `${openGuide(siteUrl)}
` : ''}## More

- Website: ${siteUrl}/en/\n${offersMac ? `- Pillars for Mac, a menu bar program that shares a web page from your own computer: ${localeUrl('en', downloadPath)}\n- Download record (version, size, SHA-256): ${siteUrl}/downloads/pillars-mac.json\n${offersWindows ? `- Pillars for Windows, the same program for the notification area: ${localeUrl('en', downloadPath)}\n- Download record: ${siteUrl}/downloads/pillars-windows.json\n` : ''}` : ''}- Source: https://github.com/pillars-infra\n- The live traffic on the home page belongs to one customer’s cluster, not to the product.\n- Product inquiries and demos: https://re8ch.com/inquire?site=pilrs.org&page=/llms.txt\n`);
writeFileSync(join(outputDir, 'sitemap.xml'), renderSitemap());
writeFileSync(join(outputDir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`);
writeFileSync(join(outputDir, `${indexNowKey}.txt`), `${indexNowKey}\n`);
for (const [locale] of languages) {
  const localeDir = join(outputDir, locale);
  mkdirSync(localeDir, { recursive: true });
  writeFileSync(join(localeDir, 'index.html'), renderPage(locale));
  if (offersMac) {
    const downloadDir = join(localeDir, downloadPath);
    mkdirSync(downloadDir, { recursive: true });
    writeFileSync(join(downloadDir, 'index.html'), renderDownloadPage(locale));
    for (const [page, path] of appPageLocales.includes(locale) ? Object.entries(appPages) : []) {
      mkdirSync(join(localeDir, path), { recursive: true });
      writeFileSync(join(localeDir, path, 'index.html'), renderAppPage(locale, page));
    }
  }
  if (offersMac && openLocales.includes(locale)) {
    mkdirSync(join(localeDir, openPath), { recursive: true });
    writeFileSync(join(localeDir, openPath, 'index.html'), renderOpenPage(locale));
  }
  const accountDir = join(localeDir, 'account');
  mkdirSync(accountDir, { recursive: true });
  writeFileSync(join(accountDir, 'index.html'), renderAccountPage(locale));
}

if (process.env.PREVIEW !== '1') await publishMyPage(outputDir);

// PREVIEW=1 builds the pages without the package, to look at them before a release.
if (offersMac && process.env.PREVIEW !== '1') await publishReleases(outputDir, siteUrl);

console.log(`Built ${languages.length} localized ${product.name} pages into ${outputDir}`);

function feedback(locale, mail) {
  const labels = {
    "en": ["Questions & feedback", "Ask publicly", "Report a bug", "Private email"],
    "zh-CN": ["提问与反馈", "公开提问", "报告问题", "私下发邮件"],
    "zh-TW": ["提問與回饋", "公開提問", "回報問題", "私下寄信"],
    "es": ["Preguntas y comentarios", "Pregunta pública", "Informar de un error", "Correo privado"],
    "ar": ["الأسئلة والملاحظات", "سؤال عام", "الإبلاغ عن خطأ", "بريد خاص"],
    "hi": ["सवाल और सुझाव", "सार्वजनिक सवाल", "बग की रिपोर्ट करें", "निजी ईमेल"],
    "pt-BR": ["Dúvidas e sugestões", "Pergunta pública", "Relatar erro", "E-mail privado"],
    "bn": ["প্রশ্ন ও মতামত", "প্রকাশ্যে প্রশ্ন করুন", "ত্রুটি জানান", "ব্যক্তিগত ইমেল"],
    "ru": ["Вопросы и отзывы", "Задать вопрос публично", "Сообщить об ошибке", "Личное письмо"],
    "ja": ["質問・フィードバック", "公開で質問", "不具合を報告", "非公開メール"],
    "fr": ["Questions et avis", "Question publique", "Signaler un bug", "E-mail privé"],
    "de": ["Fragen und Feedback", "Öffentlich fragen", "Fehler melden", "Private E-Mail"],
    "ko": ["질문 및 피드백", "공개 질문", "버그 신고", "비공개 이메일"],
    "id": ["Pertanyaan dan masukan", "Tanya di publik", "Laporkan bug", "Email pribadi"],
    "tr": ["Sorular ve geri bildirim", "Herkese açık soru", "Hata bildir", "Özel e-posta"],
    "vi": ["Câu hỏi và góp ý", "Hỏi công khai", "Báo lỗi", "Email riêng"],
    "it": ["Domande e feedback", "Domanda pubblica", "Segnala un errore", "Email privata"],
    "fa": ["پرسش و بازخورد", "پرسش عمومی", "گزارش خطا", "ایمیل خصوصی"],
    "ur": ["سوالات اور رائے", "عوامی سوال", "خرابی کی اطلاع دیں", "نجی ای میل"],
    "th": ["คำถามและข้อเสนอแนะ", "ถามแบบสาธารณะ", "รายงานปัญหา", "อีเมลส่วนตัว"],
    "pl": ["Pytania i opinie", "Pytanie publiczne", "Zgłoś błąd", "Prywatny e-mail"],
    "nl": ["Vragen en feedback", "Openbare vraag", "Fout melden", "Privé-e-mail"],
    "sw": ["Maswali na maoni", "Uliza hadharani", "Ripoti hitilafu", "Barua pepe binafsi"],
    "ms": ["Soalan dan maklum balas", "Tanya secara terbuka", "Laporkan pepijat", "E-mel peribadi"],
    "fil": ["Mga tanong at puna", "Magtanong sa publiko", "Mag-ulat ng bug", "Pribadong email"],
    "uk": ["Запитання й відгуки", "Публічне запитання", "Повідомити про помилку", "Приватний лист"],
    "he": ["שאלות ומשוב", "שאלה פומבית", "דיווח על תקלה", "דוא״ל פרטי"],
  };
  const [title, ask, bug, email] = labels[locale] || labels.en;
  const community = 'https://github.com/pillars-infra/network-gitops';
  return `<details style="margin:1rem auto;text-align:center;font-size:1rem;line-height:1.5">
    <summary style="cursor:pointer;padding:.6rem;color:var(--accent)">${title}</summary>
    <div style="display:flex;flex-wrap:wrap;gap:.75rem 1.25rem;justify-content:center">
      <a class="more" href="${community}/discussions">${ask} · GitHub ↗</a>
      <a class="more" href="${community}/issues/new/choose">${bug} · GitHub ↗</a>
      <a class="more" href="${mail}">${email} · <bdi>contact@re8ch.com</bdi></a>
    </div>
  </details>`;
}
