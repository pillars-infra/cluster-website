# Live packets

The home page and `/network-live.html` are the same two scenes
(`scripts/live-scenes.mjs`, `src/home-live.js`, `src/live-view.js`). There is no
recorded or sample data behind them: when the feed stops, the page says so and
shows no numbers. The words are in `scripts/live-copy.mjs`, one row per language;
every row must be complete or the build fails.

1. Computers at home stand outside the globe. One real connection at a time is
   shown slowly: sent, received and answered by another machine, answer home.
   The time is measured on the home computer's own clock.
2. What arrives from the internet: knocks at the web entry or at other ports and
   what was answered; then requests in the gateway, the machine that handled each
   and the result. Nothing in the records ties a knock to a gateway request, and
   the page says so instead of drawing them as one.

```
Hubble relay (follow) -> publisher pod -> POST pillars-live-hub.re8ch-default.svc.cluster.local:8080/api/public/live/publish
                                          -> PacketHub (in-memory Node service)
                                          -> server-sent events -> every open page
```

- The publisher (`network-gitops`, `customers/access/live-packets`) sends one
  batch a second: full counts per route and between machines, at most 60 packets
  with their time, and at most 20 each of finished trips, knocks and gateway requests.
- Deploy with `kubectl apply -k live` on RE8CH. One replica fans out to all viewers.
  Only GET https://pillars-live.apps.re8ch.com/api/public/live is routed publicly.
  The token audience remains an identifier, never a network destination.
- There is no shared secret. The publisher signs in with its own short-lived
  Kubernetes service account token, valid only for this audience. The hub
  checks it against the public keys in `SOURCES` (`live/config.json`), copied
  from `kubectl get --raw /openid/v1/jwks`. If the cluster replaces its signing
  key, add the new public key there. With no source, every publish is refused.
- `sanitizeBatch` rebuilds each batch from an allowlist: site, kind of traffic,
  count, time, machine aliases such as `cn-hunan-home-1`, and for internet traffic
  the country and /24 prefix. Pods, node names, ports, headers, namespaces and full addresses are dropped even if they are sent.
- "Live" means a reading under 6 seconds old from a publisher that can see
  traffic. A quiet network and a broken feed are shown differently.

Tests: `node --test live/protocol.test.mjs src/live-feed.test.mjs`.

## The same scene on My Pillars

`/my/` is a released page of among-clusters. The build adds one script to it, `src/my-live.js`,
which draws the scene of the home page for the computers of whoever is signed in. It asks
their own network once a second (`/.pillars/mine/live`, among-clusters#230), not the public
stream. Answers stay in the page. `src/my-feed.js` turns them into the form of the public
stream; words are in `scripts/my-live-copy.mjs` (Chinese and English, like the page). The
scene sits in a shadow root, so the two style sheets do not touch each other. It stays hidden
when nobody is signed in, when there are no computers, or when the network's relay is older.
