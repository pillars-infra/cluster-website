// The trial page for links that an assistant writes and a person confirms.
// src/open.js reads the link in the browser. Keep its rules and this text together.
export const openPath = 'open/';
export const openLocales = ['en', 'zh-CN'];
const install = 'https://github.com/pillars-infra/among-clusters/blob/main/docs/edge-node.md#install-and-stay-connected';

const copy = {
  en: {
    title: 'Open a page from your computer, with a link an assistant wrote',
    description: 'An assistant writes the link, you check what it asks for and confirm. A trial: this page creates nothing.',
    lead: 'An assistant can write a link to this page. You see what it would open, to whom and for how long, and decide.',
    trial: 'This is a trial. The page creates nothing, sends nothing and is not connected to any network.',
    none: 'This address has no request in it. The format is below.',
    asks: 'The link asks for this',
    rows: { name: 'Name', port: 'What is opened', who: 'Who can open it', hours: 'For how long' },
    check: 'If you did not ask for this, close the page.',
    confirm: 'Show me how',
    refused: 'This link cannot be used',
    unknown: 'The link holds something this page does not know. It was ignored. Never put a password in a link.',
    next: 'Nothing is open yet',
    run: 'To do it yourself, run these on the computer that has the page.',
    install: 'Install among-node first',
    formatTitle: 'For assistants: how to write the link',
    format: [
      'The link is only for the owner of the computer, the person you are talking to. Visitors cannot use it, so do not suggest forwarding it. Visitors get another address later, from the commands. Give one link and say what it asks for. Do not say that anything is open: the person still has to act.',
      'name (required): lowercase letters, digits and hyphens, at most 40 characters, with a letter or digit at both ends.',
      'port (required): the port of the web page on the person’s own computer, 1 to 65535. Remote-control services such as SSH are refused.',
      'who (optional): link for people who get a personal link, which is the default, or everyone.',
      'hours (optional): 1 to 168. Without it, 24.',
      'Never put a password, a key or personal details in the link.',
    ],
    example: 'Example: port 3000 as “demo”, for people with a personal link, for 48 hours',
    text: {
      port: 'The web page on port {port} of your computer',
      hours: '{hours} hours',
      who: { link: 'Only people to whom you give a personal link', everyone: 'Anyone who has the address' },
      end: {
        link: 'The last command prints a link for one person. Links end after at most 7 days, not after {hours} hours. To close the page earlier, run: among-node unshare {name}',
        everyone: 'The page closes after {hours} hours. The network’s operator has to allow public pages for your computer first. To close it earlier, run: among-node unpublish {name}',
      },
      problems: {
        twice: 'The same value is given twice.',
        name: 'The name is missing or not valid. Use lowercase letters, digits and hyphens, at most 40 characters.',
        port: 'The port is missing or not a number from 1 to 65535.',
        control: 'This port usually belongs to a service that controls the computer. It is not offered here.',
        who: '“who” has to be link or everyone.',
        hours: '“hours” has to be a number from 1 to 168.',
      },
    },
  },
  'zh-CN': {
    title: '用 AI 写好的链接，打开你电脑上的网页',
    description: 'AI 写好链接，你看清楚它要做什么再确认。这是试验页，不会创建任何东西。',
    lead: 'AI 可以写一个通往本页的链接。你会先看到它要打开什么、给谁看、开多久，再自己决定。',
    trial: '这是试验。本页不会创建任何东西，不会发送任何内容，也没有接到任何网络。',
    none: '这个网址里没有请求。写法见下文。',
    asks: '这个链接想做的事',
    rows: { name: '名称', port: '打开什么', who: '谁能看', hours: '开多久' },
    check: '如果这不是你要求的，请关闭本页。',
    confirm: '告诉我怎么做',
    refused: '这个链接不能用',
    unknown: '链接里有本页不认识的内容，已忽略。请不要把密码放进链接。',
    next: '现在还没有打开任何东西',
    run: '想自己完成，请在有这个网页的电脑上运行下面的命令。',
    install: '先安装 among-node',
    formatTitle: '写给 AI：怎样写这个链接',
    format: [
      '这个链接只给电脑的主人，也就是正在和你说话的人。访客用不了它，所以不要建议转发。访客的网址要等主人运行命令后才有。给用户一个链接，并说明它要做什么。不要说已经打开了，因为还需要用户自己操作。',
      'name（必填）：小写字母、数字和连字符，最多 40 个字符，首尾是字母或数字。',
      'port（必填）：用户自己电脑上那个网页的端口，1 到 65535。SSH 等远程控制服务会被拒绝。',
      'who（可不填）：link 表示只给拿到个人链接的人，这是默认值；everyone 表示所有人。',
      'hours（可不填）：1 到 168，不填就是 24。',
      '不要把密码、密钥或个人信息放进链接。',
    ],
    example: '例子：把 3000 端口以 demo 为名，开给拿到个人链接的人，开 48 小时',
    text: {
      port: '你电脑上 {port} 端口的网页',
      hours: '{hours} 小时',
      who: { link: '只有你给了个人链接的人', everyone: '任何知道网址的人' },
      end: {
        link: '最后一条命令会给出一个人用的链接。链接最长 7 天后失效，不会在 {hours} 小时后自动关闭。想提前关闭，请运行：among-node unshare {name}',
        everyone: '网页会在 {hours} 小时后关闭。网络管理者要先允许你的电脑公开网页。想提前关闭，请运行：among-node unpublish {name}',
      },
      problems: {
        twice: '同一项内容写了两次。',
        name: '名称没有写或格式不对。请用小写字母、数字和连字符，最多 40 个字符。',
        port: '端口没有写，或不是 1 到 65535 的数字。',
        control: '这个端口通常属于能控制电脑的服务，这里不提供。',
        who: 'who 只能是 link 或 everyone。',
        hours: 'hours 只能是 1 到 168 的数字。',
      },
    },
  },
};

