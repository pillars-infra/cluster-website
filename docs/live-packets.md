# Live packets

The home page (`src/home-live.js`) and `/network-live.html` (`src/network-live.js`)
draw only packets a cluster has just sent or received. Both use the globe and the
connection in `src/live-view.js`. There is no recorded or sample data behind them:
when the feed stops, the page says so and shows no numbers. The home page's words
are in `scripts/live-copy.mjs`, one row per language; every row must be complete
or the build fails.

```
Hubble relay (follow) -> publisher pod -> POST pillars-live-hub.re8ch-default.svc.cluster.local:8080/api/public/live/publish
                                          -> PacketHub (in-memory Node service)
                                          -> server-sent events -> every open page
```

- The publisher (`network-gitops`, `customers/access/live-packets`) sends one
  batch a second: full counts per route, plus at most 60 packets with their time.
- Deploy with `kubectl apply -k live` on RE8CH. One replica fans out to all viewers.
  Only GET https://pillars-live.apps.re8ch.com/api/public/live is routed publicly.
  The token audience remains an identifier, never a network destination.
- There is no shared secret. The publisher signs in with its own short-lived
  Kubernetes service account token, valid only for this audience. The hub
  checks it against the public keys in `SOURCES` (`live/config.json`), copied
  from `kubectl get --raw /openid/v1/jwks`. If the cluster replaces its signing
  key, add the new public key there. With no source, every publish is refused.
- `sanitizeBatch` rebuilds each batch from an allowlist: site, kind of traffic,
  count, time, and for internet traffic the country and /24 prefix. Pods,
  nodes, namespaces and full addresses are dropped even if they are sent.
- "Live" means a reading under 6 seconds old from a publisher that can see
  traffic. A quiet network and a broken feed are shown differently.

Tests: `node --test live/protocol.test.mjs src/live-feed.test.mjs`.
