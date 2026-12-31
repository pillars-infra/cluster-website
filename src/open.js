// Reads a link that an assistant wrote and shows what it asks for. It creates
// nothing and sends nothing: opening a link has to stay harmless.
// Name, port and time limits follow among-clusters internal/edgenode/protocol.go.
export const limits = { hours: 168, defaultHours: 24 };
const known = ['name', 'port', 'who', 'hours'];
const remoteControl = new Set([22, 23, 135, 139, 445, 548, 2375, 2376, 3389, 5900, 5985, 5986, 6443, 9222, 10250]);

export function parseOpen(search) {
  const query = new URLSearchParams(search);
  const asked = [...query.keys()];
  if (!asked.some((key) => known.includes(key))) return { empty: true };
  const problems = [];
  if (known.some((key) => query.getAll(key).length > 1)) problems.push('twice');
  const name = query.get('name') ?? '';
  if (!/^[a-z0-9]([-a-z0-9]{0,38}[a-z0-9])?$/.test(name)) problems.push('name');
  const portText = query.get('port') ?? '';
  const port = /^[1-9]\d{0,4}$/.test(portText) ? Number(portText) : 0;
  if (!port || port > 65535) problems.push('port');
  else if (remoteControl.has(port)) problems.push('control');
  const who = query.get('who') ?? 'link';
  if (!['link', 'everyone'].includes(who)) problems.push('who');
  const hoursText = query.get('hours') ?? String(limits.defaultHours);
  const hours = /^[1-9]\d{0,2}$/.test(hoursText) ? Number(hoursText) : 0;
  if (!hours || hours > limits.hours) problems.push('hours');
  const unknown = asked.some((key) => !known.includes(key));
  return problems.length ? { problems, unknown } : { name, port, who, hours, unknown };
}

export function commandsFor({ name, port, who, hours }) {
  return ['among-node login', 'among-node service on', `among-node share ${name} ${port}`,
    who === 'everyone' ? `among-node publish ${name} --for ${hours}h` : `among-node link ${name}`].join('\n');
}

export function show(root, search) {
  const text = JSON.parse(root.querySelector('#open-text').textContent);
  const wish = parseOpen(search);
  if (wish.empty) return;
  const part = (id) => root.querySelector(`#${id}`);
  part('open-none').hidden = true;
  part('open-unknown').hidden = !wish.unknown;
  if (wish.problems) {
    part('open-problems').replaceChildren(...wish.problems.map((problem) => {
      const item = document.createElement('li');
      item.textContent = text.problems[problem];
      return item;
    }));
    part('open-refused').hidden = false;
    return;
  }
  part('open-name').textContent = wish.name;
  part('open-port').textContent = text.port.replace('{port}', wish.port);
  part('open-who').textContent = text.who[wish.who];
  part('open-hours').textContent = text.hours.replace('{hours}', wish.hours);
  part('open-wish').hidden = false;
  part('open-confirm').addEventListener('click', () => {
    part('open-commands').textContent = commandsFor(wish);
    part('open-end').textContent = text.end[wish.who].replaceAll('{name}', wish.name).replace('{hours}', wish.hours);
    part('open-confirm').hidden = true;
    part('open-next').hidden = false;
    part('open-next').focus();
  }, { once: true });
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('#open');
  if (root) show(root, location.search);
}
