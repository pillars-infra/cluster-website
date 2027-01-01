// The page for private questions, also for pbedge.org, amocls.org and advfab.org, which
// link to it with ?site=HOST&page=PATH. edge/inquiry.mjs takes the answers.
export const contactPath = 'contact/';
export const contactLocales = ['en', 'zh-CN'];
const discussions = 'https://github.com/pillars-infra/network-gitops/discussions';

const copy = {
  en: {
    title: 'Talk to us',
    description: 'Ask the Pillars Cloud team a private question about Pillars Cloud, Public Edge, Among Clusters or AdvFab.',
    lead: 'Tell us what you want to run, connect or buy. We reply by email.',
    email: 'Your email',
    message: 'What do you need?',
    secrets: 'Please leave out passwords, keys and customer data.',
    consent: 'You may keep my email, my question and the page I came from to answer me. No newsletter.',
    who: 'Your message goes to Reachieve LLC, the publisher of Pillars, and is kept in HubSpot.',
    send: 'Send',
    sending: 'Sending…',
    received: 'Your question has arrived. We will reply by email.',
    failed: 'Your question did not get through. Please check it and send it again.',
    public: 'Ask in public on GitHub instead',
  },
  'zh-CN': {
    title: '联系我们',
    description: '私下咨询 Pillars Cloud、Public Edge、Among Clusters 或 AdvFab。',
    lead: '告诉我们你想运行、连接或采购什么，我们会用邮件回复。',
    email: '你的邮箱',
    message: '你需要什么？',
    secrets: '请不要填写密码、密钥或客户资料。',
    consent: '同意保存我的邮箱、问题和来源页面，仅用于回复我，不发送营销邮件。',
    who: '内容会发给 Pillars 的发布者 Reachieve LLC，并保存在 HubSpot。',
    send: '发送',
    sending: '正在发送…',
    received: '已收到你的问题，我们会用邮件回复。',
    failed: '没有发送成功。请检查内容后再发一次。',
    public: '也可以在 GitHub 上公开提问',
  },
};

export const contactText = (locale) => copy[locale];

// Without the script the browser sends the form itself and comes back to #received or #failed.
export function renderContactMain(locale, e, version) {
  const t = copy[locale];
  return `<main class="plain contact"><div>
      <h1>${e(t.title)}</h1>
      <p class="lede">${e(t.lead)}</p>
      <p class="result" id="received" role="status" tabindex="-1">${e(t.received)}</p>
      <p class="result" id="failed" role="alert" tabindex="-1">${e(t.failed)}</p>
      <form method="post" data-sending="${e(t.sending)}">
        <label for="email">${e(t.email)}</label>
        <input id="email" name="email" type="email" required maxlength="254" autocomplete="email">
        <label for="message">${e(t.message)}</label>
        <textarea id="message" name="message" rows="6" required minlength="3" maxlength="2900" aria-describedby="secrets"></textarea>
        <small id="secrets">${e(t.secrets)}</small>
        <input name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" hidden>
        <label class="agree"><input name="consent" type="checkbox" value="yes" required> ${e(t.consent)}</label>
        <small>${e(t.who)}</small>
        <button class="get">${e(t.send)}</button>
      </form>
      <nav><a href="${discussions}">${e(t.public)}</a></nav>
    </div></main>
    <script src="/contact.js?v=${version}" defer></script>`;
}
