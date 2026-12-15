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

## Private Hubble export

On an authorized workstation with a configured Hubble client, run
`python3 scripts/export-hubble.py <private-directory>` outside the web server's
document root. Use an owner-only output directory outside Git. The command
streams the current Hubble buffer to a mode 0600 file. It preserves the
CLI's JSON bytes and imposes no record cap or field selection. It cannot
recover evicted events, omitted fields, or original kernel ring-buffer bytes.
Check the client's diagnostics for disconnected peers and lost events.
Interrupted nonempty streams remain marked `.partial`. Open the completed
file in the local viewer. Never add exports to a site build or CI artifact.
