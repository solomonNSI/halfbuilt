# Halfbuilt

**Thesis:** AI made starting cheap; finishing is still scarce. Halfbuilt finds your **twins** — people half-building the same thing — and lets you put **€5 (test)** on the line to revive one project by a deadline. Ship → Mollie refund. Miss → stake stays in the pot.

**Tagline:** *Every halfbuilt project has another half.*

## Core loop

1. Enter **GitHub username** → scan public READMEs + metadata (~20s).
2. Reviewer ranks projects; you pick **3** + optional confession (or add an unpushed idea).
3. **`/me`** shows searchable **Your twins** (labels, purposes, why talk).
4. **GitHub OAuth** (identity only) to prove it’s you → **Stake to revive** (7 or 14 days) via Mollie test checkout.
5. Full **Reviewer report** unlocks; node shows **reviving** on **`/wall`** → submit **demo URL** + new push → automatic **refund**.

## Architecture

```
apps/web/           Next.js App Router (UI)
apps/api/           Express (API, auth, webhooks)
packages/shared/    Zod API contract
packages/db/        Drizzle + migrations
packages/ai/        Reviewer, embeddings, twin picks
packages/config/    shared TS/eslint config
infra/              compose, Caddyfile, Dockerfiles
docs/adr/           ADRs 0001–0010
secrets/            SOPS-encrypted env
```

Web at **:3000**, API at **:4000**. In dev, Next rewrites `/api` and `/auth` to Express (same as prod Caddy).

## Local dev

```bash
pnpm install
pnpm db:up
DATABASE_URL=postgresql://halfbuilt:halfbuilt@localhost:5432/halfbuilt pnpm db:migrate
pnpm dev:secrets   # or export DATABASE_URL, SESSION_SECRET, GITHUB_TOKEN, …
```

Optional: `HALFBUILT_LLM_STUB=1` for offline Reviewer/embeddings. Seed: `pnpm seed`.

## API routes (`packages/shared/src/api.ts`)

| Method | Path |
|--------|------|
| POST | `/api/join` |
| GET | `/api/scan/status` · POST `/api/scan` |
| GET | `/api/me` |
| GET | `/api/graph` · GET `/api/wall` |
| GET · PATCH | `/api/projects/:id` · POST `/api/projects` |
| GET | `/auth/github` · GET `/auth/github/callback` · POST `/auth/logout` |
| POST | `/api/stakes` · GET `/api/stakes/:id` · POST `/api/stakes/:id/ship` |
| POST | `/webhooks/mollie` |
| GET | `/health` |

## Docs

- [User stories](./docs/USER_STORIES.md) · [Testing](./docs/TESTING.md)
- [ADRs](./docs/adr/README.md) · [GitHub setup](./docs/GITHUB_SETUP.md) · [Mollie](./docs/MOLLIE_SETUP.md) · [OpenAI](./docs/OPENAI_SETUP.md)

Prod: `https://halfbuilt.solomon.wtf` (UI + proxied API) · `https://halfbuiltapi.solomon.wtf` (webhooks).