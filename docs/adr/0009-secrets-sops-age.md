# ADR-0009: Secrets with SOPS and age

**Status:** Accepted (2026-11-28)

## Context

The API needs `GITHUB_TOKEN`, OAuth secrets, Mollie and OpenAI keys, and `SESSION_SECRET`. Plaintext `.env` must never land in git. Dev and prod decrypt on different machines.

## Decision

- **Mozilla SOPS** + **age** encryption.
- `.sops.yaml` at repo root: recipients = **laptop age public key** + **server age public key** (generated on the Hetzner box; private key stays on the server).
- Encrypted files: `secrets/dev.enc.yaml`, `secrets/prod.enc.yaml`.
- **Dev:** `pnpm dev:secrets` → `sops exec-env secrets/dev.enc.yaml 'pnpm dev'` (uses `SOPS_AGE_KEY_FILE`, default `~/.config/sops/age/keys.txt`).
- **Prod:** systemd unit or deploy script runs `sops exec-env secrets/prod.enc.yaml 'docker compose up'` on the box.
- All `*.env*` and decrypted dumps are **gitignored**; docs list variable **names** only.

## Consequences

- Onboarding docs: `docs/GITHUB_SETUP.md`, `docs/MOLLIE_SETUP.md`, `docs/OPENAI_SETUP.md`.
- CI is minimal today; secrets injection is manual on laptop and server.
- Rotating a key = re-encrypt with `sops updatekeys` and redeploy.