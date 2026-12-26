(() => {
  const config = __RE8CH_ANALYTICS_CONFIG__;
  if (!config.enabled) return;
  if (document.getElementById && !document.getElementById('re8ch-journey-script') &&
      ['pilrs.org','srn.observer','stsil.com','cluster.re8ch.com','observable.re8ch.com','image.re8ch.com'].includes(location.hostname) &&
      /^\/(?:[a-z]{2,3}(?:-[a-z]{2,4})?\/?)?$/i.test(location.pathname)) {
    const journey = document.createElement('script');
    journey.id = 're8ch-journey-script';
    journey.src = 'https://re8ch.com/cdn/analytics/journey-v1.js';
    journey.referrerPolicy = 'no-referrer';
    document.head.append(journey);
  }
  if ( navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  if (config.cloudflareToken) {
    const beacon = document.createElement('script');
    beacon.defer = true;
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({ token: config.cloudflareToken, spa: false });
    document.head.append(beacon);
  }

  const posthog = config.posthogToken && config.posthogHost;
  if (!posthog && !config.ga4MeasurementId) return;

  function enable() {
    const page = location.origin + location.pathname;
    const fields = { site_id: config.siteId, page_locale: document.documentElement.lang };
    const pageId = crypto.randomUUID();
    if (config.ga4MeasurementId) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied',
      });
      window.gtag('js', new Date());
      window.gtag('config', config.ga4MeasurementId, {
        ...fields, page_location: page, page_referrer: '',
        allow_google_signals: false, allow_ad_personalization_signals: false,
      });
      const tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(config.ga4MeasurementId);
      document.head.append(tag);
    }

    function capture(event, extra = {}) {
      if (!posthog) return;
      fetch('https://metrics.re8ch.com/capture/', {
        method: 'POST', credentials: 'omit', redirect:'error', referrerPolicy: 'no-referrer', keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          api_key: config.posthogToken, event,
          properties: {
            ...fields, ...extra, $session_id:pageId, distinct_id: pageId, $process_person_profile: false,
            $geoip_disable: true, $host: location.host, $pathname: location.pathname, $current_url: page,
          },
        }),
      }).catch(() => {});
    }
    capture('$pageview');
    document.addEventListener('re8ch:inquiry', ({detail}) => {
      if (document.getElementById?.('re8ch-journey')?.hasAttribute('data-measuring')) return;
      const {event, intent, is_test} = detail || {};
      if (!['inquiry_opened','inquiry_submit_failed','inquiry_accepted'].includes(event)) return;
      if (!['inquiry','demo','trial','quote'].includes(intent)) return;
      if (event === 'inquiry_opened' ? is_test !== null : typeof is_test !== 'boolean') return;
      capture(event, {intent, is_test});
    });
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.target.closest?.('a[href]')?.protocol !== 'mailto:') return;
      if (config.ga4MeasurementId) window.gtag('event', 'contact_intent', fields);
      capture('contact_intent');
    });
  }

  function addControl() {
    const button = document.createElement('button');
    button.type = 'button';
    button.lang = 'en';
    button.textContent = document.documentElement.lang === 'zh-CN'
      ? '允许 Google Analytics 和 PostHog 统计本页浏览、联系点击和询价结果（不含邮箱和正文）'
      : 'Allow Google Analytics and PostHog for this page view, contact clicks and inquiry outcomes (no email or message)';
    button.addEventListener('click', () => {
      button.disabled = true;
      button.textContent = 'Optional analytics enabled for this page only';
      enable();
    }, { once: true });
    document.body.append(button);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addControl, { once: true });
  else addControl();
})();
