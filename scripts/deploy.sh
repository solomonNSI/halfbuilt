#!/usr/bin/env bash
# Sync the repo to the halfbuilt server and rebuild the production stack.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CONTEXT="solomon-playground"
SERVER_NAME="halfbuilt"

if ! server_json="$(hcloud --context "$CONTEXT" server describe "$SERVER_NAME" -o json 2>/dev/null)"; then
  echo "abort: could not resolve server ${SERVER_NAME} with hcloud --context ${CONTEXT}" >&2
  exit 1
fi

label="$(printf '%s' "$server_json" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("labels",{}).get("project",""))')"
if [[ "$label" != "halfbuilt" ]]; then
  echo "abort: server ${SERVER_NAME} in context ${CONTEXT} is missing label project=halfbuilt" >&2
  exit 1
fi

ip="$(printf '%s' "$server_json" | python3 -c 'import json,sys; print((json.load(sys.stdin).get("public_net") or {}).get("ipv4",{}).get("ip") or "")')"
if [[ -z "$ip" ]]; then
  echo "abort: server ${SERVER_NAME} has no public IPv4" >&2
  exit 1
fi

echo "deploying ${SERVER_NAME} (${ip}) from ${ROOT}"

ssh_opts=(-o StrictHostKeyChecking=accept-new -o ConnectTimeout=20)

ssh "${ssh_opts[@]}" "root@${ip}" "mkdir -p /opt/halfbuilt"

rsync -az --delete \
  --exclude node_modules \
  --exclude .next \
  --exclude .turbo \
  --exclude dist \
  --exclude '.env*' \
  --exclude .git \
  -e "ssh ${ssh_opts[*]}" \
  "${ROOT}/" "root@${ip}:/opt/halfbuilt/"

# Serialize deploys: concurrent `compose up` runs collide on container names and take the site down.
ssh "${ssh_opts[@]}" "root@${ip}" "docker rm -f halfbuilt-hello >/dev/null 2>&1 || true; cd /opt/halfbuilt && flock -w 300 /var/lock/halfbuilt-deploy.lock env SOPS_AGE_KEY_FILE=/root/.config/sops/age/keys.txt sops exec-env secrets/prod.enc.yaml 'docker compose -f infra/compose.prod.yml up -d --build'"
