# Architecture Decision Records

Hackathon decisions for Halfbuilt. **§0a in the launch plan wins** over older ADR text; amended ADRs call that out inline.

| ADR | Title | Status |
|-----|-------|--------|
| [0001](./0001-monorepo.md) | Turborepo + pnpm workspaces | Accepted |
| [0002](./0002-web-api-split.md) | Next UI + Express API, same-origin proxy | Accepted |
| [0003](./0003-postgres.md) | Postgres + pgvector + Drizzle | Accepted |
| [0004](./0004-github-access-privacy.md) | GitHub access & privacy | Accepted (amended §0a) |
| [0005](./0005-scan-openai-reviewer.md) | Scan + OpenAI Reviewer | Accepted (amended §0a) |
| [0006](./0006-graph-model-ui.md) | Graph model & UI | Accepted (amended §0a) |
| [0007](./0007-payments-mollie.md) | Stake to revive (Mollie test) | Accepted (replaces paywall) |
| [0008](./0008-marketplace.md) | Marketplace / adopt | **Superseded** by 0007 |
| [0009](./0009-secrets-sops-age.md) | SOPS + age secrets | Accepted |
| [0010](./0010-deploy.md) | Hetzner deploy | Accepted |

Related setup: [GITHUB_SETUP.md](../GITHUB_SETUP.md), [MOLLIE_SETUP.md](../MOLLIE_SETUP.md), [OPENAI_SETUP.md](../OPENAI_SETUP.md).

Contract source of truth: `packages/shared/src/api.ts`.