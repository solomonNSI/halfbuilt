# Testing — Halfbuilt

Concise guide for production smoke tests, demo rehearsal, local dev, and edge cases.

## 1. Quick links

| What | URL |
|------|-----|
| Production UI | https://halfbuilt.solomon.wtf |
| API health (direct) | https://halfbuiltapi.solomon.wtf/health |
| API health (via UI proxy) | https://halfbuilt.solomon.wtf/api/… (Next rewrites to Express) |
| Wall (projector) | https://halfbuilt.solomon.wtf/wall |
| Graph | https://halfbuilt.solomon.wtf/graph |
| Mollie webhook host | https://halfbuiltapi.solomon.wtf/webhooks/mollie |

Expected health JSON: `{ "ok": true }`.

---

## 2. Five-minute manual test (production)

Maps to **P0** user stories. Use a GitHub account with a few **public, non-fork** repos and at least one push in the last three years.

1. **Join** — Open https://halfbuilt.solomon.wtf → enter your GitHub username → submit.  
   **Expect:** Redirect into scan UI; progress advances; completes in ~20s with Reviewer messaging.

2. **Scan result** — When status is `done`, open **Your twins** (`/me`).  
   **Expect:** Six projects pre-selected (up to seven); purposes and one-liners; twins list non-empty if others are on the graph (seed `@solomonNSI` helps).

3. **Tweak graph** — Deselect one project, select another (stay at ≤3); optional confession on one project.  
   **Expect:** PATCH succeeds; twins refresh; selecting an 8th returns conflict in UI/API.

4. **Project page** — Click a project → `/p/[id]`.  
   **Expect:** Public summary and twins; full finishing report **hidden** until staked.

5. **Stake gate** — Choose **Stake to revive** on a project without OAuth.  
   **Expect:** Prompt to prove GitHub identity → OAuth → return to stake flow.

6. **Mollie checkout** — Pick **7** or **14** days → pay **€5** on Mollie **test** checkout.  
   **Test card (credit card):** e.g. `4543 4740 0224 9996` or `5555 5555 5555 4444`, any future expiry, any CVC.  
   If the test UI asks for outcome, choose **Paid** (Failed/Canceled exercise US-09 negatives).  
   Only **card** + **Klarna** are enabled on the test profile.  
   **Expect:** Return URL; `/stake/[id]` polls until `active`; **full Reviewer report** visible.

7. **Wall** — Open `/wall` in another tab.  
   **Expect:** Spotlight for stake; project under **reviving** with countdown; **real builders** excludes seed label.

8. **Ship + refund** — On the stake page, submit a **demo URL** that returns HTTP &lt; 400 (e.g. `https://halfbuilt.solomon.wtf`).  
   **For a GitHub repo project:** push a commit **after** payment (or use an **unpushed** project to skip push check).  
   **Expect:** Ship checks `newPush` + `demoUrlOk` pass → status `shipped` then `refunded`; wall shows **refunded** event.

---

## 3. Demo rehearsal script (~90s)

**Before the room:** `pnpm seed` (five real repos for `@solomonNSI`); optionally `pnpm seed -- --demo-users alice,bob` for extra nodes. Confirm `/wall` shows seeds honestly.

| Beat | Action | Say (example) |
|------|--------|----------------|
| 0:00 | `/wall` on projector | “Every halfbuilt project has another half — this wall is the room’s heartbeat.” |
| 0:15 | Laptop: join as **pre-staged** demo user (already seeded or quick join) | “No password — just your GitHub username. We read public READMEs only.” |
| 0:35 | Scan completes → `/me` | “The **OpenAI Reviewer** ranks your repos; you keep 6 or 7; these are your **twins** — who’s building the same thing.” |
| 0:50 | Open one twin → `/p/[id]` | “Purpose and stage are free; the finishing plan unlocks when you put money on follow-through.” |
| 1:00 | **Stake** → OAuth → Mollie **Paid** (test card) | “€5 test stake — prove it’s you, pick a deadline. Miss it, money stays in the pot.” |
| 1:15 | `/wall` spotlight | “Now it’s **reviving** with a countdown everyone can see.” |
| 1:25 | (Optional) Ship demo URL + mention push | “Ship demo plus a push → automatic Mollie **refund**. AI made code free; we sell follow-through.” |

Keep a **backup path:** unpushed project + public demo URL if live push is awkward on stage.

---

## 4. Automated smoke test (`scripts/e2e.ts`)

Runs HTTP checks against local or prod. No browser; stake payment still needs a human to mark **Paid** on Mollie unless already paid.

**Core loop (no payment):**

```bash
pnpm --filter @halfbuilt/api exec tsx ../../scripts/e2e.ts \
  --base https://halfbuilt.solomon.wtf \
  --user YOUR_GITHUB_LOGIN
```

**Local:**

```bash
pnpm --filter @halfbuilt/api exec tsx ../../scripts/e2e.ts \
  --base http://localhost:3000 \
  --api http://localhost:4000 \
  --user YOUR_GITHUB_LOGIN
```

