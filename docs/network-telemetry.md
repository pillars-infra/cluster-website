# Public network view

No page draws this document any more: the home page and `/network-live.html`
show live packets, see `live-packets.md`. It stays available as an hourly API.

The Worker serves `/api/public/network.json` by fetching the anonymised document
published by `pillars-infra/network-gitops` Pages (`customer-network/network.json`)
and rebuilding it from the allowlist in `sanitizeNetwork` (`src/_worker.js`).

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
