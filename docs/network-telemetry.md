# Public network view

The `#network` section and the hero globe read `/api/public/network.json`.
The Worker fetches the anonymised document published by
`pillars-infra/network-gitops` Pages (`customer-network/network.json`), then
rebuilds it from the allowlist in `sanitizeNetwork` (`src/_worker.js`). When
no published document has sites, the page loads `network-preview.json` and
labels it as illustrative.

## Schema `pillars-network-public-v1`

| Field | Meaning | Never published |
| --- | --- | --- |
| `clusters[].id`, label | opaque slug, rendered as "Cluster N" | customer names |
| `sites[].city`, `lat`, `lng` | city-level centroid, rounded to 1° | IPs, hostnames, node names |
| `sites[].nodes` | bucket `1-3`, `4-10`, `11-50`, `51+` | exact node count |
| `sites[].role` | `gateway`, `control`, `worker` | labels, namespaces |
| `links[].history.p50Ms/p95Ms` | hourly site-to-site latency | per-probe samples |
| `links[].history.reachability` | hourly probe success ratio | probe targets |
| `links[].history.requestsPerMinute` | hourly aggregate request rate | paths, tenants, users |
| `history.*` | the same series aggregated over all links | |

`history.t` is a list of whole UTC hours (`2026-12-10T00:00Z`), at most 168.
Every series must have the same length as `history.t`.

## How the motion maps to data

- Arc pulse travel time = p50 latency × 14 (clamped 0.7–7 s).
- Arc stroke and pulse density = square root of the link's share of requests.
- Site ring cadence and radius = the site's share of request volume.
- Arc colour = latency band (≤60 ms, ≤160 ms, ≤300 ms, slower).
- "Served this hour (est.)" advances in real time at the latest measured hourly
  rate; it is an estimate and labelled so.

Regenerate the illustrative fixture with
`node scripts/generate-network-preview.mjs`.