**What it checks:** `GET /health` · `POST /api/join` (session cookie) · poll `GET /api/scan/status` (≤20s target) · `GET /api/me` (projects, twins) · `GET /api/graph` + `GET /api/wall` · `GET/PATCH /api/projects/:id` (confession round-trip).

**Stake (needs verified session cookie from browser DevTools):**

```bash
pnpm --filter @halfbuilt/api exec tsx ../../scripts/e2e.ts \
  --base https://halfbuilt.solomon.wtf \
  --user YOUR_GITHUB_LOGIN \
  --cookie 'hb_session=…' \
  --stake PROJECT_UUID
```

Completes Mollie **Paid** in the browser when prompted; script polls stake until `active` and report is non-null (5m timeout).

**Ship (paid active stake):**

```bash
pnpm --filter @halfbuilt/api exec tsx ../../scripts/e2e.ts \
  --base https://halfbuilt.solomon.wtf \
  --cookie 'hb_session=…' \
  --ship STAKE_UUID \
  --demo-url https://halfbuilt.solomon.wtf
```

**Unverified stake guard:**

Same as stake without `--cookie` — expects `403 VERIFY_REQUIRED`.

Exit code **1** if any step fails; prints a timing summary.

---

## 5. Local development

```bash
cd halfbuilt
pnpm install
pnpm db:up
DATABASE_URL=postgresql://halfbuilt:halfbuilt@localhost:5432/halfbuilt pnpm db:migrate
pnpm dev:secrets   # sops exec-env secrets/dev.enc.yaml → pnpm dev
```

| Item | Detail |
|------|--------|
| Web | http://localhost:3000 |
| API | http://localhost:4000 |
| Postgres | `compose.dev.yml` — pgvector on 5432 |
| Offline AI | `HALFBUILT_LLM_STUB=1` — stub Reviewer + tag overlap twins (no embeddings) |
| Seed | `pnpm seed` or `HALFBUILT_LLM_STUB=1 pnpm seed -- --demo-users login1,login2` |
| Quality | `pnpm typecheck` · `pnpm build` |
| Deploy | `./scripts/deploy.sh` (rsync to server, `compose.prod.yml` rebuild) |

Copy OAuth callback for local: `http://localhost:3000/auth/github/callback` — see [GITHUB_SETUP.md](./GITHUB_SETUP.md).

---

## 6. Edge cases checklist

| Case | How to verify | Expected |
|------|----------------|----------|
| Unknown username | Join `this-user-does-not-exist-zzz` | `404` `GITHUB_USER_NOT_FOUND` |
| No qualifying repos | Join account with no public non-fork pushes in 3y | Scan `done`, zero or few projects |
| 8th selection | PATCH an eighth `selected: true` | `409 CONFLICT` |
| Stake unverified | `POST /api/stakes` without OAuth | `403 VERIFY_REQUIRED` + `verifyUrl` |
| Payment failed/canceled | Mollie test checkout → Failed/Canceled | Stake `failed`; can create new checkout |
| Refund retry | Ship with Mollie glitch; poll stake page | `applyPaymentStatus` on poll; retry ship if `shipped` without refund id |
| Deadline sweep | Active stake past `deadlineAt` | Sweeper → `missed`; pot ↑ on wall |
| Empty wall | Fresh DB, no events | Stats zeros; spotlight empty; no crash |
| OpenAI quota | Prod without stub, exhausted key | Per-repo fallback to stub; scan continues |
| Live Mollie key | Set `MOLLIE_API_KEY=live_…` | API refuses boot |
| Reuse checkout | Two pending stakes same project | Second call returns same `checkoutUrl` while open |
| Webhook unreachable locally | Pay on local API without tunnel | Stake page poll still syncs Mollie → `active` |
| Push check rehearsal | `HALFBUILT_DEMO_SKIP_PUSH_CHECK=1` on API | Ship passes without new push (dev only) |

---

## 7. Troubleshooting

**Payment stuck on `pending`**

- Mollie webhooks cannot hit `localhost`. On production, webhooks use `https://halfbuiltapi.solomon.wtf/webhooks/mollie`.
- The stake page **polls** `GET /api/stakes/:id`, which calls `applyPaymentStatus` — you do not have to rely on redirect alone.
- Local: use [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) to expose port 4000, or test payments against deployed API.

**Cannot SSH or deploy**

- Confirm Hetzner firewall allows your IP for SSH.
- Deploy script resolves the `halfbuilt` server via `hcloud` context `solomon-playground`.

**Read API logs on the server**

```bash
ssh root@<server> 'cd /opt/halfbuilt && docker compose -f infra/compose.prod.yml logs -f api'
```

Replace `<server>` with the host you deploy to (from `scripts/deploy.sh` / your infra notes). Do not commit server IPs to the repo.

**Mollie / OpenAI setup**

- [MOLLIE_SETUP.md](./MOLLIE_SETUP.md) — test keys, webhook URL, refunds  
- [OPENAI_SETUP.md](./OPENAI_SETUP.md) — models, stub mode, quota behavior  

**Graph empty on first join**

- Run seed or have a second demo user join so twin shortlists have peers.