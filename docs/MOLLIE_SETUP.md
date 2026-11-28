# Mollie (hackathon, test mode only)

Halfbuilt uses Mollie **only in test mode**: no real money, no live KYC today. The product (per plan) is **€5 "Stake to revive"** — payment → webhook → unlock; later a **refund** in test when the user "ships."

Docs: [Testing](https://docs.mollie.com/overview/testing) · [Create payment](https://docs.mollie.com/reference/create-payment) · [Create account](https://docs.mollie.com/docs/create-an-account)

## 1. Account (≈5 min)

1. Sign up: [my.mollie.com](https://my.mollie.com) (or follow the link from the Launch Day materials).
2. You can use **test mode immediately**. Full **live** verification (ID, bank, website review ~10 days) is **not** required for `test_` keys.
3. In the dashboard, switch to **Test mode** (toggle, usually top of dashboard).

**Tip at the venue:** Mollie is a sponsor — if signup or keys are blocked, ask at the **14:30 Mollie / Codex demo** (Ksenia).

## 2. API key

1. **Developers** → **API keys** (or **Profiles** → your profile → **API keys**).
2. Copy the **Test API key** — it must start with `test_`.
3. Never commit it. Do **not** use a `live_` key; the API will refuse to start with one.

## 3. Profile / website (if prompted)

Mollie may ask for a website URL when you enable methods. Use:

- `https://halfbuilt.solomon.wtf`

A one-page “coming soon” is enough for hackathon test mode.

## 4. Store the key

### Option A — sops (preferred)

```bash
cd halfbuilt
export SOPS_AGE_KEY_FILE=~/.config/sops/age/keys.txt
sops secrets/dev.enc.yaml
# set MOLLIE_API_KEY: test_...
```

### Option B — `.env` then sync

Add to `.env`:

```
MOLLIE_API_KEY=test_...
```

Then:

```bash
export SOPS_AGE_KEY_FILE=~/.config/sops/age/keys.txt
set -a && source .env && set +a
sops --set '["MOLLIE_API_KEY"] "'"$MOLLIE_API_KEY"'"' secrets/dev.enc.yaml
```

## 5. Webhooks (when the API is on Hetzner)

Mollie **cannot** call `localhost`. Use the **public API host**:

| Env | Webhook URL |
|-----|-------------|
| Production | `https://halfbuiltapi.solomon.wtf/webhooks/mollie` |

You normally set `webhookUrl` **per payment** when creating it (our Express app does this). No dashboard webhook is strictly required if every create-payment includes `webhookUrl`.

**Local dev:** [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) tunnel to `localhost:4000`, or test payments only against the deployed API.

Flow:

1. Create payment with `amount`, `redirectUrl`, `webhookUrl`, `metadata` (e.g. `stakeId`, `userId`).
2. Redirect user to `_links.checkout.href`.
3. On the **test checkout screen**, choose **Paid**, **Failed**, or **Canceled** (no real card).
4. Mollie POSTs to your webhook with `id=tr_…` — handler fetches the payment and updates the stake.
5. User lands on `redirectUrl`; the UI **polls** until webhook has run (don’t trust redirect alone).

## 6. Quick test (curl)

After you have a key:

```bash
curl -sS https://api.mollie.com/v2/payments \
  -u "test_YOUR_KEY:" \
  -d amount[currency]=EUR \
  -d amount[value]=5.00 \
  -d description="Halfbuilt stake test" \
  -d redirectUrl=https://halfbuilt.solomon.wtf/stakes/test/return \
  -d webhookUrl=https://halfbuiltapi.solomon.wtf/webhooks/mollie
```

Open the `_links.checkout.href` from the JSON response.

## 7. Refunds (stake “ship” demo)

Test-mode **paid** payments support refunds via the API ([Refunds](https://docs.mollie.com/reference/create-refund)). The API issues it when the user submits a demo URL and passes the “shipped” check.

## 8. What we are not doing today

- **Live** payments (`live_` keys)
- **Mollie Connect** / paying sellers on-platform
- Marketplace escrow