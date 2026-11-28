# ADR-0003: Postgres + pgvector + Drizzle

**Status:** Accepted (2026-11-28)

## Context

Twin matching needs vector similarity. Prisma’s pgvector story is awkward for hackathon speed. We want typed SQL, migrations in-repo, and one database on the Hetzner box.

## Decision

- **PostgreSQL 17** with the **pgvector** extension.
- **Drizzle ORM** with native `vector(1536)` on `projects.embedding` and HNSW index (`vector_cosine_ops`).
- Schema lives in `packages/db/src/schema.ts`; migrations via `pnpm db:migrate`.
- **Local:** `infra/compose.dev.yml` runs `pgvector/pgvector:pg17` on port 5432 (`POSTGRES_USER/PASSWORD/DB=halfbuilt`).
- **Prod:** Postgres in the same Docker Compose stack as web, api, and Caddy (ADR-010).

Core tables: `users`, `sessions`, `projects`, `edges`, `scan_jobs`, `stakes`, `payments`, `events`.

## Consequences

- All apps import `@halfbuilt/db` for queries; schema changes go through a single reviewed migration.
- Embeddings are required for twin shortlists; stub mode may leave `embedding` null (ADR-005).
- Backups: nightly `pg_dump` on the server (deploy runbook).