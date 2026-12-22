# Porch Guardian — Web Backend

Public site + Ring integration endpoints for the Porch Guardian Ring App Challenge listing.
Node.js + Express. No database — OAuth tokens and the webhook event log live in JSON files under `data/` (fine for the challenge build; see "Before real users" below).

**Feature spec:** every listing feature (Hero Mode alerts, Guest Pass, Porch Call live talk, person/linger alerts, event log, alert style picker, and the cut Whisper Mode), its Ring dependency, and its build status live in [FEATURES.md](FEATURES.md). **Read [KIRO-AUDIT.md](KIRO-AUDIT.md) before touching the Ring integration** — the Dec 22, 2026 audit against Ring's own docs corrected the linking flow, webhook format, and feature scope (no automated speaker playback exists in the documented API).

## What's here

| Route | What it is |
|---|---|
| `GET /` | **App Homepage** — landing page (hero, how it works, $4.99/mo pricing, FAQ) |
| `GET /link` | **Account Link page** — explains one-way linking; when Ring redirects here with `nonce`+`time`, validates the HMAC nonce and finalizes the link |
| `POST /auth/token-exchange` | **Token Exchange endpoint** — Ring POSTs the authorization code here (form-encoded); we exchange it immediately (client_id/secret in the body), fetch the Ring Account ID, and store tokens server-side |
| `POST /auth/refresh-token` | Refresh trigger (`grant_type=refresh_token`) for a stored account |
| `POST /webhook` | **Webhook endpoint** — verifies `X-Signature: sha256=...`, dedupes on `meta.request_id`, logs Ring v1.1 events, runs the Hero Mode alert decision |
| `GET /support` | Support page (the listing's Support URL) |
| `GET /privacy` | Privacy Policy — **DRAFT, needs Hakeem's review before publication** |
| `GET /terms` | Terms of Service — **DRAFT, needs Hakeem's review before publication** |
| `GET /health` | Health check (`{ ok: true, ringConfigured, hmacKeySet }`) |

## Run it locally

```bash
cd ~/workspace/goals/porch-guardian-ring-app-application/files/web
npm install        # already done in this workspace; needed on a fresh machine
cp .env.example .env   # then edit .env (see below)
npm start          # http://localhost:3000
```

Quick smoke test:

```bash
curl http://localhost:3000/health
# Webhook calls must carry Ring's signature: X-Signature: sha256=<hex
# HMAC-SHA256 of the raw body, keyed with HMAC_SIGNATURE_KEY>.
BODY='{"meta":{"version":"1.1","time":"2026-12-22T17:00:00.000Z","request_id":"req-1","account_id":"ring-acct-1"},"data":{"id":"evt-1","type":"motion_detected","attributes":{"source":"doorbell-001","source_type":"devices","timestamp":1766422800000,"sub_type":"human"}}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$HMAC_SIGNATURE_KEY" | sed 's/.*= //')
curl -X POST http://localhost:3000/webhook \
  -H 'Content-Type: application/json' \
  -H "X-Signature: sha256=$SIG" \
  -d "$BODY"
# -> {"ok":true,...,"action":"owner_alert", ...} and an entry in data/events.json
# (a second human event for the same device inside 5 minutes escalates to
#  "notify_owner_live_talk"; resending the same request_id returns duplicate:true)
```

## Environment variables

Set these in `.env` locally, or in your host's environment/settings dashboard in production. **Never commit real secrets** (`.env` is gitignored).

| Variable | Required | What it is |
|---|---|---|
| `BASE_URL` | Yes | Public HTTPS base URL of the deployment, no trailing slash, e.g. `https://porch-guardian.onrender.com`. Local: `http://localhost:3000` |
| `PORT` | No | Port to listen on (default 3000; hosts usually set this automatically) |
| `RING_CLIENT_ID` | For linking | From the Ring Developer Console app for Porch Guardian. Placeholder until Hakeem creates it |
| `RING_CLIENT_SECRET` | For linking | Same source. Keep secret |
| `RING_TOKEN_URL` | For linking | Ring's token endpoint — confirmed by the audit: `https://oauth.ring.com/oauth/token` (exchange + refresh) |
| `RING_API_BASE` | For /v1 calls | Base URL for Ring API paths (`/v1/users/me`, `/v1/accounts/me/app-integrations`). The audit cites paths only, no host — copy it from the Ring Developer Console. Unset = those calls are stubbed. TODO(RING-CONSOLE) |
| `HMAC_SIGNATURE_KEY` | Yes | The console-issued HMAC Signature Key. Verifies webhook `X-Signature` headers AND the /link nonce. If unset, the webhook fails closed. `WEBHOOK_SECRET` is a legacy alias |
| `LINGER_THRESHOLD` / `LINGER_WINDOW_MINUTES` | No | Lingering-person escalation: human events per device inside the window (default 2 in 5 minutes) |
| `DATA_DIR` | No | Where `tokens.json` / `events.json` live (default `./data`) |

There is **no** `RING_AUTH_URL` and **no** `RING_SCOPES`: linking is one-way (Ring-driven) and scopes are selected in the Ring Developer Console ("Cameras and Doorbells" + Two-Way Talk).

**What Hakeem still needs to supply:** the real Ring Developer Console credentials (`RING_CLIENT_ID`, `RING_CLIENT_SECRET`), the console-issued `HMAC_SIGNATURE_KEY`, and the `RING_API_BASE` value from the console. Until then, linking is disabled gracefully (token exchange returns a clear `503 not_configured` instead of crashing, and the webhook fails closed).

## The URLs to paste into the Ring form (once deployed)

Replace `BASE_URL` with the live HTTPS address from deployment:

| Ring form field | Paste this |
|---|---|
| Account Link URL | `BASE_URL/link` |
| App Homepage URL | `BASE_URL/` |
| Token Exchange URL | `BASE_URL/auth/token-exchange` |
| Webhook URL | `BASE_URL/webhook` |

And the other listing fields that need URLs:

| Listing field | Paste this |
|---|---|
| Website URL | `BASE_URL/` |
| Support URL | `BASE_URL/support` |
| Privacy Policy URL | `BASE_URL/privacy` |
| Terms URL | `BASE_URL/terms` |

No redirect URI registration is needed for one-way linking (redirect URIs only exist in the invitation-only partner-initiated flow).

## Deploy to a public HTTPS host (Hakeem's step — needs his account)

Nothing is deployed yet. Any of these works; all give HTTPS automatically. Steps are the same shape everywhere: create account → create a web service from this folder/repo → set the env vars above → set `BASE_URL` to the assigned URL → deploy.

1. **Render (easiest free start)** — render.com → New → Web Service → point it at this code (push the `web/` folder to a GitHub repo first, or use a Blueprint). Runtime: Node; Build: `npm install`; Start: `npm start`. Free tier sleeps when idle (first hit is slow) — fine for testing the form URLs; upgrade (~$7/mo) for certification testing so the webhook is always awake.
2. **Railway** — railway.app → New Project → Deploy from GitHub repo. It auto-detects Node and runs `npm start`. ~$5/mo usage-based. Set env vars in the service's Variables tab; use the generated `*.up.railway.app` domain or attach a custom domain.
3. **Fly.io** — `fly launch` in this folder (creates `fly.toml`), `fly secrets set KEY=VALUE ...`, `fly deploy`. Gives `*.fly.dev` HTTPS. Small VMs are a few dollars/month; needs the Fly CLI and a card on file.
4. **VPS + Caddy (most control, cheapest steady price)** — any $4–6/mo VPS (Hetzner, DigitalOcean, etc.): install Node 20+, copy this folder, run it under `pm2` or systemd, and put **Caddy** in front with a 3-line config (`your-domain.com { reverse_proxy localhost:3000 }`) — Caddy gets and renews the HTTPS certificate automatically. nginx + Certbot works too.

Whichever host: after deploy, verify with `curl https://YOUR-BASE-URL/health`, then paste the URLs from the table above into the Ring form.

## How the pieces work

- **Token exchange** (`routes/auth.js` + `lib/ringApi.js`): Ring POSTs the authorization `code` (form-encoded) server-to-server; we exchange it immediately (codes expire in 60s) at `https://oauth.ring.com/oauth/token` with `client_id`/`client_secret` in the form body, then call `GET /v1/users/me` for the Ring Account ID and store everything in `data/tokens.json`. The browser later lands on `/link?nonce&time`; the nonce (HMAC-SHA256 over `"<timestamp_ms>:<account_id>"`, same HMAC key) is validated and the link is finalized via POST + PATCH on `/v1/accounts/me/app-integrations`. Tokens are never logged in full and never sent to the browser. Refresh uses `grant_type=refresh_token` on the same endpoint.
- **Webhook** (`routes/webhook.js` + `lib/heroMode.js`): verifies `X-Signature: sha256=<hex HMAC-SHA256 of the raw body>` against `HMAC_SIGNATURE_KEY` (fails closed when unset), dedupes on `meta.request_id`, parses the v1.1 JSON:API envelope, appends to `data/events.json` (last 1,000 kept), and decides an action: person detected → owner alert; person lingering (repeat human events in the linger window) → escalated alert inviting the owner to start a live Two-Way Talk; `app_integration_removed` / `subscription_deactivated` → token revocation; anything else → log only. Transient errors return 5xx so Ring retries.
- **There is no automated playback.** The audit found no documented API to play audio through a Ring device speaker; doorbell Two-Way Talk is live and owner-initiated only, and cameras reject it outright. `playWarning()`/`playSendOff()` in `lib/heroMode.js` remain as NOT SUPPORTED tombstones; the supported voice path is the owner talking live via `lib/porchCall.js` (WebRTC session, doorbell only).

## Before real users (post-challenge hardening)

- Move `data/tokens.json` to a real database with encryption at rest (token refresh is already implemented).
- Put the event log in the same database; add per-account log viewing for users.
- Replace the placeholder support email (`support@porchguardian.app`) on the Support/Privacy/Terms pages with a real mailbox.
- Have the Privacy Policy and Terms reviewed (both are marked DRAFT in the page source and on the pages themselves).
- Set the real Ring Developer Console values: `RING_CLIENT_ID`, `RING_CLIENT_SECRET`, `HMAC_SIGNATURE_KEY`, and `RING_API_BASE` (paths are implemented; the API host comes from the console — TODO(RING-CONSOLE)). Select the "Cameras and Doorbells" + Two-Way Talk scopes in the console.
- Billing: paid apps must sell through the **Ring Billing System** (monthly-only), complete billing setup before certification, and revoke access on `subscription_deactivated` (revocation is implemented in the webhook).
