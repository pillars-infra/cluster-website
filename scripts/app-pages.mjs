// The privacy policy and the support page of the Pillars app. They say what the
// program and the relay in pillars-infra/among-clusters do, so change them together.
const downloadPath = 'download/';
export const appPages = { privacy: `${downloadPath}privacy/`, support: `${downloadPath}support/` };
export const appPageLocales = ['en', 'zh-CN'];
export const updated = '2026-12-25';
const email = 'contact@re8ch.com';
const source = 'https://github.com/pillars-infra/among-clusters';

const copy = {
  en: {
    contact: 'Write to us',
    source: 'Source code',
    assistants: 'Links from an assistant (trial)',
    other: { privacy: 'Privacy', support: 'Support', download: 'Download' },
    privacy: {
      title: 'Privacy policy for the Pillars app',
      description: 'What the Pillars app and its network keep about you, why, for how long, and how to have it removed.',
      lead: `The app is published by Reachieve LLC. This page covers the app and the network it connects to. Last changed: ${updated}.`,
      parts: [
        ['What stays on your computer', ['The key that identifies your computer and the list of what you share. The app has no advertising, no analytics and no crash reporting. It lists programs that accept connections on your computer so you can pick one; that list is not sent to us.']],
        ['What the network keeps', [
          'The email address you sign in with, and a random name for each computer you connect.',
          'What you share: the name you see in the menu, the port, and until when.',
          'For each link: the name of the visitor, the type of browser, when it was opened, and how much was used.',
          'A record of actions such as sharing, making a link or making a page public. It has a fixed size; new entries replace the oldest.',
          'Technical logs with the internet address of your computer, used to find faults and stop abuse.',
        ]],
        ['What passes through', ['Pages you share travel through our relay to the visitor. The relay does not store their content. It does list the most recent requests (time, address of the page, result), and the operator of the network can see them.']],
        ['Who else gets it', ['We do not sell your data or use it for advertising. If you share something, the people who open it see the name of your computer and whatever your page shows. Your account belongs to RE8CH, whose sign-in page you use.']],
        ['Reports', ['Anyone can report a public page. We keep the page, the reason and the time, and nothing about who reported it.']],
        ['Have it removed', ['“Leave this network for good” in the menu deletes your computer, its links and its shares from the network. To have your account and what is left about you deleted, write to us from the address you sign in with. We may keep what the law requires.']],
      ],
    },
    support: {
      title: 'Support for the Pillars app',
      description: 'Answers to common questions about the Pillars app, and how to reach us.',
      lead: 'The common questions are below. For anything else, write to us.',
      parts: [
        ['Where is the app?', ['On a Mac, in the menu bar at the top of the screen. On Windows, next to the clock, perhaps behind the small arrow. It has no window; opening it again shows its menu.']],
        ['My page is not in the list', ['Start the program that shows it, then open the menu again. You can also copy its port or address, such as 3000, and choose to share what you copied.']],
        ['A link does not open', ['Your computer has to be awake, and Pillars has to say it is connected. A link belongs to the first browser that opened it; make a new one for another device.']],
        ['Stop sharing', ['Choose the service in the menu, then “Stop sharing”. The page closes at once for everyone.']],
        ['Report a page', ['Use “Report this page” on the notice in front of a public page, or write to us with its address.']],
        ['Delete my account', ['Choose “Leave this network for good” on each computer, then write to us from the address you sign in with. The account also opens other RE8CH services, so we ask before we delete it.']],
      ],
    },
  },
  'zh-CN': {
    contact: '联系我们',
    source: '源代码',
    assistants: '让 AI 写链接（试验）',
    other: { privacy: '隐私', support: '支持', download: '下载' },
    privacy: {
      title: 'Pillars App 隐私政策',
      description: 'Pillars App 和它连接的网络会保存你的哪些信息、为什么、保存多久，以及怎样删除。',
      lead: `App 由 Reachieve LLC 发布。本页适用于这个 App 和它连接的网络。最后修改：${updated}。`,
      parts: [
        ['只留在你电脑上的', ['证明这台电脑身份的密钥，以及你的分享清单。App 里没有广告、没有使用统计，也不上传崩溃报告。它会列出电脑上接受连接的程序供你选择，这份列表不会发给我们。']],
        ['网络会保存的', [
          '你登录用的邮箱，以及每台电脑的随机名字。',
          '你分享了什么：菜单里看到的名字、端口和到期时间。',
          '每条链接：访客的名字、浏览器类型、打开时间和用量。',
          '操作记录，例如分享、生成链接、公开网页。记录的总量固定，新的会顶掉最旧的。',
          '技术日志，其中有你电脑的网络地址，用来排查故障和制止滥用。',
        ]],
        ['从我们这里经过的', ['你分享的网页会经过我们的中转服务器到达访客。服务器不保存网页内容，但会列出最近的请求（时间、页面地址、结果），网络管理员看得到。']],
        ['还有谁会看到', ['我们不出售你的数据，也不拿来做广告。你分享网页后，打开的人会看到你这台电脑的名字和网页本身的内容。账户属于 RE8CH，登录页也是它的。']],
        ['举报', ['任何人都可以举报公开的网页。我们只记下是哪个网页、原因和时间，不记录是谁举报的。']],
        ['怎样删除', ['在菜单里选“永久退出这个网络”，这台电脑、它的链接和分享会从网络里删掉。要删除账户和其余信息，请用登录的邮箱联系我们。法律要求保留的部分可能会留下。']],
      ],
    },
    support: {
      title: 'Pillars App 支持',
      description: 'Pillars App 常见问题的解答，以及怎样联系我们。',
      lead: '常见问题在下面。其他问题请联系我们。',
      parts: [
        ['App 在哪里？', ['Mac 上在屏幕顶部的菜单栏里；Windows 上在时钟旁边，可能收在小箭头里。它没有窗口，再打开一次就会显示菜单。']],
        ['列表里没有我的网页', ['先启动提供网页的程序，再打开菜单。也可以复制它的端口或地址（例如 3000），然后在菜单里选择分享刚复制的内容。']],
        ['链接打不开', ['电脑要醒着，Pillars 要显示已连接。每条链接只认第一个打开它的浏览器，换设备请重新生成一条。']],
        ['停止分享', ['在菜单里选中那个服务，再选“停止分享”。所有人立刻打不开。']],
        ['举报网页', ['公开网页打开前的提示页上有“举报这个网页”。也可以把网页地址发给我们。']],
        ['注销账户', ['先在每台电脑上选“永久退出这个网络”，再用登录的邮箱联系我们。这个账户也用于其他 RE8CH 服务，所以删除前我们会向你确认。']],
      ],
    },
  },
};

export const appPageText = (locale, page) => copy[locale][page];

export function renderAppPageMain(locale, page, e) {
  const c = copy[locale];
  const t = c[page];
  const others = [['download', downloadPath], ...Object.entries(appPages)].filter(([name]) => name !== page);
  return `<main class="plain"><div>
      <h1>${e(t.title)}</h1>
      <p class="lede">${e(t.lead)}</p>
      ${t.parts.map(([title, texts]) => `<h2>${e(title)}</h2>${texts.length > 1 ? `<ul>${texts.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : `<p>${e(texts[0])}</p>`}`).join('\n      ')}
      <nav><a href="mailto:${email}?subject=Pillars%20App">${e(c.contact)}: ${email}</a>${others.map(([name, path]) => `<a href="/${locale}/${path}">${e(c.other[name])}</a>`).join('')}<a href="${source}">${e(c.source)}</a></nav>
    </div></main>`;
}

export function appPageLinks(locale, e) {
  const from = copy[locale] ? locale : 'en';
  return Object.entries(appPages).map(([name, path]) => `<a href="/${from}/${path}">${e(copy[from].other[name])}</a>`).join('') + `<a href="/${from}/open/">${e(copy[from].assistants)}</a>`;
}
