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
RE8CH is a Pillars Cloud customer, not the product owner, so page copy names Pillars Cloud.
The Worker in `edge/` serves pilrs.org with the files of this repository and asks no other
host for a page. `scripts/check-standalone.mjs` proves it, before a merge and on the live
site after each deployment: a browser that can reach nothing else opens every kind of page
and signs in to a network of somebody's own. `cluster.re8ch.com` still serves the same files
and is the way back.

## Local build

```bash
npm install
npm run build
python3 -m http.server 4181 --directory dist
```

## Deployment

```bash
npm run deploy:pages
npx wrangler deploy --config edge/wrangler.jsonc   # pilrs.org
npm run deploy:china
```

Required GitHub Actions secrets:

```text
CF_API_TOKEN
CF_ACCOUNT_ID
TENCENTCLOUD_SECRET_ID
TENCENTCLOUD_SECRET_KEY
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
  `npm run indexnow:submit` for global (a deployment from a push does it) and `npm run indexnow:submit:china`
  for the China sitemap after deployment.
- `scripts/shell.mjs` writes the header and footer of every page, in every language;
  `src/shell.js` and `src/shell.css` belong to them. The journal takes both from the built
  home page.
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

## Sign-in with any identity service

There is one sign-in, at `/my/`. Every other page shows the account in the header and signs
out there, with `/my/session.js`. `/LOCALE/account/` only leads to `/my/`. The session stays
in the memory of the open tabs, and signing out ends it in all of them and at the network.

Scripts on a page can use the session. So the inquiry card and the analytics load only
while nobody is signed in, and no page may start a script of another host by itself;
`npm run verify:i18n` checks that. Networks accept this site by its address, so the same
pages on cluster.re8ch.com and the China site lead to https://pilrs.org/my/.

`/my/` is a static page that among-clusters builds and releases. To take a newer one, put
its version, size and SHA-256 in `scripts/my-pillars.json`. A network accepts this site
when its relay runs with `--site=https://pilrs.org/my/`. New file names also need a line in
`edge/site.mjs`, and that Worker is deployed by hand.

## Pillars for Mac and Windows

`scripts/release.py` in pillars-infra/among-clusters releases both and changes these
records: `scripts/pillars-mac.json` and `scripts/pillars-windows.json` name the
packages that `/LOCALE/download/` offers. The version `none` leaves Windows out, and
the page says so while its installer is not `signed`. The build fetches each package
from its GitHub release, checks size and SHA-256, and serves it from `/downloads/`,
also on the China site. While the Mac package is not notarized, the site has no
download page and no links to it. Look at the pages before a release with
`PREVIEW=1 npm run build`. Deploy the edge Worker only if a new path is needed.
