# ADR-0001: Turborepo monorepo with pnpm workspaces

**Status:** Accepted (2026-11-28)

## Context

Halfbuilt is built by several people in parallel on hackathon day. We need one repo, fast local dev, a frozen API contract, and clear package boundaries so work streams do not collide.

## Decision

- **pnpm workspaces** + **Turborepo** for task orchestration (`turbo.json`: `build`, `typecheck`, `dev`).
- Layout:
  - `apps/web` — Next.js (UI only)
  - `apps/api` — Express (API, auth, webhooks)
  - `packages/shared` — Zod schemas and types (**the contract**)
  - `packages/db` — Drizzle schema and migrations
  - `packages/ai` — OpenAI Reviewer helpers
  - `packages/config` — shared tsconfig/eslint
- Internal packages are consumed as **TypeScript source** (workspace `*` deps, `transpilePackages` in Next). No pre-publish step for local dev.
- API runs with **tsx** in dev (`pnpm --filter @halfbuilt/api dev`).
- Root scripts: `pnpm dev`, `db:up`, `db:migrate`, `dev:secrets` (see ADR-009).

## Consequences

- Each work stream owns its directories; `packages/shared` and `packages/db` change only through a reviewed contract update.
- `turbo build` must pass before deploy; env vars pass through via `globalPassThroughEnv`.
- Slightly longer cold starts than a single Next app, but matches the requested stack and keeps the API separate from SSR.