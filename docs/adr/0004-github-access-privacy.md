# ADR-004: GitHub access and privacy

**Status:** Accepted (2026-11-28)

## Context

Judges and the room care what we read from GitHub and what we store. The original plan used a GitHub App for private repos on day one; judge feedback cut scope and moved auth off the onboarding path.

## Decision

- **Onboarding (no OAuth):** User submits **GitHub username** → `POST /api/join` creates a user, sets **`hb_session`** signed cookie (`SESSION_SECRET`), enqueues a scan.
- **README and metadata fetch:** Server **`GITHUB_TOKEN`** (PAT) calls the GitHub REST API — public repos, README bodies, and repo metadata (`pushed_at`, stars, issues, etc.). Cap **15 repos per user** (`MAX_REPOS_PER_USER` in `packages/shared`).
- **Identity for staking:** **GitHub OAuth App**, **no scopes** (identity only). `GET /auth/github` → callback sets `users.verifiedAt` when login matches session user. Required before `POST /api/stakes` (`VERIFY_REQUIRED` otherwise).
- **Private repos via GitHub App** (pick repos, read-only): **stretch / v2** — not on the critical path today.
- **Storage:** Full README text is kept only until review completes, then **`readme_text` cleared**; we retain sha, Reviewer JSON, purpose fields, and embedding.
- **Unpushed work:** `POST /api/projects` adds a title + one sentence without a repo (covers private/unpushed ideas).

No email/password or magic links.

## Consequences

- Privacy pitch: “public repos, READMEs only, summary + embedding kept.”
- Rate limits: one server token (5k/hr); queue concurrency limits blast radius (ADR-005).
- OAuth credentials live in SOPS (ADR-009); never committed.

**Amended by §0a (11:00 judge round):** Username-only onboarding and OAuth-only-when-staking replace “Sign in with GitHub” as step one. GitHub App private-repo flow deferred to v2.