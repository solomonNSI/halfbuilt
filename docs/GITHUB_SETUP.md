# GitHub credentials (hackathon)

GitHub does not expose an API to create **OAuth Apps** or **fine-grained PATs**. The CLI (`gh`) can only use tokens you already have.

## Done automatically

| Item | Status |
|------|--------|
| Age public key in `.sops.yaml` | `age12m8e0w6tad6swqcxpljlerh98l2vx9zp638tfmcr4xq75v4wdy4qvg3a5a` (from `~/.config/sops/age/keys.txt`) |
| `GITHUB_TOKEN` in `secrets/dev.enc.yaml` | Your current `gh` login token (`solomonNSI`, authenticated API → **5000 req/hr** for README fetches). Replace with a dedicated fine-grained PAT before production. |
| `SESSION_SECRET` in `secrets/dev.enc.yaml` | Random 32-byte hex |

## You: two OAuth Apps (≈3 min each)

Open: [Register a new OAuth application](https://github.com/settings/applications/new)

### 1) Halfbuilt (prod)

| Field | Value |
|-------|--------|
| Application name | `Halfbuilt` |
| Homepage URL | `https://halfbuilt.solomon.wtf` |
| Authorization callback URL | `https://halfbuilt.solomon.wtf/auth/github/callback` |
| Enable Device Flow | off |

Create → copy **Client ID** → **Generate a new client secret** → copy secret once.

### 2) Halfbuilt (local dev)

Same form, name `Halfbuilt (dev)`:

| Field | Value |
|-------|--------|
| Homepage URL | `http://localhost:3000` |
| Authorization callback URL | `http://localhost:3000/auth/github/callback` |

### Add to sops

```bash
cd halfbuilt
export SOPS_AGE_KEY_FILE=~/.config/sops/age/keys.txt
sops secrets/dev.enc.yaml
```

Set in sops (or use a local `.env`; see below):

- `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` → prod app
- `GITHUB_OAUTH_CLIENT_ID_DEV` / `GITHUB_OAUTH_CLIENT_SECRET_DEV` → dev app

### `.env` names (local dev, gitignored)

| `.env` | `secrets/dev.enc.yaml` (sops) |
|--------|-------------------------------|
| `GITHUB_CLIENT_ID` | `GITHUB_OAUTH_CLIENT_ID` (prod OAuth) |
| `GITHUB_CLIENT_SECRET` | `GITHUB_OAUTH_CLIENT_SECRET` |
| `GITHUB_LOCAL_CLIENT_ID` | `GITHUB_OAUTH_CLIENT_ID_DEV` |
| `GITHUB_LOCAL_CLIENT_SECRET` | `GITHUB_OAUTH_CLIENT_SECRET_DEV` |

If you update `.env`, re-sync with:

```bash
export SOPS_AGE_KEY_FILE=~/.config/sops/age/keys.txt
set -a && source .env && set +a
sops --set '["GITHUB_OAUTH_CLIENT_ID"] "'"$GITHUB_CLIENT_ID"'"' secrets/dev.enc.yaml
sops --set '["GITHUB_OAUTH_CLIENT_SECRET"] "'"$GITHUB_CLIENT_SECRET"'"' secrets/dev.enc.yaml
sops --set '["GITHUB_OAUTH_CLIENT_ID_DEV"] "'"$GITHUB_LOCAL_CLIENT_ID"'"' secrets/dev.enc.yaml
sops --set '["GITHUB_OAUTH_CLIENT_SECRET_DEV"] "'"$GITHUB_LOCAL_CLIENT_SECRET"'"' secrets/dev.enc.yaml
```

Copy the same prod OAuth values into `secrets/prod.enc.yaml` when it is created (prod also needs `WEB_ORIGIN`, `API_ORIGIN`, `GITHUB_OAUTH_CALLBACK_URL` for production hosts).

## Optional: dedicated README scanner token

The dev file already includes your `gh` token. For a narrower token later:

1. [New fine-grained PAT](https://github.com/settings/personal-access-tokens/new)
2. Resource owner: your user
3. Repository access: **Public repositories** (read-only metadata + contents)
4. Replace `GITHUB_TOKEN` in sops

## Mollie + OpenAI

Edit `secrets/dev.enc.yaml` and set `MOLLIE_API_KEY` (`test_…`) and `OPENAI_API_KEY`.

```bash
sops exec-env secrets/dev.enc.yaml 'env | rg "^(MOLLIE|OPENAI)_" | sed "s/=.*/=…/"'
```