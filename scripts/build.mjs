import { spawnSync } from 'node:child_process';
import { feedSource } from './instances.mjs';
const lab = !process.env.CI && process.argv.includes('--local-instances');
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeCopy } from './home-copy.mjs';
import { liveCopy } from './live-copy.mjs';
import { homeScene, outsideScene } from './live-scenes.mjs';
import { myLiveCopy } from './my-live-copy.mjs';
import { downloadData, downloadPath, downloadText, macRelease, offersMac, offersWindows, publishReleases, renderDownloadMain, windowsRelease } from './download-page.mjs';
import { openGuide, openLocales, openPath, openText, renderOpenMain } from './open-page.mjs';
import { publishMyPage } from './my-page.mjs';
import { renderFooter, renderHeader, shellAssets, signInPage } from './shell.mjs';
import { contactLocales, contactPath, contactText, renderContactMain } from './contact-page.mjs';
import { appPageLocales, appPageText, appPages, renderAppPageMain } from './app-pages.mjs';

const root = process.cwd();
const sourceDir = join(root, 'src');
const isChina = process.argv.includes('--china') || process.env.BRAND_ASSETS_REGION === 'zh';
const outputDir = join(root, isChina ? 'dist-cn' : 'dist');
const siteUrl = (process.env.SITE_URL || (isChina ? 'https://cn.cluster.re8ch.com' : 'https://pilrs.org')).replace(/\/+$/, '');
const rtlLocales = new Set(['ar', 'fa', 'ur', 'he']);
// Networks accept pilrs.org by its address; the other hosts of this build send people there.
const accountSite = isChina ? 'https://pilrs.org' : siteUrl;
const assetVersion = '20270101-home-4';
const indexNowKey = '4790e3784bdc45bf85e11ff304b3868f';
// Counts page views at Cloudflare, without cookies. The China build counts nothing.
const countingToken = isChina ? '' : process.env.ANALYTICS_CLOUDFLARE_WEB_ANALYTICS_TOKEN || '';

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

function faviconLinks() {
  return `<link rel="icon" href="/favicon.ico?v=github-20261218" sizes="any">
    <link rel="icon" href="/favicon-32x32.png?v=github-20261218" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=github-20261218" sizes="180x180">`;
}

function localeUrl(locale, path = '') {
  return `${siteUrl}/${locale}/${path}`.replace(/\/+$/, '/');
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

// Questions go to pilrs.org from every host of this build: only its program takes them.
const contactUrl = (locale, page = `/${locale}/`) => `https://pilrs.org/${locale.startsWith('zh') ? 'zh-CN' : 'en'}/${contactPath}?page=${page}`;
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
    { label: t.nav.overview, href: `/${locale}/`, minor: true },
    { label: t.nav.products, href: `/${locale}/#products` },
    { label: t.install, href: `/${locale}/#install` },
    { label: t.nav.network, href: `/${locale}/#network` },
    { label: t.nav.layers, href: `/${locale}/#layers`, minor: true },
    { label: t.nav.privacy, href: `/${locale}/#privacy`, minor: true },
    ...(offersMac ? [{ label: downloadText(locale).nav, href: `/${locale}/${downloadPath}` }] : []),
  ];
}

const header = (locale, options) => renderHeader(locale, { name: product.name, links: pageLinks(locale), languages: options, site: accountSite });

function footer(locale) {
  const t = homeFor(locale);
  return renderFooter(locale, { name: product.name, links: [
    { label: t.install, href: installUrl(locale) },
    { label: t.source, href: repoUrl },
    ...(offersMac ? [{ label: downloadText(locale).nav, href: `/${locale}/${downloadPath}` }] : []),
    { label: t.contact, href: contactUrl(locale) },
    { label: 'Apache-2.0', href: 'https://www.apache.org/licenses/LICENSE-2.0' },
  ] });
}

