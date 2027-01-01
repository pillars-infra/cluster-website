// The two live scenes: requests of the computers at home, and what arrives from
// the internet. The home page and /network-live.html both use this markup.
export function homeScene(live, customer, htmlEscape) {
  const t = (key) => htmlEscape(live[key]);
  const side = (key, title) => `<div class="side ${key}"><h3>${title}</h3><div class="machines" data-live="${key}"></div><p class="away" data-live="${key}-away"></p></div>`;
  return `<div class="live-stage">
          <p class="note" role="status"><i class="live-dot" aria-hidden="true"></i> <span data-live="state">${t('connecting')}</span></p>
          <p class="follow" data-live="follow">${t('quiet')}</p>
          <ol class="steps" data-live="steps" data-step="0"><li></li><li></li><li></li></ol>
          <div class="scene">
            ${side('mine', t('homeTitle'))}
            <div class="middle"><div class="globe-map" role="img" aria-label="${t('globeLabel')}"></div><p class="cluster-name">${t('cluster')}</p></div>
            ${side('others', t('otherTitle'))}
            <canvas class="wires" aria-hidden="true"></canvas>
          </div>
          <p class="note" id="whose-cluster">${htmlEscape(customer)}</p>
        </div>`;
}

export function outsideScene(live, htmlEscape, lines) {
  const t = (key) => htmlEscape(live[key]);
  const part = (n, title, box, last) => `<section class="part"><h3><span>${n}</span>${t(title)}</h3><ol class="lanes" data-live="${box}"></ol><p class="latest" data-live="${last}"></p></section>`;
  return `<section class="chapter" id="network">
        <h2>${lines(live.netTitle)}</h2>
        <p class="lede">${t('netLead')}</p>
        <div class="figure outside">
          ${part(1, 'doorTitle', 'doors', 'door-last')}
          <p class="split">${t('split')}</p>
          ${part(2, 'gateTitle', 'served', 'served-last')}
        </div>
        <p class="note"><span data-live="missed"></span></p>
      </section>`;
}
