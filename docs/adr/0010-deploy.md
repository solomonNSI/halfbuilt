# ADR-0010: Deploy on Hetzner (solomon-playground)

**Status:** Accepted (2026-11-28)

## Context

Halfbuilt must be live on `halfbuilt.solomon.wtf` for room onboarding. Other Hetzner projects host production workloads; hackathon infra must not touch them.

## Decision

- **Hetzner Cloud context:** `hcloud --context solomon-playground` only. **Never** `solomon` or `hl-jev-lab`.
- **Existing project rule:** `wms-demo` (+ firewall) is **read-only** — never modified, attached, or deprioritized for Halfbuilt.
- **New resources** (label `project=halfbuilt`):
  - Server **`halfbuilt`**, type **ccx23**, location **nbg1** (4 dedicated vCPU, 16 GB RAM).
  - Network **`halfbuilt-net`** (10.42.0.0/16).
  - Firewall **`halfbuilt-fw`**: SSH from operator IP; **80/443 from Cloudflare IP ranges only**.
- **Quota failures:** if create returns `resource_limit_exceeded`, `resource_unavailable`, `placement_error`, or similar → **stop and report** exact error and options (other types/locations/limit increase). No silent retries, no deleting foreign resources.
- **Runtime:** Docker Compose on the box — **web** (Next standalone), **api** (Express), **postgres** (`pgvector/pgvector:pg17`, volume + backup cron), **caddy**. `restart: unless-stopped`, healthchecks, memory limits, ~4 GB swap.
- **DNS (Cloudflare proxied):**
  - `halfbuilt.solomon.wtf` → web + `/api` + `/auth` → api (see `infra/Caddyfile`).
  - `halfbuiltapi.solomon.wtf` → api (webhooks, `/health`).
- **TLS today:** zone SSL mode **Full**; Caddy uses **`tls internal`** behind Cloudflare (no Origin CA required for the hackathon spike). Do not change global SSL mode for other records on the zone.
- **Deploy:** `scripts/deploy.sh` — rsync/git pull + `docker compose build` **on the box** (linux/amd64; dev laptops may be ARM).

## Consequences

- Mollie and integration URLs use the API hostname.
- GitHub OAuth callback stays on the **web** host so cookies land correctly (ADR-002).
- Local webhook testing needs tunnel or deployed API.

**Amended by §0a (11:00 judge round):** Product URLs and stake demo assume this host pair is live before room onboarding; planted demo user rehearsed against prod test mode.