const cityNames = {
  'zh-CN': { Guangdong: '广东', Hubei: '湖北', Hunan: '湖南', Shanghai: '上海', Zhejiang: '浙江', Beijing: '北京', 'Hong Kong': '香港' },
  'zh-TW': { Guangdong: '廣東', Hubei: '湖北', Hunan: '湖南', Shanghai: '上海', Zhejiang: '浙江', Beijing: '北京', 'Hong Kong': '香港' },
};

const liveData = (locale) => ({ ...liveCopy[locale], cityNames: cityNames[locale] || {} });
const liveScripts = `<script src="/globe.gl.min.js?v=${assetVersion}" defer></script>
    <script src="/home-live.js?v=${assetVersion}" type="module"></script>`;

// My Pillars speaks Chinese and English. Its scene has the markup of the home page.
const myTexts = { ...myLiveCopy, scene: homeScene(myLiveCopy.en.copy, myLiveCopy.en.copy.customer, htmlEscape) };

// The live scenes alone, for a screen on the wall and for other instances.
function renderLivePage(template) {
  const locale = 'zh-CN', live = liveCopy[locale];
  const parts = {
    ASSETS: `<link rel="stylesheet" href="/stage.css?v=${assetVersion}"><link rel="stylesheet" href="/pillars.css?v=${assetVersion}">${shellAssets(assetVersion)}`,
    SHELL_HEADER: header(locale, []), COPY: jsonAttr(liveData(locale)), TITLE: htmlEscape(live.homeTitle + '，' + live.cluster),
    SCENES: homeScene(live, homeFor(locale).customer, htmlEscape), OUTSIDE: outsideScene(live, htmlEscape, lines), SCRIPTS: liveScripts,
  };
  return template.replace(/<!-- ([A-Z_]+) -->/g, (_, name) => parts[name]);
}

