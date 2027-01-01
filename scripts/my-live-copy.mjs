// Words of the live scene on "My Pillars", which speaks Chinese and English. What is not
// named here is said as on the public page.
import { liveCopy } from './live-copy.mjs';

const own = {
  zh: ['zh-CN', {
    globeLabel: '地球：你的网络', homeTitle: '你的电脑', otherTitle: '网络这一边', cluster: '你的网络', entry: '网络接入点', someone: '没留名字的访客',
    connecting: '正在连接你的网络', lost: '你的网络暂时没有应答，正在等它恢复', asked: '这里看到 {n} 个请求',
    visit1: '{a} 打开你分享的 {share}', visit2: '{b} 收到并回应（{code}）', visit3: '回应到网络接入点，用了 {ms}',
    connection1: '{a} 连接你分享的 {share}', report3: '回应送回，这条线路来回约 {ms}',
    customer: '只有你登录后能看到。这里只有你自己的电脑，不显示访问的网址和内容。',
  }],
  en: ['en', {
    globeLabel: 'Globe: your network', homeTitle: 'Your computers', otherTitle: 'On the network', cluster: 'Your network', entry: 'network entry', someone: 'unnamed visitor',
    connecting: 'Connecting to your network', lost: 'Your network does not answer, waiting for it to return', asked: '{n} requests seen here',
    visit1: '{a} opens your {share}', visit2: '{b} receives it and answers ({code})', visit3: 'The answer reaches the network entry after {ms}',
    connection1: '{a} connects to your {share}', report3: 'The answer is sent back; this line takes about {ms} there and back',
    customer: 'Only you see this, after signing in. It shows your own computers, never addresses or contents of what people open.',
  }],
};
export const myLiveCopy = Object.fromEntries(Object.entries(own).map(([language, [locale, words]]) => [language, { locale, copy: { ...liveCopy[locale], ...words } }]));
