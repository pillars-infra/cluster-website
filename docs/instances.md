# Pilrs instances

The live map shows a public Live Hub, by default the one of RE8CH. `?instance=ID` selects another
reviewed one.
No human session grants publication, deployment or DNS rights. The hub verifies
the projected service account token against the configured keys before checking
its instance grant. Keep each installation's keys independent.

Regenerate the checked-in table and verify it from the repository root.

    lean +leanprover/lean4:v4.19.0 --run formal/Instances.lean > /tmp/pilrs-policy.mjs
    diff -u live/policy.mjs /tmp/pilrs-policy.mjs
    node --test live/*.test.mjs src/*.test.mjs edge/*.test.mjs

For a second deployment use a fresh temporary kubeconfig, kind and jq.

    export KUBECONFIG="$(mktemp -d)/config"
    kind create cluster --name pilrs-test --kubeconfig "$KUBECONFIG"
    bash scripts/sandbox.sh

In another terminal run the following and visit /network-live.html?instance=sandbox on port 4187.
The sandbox has no continuous publisher. The browser receives a hello and
heartbeats. The normal build excludes this instance.

    node scripts/build.mjs --local-instances
    python3 -m http.server 4187 --bind 127.0.0.1 --directory dist

Stop port forwarding and run the following in the first terminal for cleanup.

    kind delete cluster --name pilrs-test --kubeconfig "$KUBECONFIG"

A customer entry requires a reviewed HTTPS feed, independent keys and a
new policy entry. Keep customer workloads on customer-controlled domains
or an isolated hosting domain. Never accept a URL as an instance id.