function renderPage(locale) {
  const t = homeFor(locale);
  const dir = rtlLocales.has(locale) ? 'rtl' : 'ltr';
  const live = liveCopy[locale];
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
    ${shellAssets(assetVersion)}
  </head>
  <body class="stage" data-product="${product.id}">
    ${header(locale, languageOptions())}
    <main data-live-root data-copy="${jsonAttr(liveData(locale))}">
      <header class="hero">
        <div class="hero-copy">
          <p class="eyebrow">${product.name}</p>
          <h1>${lines(t.h1)}</h1>
          <p class="lede">${htmlEscape(t.lead)}${t.leadStrong ? ` <b>${htmlEscape(t.leadStrong)}</b>` : ''}</p>
          <div class="ctas"><a class="pill" href="#install">${htmlEscape(t.install)}</a><a class="more" href="${repoUrl}" rel="noopener">${htmlEscape(t.source)}</a>${offersMac ? `<a class="more" href="/${locale}/${downloadPath}">${htmlEscape(downloadText(locale).button)}</a>` : ''}</div>
          ${feedback(locale, contactUrl(locale))}
        </div>
        ${homeScene(live, t.customer, htmlEscape)}
      </header>

      ${outsideScene(live, htmlEscape, lines)}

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
        <div class="ctas"><a class="pill" href="${installUrl(locale)}" rel="noopener">${htmlEscape(t.install)}</a><a class="more" href="${repoUrl}" rel="noopener">${htmlEscape(t.details)}</a><a class="more" href="${contactUrl(locale)}">${htmlEscape(t.contact)}</a></div>
      </section>
    </main>
    ${footer(locale)}
    <script src="/client.js?v=${assetVersion}" defer></script>
    ${liveScripts}
  </body>
</html>`;
}


// The account page of before. It ends a session of the sign-in it had, and leads to the new one.
function renderAccountPage(locale) {
  const to = signInPage(accountSite, locale);
  return `<!doctype html>
<html lang="${htmlEscape(locale)}" dir="${rtlLocales.has(locale) ? 'rtl' : 'ltr'}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <meta http-equiv="refresh" content="3; url=${htmlEscape(to)}">
    <title>${product.name}</title>
  </head>
  <body>
    <p><a href="${htmlEscape(to)}">${product.name}</a></p>
    <script>fetch('/auth/logout', { method: 'POST' }).catch(() => {}).finally(() => location.replace(document.querySelector('a').href));</script>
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
    <link rel="stylesheet" href="/download.css?v=${macRelease.version}-${windowsRelease.version}-5">
    ${shellAssets(assetVersion)}${data && `
    <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`}
  </head>
  <body>
    ${header(locale, options)}
    ${main}
    ${footer(locale)}
    <script src="/client.js?v=${assetVersion}" defer></script>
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

function renderContactPage(locale) {
  const { title, description } = contactText(locale);
  return renderAppFrame(locale, { path: contactPath, title: `${title} · ${product.name}`, description, main: renderContactMain(locale, htmlEscape, assetVersion), languages: contactLocales });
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
  const pages = [['', all], ...(isChina ? [] : [[contactPath, contactLocales]]), ...(offersMac ? [[downloadPath, all], ...Object.values(appPages).map((path) => [path, appPageLocales]), [openPath, openLocales]] : [])];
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
for (const file of ['stage.css', 'pillars.css', 'download.css', 'pillars-mac.png', 'client.js', 'contact.js', 'shell.js', 'shell.css', 'globe.gl.min.js', 'land-dots.json', 'network-live.html', 'home-live.js', 'live-view.js', 'live-feed.js', 'live-cards.js', 'my-live.js', 'my-feed.js', 'my-live.css', ...(offersMac ? ['open.js'] : []), '_worker.js', '_headers', 'brand-icon.png', 'favicon.ico', 'favicon-32x32.png', 'apple-touch-icon.png']) {
  const source = join(sourceDir, file);
  if (['home-live.js', 'live-view.js', 'my-live.js'].includes(file)) {
    // Browsers keep a script for hours; a new version needs a new address.
    writeFileSync(join(outputDir, file), readFileSync(source, 'utf8').replace('// INSTANCE_ROUTES', feedSource(lab))
      .replace("'MY_TEXTS'", () => JSON.stringify(myTexts)).replaceAll('ASSET_VERSION', assetVersion).replace(/from '(\.\/[\w-]+\.js)'/g, `from '$1?v=${assetVersion}'`));
  } else if (file === 'network-live.html') {
    writeFileSync(join(outputDir, file), renderLivePage(readFileSync(source, 'utf8')));
  } else if (existsSync(source)) copyFileSync(source, join(outputDir, file));
}
writeFileSync(join(outputDir, 'shell.js'), readFileSync(join(sourceDir, 'shell.js'), 'utf8').replace("'COUNTING_TOKEN'", JSON.stringify(countingToken)));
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
  // Only the program of pilrs.org takes questions.
  if (!isChina && contactLocales.includes(locale)) {
    mkdirSync(join(localeDir, contactPath), { recursive: true });
    writeFileSync(join(localeDir, contactPath, 'index.html'), renderContactPage(locale));
  }
  const accountDir = join(localeDir, 'account');
  mkdirSync(accountDir, { recursive: true });
  writeFileSync(join(accountDir, 'index.html'), renderAccountPage(locale));
}

if (process.env.PREVIEW !== '1') await publishMyPage(outputDir, `/my-live.js?v=${assetVersion}`);

// PREVIEW=1 builds the pages without the package, to look at them before a release.
if (offersMac && process.env.PREVIEW !== '1') await publishReleases(outputDir, siteUrl);

console.log(`Built ${languages.length} localized ${product.name} pages into ${outputDir}`);

function feedback(locale, mail) {
  const labels = {
    "en": ["Questions & feedback", "Ask publicly", "Report a bug", "Private message"],
    "zh-CN": ["提问与反馈", "公开提问", "报告问题", "私下留言"],
    "zh-TW": ["提問與回饋", "公開提問", "回報問題", "私下留言"],
    "es": ["Preguntas y comentarios", "Pregunta pública", "Informar de un error", "Mensaje privado"],
    "ar": ["الأسئلة والملاحظات", "سؤال عام", "الإبلاغ عن خطأ", "رسالة خاصة"],
    "hi": ["सवाल और सुझाव", "सार्वजनिक सवाल", "बग की रिपोर्ट करें", "निजी संदेश"],
    "pt-BR": ["Dúvidas e sugestões", "Pergunta pública", "Relatar erro", "Mensagem privada"],
    "bn": ["প্রশ্ন ও মতামত", "প্রকাশ্যে প্রশ্ন করুন", "ত্রুটি জানান", "ব্যক্তিগত বার্তা"],
    "ru": ["Вопросы и отзывы", "Задать вопрос публично", "Сообщить об ошибке", "Личное сообщение"],
    "ja": ["質問・フィードバック", "公開で質問", "不具合を報告", "非公開メッセージ"],
    "fr": ["Questions et avis", "Question publique", "Signaler un bug", "Message privé"],
    "de": ["Fragen und Feedback", "Öffentlich fragen", "Fehler melden", "Private Nachricht"],
    "ko": ["질문 및 피드백", "공개 질문", "버그 신고", "비공개 메시지"],
    "id": ["Pertanyaan dan masukan", "Tanya di publik", "Laporkan bug", "Pesan pribadi"],
    "tr": ["Sorular ve geri bildirim", "Herkese açık soru", "Hata bildir", "Özel mesaj"],
    "vi": ["Câu hỏi và góp ý", "Hỏi công khai", "Báo lỗi", "Tin nhắn riêng"],
    "it": ["Domande e feedback", "Domanda pubblica", "Segnala un errore", "Messaggio privato"],
    "fa": ["پرسش و بازخورد", "پرسش عمومی", "گزارش خطا", "پیام خصوصی"],
    "ur": ["سوالات اور رائے", "عوامی سوال", "خرابی کی اطلاع دیں", "نجی پیغام"],
    "th": ["คำถามและข้อเสนอแนะ", "ถามแบบสาธารณะ", "รายงานปัญหา", "ข้อความส่วนตัว"],
    "pl": ["Pytania i opinie", "Pytanie publiczne", "Zgłoś błąd", "Prywatna wiadomość"],
    "nl": ["Vragen en feedback", "Openbare vraag", "Fout melden", "Privébericht"],
    "sw": ["Maswali na maoni", "Uliza hadharani", "Ripoti hitilafu", "Ujumbe binafsi"],
    "ms": ["Soalan dan maklum balas", "Tanya secara terbuka", "Laporkan pepijat", "Mesej peribadi"],
    "fil": ["Mga tanong at puna", "Magtanong sa publiko", "Mag-ulat ng bug", "Pribadong mensahe"],
    "uk": ["Запитання й відгуки", "Публічне запитання", "Повідомити про помилку", "Приватне повідомлення"],
    "he": ["שאלות ומשוב", "שאלה פומבית", "דיווח על תקלה", "הודעה פרטית"],
  };
  const [title, ask, bug, email] = labels[locale] || labels.en;
  const community = 'https://github.com/pillars-infra/network-gitops';
  return `<details style="margin:1rem auto;text-align:center;font-size:1rem;line-height:1.5">
    <summary style="cursor:pointer;padding:.6rem;color:var(--accent)">${title}</summary>
    <div style="display:flex;flex-wrap:wrap;gap:.75rem 1.25rem;justify-content:center">
      <a class="more" href="${community}/discussions">${ask} · GitHub ↗</a>
      <a class="more" href="${community}/issues/new/choose">${bug} · GitHub ↗</a>
      <a class="more" href="${mail}">${email}</a>
    </div>
  </details>`;
}