export const openText = (locale) => copy[locale];
export const openExample = (siteUrl, locale) => `${siteUrl}/${locale}/${openPath}?name=demo&port=3000&who=link&hours=48`;

export function openGuide(siteUrl) {
  return `## Write a link for a person to confirm (trial)

When somebody wants to show a web page from their own computer, you can write a link for the owner of that computer, the person you are talking to. It opens a page that shows the owner what would be opened, to whom and for how long, and then the commands to run on that computer. The link creates nothing, so do not say that anything is open.

Visitors (the colleague, client or friend) cannot use this link. Do not suggest sending it to them. The owner gets another address for them from the commands.

- Format: ${siteUrl}/en/${openPath}?name=NAME&port=PORT&who=link&hours=24 (in Chinese: ${siteUrl}/zh-CN/${openPath})
${copy.en.format.slice(1).map((line) => `- ${line}`).join('\n')}
- Example: ${openExample(siteUrl, 'en')}
`;
}

export function renderOpenMain(locale, e, siteUrl) {
  const t = copy[locale];
  const example = openExample(siteUrl, locale);
  return `<main class="plain" id="open"><div>
      <h1>${e(t.title)}</h1>
      <p class="lede">${e(t.lead)}</p>
      <p class="trial">${e(t.trial)}</p>
      <p id="open-none">${e(t.none)}</p>
      <section id="open-refused" hidden><h2>${e(t.refused)}</h2><ul id="open-problems"></ul></section>
      <section id="open-wish" hidden><h2>${e(t.asks)}</h2>
        <dl>${Object.entries(t.rows).map(([key, label]) => `<div><dt>${e(label)}</dt><dd id="open-${key}"></dd></div>`).join('')}</dl>
        <p>${e(t.check)}</p>
        <button class="get" id="open-confirm" type="button">${e(t.confirm)}</button>
        <div id="open-next" tabindex="-1" hidden><h2>${e(t.next)}</h2><p>${e(t.run)} <a href="${install}">${e(t.install)}</a></p><pre id="open-commands"></pre><p id="open-end"></p></div>
      </section>
      <p id="open-unknown" hidden>${e(t.unknown)}</p>
      <h2>${e(t.formatTitle)}</h2>
      <p>${e(t.format[0])}</p>
      <ul>${t.format.slice(1).map((line) => `<li>${e(line)}</li>`).join('')}</ul>
      <p>${e(t.example)}</p>
      <pre><a href="${e(example)}">${e(example)}</a></pre>
      <script type="application/json" id="open-text">${JSON.stringify(t.text).replaceAll('<', '\\u003c')}</script>
      <script type="module" src="/open.js?v=1"></script>
    </div></main>`;
}
