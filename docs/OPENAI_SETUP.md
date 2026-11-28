# OpenAI (hackathon)

Halfbuilt **must** call OpenAI somewhere (event rule): Reviewer on READMEs, embeddings for similarity, twin edge labels.

## Keys

Stored as `OPENAI_API_KEY` in `secrets/dev.enc.yaml` (and prod). Optional overrides:

- `OPENAI_REVIEW_MODEL` — default `gpt-4o-mini`
- `OPENAI_EMBED_MODEL` — default `text-embedding-3-small`

## No credits yet?

**Do this at the venue first:** the event is **supported by OpenAI**. Ask organizers / OpenAI folks for hackathon API credits or a team key before 12:45.

**While waiting, the app still works:**

| Mode | Env | Behavior |
|------|-----|----------|
| Normal | `OPENAI_API_KEY` set, credits OK | Full Reviewer + embeddings + twin labels |
| Degraded | `HALFBUILT_LLM_STUB=1` | Deterministic fake reviews + random-ish tags from README keywords; **no embeddings** — twin edges from tag overlap only (good enough for wall demo) |
| Hybrid | stub off, quota errors | API returns `429`/`insufficient_quota` → per-repo retry once, then stub that repo and continue scan |

Implement stub in `packages/ai` only; never commit real keys.

**Cost order of battle** (when credits are tight):

1. Skip `boilerplate`/`empty` before embedding
2. One Reviewer call per repo (not separate edge-reason calls; twins picked in same response)
3. Embeddings: **one** vector per project (`purpose` + tags), not two — `complements` is v2 anyway
4. Cap 15 repos per user for launch, 30 later

## Quick check

```bash
export SOPS_AGE_KEY_FILE=~/.config/sops/age/keys.txt
sops exec-env secrets/dev.enc.yaml 'curl -sS https://api.openai.com/v1/models \
  -H "Authorization: Bearer $OPENAI_API_KEY" | head -c 200'
```

If you get `insufficient_quota`, you need billing/credits on the [OpenAI platform](https://platform.openai.com/settings/organization/billing).