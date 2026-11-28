# User stories — Halfbuilt

**Thesis:** AI made code free. Halfbuilt sells follow-through.

**Tagline:** *Every halfbuilt project has another half.*

**Live:** [halfbuilt.solomon.wtf](https://halfbuilt.solomon.wtf) · Repo: [solomonNSI/halfbuilt](https://github.com/solomonNSI/halfbuilt)

## Personas

| Persona | Who |
|--------|-----|
| **Room developer** | Laptop user joining the graph with public GitHub work |
| **Staker** | Developer who proves identity and pays €5 (Mollie test) to revive a project |
| **Twin** | Another builder who appears as a match on someone else’s twins list |
| **Wall audience / judge** | Room watching `/wall` during demos |
| **Organiser / demo host** | Runs seed, deploy, and the 90s pitch beat |

---

### US-01 — Join with a GitHub username

**As a** room developer, **I want** to enter my GitHub username without a password, **so that** Halfbuilt can scan my public work and add me to the graph.

**Priority:** P0

**Acceptance criteria**

- **Given** a valid GitHub login, **when** I submit join, **then** the API sets an `hb_session` cookie and starts a scan job.
- **Given** the scan runs, **when** I poll status, **then** I see progress (`queued` → `running` → `done`) with processed/total counts and the job finishes in about 20 seconds for a typical profile.
- **Given** an unknown username, **when** I join, **then** I get `404` / `GITHUB_USER_NOT_FOUND`.

---

### US-02 — OpenAI Reviewer on each repo

**As a** room developer, **I want** each eligible repo reviewed by the **OpenAI Reviewer** (`gpt-5.4-mini` in prod config), **so that** I get purpose, one-liner, stage, % built, missing pieces, why it died, and a finishing plan.

**Priority:** P0

**Acceptance criteria**

- **Given** owned, non-fork, public repos pushed within the last 3 years (max 15), **when** the scan runs, **then** READMEs and metadata are fetched and sent to the Reviewer.
- **Given** no push in 60+ days, **when** the Reviewer assigns stage, **then** the project is marked **stalled** regardless of README tone.
- **Given** boilerplate or empty READMEs, **when** reviewed, **then** those repos are **skipped** and do not appear as real projects.
- **Given** a completed review, **when** stored, **then** full README text is cleared; only sha, summary fields, embedding, and Reviewer JSON remain.

---

### US-03 — Pre-select six projects on the graph (up to seven)

**As a** room developer, **I want** the top three Reviewer-ranked projects pre-selected for the graph, **so that** I land on `/me` with twins already wired.

**Priority:** P0

**Acceptance criteria**

- **Given** my first successful scan with reviewed projects, **when** linking runs, **then** up to three highest `halfbuiltScore` repos are marked `selected`.
- **Given** I already chose selections, **when** a rescan finishes, **then** my manual picks are not overwritten.

---

### US-04 — Swap selections and confess

**As a** room developer, **I want** to change which 6–7 projects are on the graph and optionally add “Why did it die?”, **so that** the room sees the story I care about.

**Priority:** P0

**Acceptance criteria**

- **Given** fewer than three selected projects, **when** I set `selected: true` on another reviewed project, **then** it joins the graph and twins re-link.
- **Given** seven projects already selected, **when** I select an eighth, **then** the API returns **409 CONFLICT**.
- **Given** a selected project I own, **when** I PATCH a confession (≤280 chars), **then** it appears on the project summary and graph node.

---

### US-05 — Add an unpushed project

**As a** room developer, **I want** to add a title and one sentence for work not on GitHub, **so that** private or never-pushed ideas still enter the graph and twin matching.

**Priority:** P1

**Acceptance criteria**

- **Given** an active session, **when** I POST `/api/projects` with title + description, **then** a `source: unpushed` project is created and can be selected like a repo project.
- **Given** an unpushed project is staked and shipped, **when** ship checks run, **then** the “new push since payment” check is waived (demo URL still required).

---

### US-06 — Your twins list (the product)

**As a** room developer, **I want** a ranked, searchable **Your twins** list on `/me`, **so that** I know who to talk to and why.

**Priority:** P0

**Acceptance criteria**

- **Given** three selected reviewed projects, **when** I open `/me`, **then** I see twins with ≤6-word labels, both projects’ purposes, and a “why talk” sentence.
- **Given** many twins, **when** I search, **then** the list filters without a full page reload.
- **Given** embedding shortlist + Reviewer pick, **when** twins are built, **then** each selected project has **2–3** twin edges to **other people’s** selected projects (never same-owner pairs).

---

### US-07 — Project detail page

**As a** twin or visitor, **I want** `/p/[id]` to show a project’s public summary and twin links, **so that** I can decide whether to reach out.

**Priority:** P1

**Acceptance criteria**

- **Given** a project id on the graph, **when** I open the page, **then** I see title, stage, one-liner, owner login, and related twins.
- **Given** I have not paid a stake on that project, **when** I view detail, **then** the full **Reviewer report** (missing-to-finish, finishing plan, etc.) is not shown.

---

### US-08 — Prove identity before staking

**As a** staker, **I want** GitHub OAuth only when I stake, **so that** join stays frictionless but payments attach to the real account holder.

**Priority:** P0

**Acceptance criteria**

- **Given** I joined by username only (`verified: false`), **when** I POST `/api/stakes`, **then** I get **403** `VERIFY_REQUIRED` with a `verifyUrl` to `/auth/github`.
- **Given** I complete OAuth and my GitHub login matches my session user, **when** I stake, **then** `verified: true` and stake creation proceeds.
- **Given** OAuth scope, **when** I authorize, **then** GitHub is asked for **identity only** (no repo scopes).

---

### US-09 — Stake to revive (Mollie test)

**As a** staker, **I want** to pay **€5** in Mollie **test mode** with a 7- or 14-day deadline, **so that** I commit to finishing one project.

**Priority:** P0

**Acceptance criteria**

- **Given** I own a project and am verified, **when** I create a stake, **then** I receive a Mollie checkout URL and stake status `pending`.
- **Given** checkout completes as **Paid**, **when** the webhook runs (or the stake page poll syncs payment status), **then** stake becomes **`active`**, deadline is set, and a **`stake_active`** event fires.
- **Given** an open checkout still valid, **when** I stake the same project again, **then** the existing checkout is reused instead of creating duplicates.
- **Given** a `live_` Mollie key, **when** the API boots, **then** it refuses to start (test mode only).

---

### US-10 — Unlock the full Reviewer report

**As a** staker, **I want** the deep finishing report when my stake is active, **so that** I know exactly what “done” means.

**Priority:** P0

**Acceptance criteria**

- **Given** stake status `active` (or later `shipped` / `refunded` / `missed`), **when** I GET `/api/stakes/:id` or view `/stake/[id]`, **then** the full `ProjectReport` is present (missing-to-finish, why it died, finishing plan, other half, looking-for).
- **Given** payment just cleared, **when** the stake activates, **then** a deeper report may regenerate using **`gpt-5.5`** (activation pass); until then the scan-time report still unlocks.

---

### US-11 — Wall: reviving countdown and spotlight

**As a** wall audience member, **I want** `/wall` to highlight new activity and active stakes, **so that** the room feels the loop.

**Priority:** P0

**Acceptance criteria**

- **Given** an active stake, **when** I view `/wall`, **then** the project appears under **reviving** with a countdown to `deadlineAt` and the graph dims behind spotlight cards.
- **Given** recent events (join, scan done, stake active, shipped, refunded, missed), **when** the wall polls, **then** big cards appear with impact effects for each new item.
- **Given** aggregate stats, **when** the wall loads, **then** I see **real builders** count, reviving/shipped counts, and **pot** (missed stakes).

---

### US-12 — Ship demo and automatic refund

**As a** staker, **I want** to submit a demo URL and pass ship checks, **so that** Mollie refunds my €5 test payment.

**Priority:** P0

**Acceptance criteria**

- **Given** stake `active`, **when** I POST ship with a demo URL, **then** the server checks (1) a **new GitHub push after `paidAt`** for repo projects, and (2) demo URL responds with status &lt; 400.
- **Given** both checks pass, **when** ship succeeds, **then** stake moves to `shipped`, then **`refunded`** when Mollie confirms the refund, and a wall spotlight fires.
- **Given** a failed refund, **when** I ship again or poll the stake page, **then** refund can be retried via payment status sync.

---

### US-13 — Missed deadline → pot

**As a** judge, **I want** missed stakes to stay in the pot, **so that** follow-through has a real cost in the demo narrative.

**Priority:** P1

**Acceptance criteria**

- **Given** stake `active` and `deadlineAt` in the past, **when** the stake sweeper runs (every 10 minutes, or ~30s after API boot), **then** status becomes **`missed`** and pot cents increase on `/wall`.
- **Given** a missed stake, **when** displayed, **then** the project is no longer “reviving” on the graph.

---

### US-14 — Interactive graph

**As a** room developer, **I want** `/graph` as an interactive force layout, **so that** I can explore users, projects, and twin edges.

**Priority:** P1

**Acceptance criteria**

- **Given** public graph data, **when** I open `/graph`, **then** I see user and project nodes, own/twin links, and reviving nodes with deadlines where applicable.
- **Given** optional `?focus=<userId>`, **when** loaded, **then** the layout emphasizes that builder’s neighborhood.

---

### US-15 — Honest seeds and real-builder count

**As a** judge, **I want** seed data labeled and real builders counted separately, **so that** the wall is trustworthy.

**Priority:** P1

**Acceptance criteria**

- **Given** seed user `@solomonNSI` with five real public repos (`pnpm seed`), **when** I view stats, **then** those users/projects show `isSeed: true` and are excluded from **real builders**.
- **Given** a non-seed user with at least one reviewed project, **when** stats refresh, **then** **real builders** increments.

---

### US-16 — Privacy and public data only

**As a** cautious developer, **I want** only public GitHub data read at join, **so that** I know what Halfbuilt retains.

**Priority:** P0

**Acceptance criteria**

- **Given** join without OAuth, **when** the scan runs, **then** only **public** repos are considered (server `GITHUB_TOKEN`); nothing asks for my private repos at onboarding.
- **Given** a finished review, **when** I read the privacy copy on join, **then** it matches behavior: README bodies not kept after review; summaries and embeddings remain.

---

### US-17 — Mobile-friendly room use

**As a** room developer on a phone, **I want** core flows usable on a small screen, **so that** I can join and browse twins between sessions.

**Priority:** P1

**Acceptance criteria**

- **Given** a phone viewport, **when** I use `/`, `/join`, `/me`, and `/p/[id]`, **then** layout remains readable and tappable (laptop-first but no horizontal trap).
- **Given** `/wall` or `/graph`, **when** on mobile, **then** the experience is acceptable but optimized for projector/laptop viewing.

---

## Stretch (not shipped today)

### US-S1 — Co-stake

**As a** staker, **I want** a friend to add money on the same revival, **so that** accountability is shared.

**Priority:** Stretch — noted in ADR-0007; no API route yet.

### US-S2 — Private repos (GitHub App)

**As a** developer, **I want** to opt in to read-only private repo picks, **so that** unfinished private work can be reviewed.

**Priority:** Stretch — ADR-0004 defers GitHub App to v2.

### US-S3 — Complements edges

**As a** room developer, **I want** “other half” complement links, not only twins, **so that** adjacent skills match too.

**Priority:** Stretch — schema supports `complements`; matching is v2 (ADR-0006).

### US-S4 — Pot payout

**As an** organiser, **I want** missed stakes paid out to shippers or charity, **so that** the pot is more than a counter.

**Priority:** Stretch — pot is display-only; no payout flow today.