// The header and footer of every page. They belong to this site and load nothing from
// elsewhere. src/shell.js fills in who is signed in.
import { myRelease } from './my-page.mjs';

const words = {
  // sign in, sign out, menu, language, signed out, network silent, sign out at the identity service too
  en: ['Sign in', 'Sign out', 'Menu', 'Language', 'Signed out in every tab.', 'This browser is signed out, but your network did not answer. The session there ends by itself within 12 hours.', 'Also sign out at {name}'],
  'zh-CN': ['登录', '退出', '菜单', '语言', '已退出，所有标签页都已生效。', '这个浏览器已退出，但你的网络没有应答。那边的会话最迟在 12 小时内自动失效。', '也从 {name} 退出'],
  'zh-TW': ['登入', '登出', '選單', '語言', '已登出，所有分頁都已生效。', '這個瀏覽器已登出，但你的網路沒有回應。那邊的工作階段最遲在 12 小時內自動失效。', '也從 {name} 登出'],
  es: ['Iniciar sesión', 'Cerrar sesión', 'Menú', 'Idioma', 'Sesión cerrada en todas las pestañas.', 'La sesión se cerró en este navegador, pero tu red no respondió. Allí terminará sola en 12 horas como máximo.', 'Cerrar también la sesión en {name}'],
  ar: ['تسجيل الدخول', 'تسجيل الخروج', 'القائمة', 'اللغة', 'تم تسجيل الخروج في كل علامات التبويب.', 'تم تسجيل الخروج من هذا المتصفح، لكن شبكتك لم تستجب. ستنتهي الجلسة هناك تلقائيًا خلال 12 ساعة.', 'تسجيل الخروج من {name} أيضًا'],
  hi: ['साइन इन', 'साइन आउट', 'मेनू', 'भाषा', 'सभी टैब में साइन आउट हो गया।', 'इस ब्राउज़र में साइन आउट हो गया, लेकिन आपके नेटवर्क ने जवाब नहीं दिया। वहाँ का सत्र 12 घंटे के भीतर अपने आप खत्म हो जाएगा।', '{name} से भी साइन आउट करें'],
  'pt-BR': ['Entrar', 'Sair', 'Menu', 'Idioma', 'Você saiu em todas as abas.', 'Você saiu neste navegador, mas sua rede não respondeu. A sessão lá termina sozinha em até 12 horas.', 'Sair também de {name}'],
  bn: ['সাইন ইন', 'সাইন আউট', 'মেনু', 'ভাষা', 'সব ট্যাবে সাইন আউট হয়েছে।', 'এই ব্রাউজারে সাইন আউট হয়েছে, কিন্তু আপনার নেটওয়ার্ক সাড়া দেয়নি। সেখানকার সেশন ১২ ঘণ্টার মধ্যে নিজে থেকেই শেষ হবে।', '{name} থেকেও সাইন আউট করুন'],
  ru: ['Войти', 'Выйти', 'Меню', 'Язык', 'Вы вышли во всех вкладках.', 'В этом браузере вы вышли, но ваша сеть не ответила. Сеанс там завершится сам не позднее чем через 12 часов.', 'Выйти и на {name}'],
  ja: ['ログイン', 'ログアウト', 'メニュー', '言語', 'すべてのタブでログアウトしました。', 'このブラウザーではログアウトしましたが、ネットワークが応答しませんでした。そちらのセッションは 12 時間以内に自動で終了します。', '{name} からもログアウト'],
  fr: ['Se connecter', 'Se déconnecter', 'Menu', 'Langue', 'Vous êtes déconnecté dans tous les onglets.', "Ce navigateur est déconnecté, mais votre réseau n'a pas répondu. La session y prendra fin d'elle-même sous 12 heures.", 'Se déconnecter aussi de {name}'],
  de: ['Anmelden', 'Abmelden', 'Menü', 'Sprache', 'In allen Tabs abgemeldet.', 'Dieser Browser ist abgemeldet, aber dein Netzwerk hat nicht geantwortet. Die Sitzung dort endet spätestens in 12 Stunden von selbst.', 'Auch bei {name} abmelden'],
  ko: ['로그인', '로그아웃', '메뉴', '언어', '모든 탭에서 로그아웃되었습니다.', '이 브라우저에서는 로그아웃되었지만 네트워크가 응답하지 않았습니다. 그쪽 세션은 12시간 안에 자동으로 끝납니다.', '{name}에서도 로그아웃'],
  id: ['Masuk', 'Keluar', 'Menu', 'Bahasa', 'Anda sudah keluar di semua tab.', 'Browser ini sudah keluar, tetapi jaringan Anda tidak menjawab. Sesi di sana berakhir sendiri dalam 12 jam.', 'Keluar juga dari {name}'],
  tr: ['Oturum aç', 'Oturumu kapat', 'Menü', 'Dil', 'Tüm sekmelerde oturum kapatıldı.', 'Bu tarayıcıda oturum kapatıldı, ancak ağınız yanıt vermedi. Oradaki oturum en geç 12 saat içinde kendiliğinden sona erer.', '{name} oturumunu da kapat'],
  vi: ['Đăng nhập', 'Đăng xuất', 'Menu', 'Ngôn ngữ', 'Đã đăng xuất ở mọi thẻ.', 'Trình duyệt này đã đăng xuất, nhưng mạng của bạn không trả lời. Phiên ở đó sẽ tự kết thúc trong vòng 12 giờ.', 'Đăng xuất cả ở {name}'],
  it: ['Accedi', 'Esci', 'Menu', 'Lingua', 'Uscita effettuata in tutte le schede.', 'Sei uscito da questo browser, ma la tua rete non ha risposto. Lì la sessione termina da sola entro 12 ore.', 'Esci anche da {name}'],
  fa: ['ورود', 'خروج', 'منو', 'زبان', 'در همهٔ زبانه‌ها خارج شدید.', 'در این مرورگر خارج شدید، اما شبکهٔ شما پاسخ نداد. نشست آنجا حداکثر تا ۱۲ ساعت دیگر خودبه‌خود پایان می‌یابد.', 'خروج از {name} نیز'],
  ur: ['سائن ان', 'سائن آؤٹ', 'مینو', 'زبان', 'تمام ٹیبز میں سائن آؤٹ ہو گیا۔', 'اس براؤزر میں سائن آؤٹ ہو گیا، لیکن آپ کے نیٹ ورک نے جواب نہیں دیا۔ وہاں کا سیشن 12 گھنٹوں کے اندر خود ختم ہو جائے گا۔', '{name} سے بھی سائن آؤٹ کریں'],
  th: ['เข้าสู่ระบบ', 'ออกจากระบบ', 'เมนู', 'ภาษา', 'ออกจากระบบในทุกแท็บแล้ว', 'เบราว์เซอร์นี้ออกจากระบบแล้ว แต่เครือข่ายของคุณไม่ตอบ เซสชันที่นั่นจะสิ้นสุดเองภายใน 12 ชั่วโมง', 'ออกจากระบบที่ {name} ด้วย'],
  pl: ['Zaloguj się', 'Wyloguj się', 'Menu', 'Język', 'Wylogowano we wszystkich kartach.', 'Ta przeglądarka jest wylogowana, ale Twoja sieć nie odpowiedziała. Sesja tam zakończy się sama w ciągu 12 godzin.', 'Wyloguj się też z {name}'],
  nl: ['Inloggen', 'Uitloggen', 'Menu', 'Taal', 'Uitgelogd in alle tabbladen.', 'Deze browser is uitgelogd, maar je netwerk gaf geen antwoord. De sessie daar eindigt vanzelf binnen 12 uur.', 'Ook uitloggen bij {name}'],
  sw: ['Ingia', 'Toka', 'Menyu', 'Lugha', 'Umetoka kwenye vichupo vyote.', 'Umetoka kwenye kivinjari hiki, lakini mtandao wako haukujibu. Kipindi kule kitaisha chenyewe ndani ya saa 12.', 'Toka pia kwenye {name}'],
  ms: ['Log masuk', 'Log keluar', 'Menu', 'Bahasa', 'Telah log keluar dalam semua tab.', 'Pelayar ini telah log keluar, tetapi rangkaian anda tidak menjawab. Sesi di sana tamat sendiri dalam masa 12 jam.', 'Log keluar dari {name} juga'],
  fil: ['Mag-sign in', 'Mag-sign out', 'Menu', 'Wika', 'Naka-sign out na sa lahat ng tab.', 'Naka-sign out na ang browser na ito, pero hindi sumagot ang network mo. Kusang matatapos ang session doon sa loob ng 12 oras.', 'Mag-sign out din sa {name}'],
  uk: ['Увійти', 'Вийти', 'Меню', 'Мова', 'Ви вийшли в усіх вкладках.', 'У цьому браузері ви вийшли, але ваша мережа не відповіла. Сеанс там завершиться сам щонайпізніше за 12 годин.', 'Вийти також на {name}'],
  he: ['כניסה', 'יציאה', 'תפריט', 'שפה', 'יצאת בכל הלשוניות.', 'יצאת בדפדפן הזה, אבל הרשת שלך לא ענתה. ההפעלה שם תסתיים מעצמה בתוך 12 שעות.', 'יציאה גם מ־{name}'],
};
export const shellLocales = Object.keys(words);
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const icon = (path) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
const globe = icon('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3.5 9.5h17M3.5 14.5h17M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18');
const bars = icon('M4 8h16M4 16h16');

