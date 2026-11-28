# ADR-0008: Marketplace (listings and adopt)

**Status:** Superseded by ADR-0007 amendment (2026-11-28)

## Context

The launch plan included owner-set prices, Mollie checkout for “adopt”, and contact reveal after purchase. Judges asked what the buyer legally receives when AI can rebuild code from a README.

## Decision (original, not implemented)

- Owners list projects €5–€500; buyers pay the platform; webhook marks sold; checklist for repo transfer and handover. No escrow; seller payouts need Mollie Connect (v2).

## Why superseded

- **Nothing is transferred** — the value is finishing, not the repo artifact.
- A marketplace invited “why pay for spaghetti?” and GDPR questions about paywalled contacts.
- §0a consolidated money into **one stake** that unlocks the finishing plan (Reviewer report) and refunds on ship.

## Consequences

- No `listings` table in the shipped schema; use `stakes` only.
- Pitch answer: “We don’t sell code; you stake on finishing. Refunded via Mollie when you ship.”
- Stretch “adopt / handover” may return as co-stake or v2 if scope allows — not today’s code path.

**Amended by §0a (11:00 judge round):** Status flipped from Accepted marketplace to **Superseded** when ADR-0007 was rewritten for Stake to revive.