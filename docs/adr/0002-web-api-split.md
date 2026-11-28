# ADR-0002: Next.js UI + Express API (same-origin session)

**Status:** Accepted (2026-11-28)

## Context

GitHub OAuth, Mollie webhooks, long-running scans, and signed cookies belong on a dedicated API. Next.js should not own those routes. The session cookie must be **first-party** on the web hostname so SSR and the browser share auth without CORS.

## Decision

- **Next.js** = pages and client components only. No Route Handlers for product API.
- **Express** = all `/api/*`, `/auth/*`, `/webhooks/*`, `/health`.
- **Same-origin in the browser:** `halfbuilt.solomon.wtf` serves the UI and proxies API paths to Express.
  - **Dev:** `apps/web/next.config.ts` rewrites `/api/*` and `/auth/*` → `API_INTERNAL_URL` (default `http://localhost:4000`).
  - **Prod:** Caddy on the box (`infra/Caddyfile`) reverse-proxies `/api` and `/auth` to the API container; everything else → Next standalone.
- **Second public hostname:** `halfbuiltapi.solomon.wtf` → API only (Mollie webhook, health checks, direct API access).

Cookies are set for the web origin; the API sees them on proxied requests.

## Consequences

- Webhooks and OAuth callback URLs are documented per host (ADR-010).
- Local dev uses ports **3000** (web) and **4000** (api).
- Two Cloudflare A records; SSL terminates at Cloudflare with origin TLS on the box.

**Amended by §0a (11:00 judge round):** Onboarding no longer starts at `/auth/github`; join is `POST /api/join` with username only. OAuth remains on `/auth/github` for identity verification before staking.