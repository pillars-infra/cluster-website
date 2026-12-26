# Pillars Cloud Website

Standalone international product capability website for:

```text
https://pilrs.org
https://cluster.re8ch.com
https://cn.cluster.re8ch.com
```

This is the product website of Pillars Cloud (創生雲), open-source
infrastructure for Kubernetes clusters you own. Source, releases and the
organization profile live at [github.com/pillars-infra](https://github.com/pillars-infra).
RE8CH is a Pillars Cloud customer; the site is hosted on RE8CH's platform and
reuses its shared navigator, footer, sign-in and brand-asset CDN
(`re8ch/brand-assets`). That hosting relationship does not make RE8CH the
product owner, so page copy names Pillars Cloud, not RE8CH.

## Local build

```bash
npm install
npm run build
python3 -m http.server 4181 --directory dist
```

## Deployment

```bash
npm run deploy:pages
npm run deploy:china
```

Required GitHub Actions secrets:

```text
CF_API_TOKEN
CF_ACCOUNT_ID
TENCENTCLOUD_SECRET_ID
TENCENTCLOUD_SECRET_KEY
```

## Brand assets

```text
https://brand-assets.re8ch.com/PRODUCTS/cluster/SVG/icon.svg
https://brand-assets.re8ch.com/PRODUCTS/cluster/PNG/icon.png
https://zh-brand-assets.re8ch.com/PRODUCTS/cluster/SVG/icon.svg
```

## Product Site Design Compliance

- `npm run build` emits 27 localized pages under `/<locale>/`; `/en/` is
  `x-default`.
- Each page includes one canonical URL, 27 `hreflang` alternates plus
  `x-default`, and `rel="sitemap"`.
- `/sitemap.xml` is generated with XHTML alternates; `/robots.txt` points to the
  sitemap.
- IndexNow verification is published at
  `/4790e3784bdc45bf85e11ff304b3868f.txt`; run
  `npm run indexnow:submit` for global and `npm run indexnow:submit:china`
  for the China sitemap after deployment.
- `<re8ch-navigator>` and `<re8ch-footer>` receive the same locale and language
  options with `language-mode="available"`, so footer language follows the
  navigator.
- China builds publish to Tencent COS bucket `clusterwebsite-1301339749` in
  `ap-chengdu`, with EdgeOne expected at `https://cn.cluster.re8ch.com`.
- Run `npm run verify:i18n` after build to verify generated SEO coverage.


## Globe

The hero globe renders a precomputed land dot grid (`src/land-dots.json`, flat
`[lat, lng, ...]`) with the node, ring and arc layers of `globe.gl`. To
regenerate the grid from any countries GeoJSON:

```bash
python3 scripts/generate-land-dots.py countries.geojson 36000 src/land-dots.json
```

When the public snapshot has no geolocated nodes, the page shows a small set of
illustrative nodes and labels them as such in the globe HUD.

## Product Resource Isolation

`infra/product-resources.yaml` records Cluster's independent Pigsty database,
Harbor project, Observable space, K3S namespace, and product-local account
store. Email and phone login stay on the shared RE8CH auth backend. From the
workspace root, verify all product declarations with:

```bash
node ops/product-platform/verify-product-tenants.mjs
```

## Measurement

Global pages use Cloudflare Web Analytics by default. GPC and DNT disable
this site's analytics scripts. Optional Google Analytics and PostHog events
require a page-local action. No choice or session ID is persisted. Count
page views and contact clicks, not returning visitors or confirmed inquiries.
China builds exclude these scripts. Run `node scripts/check-analytics.cjs`.

## International site delivery

Both public hosts use the same international Pages build. The pilrs.org route
in edge/wrangler.jsonc reads public pages from cluster.re8ch.com. Other requests
continue to the existing discovery Custom Domain. Do not change that DNS record.
After reviewing routing changes, run node --test edge/*.test.mjs and deploy
with the pinned Wrangler CLI using edge/wrangler.jsonc. Check /re8ch before
and after deployment. Remove just the website route to revert traffic.

## Sign-in on pilrs.org

`edge/auth.mjs` signs people in on pilrs.org. Every sign-in names its identity source:
`/auth/start` without one is sent on to `?source=re8ch`, and `AUTH_SOURCES` in
`edge/wrangler.jsonc` lists the sources that exist. Each source returns to its own
address, `https://pilrs.org/auth/callback/SOURCE`. The account is entered at the source,
so RE8CH single sign-on keeps working.

- Tokens stay in the Worker and are dropped after the check. The browser holds one sealed
  cookie for pilrs.org, for 12 hours. Signing out at RE8CH does not end it earlier, and
  signing out here removes only the cookie. Replacing `AUTH_COOKIE_KEY` ends every session.
- A person is `source` plus `subject`. Do not join accounts by email address.
- `re8ch` is a public client at RE8CH: PKCE protects it and there is no client secret. For
  a confidential one, add the secret `AUTH_CLIENT_SECRETS`, `{"SOURCE":"..."}`.
- Without a client ID or the secret `AUTH_COOKIE_KEY` it is off: these paths go to the
  discovery Worker, and the account page links to User Hub, as it does on
  cluster.re8ch.com and the China site. Remove the ID and deploy to turn it off.

## Pillars for Mac and Windows

`scripts/release.py` in pillars-infra/among-clusters releases both and changes these
records: `scripts/pillars-mac.json` and `scripts/pillars-windows.json` name the
packages that `/LOCALE/download/` offers. The version `none` leaves Windows out, and
the page says so while its installer is not `signed`. The build fetches each package
from its GitHub release, checks size and SHA-256, and serves it from `/downloads/`,
also on the China site. While the Mac package is not notarized, the site has no
download page and no links to it. Look at the pages before a release with
`PREVIEW=1 npm run build`. Deploy the edge Worker only if a new path is needed.
