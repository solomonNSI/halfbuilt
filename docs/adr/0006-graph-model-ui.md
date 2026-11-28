# ADR-006: Graph model and UI

**Status:** Accepted (2026-11-28)

## Context

The pitch needs a memorable room view, but judges asked for a list-first product and fewer hairballs. React Flow was rejected in favour of canvas force layout.

## Decision

- **Nodes:** users and selected projects on the graph. Each person shows up to **3** `selected` projects (`MAX_SELECTED_PROJECTS`); Reviewer pre-ranks via `halfbuiltScore`; user can swap via `PATCH /api/projects/:id`.
- **Edges (`edges` table):** kind `twin` (v1). Built from pgvector shortlist → Reviewer labels at scan time (ADR-005). Same-owner pairs excluded. **`complements` edges:** v2 (second embedding / other-half matching).
- **Product surface:** **`GET /api/me` → `twins[]`** is the ranked, searchable “Your twins” list (label, purposes, `whyTalk`). That is the primary UX on `/me`.
- **Room surface:** **`/wall`** — spotlight feed (`GET /api/wall`), dimmed graph background, big cards for joins/stakes/ships; **`GET /api/graph`** for the full force layout when needed.
- **Rendering:** **`react-force-graph-2d`** (canvas). Load with Next **`dynamic(..., { ssr: false })`** so the graph never SSRs (bundle in `HalfbuiltGraph.tsx`).
- **Stake visibility:** active stakes appear in wall `reviving` with countdown.

## Consequences

- ~800 nodes for ~100 people stays readable with 6–7 projects each ("6-7": six pre-selected, up to seven).
- Edge reasons are precomputed (`label`, `whyTalk`), not generated on click.
- Fixture `fixtures/graph.json` supports UI before API merge.

**Amended by §0a (11:00 judge round):** List-first `/me`, `/wall` spotlight, top-8→2–3 twin edges with scan-time labels; complements deferred to v2.