# ADR-005: Scan pipeline and OpenAI Reviewer

**Status:** Accepted (2026-11-28)

## Context

Halfbuilt’s signal is READMEs plus GitHub facts, turned into structured “Reviewer” output, embeddings, and twin edges. Cost, latency, and Wi-Fi failures must be survivable on event day.

## Decision

Per user scan job (`scan_jobs` table):

1. List owned non-fork public repos (max **15**), fetch README (truncate **6000** chars) and metadata.
2. **Stage rule first:** if last push older than **60 days** → `stalled` regardless of README optimism (`STALLED_AFTER_DAYS`).
3. **OpenAI Reviewer** — structured output (`ReviewerOutput` in `packages/shared/src/reviewer.ts`): verdict, purpose, oneLiner, stage, `percentBuilt`, tags, stack, `missingToFinish`, `finishingPlan`, `otherHalf`, `halfbuiltScore`, etc. Skip `boilerplate` / `empty`.
4. **One embedding** per project (`text-embedding-3-small`, 1536 dims) on purpose-related text — not a second `other_half_emb` on v1.
5. **Twin labels at scan time:** pgvector **top-8** other-owner candidates → Reviewer picks **2–3** with ≤6-word labels (`TwinPick`).
6. **Queue:** in-process **p-queue** (concurrency ~4). **No Redis.**
7. **Fallbacks:** `HALFBUILT_LLM_STUB=1` or missing `OPENAI_API_KEY` → deterministic stub review/embed/twins (`packages/ai`). On quota errors, degrade per-repo rather than failing the whole job.

Env: `OPENAI_REVIEW_MODEL`, `OPENAI_EMBED_MODEL`.

## Consequences

- Rescan via `POST /api/scan`; status on `GET /api/scan/status`.
- README cleared after review (ADR-004).
- Multi-instance scaling would need an external queue later; one API container is enough today.

**Amended by §0a (11:00 judge round):** Metadata-first staging, single embedding, 15-repo cap, stub/quota fallback, in-process queue — replaces dual embeddings and 30-repo cap from the original ADR table.