# ADR-0007: Payments — Stake to revive (Mollie test mode)

**Status:** Accepted (2026-11-28)

## Context

The original plan had a €9 membership paywall and a marketplace. §0a reframed money as **follow-through**, not buying code or contacts. One Mollie flow must demo payment, webhook, and refund on stage.

## Decision

- **Single product:** “Stake to revive” — **€5** (`STAKE_AMOUNT_CENTS = 500`), Mollie **test mode only**.
- **Boot guard:** `apps/api/src/env.ts` throws if `MOLLIE_API_KEY` starts with `live_`.
- **Flow:**
  1. Verified user `POST /api/stakes { projectId, deadlineDays: 7|14 }` → Mollie checkout URL.
  2. Webhook `POST /webhooks/mollie` (form `id=tr_...` on **API host**) idempotently updates `payments` and activates stake (`stakes.status = active`). Unlock **full Reviewer report** (`ProjectReport`) on that project.
  3. Client polls `GET /api/stakes/:id` until not `pending` (redirect race fix).
  4. `POST /api/stakes/:id/ship { demoUrl }` — checks new GitHub push since stake (if repo) + demo URL responds → **Mollie Refunds API** → `shipped` / `refunded`.
  5. Missed deadline → `missed` (stake to pot; shown on wall). Stretch: **co-stake**.
- **Schema:** `stakes` + `payments` audit log (replaces `listings` from the original plan).
- Webhook URL prod: `https://halfbuiltapi.solomon.wtf/webhooks/mollie`.

## Consequences

- No GDPR “pay for contact” story; nothing is transferred legally — refundable commitment deposit.
- Test checkout supports paid/failed/cancelled for demos.
- Live mode waits on Mollie KYC after the event.

**Amended by §0a (11:00 judge round):** This ADR **replaces** the founding-member paywall and ties payment to stake + report unlock + refund-on-ship.