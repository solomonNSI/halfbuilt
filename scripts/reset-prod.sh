#!/usr/bin/env bash
# Wipe production PostgreSQL data on the halfbuilt server, re-seed, and verify /api/wall.
# Destructive except with --dry-run (read-only checks only on the server).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CONTEXT="solomon-playground"
SERVER_NAME="halfbuilt"
REMOTE_DIR="/opt/halfbuilt"
SOPS_KEY="/root/.config/sops/age/keys.txt"
COMPOSE_FILE="infra/compose.prod.yml"
PG_USER="halfbuilt"
PG_DB="halfbuilt"
WALL_URL="https://halfbuilt.solomon.wtf/api/wall"

DRY_RUN=0
ASSUME_YES=0
DEMO_USERS=""
SEED_EXTRA=()

usage() {
  cat <<EOF
Usage: $(basename "$0") [options] [-- seed-args...]

  Wipes all application tables on the halfbuilt production database, takes a
  backup first, runs pnpm seed in the api container, and prints /api/wall stats.

Options:
  --dry-run       Resolve server, run read-only remote checks, print planned commands
  --yes           Skip typing "wipe halfbuilt" confirmation
  --demo-users L  Comma-separated GitHub logins to import (passed to pnpm seed)

Examples:
  $(basename "$0") --dry-run
  $(basename "$0") --yes --demo-users alice,bob
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --yes)
      ASSUME_YES=1
      shift
      ;;
    --demo-users)
      if [[ $# -lt 2 ]]; then
        echo "error: --demo-users requires a value" >&2
        exit 1
      fi
      DEMO_USERS="$2"
      shift 2
      ;;
    --demo-users=*)
      DEMO_USERS="${1#--demo-users=}"
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    --)
      shift
      SEED_EXTRA+=("$@")
      break
      ;;
    *)
      SEED_EXTRA+=("$1")
      shift
      ;;
  esac
done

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

ssh_opts=(-o StrictHostKeyChecking=accept-new -o ConnectTimeout=20)

echo "target: ${SERVER_NAME} (${ip}) remote=${REMOTE_DIR}"

remote_sops() {
  local cmd="$1"
  local quoted
  quoted="$(printf '%q' "$cmd")"
  ssh "${ssh_opts[@]}" "root@${ip}" \
    "cd ${REMOTE_DIR} && SOPS_AGE_KEY_FILE=${SOPS_KEY} sops exec-env secrets/prod.enc.yaml ${quoted}"
}

remote_backup() {
  ssh "${ssh_opts[@]}" "root@${ip}" bash -s <<EOF
set -euo pipefail
cd ${REMOTE_DIR}
export SOPS_AGE_KEY_FILE=${SOPS_KEY}
sops exec-env secrets/prod.enc.yaml 'docker compose -f ${COMPOSE_FILE} exec -T postgres pg_dump -U ${PG_USER} -Fc ${PG_DB}' \\
  | docker compose -f ${COMPOSE_FILE} exec -T -i pgdump sh -c 'cat > ${BACKUP_PATH}'
ls -la ${BACKUP_PATH}
EOF
}

build_seed_shell() {
  local cmd="cd /app && pnpm seed"
  if [[ -n "$DEMO_USERS" ]]; then
    cmd+=" -- --demo-users ${DEMO_USERS}"
    if [[ ${#SEED_EXTRA[@]} -gt 0 ]]; then
      cmd+=" ${SEED_EXTRA[*]}"
    fi
  elif [[ ${#SEED_EXTRA[@]} -gt 0 ]]; then
    cmd+=" -- ${SEED_EXTRA[*]}"
  fi
  printf '%s' "$cmd"
}

TIMESTAMP="$(date -u +%Y%m%d-%H%M%S)"
BACKUP_PATH="/backups/pre-reset-${TIMESTAMP}.dump"
TRUNCATE_SQL="TRUNCATE users, sessions, projects, edges, scan_jobs, stakes, payments, events, meetups RESTART IDENTITY CASCADE;"
COUNT_SQL="SELECT 'users' AS tbl, count(*)::text FROM users UNION ALL SELECT 'projects', count(*)::text FROM projects UNION ALL SELECT 'edges', count(*)::text FROM edges;"

backup_shell="(sops exec-env secrets/prod.enc.yaml 'docker compose -f ${COMPOSE_FILE} exec -T postgres pg_dump -U ${PG_USER} -Fc ${PG_DB}') | docker compose -f ${COMPOSE_FILE} exec -T -i pgdump sh -c 'cat > ${BACKUP_PATH}'"
truncate_shell="docker compose -f ${COMPOSE_FILE} exec -T postgres psql -U ${PG_USER} -d ${PG_DB} -v ON_ERROR_STOP=1 -c \"${TRUNCATE_SQL}\""
seed_shell="docker compose -f ${COMPOSE_FILE} exec -T api sh -lc '$(build_seed_shell)'"
ps_shell="docker compose -f ${COMPOSE_FILE} ps"
count_shell="docker compose -f ${COMPOSE_FILE} exec -T postgres psql -U ${PG_USER} -d ${PG_DB} -t -A -c \"${COUNT_SQL}\""

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo ""
  echo "=== dry-run: read-only remote checks ==="
  remote_sops "$ps_shell"
  echo ""
  echo "=== dry-run: table row counts ==="
  remote_sops "$count_shell"
  echo ""
  echo "=== dry-run: commands that would run (not executed) ==="
  echo "[remote] ${backup_shell}"
  echo "[remote] ${truncate_shell}"
  echo "[remote] ${seed_shell}"
  echo "[local]  curl -fsS ${WALL_URL}"
  exit 0
fi

if [[ "$ASSUME_YES" -ne 1 ]]; then
  echo ""
  echo "This will DELETE all rows in production tables on ${SERVER_NAME} (${ip})."
  echo "A backup will be written to ${BACKUP_PATH} on the pgbackups volume."
  echo -n 'Type "wipe halfbuilt" to continue: '
  read -r confirm
  if [[ "$confirm" != "wipe halfbuilt" ]]; then
    echo "abort: confirmation did not match" >&2
    exit 1
  fi
fi

echo ""
echo "=== backup ==="
remote_backup

echo ""
echo "=== truncate ==="
remote_sops "$truncate_shell"

echo ""
echo "=== seed ==="
remote_sops "$seed_shell"

echo ""
echo "=== /api/wall ==="
curl -fsS "$WALL_URL"
echo ""