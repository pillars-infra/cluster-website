#!/bin/bash
set -euo pipefail
: "${KUBECONFIG:?Use a dedicated kind kubeconfig}"
test "$(kubectl config current-context)" = kind-pilrs-test
cd "$(dirname "$0")/../live"
k() { kubectl --context kind-pilrs-test -n pilrs-test "$@"; }
kubectl create namespace pilrs-test --dry-run=client -o yaml | k apply -f -
k create serviceaccount publisher --dry-run=client -o yaml | k apply -f -
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
k get --raw /openid/v1/jwks >"$tmp/jwks"
k get --raw /.well-known/openid-configuration | jq --slurpfile jwks "$tmp/jwks" '{
 INSTANCE:"sandbox",SOURCES:[{id:"local",instance:"sandbox",issuer:.issuer,
 subject:"system:serviceaccount:pilrs-test:publisher",keys:$jwks[0].keys}],
 SITES:[{id:"local-lab",city:"Lab",lat:0,lng:0}]}' >"$tmp/config.json"
k create configmap pillars-live-hub --from-file="$tmp/config.json" --from-file=server.mjs --from-file=protocol.mjs --from-file=policy.mjs --dry-run=client -o yaml | k apply -f -
jq '.items |= map(select(.kind=="Deployment" or .kind=="Service") | .metadata.namespace="pilrs-test")' k8s/resources.json | k apply -f -
k rollout restart deployment/pillars-live-hub
k rollout status deployment/pillars-live-hub --timeout=100s
k port-forward svc/pillars-live-hub 18081:8080
