// The cards beside the globe and the three steps above it. The public page and
// "My Pillars" (my-live.js) draw the same scene with this.
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
export const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });

// words(): { copy, locale } now. name(id): what a card is called. detail(node, sums):
// the small line. steps(trip): the three texts of one request.
export function makeCards({ root, words, name, detail, steps, view, render }) {
  const cards = new Map();
  const $ = (key) => root.querySelector(`[data-live="${key}"]`);
  const number = (n) => (n >= 1 || !n ? Math.round(n).toLocaleString(words().locale) : `<${(1).toLocaleString(words().locale)}`);
  const millis = (ms) => new Intl.NumberFormat(words().locale, { style: 'unit', unit: 'millisecond', maximumFractionDigits: ms < 10 ? 1 : 0 }).format(ms);
  const clock = (t) => new Date(t).toLocaleTimeString(words().locale);
  // No record at all means nobody could look, not that it is quiet.
  const traffic = (id, sums) => (!(id in sums.out) && !(id in sums.into) ? '--' : fill(words().copy.traffic, { out: number(sums.out[id] || 0), in: number(sums.into[id] || 0) }));

  function card(node) {
    const button = el('button', 'machine');
    button.type = 'button';
    button.dataset.kind = node.kind;
    button.append(el('i', ''), el('b', ''), el('span', ''));
    button.addEventListener('click', () => { view().pick(node.id); render(); });
    return button;
  }

  function machines(on, sums) {
    const nodes = on ? [...view().feed.nodes.values()] : [];
    for (const [box, mine] of [[$('mine'), true], [$('others'), false]]) {
      const all = nodes.filter((n) => (n.kind === 'home') === mine);
      const up = all.filter((n) => n.up).sort((a, b) => (a.kind === 'server' ? 0 : 1) - (b.kind === 'server' ? 0 : 1) || (a.id < b.id ? -1 : 1));
      for (const n of up) if (!cards.has(n.id)) cards.set(n.id, card(n));
      const wanted = up.map((n) => cards.get(n.id));
      if (wanted.length !== box.children.length || wanted.some((e, i) => box.children[i] !== e)) box.replaceChildren(...wanted);
      for (const n of up) {
        const e = cards.get(n.id);
        e.children[1].textContent = name(n.id);
        e.children[2].textContent = detail ? detail(n, sums) : traffic(n.id, sums);
        e.setAttribute('aria-pressed', view().picked === n.id);
      }
      const away = all.length - up.length;
      $(mine ? 'mine-away' : 'others-away').textContent = away ? fill(words().copy.away, { n: away.toLocaleString(words().locale) }) : '';
    }
  }

  function onTrip(trip, step) {
    const list = $('steps');
    list.dataset.step = step;
    $('follow').textContent = trip ? fill(words().copy.follow, { t: clock(trip.t) }) : words().copy.quiet;
    const texts = trip ? steps(trip) : ['', '', ''];
    texts.forEach((text, i) => { list.children[i].textContent = text; });
    for (const [id, e] of cards) {
      e.classList.toggle('from', trip?.f === id);
      e.classList.toggle('to', trip?.to === id && step > 1);
    }
  }

  return { cards, $, number, millis, clock, traffic, machines, onTrip };
}
