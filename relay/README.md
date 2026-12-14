# Controlled HTTP echo

Run `npm run build && node relay/preview.mjs` with Node 22 or later. The preview reads the public snapshots once at startup, preferring local copies in `dist/api/public`. It binds the website to loopback port 4512 and one HTTP listener per logical site starting at port 4610. Those listeners share the host. Their timing says nothing about geographic latency.

Run `node --test relay/echo.test.mjs` to verify actual socket delivery, rejection and failure handling.

## Hosted service contract

Run `node relay/start.mjs` at each approved site behind its own HTTPS service origin. Set `SITE_ID`, optional `PORT` (8080 by default) and `ECHO_PEERS` (a JSON map from public site IDs to fixed HTTPS origins). Bind a dedicated high-entropy `ECHO_SECRET` of at least 32 characters from the secret store to the gateway and peers. Do not reuse platform credentials. All peers sharing the secret are in the same trust domain. Restrict access to the gateway and participating peers. Never log authorization headers.

The same-origin gateway requires the same peers and secret, a rate limiter binding named `ECHO_LIMIT` with a `limit({key})` method, and `ECHO_ROUTES` containing a JSON array of reviewed, directed site ID sequences joined with `>`. It accepts only two or three unique site IDs. GET reports configuration availability. Only a successful POST with the matching receipt proves application delivery. The static China build needs the same route served at its edge.

Each response contains UTC receive and return stamps from the serving sites. Use the browser's monotonic round-trip measurement for elapsed time. Independent wall clocks cannot establish one-way latency. The animation replays the returned trace. It does not represent individual TCP segments, physical hops or current production reachability.
