# Network telemetry

The globe uses hourly site aggregates from `/api/public/network.json`.
Missing readings remain null. The public flow endpoint contains a sampled
summary. Neither document can reconstruct the original Hubble records.
The website does not synthesize substitute events on fetch failure.

The local viewer at `/network-live.html` accepts UTF-8 Hubble JSON Lines.
It has no external dependencies or upload path. It displays the input text
in file order, including duplicate lines and loss notifications. It never
serializes parsed events. With aliasing disabled and the identifier list
empty, saving returns the original file. With aliasing enabled, recognized
IP addresses or exact listed string values receive random file-local names.
Other sensitive values may remain. Keep both files private.

The separate controlled HTTP echo path is documented in
[the relay contract](../relay/README.md). Its application receipts are
distinct from eBPF observations. Loopback sites are hidden on the homepage.