// Only pilrs.org can sign people in, because networks accept it by its address. The
// same pages on other hosts lead there.
export const signInPage = (site, locale) => `${site}/my/#lang=${locale}&home=/${locale}/`;

export const shellAssets = (version) => `<link rel="stylesheet" href="/shell.css?v=${version}">
    <script src="/my/session.js?v=${myRelease.version}" defer></script>
    <script src="/shell.js?v=${version}" defer></script>`;

// links: [{ label, href, minor }]. Minor ones are only in the menu of narrow windows.
// journal/journal.py takes the header and footer from the home page, between the comments.
export function renderHeader(locale, { name, links, languages, site }) {
  const [signIn, signOut, menu, language, done, silent, also] = words[locale];
  return `<!--head--><a class="skip" href="#content">${escape(name)} ↓</a>
    <header class="site-head" data-shell data-done="${escape(done)}" data-silent="${escape(silent)}" data-also="${escape(also)}">
      <a class="brand" href="/${locale}/"><img src="/brand-icon.png" alt="" width="28" height="28"><b>${escape(name)}</b></a>
      <nav id="site-menu" aria-label="${escape(menu)}">${links.map(({ label, href, minor }) => `<a${minor ? ' class="minor"' : ''} href="${escape(href)}">${escape(label)}</a>`).join('')}</nav>
      <span class="account"><a class="who" data-who hidden dir="auto"></a><a class="sign" data-in href="${escape(signInPage(site, locale))}">${escape(signIn)}</a><button class="sign" type="button" data-out hidden>${escape(signOut)}</button></span>
      ${languages.length ? `<details class="langs"><summary aria-label="${escape(language)}" title="${escape(language)}">${globe}</summary><div>${languages.map(({ value, label, href }) => `<a lang="${value}" hreflang="${value}" href="${href}"${value === locale ? ' aria-current="true"' : ''}>${escape(label)}</a>`).join('')}</div></details>` : ''}
      <button class="site-burger" type="button" data-menu aria-expanded="false" aria-controls="site-menu" aria-label="${escape(menu)}">${bars}</button>
      <p class="said" role="status" data-said hidden></p>
    </header><span id="content"></span><!--/head-->`;
}

export function renderFooter(locale, { name, links }) {
  return `<!--foot--><footer class="site-foot"><b>${escape(name)}</b>${links.map(({ label, href }) => `<a href="${escape(href)}">${escape(label)}</a>`).join('')}</footer><!--/foot-->`;
}
