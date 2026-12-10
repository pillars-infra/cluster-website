import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const sourceDir = join(root, 'src');
const isChina = process.argv.includes('--china') || process.env.BRAND_ASSETS_REGION === 'zh';
const outputDir = join(root, isChina ? 'dist-cn' : 'dist');
const brandAssetsBaseUrl = (process.env.BRAND_ASSETS_BASE_URL || 'https://brand-assets.re8ch.com').replace(/\/+$/, '');
const sharedShellRelease = '20261204-c4a4ebd';
const sharedShellAsset = (component, filename) => `${brandAssetsBaseUrl}/dist/${component}/${sharedShellRelease}/${filename}`;
const siteUrl = (process.env.SITE_URL || (isChina ? 'https://cn.cluster.re8ch.com' : 'https://cluster.re8ch.com')).replace(/\/+$/, '');
const rtlLocales = new Set(['ar', 'fa', 'ur', 'he']);
const assetVersion = '20261210-network-pulse-1';
const indexNowKey = '4790e3784bdc45bf85e11ff304b3868f';
const analyticsConfig = {
  enabled: !isChina,
  siteId: 'pillars-cloud',
  brand: 'Pillars Cloud',
  ga4MeasurementId: process.env.ANALYTICS_GA4_MEASUREMENT_ID || '',
  cloudflareToken: process.env.ANALYTICS_CLOUDFLARE_WEB_ANALYTICS_TOKEN || '',
  posthogToken: process.env.ANALYTICS_POSTHOG_PROJECT_TOKEN || '',
  posthogHost: process.env.ANALYTICS_POSTHOG_HOST || '',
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

const copy = {
  en: {
    title: 'Pillars Cloud | Global runtime dispatch map',
    description: 'Pillars Cloud shows global node locations, anonymous cluster events, task allocation, and data-packet flow on an interactive GIS-style map.',
    nav: ['Cluster Map'],
    eyebrow: 'PILLARS CLOUD',
    heroTitle: 'Cluster map',
    heroLead: 'Node placement, task routes, packet motion, and runtime response in one interactive view.',
    primary: 'Open the map',
    secondary: 'Simulate a task',
    metricsTitle: 'Public signals without private infrastructure',
    metricsLead: 'The page keeps public numbers compact: readiness, node count, running workloads, and the recent event window.',
    workflowTitle: 'Recent time-slice flow',
    proofTitle: 'Assume a task arrives now.',
    proofLead: 'Names, IPs, users, and namespaces stay private. The map shows topology behavior, hash-masked events, and aggregate readiness only.',
    liveTitle: 'Snapshot',
    liveLead: 'Open the anonymous public data behind this view.',
    json: 'View JSON',
  },
  'zh-CN': {
    title: 'Pillars Cloud | 全球运行时调度地图',
    description: 'Pillars Cloud 用可交互 GIS 地图展示全球节点位置、任务分配、匿名集群事件和数据包流向。',
    nav: ['集群地图'],
    eyebrow: 'Pillars Cloud',
    heroTitle: '集群地图',
    heroLead: '节点位置、任务路径、数据包流向和集群响应放在同一张地图里查看。',
    primary: '进入地图演示',
    secondary: '模拟任务到来',
    metricsTitle: '公开指标只讲运行态势',
    metricsLead: '访客看到的是匿名聚合信号：就绪度、节点规模、工作负载和近窗口事件，不暴露真实 IP、namespace 或用户。',
    workflowTitle: '最近时间片的数据流向',
    proofTitle: '假设一个任务现在到来。',
    proofLead: '点击任务类型，地图会切换到对应的分发策略：低延迟任务更偏向边缘节点，批处理任务更偏向空闲 worker，跨区同步任务会展示数据包扇出。',
    liveTitle: '数据快照',
    liveLead: '需要核对数据时，可以打开匿名公开快照。',
    json: '查看 JSON',
  },
  'zh-TW': {
    title: 'Pillars Cloud | 執行期交付層',
    description: 'Pillars Cloud 展示 Gateway、Control Plane、Worker Pool 與 Service 的請求路徑，同時不暴露私有基礎設施。',
    nav: ['叢集地圖'],
    eyebrow: 'Pillars Cloud',
    heroTitle: '流量進入叢集，然後找到合適的執行期。',
    heroLead: '面向 RE8CH 執行層的在地化產品頁，說明建置、交付、調度與健康訊號。',
    primary: '查看流量路徑',
    secondary: '開啟 Observable',
    metricsTitle: '執行訊號',
    metricsLead: '公開頁面只保留關鍵數字：就緒度、節點數與執行工作負載。',
    workflowTitle: '即時基礎設施流',
    proofTitle: '證明能力，但不暴露叢集。',
    proofLead: '名稱、IP、使用者與 namespace 維持私有；頁面只展示拓撲行為與聚合就緒度。',
    liveTitle: '公開案例',
    liveLead: '開啟這次流量模擬背後的匿名公開快照。',
    json: '查看 JSON',
  },
};

const localized = {
  es: ['Capa de entrega runtime', 'El tráfico entra al clúster y encuentra el runtime correcto.', 'Superficie localizada para compilación, entrega, programación y salud del runtime RE8CH.'],
  ar: ['طبقة تسليم التشغيل', 'تدخل الحركة إلى العنقود ثم تجد بيئة التشغيل المناسبة.', 'سطح منتج محلي للبناء والتسليم والجدولة وإشارات الصحة في RE8CH.'],
  hi: ['रनटाइम डिलीवरी लेयर', 'ट्रैफिक क्लस्टर में आता है और सही runtime खोजता है.', 'RE8CH runtime layer के build, delivery, scheduling और health signals के लिए स्थानीयकृत product surface.'],
  'pt-BR': ['Camada de entrega runtime', 'O tráfego entra no cluster e encontra o runtime certo.', 'Superfície localizada para build, entrega, agendamento e sinais de saúde do runtime RE8CH.'],
  bn: ['রানটাইম ডেলিভারি স্তর', 'ট্রাফিক ক্লাস্টারে ঢুকে সঠিক runtime খুঁজে পায়।', 'RE8CH runtime স্তরের build, delivery, scheduling ও health signal-এর localized product surface।'],
  ru: ['Слой доставки runtime', 'Трафик входит в кластер и находит правильный runtime.', 'Локализованная продуктовая поверхность для сборки, доставки, планирования и health-сигналов RE8CH runtime.'],
  ja: ['ランタイム配信レイヤー', 'トラフィックはクラスターに入り、適切なランタイムへ届きます。', 'RE8CH ランタイム層のビルド、配信、スケジューリング、健全性シグナルを説明するローカライズされた製品面です。'],
  fr: ['Couche de livraison runtime', 'Le trafic entre dans le cluster puis trouve le bon runtime.', 'Surface produit localisée pour build, livraison, planification et signaux de santé du runtime RE8CH.'],
  de: ['Runtime-Auslieferungsschicht', 'Traffic gelangt in den Cluster und findet die passende Runtime.', 'Lokalisierte Produktfläche für Build, Delivery, Scheduling und Health-Signale der RE8CH Runtime.'],
  ko: ['런타임 전달 계층', '트래픽이 클러스터에 들어와 올바른 런타임을 찾습니다.', 'RE8CH 런타임 계층의 빌드, 전달, 스케줄링, 상태 신호를 설명하는 현지화 제품 화면입니다.'],
  id: ['Lapisan pengiriman runtime', 'Trafik masuk ke cluster lalu menemukan runtime yang tepat.', 'Permukaan produk lokal untuk build, delivery, scheduling, dan sinyal kesehatan runtime RE8CH.'],
  tr: ['Runtime teslim katmanı', 'Trafik kümeye girer ve doğru runtime yolunu bulur.', 'RE8CH runtime katmanında build, teslim, zamanlama ve sağlık sinyalleri için yerelleştirilmiş ürün yüzeyi.'],
  vi: ['Lớp phân phối runtime', 'Lưu lượng vào cluster rồi tìm đúng runtime.', 'Bề mặt sản phẩm bản địa hóa cho build, delivery, scheduling và tín hiệu sức khỏe runtime RE8CH.'],
  it: ['Livello di consegna runtime', 'Il traffico entra nel cluster e trova il runtime corretto.', 'Superficie prodotto localizzata per build, delivery, scheduling e segnali di salute del runtime RE8CH.'],
  fa: ['لایه تحویل runtime', 'ترافیک وارد کلاستر می‌شود و runtime درست را پیدا می‌کند.', 'سطح محصول بومی‌سازی‌شده برای build، delivery، scheduling و سیگنال‌های سلامت runtime در RE8CH.'],
  ur: ['رن ٹائم ڈلیوری لیئر', 'ٹریفک کلسٹر میں داخل ہو کر درست runtime تلاش کرتا ہے۔', 'RE8CH runtime layer کے build، delivery، scheduling اور health signals کے لیے مقامی product surface۔'],
  th: ['ชั้นส่งมอบ runtime', 'ทราฟฟิกเข้าสู่คลัสเตอร์แล้วพบ runtime ที่ถูกต้อง', 'หน้าผลิตภัณฑ์ที่แปลสำหรับ build, delivery, scheduling และสัญญาณสุขภาพของ runtime RE8CH'],
  pl: ['Warstwa dostarczania runtime', 'Ruch wchodzi do klastra i znajduje właściwy runtime.', 'Zlokalizowana powierzchnia produktu dla build, delivery, scheduling i sygnałów zdrowia runtime RE8CH.'],
  nl: ['Runtime-leveringslaag', 'Verkeer komt het cluster binnen en vindt de juiste runtime.', 'Gelokaliseerd productoppervlak voor build, delivery, scheduling en gezondheidssignalen van RE8CH runtime.'],
  sw: ['Tabaka la uwasilishaji runtime', 'Trafiki huingia kwenye cluster na kupata runtime sahihi.', 'Uso wa bidhaa uliotafsiriwa kwa build, delivery, scheduling na ishara za afya za runtime ya RE8CH.'],
  ms: ['Lapisan penghantaran runtime', 'Trafik masuk ke cluster dan menemui runtime yang betul.', 'Permukaan produk setempat untuk build, delivery, scheduling dan isyarat kesihatan runtime RE8CH.'],
  fil: ['Runtime delivery layer', 'Papasok ang traffic sa cluster at hahanapin ang tamang runtime.', 'Localized product surface para sa build, delivery, scheduling, at health signals ng RE8CH runtime.'],
  uk: ['Шар доставки runtime', 'Трафік входить у кластер і знаходить правильний runtime.', 'Локалізована продуктова поверхня для build, delivery, scheduling і health-сигналів runtime RE8CH.'],
  he: ['שכבת מסירת runtime', 'התעבורה נכנסת לקלאסטר ומוצאת את ה-runtime הנכון.', 'משטח מוצר מקומי ל-build, delivery, scheduling ואותות בריאות של runtime RE8CH.'],
};

for (const [locale, [shortTitle, heroTitle, heroLead]] of Object.entries(localized)) {
  copy[locale] = {
    ...copy.en,
    title: `Pillars Cloud | ${shortTitle}`,
    description: heroLead,
    heroTitle,
    heroLead,
  };
}

function htmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function jsonAttr(value) {
  return htmlEscape(JSON.stringify(value));
}

function sharedAssetLoader() {
  return [
    `<script>window.RE8CH_NAVIGATOR_CONFIG={products:{cluster:{label:'Pillars Cloud',href:'https://cluster.re8ch.com',icon:'SVG/logo.svg',color:'#00b559'}}};window.RE8CH_FOOTER_CONFIG={products:[{id:'compocv',label:'CompoCV',href:'https://compocv.re8ch.com',icon:'PRODUCTS/compocv/SVG/icon.svg',brandColor:'#2563eb'},{id:'anycam',label:'Anycam',href:'https://anycam.re8ch.com',icon:'PRODUCTS/anycam/SVG/icon.svg',brandColor:'#16a34a'},{id:'anysite',label:'AnySite',href:'https://anysiteonearth.re8ch.com',icon:'PRODUCTS/anysiteonearth/SVG/icon.svg',brandColor:'#14b8c4'},{id:'cluster',label:'Pillars Cloud',href:'https://cluster.re8ch.com',icon:'SVG/logo.svg',brandColor:'#00b559'},{id:'ledger',label:'Ledger',href:'https://ledger.re8ch.com',icon:'PRODUCTS/lizhang-ledger/SVG/icon.svg',brandColor:'#2563eb'},{id:'observable',label:'Siren',href:'https://observable.re8ch.com',icon:'PRODUCTS/observable/SVG/icon.svg',brandColor:'#f81018'},{id:'aesthete',label:'Aesthete',href:'https://aesthete.re8ch.com',icon:'PRODUCTS/aesthete/SVG/icon.svg',brandColor:'#d6a23e'},{id:'phonaid',label:'Phonaid',href:'https://phonaid.com',icon:'PRODUCTS/phonaid/SVG/icon.svg',brandColor:'#8b5cf6'},{id:'registry-image',label:'Strata Silica',href:'https://image.re8ch.com',icon:'PRODUCTS/registry/SVG/icon.svg',brandColor:'#0a7fbe'}]};</script>`,
    `<script src="${brandAssetsBaseUrl}/UI/re8ch-product-system/v1/re8ch-product-system.js" defer></script>`,
    `<script src="${sharedShellAsset('navigator', 're8ch-navigator.js')}" defer></script>`,
    `<script src="${sharedShellAsset('footer', 're8ch-footer.js')}" defer></script>`,
  ].join('');
}

function faviconLinks() {
  return `<link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">`;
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

function authStartUrl() {
  return 'https://auth.re8ch.com/#home';
}

function accountAuthScript() {
  return `(function(){var status=document.querySelector('[data-auth-status]');var login=document.querySelector('[data-auth-login]');var logout=document.querySelector('[data-auth-logout]');if(status)status.textContent='Account and sign-in are managed by pg-identity in RE8CH User Hub';if(login){login.href='https://auth.re8ch.com/#home';login.classList.remove('hidden')}if(logout)logout.classList.add('hidden')})();`;
}

function alternateLinks(path = '') {
  return [
    `<link rel="alternate" hreflang="x-default" href="${localeUrl('en', path)}">`,
    ...languages.map(([code]) => `<link rel="alternate" hreflang="${code}" href="${localeUrl(code, path)}">`),
  ].join('\n    ');
}

function languageOptions(path = '') {
  return languages.map(([code, label]) => ({ label, value: code, href: `/${code}/${path}` }));
}

const ui = {
  en: {
    eyebrow: 'Pillars Cloud',
    heroTitle: 'Decide where work runs<br>—and why.',
    heroLead: 'Pillars Cloud narrows candidate nodes by latency, health, capacity, and data locality, then records an auditable placement and its operational owner.',
    navMap: 'Globe', navRegions: 'Regions', navLayers: 'Layers', navReplay: 'Replay',
    ctaRegions: 'Inspect a placement', ctaJson: 'Snapshot JSON',
    decisionLabel: 'Representative placement path', constraintLabel: 'Constraints', constraintText: 'latency · health · data locality',
    candidateLabel: 'Candidates', candidateText: 'eligible edge and worker nodes', placementLabel: 'Decision', placementText: 'nearest healthy worker',
    ownerLabel: 'Responsibility', ownerText: 'Pillars schedules · workload owner observes',
    motionPause: 'Pause routes', motionResume: 'Resume routes',
    mobileNodeLabel: 'Focused node view', mobileNodeTitle: 'Selected worker candidate', mobileNodeStatus: 'Eligible after constraints',
    statNodes: 'Nodes', statRegions: 'Regions', statReady: 'Readiness', statWorkloads: 'Workloads',
    regionAll: 'Global', regionApac: 'Asia Pacific', regionEmea: 'Europe & Africa', regionAmericas: 'Americas',
    regionsTitle: 'Where the nodes are',
    regionsLead: 'Every dot on the globe is an anonymised node location from the public snapshot, grouped by region. No IPs, names, or namespaces.',
    layersTitle: 'One network, three layers',
    layersLead: 'Requests land on the nearest edge, the control plane picks a runtime, and workers stream the result back.',
    layerGateway: 'Edge gateways', layerGatewayText: 'Public ingress close to users. TLS, routing, and cache warm-up happen here.',
    layerControl: 'Control plane', layerControlText: 'Schedules each task by latency, load, and data locality across regions.',
    layerWorker: 'Worker runtime', layerWorkerText: 'CPU, GPU, and cache nodes that run workloads and stream packets back.',
    replayTitle: 'Assume a task arrives now.',
    replayLead: 'Pick a task type and the globe switches to that placement strategy. Traces are hash-masked.',
    scenarioLatency: 'Low-latency API', scenarioGpu: 'GPU inference', scenarioBatch: 'Batch queue',
    logTitle: 'Anonymous cluster log',
    liveTitle: 'Check the raw data',
    liveLead: 'Everything on this page comes from an anonymous public snapshot that refreshes every minute.',
    hudLive: 'Live public snapshot', hudPreview: 'Illustrative nodes · live snapshot unavailable',
    nodesUnit: 'nodes', citiesMore: 'more',

    navNetwork: "Network",
    netTitle: "A network you can watch working",
    netLead: "Every arc is a measured path between anonymised city- or province-level sites. Pulses travel at the measured latency, denser pulses mean more requests, and each site beats with its own traffic. Scrub or replay the last 24 hours or 7 days.",
    netP50: "Median latency (p50)",
    netP95: "Tail latency (p95)",
    netReach: "Path reachability",
    netRpm: "Requests / min",
    netServed: "Served this hour (est.)",
    netLatest: "Latest hour",
    netLive: "Measured, anonymised",
    netPreview: "Illustrative data · live network snapshot not yet published",
    netReplay: "Replay",
    netPause: "Pause",
    netNow: "Live",
    net24: "24 h",
    net7: "7 days",
    netChartLabel: "Latency band (p50–p95) and requests per minute",
    netFocus: "Paths touching",
    netAllPaths: "All measured paths",
    netClear: "Show all",
    netScrub: "Hour",
    netPaths: "Measured paths · sites",
    netSince: "History since",
    netPrivacy: "Sites are city- or province-level and coordinates are rounded to 1°. Customers appear as numbered clusters. Node counts are ranges. No IPs, hostnames, node names or namespaces leave the cluster.",
  },
  'zh-CN': {
    eyebrow: 'Pillars Cloud',
    heroTitle: '决定工作在哪里运行，<br>也说明为什么。',
    heroLead: 'Pillars Cloud 按延迟、健康、容量和数据位置缩小候选节点，再记录可审计的调度结果与运行责任。',
    navMap: '地球', navRegions: '覆盖', navLayers: '分层', navReplay: '回放',
    ctaRegions: '检查一次调度', ctaJson: '快照 JSON',
    decisionLabel: '代表性调度路径', constraintLabel: '约束', constraintText: '延迟 · 健康 · 数据位置',
    candidateLabel: '候选节点', candidateText: '符合条件的边缘与 Worker', placementLabel: '调度结果', placementText: '最近的健康 Worker',
    ownerLabel: '责任边界', ownerText: 'Pillars 负责调度 · 工作负载方负责观测',
    motionPause: '暂停路由', motionResume: '继续路由',
    mobileNodeLabel: '聚焦节点视图', mobileNodeTitle: '已选择的 Worker 候选', mobileNodeStatus: '约束检查通过',
    statNodes: '节点', statRegions: '区域', statReady: '就绪度', statWorkloads: '工作负载',
    regionAll: '全球', regionApac: '亚太', regionEmea: '欧洲与非洲', regionAmericas: '美洲',
    regionsTitle: '节点分布',
    regionsLead: '地球上的每个光点都来自公开快照里的匿名节点位置，按区域归类，不暴露 IP、名称或 namespace。',
    layersTitle: '一张网络，三层分工',
    layersLead: '请求先落到最近的边缘，控制面挑选运行时，Worker 把结果流回去。',
    layerGateway: '边缘网关', layerGatewayText: '靠近用户的公网入口，在这里完成 TLS、路由和缓存预热。',
    layerControl: '控制面', layerControlText: '按延迟、负载和数据位置，跨区域调度每一个任务。',
    layerWorker: 'Worker 运行时', layerWorkerText: 'CPU、GPU 与缓存节点负责运行工作负载，并把数据包流回。',
    replayTitle: '假设一个任务现在到来。',
    replayLead: '选择任务类型，地球会切换到对应的分发策略。所有轨迹都已哈希脱敏。',
    scenarioLatency: '低延迟 API', scenarioGpu: 'GPU 推理', scenarioBatch: '批处理队列',
    logTitle: '匿名集群日志',
    liveTitle: '核对原始数据',
    liveLead: '页面上的所有数字都来自每分钟刷新的匿名公开快照。',
    hudLive: '实时公开快照', hudPreview: '示意节点 · 实时快照暂不可用',
    nodesUnit: '个节点', citiesMore: '更多',

    navNetwork: "网络",
    netTitle: "看得见的稳健网络",
    netLead: "每条弧线都是两个匿名站点（城市或省级）之间的实测路径。脉冲按实测延迟传递，越密代表请求越多，每个站点按自身流量跳动。可以拖动或回放最近 24 小时与 7 天。",
    netP50: "中位延迟 (p50)",
    netP95: "尾部延迟 (p95)",
    netReach: "路径可达率",
    netRpm: "每分钟请求",
    netServed: "本小时已处理（估算）",
    netLatest: "最近一小时",
    netLive: "实测 · 已匿名",
    netPreview: "示意数据 · 实时网络快照尚未发布",
    netReplay: "回放",
    netPause: "暂停",
    netNow: "实时",
    net24: "24 小时",
    net7: "7 天",
    netChartLabel: "延迟区间（p50–p95）与每分钟请求",
    netFocus: "经过",
    netAllPaths: "全部实测路径",
    netClear: "显示全部",
    netScrub: "时间",
    netPaths: "实测路径 · 站点",
    netSince: "历史累积自",
    netPrivacy: "站点只到城市或省级，坐标取整到 1°；客户以编号集群显示；节点数以区间给出。IP、主机名、节点名和 namespace 不会离开集群。",
  },
  'zh-TW': {
    eyebrow: 'Pillars Cloud',
    heroTitle: '決定工作在哪裡執行，<br>也說明為什麼。',
    heroLead: 'Pillars Cloud 依延遲、健康、容量與資料位置縮小候選節點，再記錄可稽核的調度結果與執行責任。',
    navMap: '地球', navRegions: '覆蓋', navLayers: '分層', navReplay: '回放',
    ctaRegions: '檢查一次調度', ctaJson: '快照 JSON',
    decisionLabel: '代表性調度路徑', constraintLabel: '約束', constraintText: '延遲 · 健康 · 資料位置',
    candidateLabel: '候選節點', candidateText: '符合條件的邊緣與 Worker', placementLabel: '調度結果', placementText: '最近的健康 Worker',
    ownerLabel: '責任邊界', ownerText: 'Pillars 負責調度 · 工作負載方負責觀測',
    motionPause: '暫停路由', motionResume: '繼續路由',
    mobileNodeLabel: '聚焦節點視圖', mobileNodeTitle: '已選擇的 Worker 候選', mobileNodeStatus: '約束檢查通過',
    statNodes: '節點', statRegions: '區域', statReady: '就緒度', statWorkloads: '工作負載',
    regionAll: '全球', regionApac: '亞太', regionEmea: '歐洲與非洲', regionAmericas: '美洲',
    regionsTitle: '節點分布',
    regionsLead: '地球上的每個光點都來自公開快照裡的匿名節點位置，按區域歸類，不暴露 IP、名稱或 namespace。',
    layersTitle: '一張網路，三層分工',
    layersLead: '請求先落到最近的邊緣，控制面挑選執行期，Worker 把結果流回去。',
    layerGateway: '邊緣閘道', layerGatewayText: '靠近使用者的公網入口，在這裡完成 TLS、路由與快取預熱。',
    layerControl: '控制面', layerControlText: '依延遲、負載與資料位置，跨區域調度每一個任務。',
    layerWorker: 'Worker 執行期', layerWorkerText: 'CPU、GPU 與快取節點負責執行工作負載，並把封包流回。',
    replayTitle: '假設一個任務現在到來。',
    replayLead: '選擇任務類型，地球會切換到對應的分發策略。所有軌跡都已雜湊脫敏。',
    scenarioLatency: '低延遲 API', scenarioGpu: 'GPU 推論', scenarioBatch: '批次佇列',
    logTitle: '匿名叢集日誌',
    liveTitle: '核對原始資料',
    liveLead: '頁面上的所有數字都來自每分鐘刷新的匿名公開快照。',
    hudLive: '即時公開快照', hudPreview: '示意節點 · 即時快照暫不可用',
    nodesUnit: '個節點', citiesMore: '更多',

    navNetwork: "網路",
    netTitle: "看得見的穩健網路",
    netLead: "每條弧線都是兩個匿名站點（城市或省級）之間的實測路徑。脈衝依實測延遲傳遞，越密代表請求越多，每個站點依自身流量跳動。可拖動或回放最近 24 小時與 7 天。",
    netP50: "中位延遲 (p50)",
    netP95: "尾端延遲 (p95)",
    netReach: "路徑可達率",
    netRpm: "每分鐘請求",
    netServed: "本小時已處理（估算）",
    netLatest: "最近一小時",
    netLive: "實測 · 已匿名",
    netPreview: "示意資料 · 即時網路快照尚未發布",
    netReplay: "回放",
    netPause: "暫停",
    netNow: "即時",
    net24: "24 小時",
    net7: "7 天",
    netChartLabel: "延遲區間（p50–p95）與每分鐘請求",
    netFocus: "經過",
    netAllPaths: "全部實測路徑",
    netClear: "顯示全部",
    netScrub: "時間",
    netPaths: "實測路徑 · 站點",
    netSince: "歷史累積自",
    netPrivacy: "站點只到城市或省級，座標取整到 1°；客戶以編號叢集顯示；節點數以區間呈現。IP、主機名、節點名與 namespace 不會離開叢集。",
  },
  ja: {
    eyebrow: 'Pillars Cloud',
    heroTitle: 'ワークロードの実行先と、<br>その理由を決める。',
    heroLead: 'Pillars Cloud は遅延、健全性、容量、データ局所性で候補を絞り、監査可能な配置判断と運用責任を記録します。',
    navMap: '地球儀', navRegions: '拠点', navLayers: 'レイヤー', navReplay: 'リプレイ',
    ctaRegions: '配置を確認', ctaJson: 'スナップショット JSON',
    decisionLabel: '代表的な配置パス', constraintLabel: '制約', constraintText: '遅延 · 健全性 · データ局所性',
    candidateLabel: '候補', candidateText: '適格なエッジとワーカーノード', placementLabel: '判断', placementText: '最寄りの健全なワーカー',
    ownerLabel: '責任', ownerText: 'Pillars が配置 · 所有者が監視',
    motionPause: 'ルートを停止', motionResume: 'ルートを再開',
    mobileNodeLabel: 'フォーカスノード表示', mobileNodeTitle: '選択されたワーカー候補', mobileNodeStatus: '制約を通過',
    statNodes: 'ノード', statRegions: 'リージョン', statReady: '準備率', statWorkloads: 'ワークロード',
    regionAll: '全体', regionApac: 'アジア太平洋', regionEmea: '欧州・アフリカ', regionAmericas: '米州',
    regionsTitle: 'ノードの分布',
    regionsLead: '地球儀の光点はすべて公開スナップショットの匿名ノード位置です。IP、名前、namespace は公開しません。',
    layersTitle: 'ひとつのネットワーク、三つの層',
    layersLead: 'リクエストは最寄りのエッジに届き、コントロールプレーンが実行先を選び、ワーカーが結果を返します。',
    layerGateway: 'エッジゲートウェイ', layerGatewayText: 'ユーザーに近い公開入口。TLS、ルーティング、キャッシュの予熱を担います。',
    layerControl: 'コントロールプレーン', layerControlText: '遅延・負荷・データの位置からリージョンをまたいでタスクを割り当てます。',
    layerWorker: 'ワーカー実行環境', layerWorkerText: 'CPU・GPU・キャッシュノードがワークロードを実行し、パケットを返します。',
    replayTitle: 'いまタスクが届いたとしたら。',
    replayLead: 'タスク種別を選ぶと、地球儀がその配置戦略に切り替わります。トレースはハッシュ化済みです。',
    scenarioLatency: '低遅延 API', scenarioGpu: 'GPU 推論', scenarioBatch: 'バッチキュー',
    logTitle: '匿名クラスターログ',
    liveTitle: '元データを確認',
    liveLead: 'このページの数値はすべて、毎分更新される匿名公開スナップショットに基づきます。',
    hudLive: 'ライブ公開スナップショット', hudPreview: '説明用ノード · ライブスナップショット取得不可',
    nodesUnit: 'ノード', citiesMore: 'ほか',

    navNetwork: "ネットワーク",
    netTitle: "動いているのが見えるネットワーク",
    netLead: "弧はすべて、匿名化した都市単位の拠点間で実測した経路です。パルスは実測遅延で進み、密度はリクエスト量を、拠点の鼓動はその拠点のトラフィックを表します。直近 24 時間・7 日間をスクラブ／リプレイできます。",
    netP50: "中央値遅延 (p50)",
    netP95: "テール遅延 (p95)",
    netReach: "経路到達率",
    netRpm: "リクエスト/分",
    netServed: "今時間の処理数（推定）",
    netLatest: "直近 1 時間",
    netLive: "実測・匿名化済み",
    netPreview: "説明用データ · ライブネットワークスナップショット未公開",
    netReplay: "リプレイ",
    netPause: "一時停止",
    netNow: "ライブ",
    net24: "24 時間",
    net7: "7 日間",
    netChartLabel: "遅延帯（p50–p95）と毎分リクエスト",
    netFocus: "経由:",
    netAllPaths: "すべての実測経路",
    netClear: "すべて表示",
    netScrub: "時刻",
    netPaths: "実測経路 · 拠点",
    netSince: "履歴の蓄積開始",
    netPrivacy: "拠点は都市または省単位、座標は 1° に丸めます。顧客は番号付きクラスターとして表示し、ノード数は範囲で示します。IP・ホスト名・ノード名・namespace はクラスター外に出ません。",
  },
};

function uiFor(locale) {
  const base = ui[locale] || ui.en;
  if (ui[locale]) return base;
  // Locales without a dedicated globe copy keep their translated hero line.
  const t = copy[locale];
  return { ...ui.en, heroTitle: htmlEscape(t.heroTitle), heroLead: t.heroLead };
}

function renderPage(locale) {
  const t = copy[locale];
  const u = uiFor(locale);
  const dir = rtlLocales.has(locale) ? 'rtl' : 'ltr';
  const links = [
    { label: u.navMap, href: `/${locale}/#map` },
    { label: u.navNetwork, href: `/${locale}/#network` },
    { label: u.navRegions, href: `/${locale}/#regions` },
    { label: u.navLayers, href: `/${locale}/#layers` },
    { label: u.navReplay, href: `/${locale}/#workflow` },
  ];
  const clientCopy = {
    regionAll: u.regionAll, regionApac: u.regionApac, regionEmea: u.regionEmea, regionAmericas: u.regionAmericas,
    hudLive: u.hudLive, hudPreview: u.hudPreview, nodesUnit: u.nodesUnit, citiesMore: u.citiesMore,
    layer_gateway: u.layerGateway, layer_control: u.layerControl, layer_worker: u.layerWorker,
    motionPause: u.motionPause, motionResume: u.motionResume,
    netLatest: u.netLatest, netLive: u.netLive, netPreview: u.netPreview, netReplay: u.netReplay, netPause: u.netPause,
    netChartLabel: u.netChartLabel, netFocus: u.netFocus, netAllPaths: u.netAllPaths, netSince: u.netSince,
  };
  return `<!doctype html>
<html lang="${htmlEscape(locale)}" dir="${dir}" data-product="${product.id}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${htmlEscape(t.title)}</title>
    <meta name="description" content="${htmlEscape(t.description)}">
    <meta name="theme-color" content="#f7f9fc">
    <meta property="og:url" content="${localeUrl(locale)}">
    <meta property="og:site_name" content="${product.name}">
    <link rel="canonical" href="${localeUrl(locale)}">
    <link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">
    ${alternateLinks()}
    ${faviconLinks()}
    <link rel="stylesheet" href="/styles.css?v=${assetVersion}">
    <link rel="stylesheet" href="${sharedShellAsset('navigator', 're8ch-navigator.css')}">
    <link rel="stylesheet" href="${sharedShellAsset('footer', 're8ch-footer.css')}">
    <script>document.documentElement.dataset.theme = localStorage.getItem('re8ch-product-theme') === 'light' || localStorage.getItem('re8ch-product-theme') === 'dark' ? localStorage.getItem('re8ch-product-theme') : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');</script>
    ${sharedAssetLoader()}
  </head>
  <body data-product="${product.id}">
    <div class="shell">
      <re8ch-navigator product="${product.id}" locale="${locale}" home-href="/${locale}/" links='${jsonAttr(links)}' language-options='${jsonAttr(languageOptions())}' language-mode="available" extra-actions='${jsonAttr([])}'></re8ch-navigator>
      <main data-live-root data-endpoint="${product.endpoint}" data-copy="${jsonAttr(clientCopy)}">
        <section class="hero" id="map">
          <div class="hero-grid">
            <div class="hero-copy">
              <p class="eyebrow"><img class="product-mark" src="/brand-icon.png" alt="">${htmlEscape(u.eyebrow)}</p>
              <h1>${u.heroTitle}</h1>
              <p class="lead">${htmlEscape(u.heroLead)}</p>
              <div class="hero-actions">
                <a class="button primary" href="#workflow">${htmlEscape(u.ctaRegions)}</a>
                <a class="button" href="${product.endpoint}">${htmlEscape(u.ctaJson)}</a>
              </div>
              <div class="decision-card" aria-label="${htmlEscape(u.decisionLabel)}">
                <small>${htmlEscape(u.decisionLabel)}</small>
                <ol>
                  <li><span>${htmlEscape(u.constraintLabel)}</span><strong>${htmlEscape(u.constraintText)}</strong></li>
                  <li><span>${htmlEscape(u.candidateLabel)}</span><strong>${htmlEscape(u.candidateText)}</strong></li>
                  <li><span>${htmlEscape(u.placementLabel)}</span><strong>${htmlEscape(u.placementText)}</strong></li>
                </ol>
                <p><span>${htmlEscape(u.ownerLabel)}</span><strong>${htmlEscape(u.ownerText)}</strong></p>
              </div>
              <dl class="stat-row">
                <div><dt>${htmlEscape(u.statNodes)}</dt><dd data-stat="nodes">--</dd></div>
                <div><dt>${htmlEscape(u.statRegions)}</dt><dd data-stat="regions">--</dd></div>
                <div><dt>${htmlEscape(u.statReady)}</dt><dd data-live-percent="quality.readiness">--</dd></div>
                <div><dt>${htmlEscape(u.statWorkloads)}</dt><dd data-live-value="summary.workloads">--</dd></div>
              </dl>
            </div>
            <div class="globe-stage" data-simulation="cluster">
              <div class="globe-frame">
                <div class="orbit orbit-a" aria-hidden="true"></div>
                <div class="orbit orbit-b" aria-hidden="true"></div>
                <div class="globe-map" role="img" aria-label="${locale.startsWith('zh') ? '可拖动旋转的全球集群地球' : 'Draggable globe of RE8CH cluster nodes'}"></div>
              </div>
              <div class="globe-hud">
                <span class="hud-source"><i class="live-dot" aria-hidden="true"></i><span data-map-source>--</span></span>
                <span data-map-selected></span>
                <button class="route-toggle" type="button" data-motion-toggle aria-pressed="false">${htmlEscape(u.motionPause)}</button>
              </div>
              <article class="mobile-node-card">
                <small>${htmlEscape(u.mobileNodeLabel)}</small>
                <strong>${htmlEscape(u.mobileNodeTitle)}</strong>
                <span><i class="role-dot" aria-hidden="true"></i>${htmlEscape(u.mobileNodeStatus)}</span>
                <p>${htmlEscape(u.placementText)}</p>
              </article>
              <div class="region-switch" role="group" aria-label="${htmlEscape(u.statRegions)}">
                <button type="button" class="active" data-region="all">${htmlEscape(u.regionAll)}</button>
                <button type="button" data-region="apac">${htmlEscape(u.regionApac)}</button>
                <button type="button" data-region="emea">${htmlEscape(u.regionEmea)}</button>
                <button type="button" data-region="americas">${htmlEscape(u.regionAmericas)}</button>
              </div>
            </div>
          </div>
        </section>

        <section class="section network" id="network" data-network-root data-endpoint="/api/public/network.json">
          <div class="wrap">
            <header class="section-head"><h2>${htmlEscape(u.netTitle)}</h2><p>${htmlEscape(u.netLead)}</p></header>
            <div class="net-toolbar">
              <span class="hud-source"><i class="live-dot" aria-hidden="true"></i><span data-net-source>--</span></span>
              <span class="net-when" data-net-when>--</span>
              <span class="net-since" data-net-since hidden></span>
              <div class="net-controls" role="group">
                <button type="button" class="chip active" data-net-live>${htmlEscape(u.netNow)}</button>
                <button type="button" class="chip" data-net-play>${htmlEscape(u.netReplay)}</button>
                <button type="button" class="chip active" data-net-range="24">${htmlEscape(u.net24)}</button>
                <button type="button" class="chip" data-net-range="168">${htmlEscape(u.net7)}</button>
              </div>
            </div>
            <dl class="net-kpis">
              <div><dt>${htmlEscape(u.netP50)}</dt><dd data-net="p50">--</dd></div>
              <div><dt>${htmlEscape(u.netP95)}</dt><dd data-net="p95">--</dd></div>
              <div><dt>${htmlEscape(u.netReach)}</dt><dd data-net="reach">--</dd></div>
              <div data-net-needs="rpm"><dt>${htmlEscape(u.netRpm)}</dt><dd data-net="rpm">--</dd></div>
              <div class="served" data-net-needs="rpm"><dt>${htmlEscape(u.netServed)}</dt><dd data-net="served">--</dd></div>
              <div data-net-needs="no-rpm" hidden><dt>${htmlEscape(u.netPaths)}</dt><dd data-net="paths">--</dd></div>
            </dl>
            <div class="panel net-chart" data-net-chart></div>
            <label class="net-scrub"><span>${htmlEscape(u.netScrub)}</span><input type="range" min="0" max="0" value="0" data-net-scrub></label>
            <div class="panel net-paths">
              <div class="net-paths-head"><strong data-net-focus>${htmlEscape(u.netAllPaths)}</strong><button type="button" class="chip" data-net-clear hidden>${htmlEscape(u.netClear)}</button></div>
              <ol class="net-links" data-net-links></ol>
            </div>
            <p class="net-privacy">${htmlEscape(u.netPrivacy)}</p>
          </div>
        </section>

        <section class="section" id="regions">
          <div class="wrap">
            <header class="section-head"><h2>${htmlEscape(u.regionsTitle)}</h2><p>${htmlEscape(u.regionsLead)}</p></header>
            <div class="region-grid" data-region-list></div>
          </div>
        </section>

        <section class="section" id="layers">
          <div class="wrap">
            <header class="section-head"><h2>${htmlEscape(u.layersTitle)}</h2><p>${htmlEscape(u.layersLead)}</p></header>
            <ol class="layer-row">
              <li class="layer-card" data-role="gateway"><span class="layer-step">01</span><h3><i class="role-dot"></i>${htmlEscape(u.layerGateway)}</h3><p>${htmlEscape(u.layerGatewayText)}</p><strong data-role-count="gateway">--</strong></li>
              <li class="layer-card" data-role="control"><span class="layer-step">02</span><h3><i class="role-dot"></i>${htmlEscape(u.layerControl)}</h3><p>${htmlEscape(u.layerControlText)}</p><strong data-role-count="control">--</strong></li>
              <li class="layer-card" data-role="worker"><span class="layer-step">03</span><h3><i class="role-dot"></i>${htmlEscape(u.layerWorker)}</h3><p>${htmlEscape(u.layerWorkerText)}</p><strong data-role-count="worker">--</strong></li>
            </ol>
          </div>
        </section>

        <section class="section" id="workflow">
          <div class="wrap replay">
            <article class="panel replay-main">
              <h2>${htmlEscape(u.replayTitle)}</h2>
              <p>${htmlEscape(u.replayLead)}</p>
              <div class="scenario-controls">
                <button class="scenario-button active" type="button" data-scenario="latency">${htmlEscape(u.scenarioLatency)}</button>
                <button class="scenario-button" type="button" data-scenario="gpu">${htmlEscape(u.scenarioGpu)}</button>
                <button class="scenario-button" type="button" data-scenario="batch">${htmlEscape(u.scenarioBatch)}</button>
              </div>
              <div class="trace-head"><strong data-event-title>Task trace</strong><span data-event-detail>Loading snapshot</span></div>
              <div class="trace-stack" data-trace-stack></div>
              <div class="trace-table" data-trace-table></div>
            </article>
            <aside class="panel log-window" aria-label="${htmlEscape(u.logTitle)}">
              <div class="log-head"><span>${htmlEscape(u.logTitle)}</span><small data-map-packets>-- packets</small></div>
              <div class="log-stream" data-log-stream></div>
            </aside>
          </div>
        </section>

        <section class="section" id="live">
          <div class="wrap">
            <article class="panel live-cta">
              <div><h2>${htmlEscape(u.liveTitle)}</h2><p>${htmlEscape(u.liveLead)}</p></div>
              <a class="button primary" href="${product.endpoint}">${htmlEscape(t.json)}</a>
            </article>
          </div>
        </section>
      </main>
      <re8ch-footer active-product="${product.id}" locale="${locale}" language-options='${jsonAttr(languageOptions())}' language-mode="available" brand-logo="${brandAssetsBaseUrl}/SVG/logo.svg"></re8ch-footer>
    </div>
    <script src="/client.js?v=${assetVersion}" defer></script>
    <script src="/live-data.js?v=${assetVersion}" defer></script>
    <script src="/globe.gl.min.js?v=${assetVersion}" defer></script>
    <script src="/simulation.js?v=${assetVersion}" defer></script>
    <script src="/network.js?v=${assetVersion}" defer></script>
  </body>
</html>`;
}

function renderAccountPage(locale) {
  const t = copy[locale];
  const dir = rtlLocales.has(locale) ? 'rtl' : 'ltr';
  const links = [
    { label: t.nav[0], href: `/${locale}/#map` },
  ];
  return `<!doctype html>
<html lang="${htmlEscape(locale)}" dir="${dir}" data-product="${product.id}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Account | ${product.name}</title>
    <meta name="description" content="Shared RE8CH login and service link status for ${product.name}.">
    <meta name="theme-color" content="#06101c">
    <link rel="canonical" href="${accountUrl(locale)}">
    <link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">
    ${alternateLinks('account/')}
    ${faviconLinks()}
    <link rel="stylesheet" href="${sharedShellAsset('navigator', 're8ch-navigator.css')}">
    <link rel="stylesheet" href="${sharedShellAsset('footer', 're8ch-footer.css')}">
    ${sharedAssetLoader()}
    <style>:root{color-scheme:light;--ink:#06101f;--muted:#56647a;--line:#dce4ef;--soft:#f6f8fb;--paper:#fff;--accent:${product.accent}}*{box-sizing:border-box}body{margin:0;background:var(--soft);color:var(--ink);font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:0}.shell{min-height:100svh}.account{margin:0 auto;max-width:1040px;padding:clamp(84px,10vw,126px) clamp(18px,5vw,56px) 48px}.eyebrow{color:var(--accent);font-size:13px;font-weight:950;text-transform:uppercase}h1{font-size:clamp(42px,7vw,78px);line-height:.95;margin:16px 0}.lead{color:#26354a;font-size:clamp(19px,2.5vw,26px);font-weight:800;line-height:1.25;max-width:760px}.grid{display:grid;gap:16px;grid-template-columns:minmax(0,1.05fr) minmax(280px,.95fr);margin-top:30px}.card{background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:22px}.card h2{font-size:22px;margin:0 0 14px}.kv{display:grid;gap:10px}.kv div{border-top:1px solid var(--line);display:grid;gap:4px;padding-top:10px}.kv span{color:var(--muted);font-size:12px;font-weight:900;text-transform:uppercase}.kv strong{font-size:16px;overflow-wrap:anywhere}.button{align-items:center;border:1px solid var(--line);border-radius:8px;color:var(--ink);display:inline-flex;font-weight:900;justify-content:center;min-height:44px;padding:0 16px;text-decoration:none}.primary{background:var(--ink);border-color:var(--ink);color:#fff}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.hidden{display:none}.status{background:#edf9f2;border:1px solid #bfe8cd;border-radius:8px;color:#14532d;font-weight:900;margin-top:16px;padding:12px 14px}@media(max-width:820px){.grid{grid-template-columns:1fr}}</style>
  </head>
  <body>
    <div class="shell">
      <re8ch-navigator product="${product.id}" locale="${locale}" home-href="/${locale}/" links='${jsonAttr(links)}' language-options='${jsonAttr(languageOptions('account/'))}' language-mode="available" extra-actions='${jsonAttr([{ label: 'Sign in', href: authStartUrl(locale) }])}'></re8ch-navigator>
      <main class="account">
        <p class="eyebrow">RE8CH Account</p>
        <h1>${product.name} account</h1>
        <p class="lead">Use one RE8CH login across product sites. ${product.name} uses this identity for operational access and service-scoped permissions.</p>
        <div class="grid">
          <section class="card">
            <h2>Identity</h2>
            <div class="kv">
              <div><span>Status</span><strong data-auth-status>Checking session</strong></div>
              <div><span>Email</span><strong data-auth-email>--</strong></div>
              <div><span>Name</span><strong data-auth-name>--</strong></div>
              <div><span>Provider</span><strong data-auth-provider>--</strong></div>
              <div><span>Subject</span><strong data-auth-subject>--</strong></div>
            </div>
            <div class="actions">
              <a class="button primary" data-auth-login href="${authStartUrl(locale)}">Sign in with RE8CH</a>
              <button class="button hidden" data-auth-logout type="button">Sign out</button>
            </div>
          </section>
          <aside class="card">
            <h2>Service Link</h2>
            <div class="kv">
              <div><span>Service</span><strong>${product.id}</strong></div>
              <div><span>Data Plane</span><strong>Public cluster snapshots stay anonymous</strong></div>
              <div><span>Access Scope</span><strong>Operational identity, support, and future service requests</strong></div>
            </div>
            <p class="status">This account is shared at the identity layer. Product data remains service-local.</p>
          </aside>
        </div>
      </main>
      <re8ch-footer active-product="${product.id}" locale="${locale}" language-options='${jsonAttr(languageOptions('account/'))}' language-mode="available" brand-logo="${brandAssetsBaseUrl}/SVG/logo.svg"></re8ch-footer>
    </div>
    <script>${accountAuthScript()}</script>
  </body>
</html>`;
}

function renderIndex() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="0; url=/en/"><title>${product.name}</title><link rel="canonical" href="${localeUrl('en')}"><link rel="sitemap" type="application/xml" title="Sitemap" href="${siteUrl}/sitemap.xml">${alternateLinks()}${faviconLinks()}</head><body><p><a href="/en/">${product.name}</a></p></body></html>`;
}

function renderSitemap() {
  const urls = [];
  for (const path of ['', 'account/']) {
    const alternates = [
      ...languages.map(([code]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${localeUrl(code, path)}"/>`),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${localeUrl('en', path)}"/>`,
    ].join('\n');
    for (const [code] of languages) {
      urls.push(`  <url>\n    <loc>${localeUrl(code, path)}</loc>\n${alternates}\n    <changefreq>weekly</changefreq>\n    <priority>${path ? '0.6' : code === 'en' ? '0.9' : '0.8'}</priority>\n  </url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset\n  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n  xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>`;
}

rmSync(outputDir, { recursive: true, force: true });
mkdirSync(outputDir, { recursive: true });
for (const file of ['styles.css', 'client.js', 'live-data.js', 'simulation.js', 'globe.gl.min.js', 'land-dots.json', 'network.js', 'network-preview.json', '_worker.js', '_headers', 'brand-icon.png', 'favicon.ico', 'favicon-32x32.png', 'apple-touch-icon.png']) {
  const source = join(sourceDir, file);
  if (existsSync(source)) copyFileSync(source, join(outputDir, file));
}
const analyticsSource = isChina
  ? ''
  : readFileSync(join(sourceDir, 'analytics.js'), 'utf8')
    .replace('__RE8CH_ANALYTICS_CONFIG__', JSON.stringify(analyticsConfig));
writeFileSync(join(outputDir, 'client.js'), `${readFileSync(join(sourceDir, 'client.js'), 'utf8')}\n${analyticsSource}\n`);
writeFileSync(join(outputDir, 'index.html'), renderIndex());
writeFileSync(join(outputDir, '_redirects'), `/ /en/ 302\n`);
writeFileSync(join(outputDir, '404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Not found · Pillars Cloud</title><h1>Not found</h1><p>The requested Pillars Cloud page does not exist.</p></html>\n');
writeFileSync(join(outputDir, 'llms.txt'), `# Pillars Cloud\n\n> Cluster and cloud service operations from RE8CH.\n\n- Website: ${siteUrl}/en/\n- Product status: Public product information; operational access requires authorization.\n`);
writeFileSync(join(outputDir, 'sitemap.xml'), renderSitemap());
writeFileSync(join(outputDir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`);
writeFileSync(join(outputDir, `${indexNowKey}.txt`), `${indexNowKey}\n`);
for (const [locale] of languages) {
  const localeDir = join(outputDir, locale);
  mkdirSync(localeDir, { recursive: true });
  writeFileSync(join(localeDir, 'index.html'), renderPage(locale));
  const accountDir = join(localeDir, 'account');
  mkdirSync(accountDir, { recursive: true });
  writeFileSync(join(accountDir, 'index.html'), renderAccountPage(locale));
}

console.log(`Built ${languages.length} localized ${product.name} pages into ${outputDir}`);
