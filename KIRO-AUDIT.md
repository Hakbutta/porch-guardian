# Ring docs audit — Porch Guardian backend (read-only)

All findings below come from the Ring Appstore knowledge base (Amazon Vision API + Developer Portal docs) via the MCP server. Doc paths are given so you can re-check.

## 1. Authorization and token URLs

**`RING_TOKEN_URL=https://oauth.ring.com/oauth/token` — CONFIRMED.** Every token operation in the docs uses exactly this endpoint: authorization-code exchange, and refresh via `grant_type=refresh_token` (`amazon_vision_api/authentication.md`, `amazon_vision_api/authentication/access_tokens.md`, `amazon_vision_api/authentication/account_linking.md`).

**`RING_AUTH_URL=https://ring.com/oauth/authorize` — WRONG.** That URL appears nowhere in the docs. What the docs actually specify:

- **One-way (Ring-driven) linking — the recommended default:** there is **no authorization URL your app redirects to**. The user starts in the Ring Appstore, Ring POSTs the authorization code straight to your Token Exchange URL (server-to-server, `application/x-www-form-urlencoded`, fields `code` and `client_id`), then redirects the user's browser to your Account Link URL with `nonce` and `time` query parameters. You validate the nonce (HMAC-SHA256 over `"<timestamp_ms>:<account_id>"`, URL-safe Base64 no padding, 10-minute window), match it against an unclaimed token, then finalize with `POST` and `PATCH status=completed` on `/v1/accounts/me/app-integrations`.
- **Partner-initiated OAuth (invitation only):** the authorize endpoint is `https://account.ring.com/account/integrations/partner-link/authorize` with PKCE S256 and scope `ava.v1:read`.

So your `routes/pages.js` `/link` handler — which builds a `response_type=code` redirect to `RING_AUTH_URL` — implements a flow Ring does not offer for a standard (one-way) app. Related doc-backed corrections to `routes/auth.js`:

- Send `client_id` and `client_secret` in the form body of the token POST; the docs show no HTTP Basic auth variant.
- The code is single-use and expires in **60 seconds** (one-way); exchange immediately.
- After exchange, call `GET /v1/users/me` for the Account ID (needed for nonce matching and event correlation), store it with the tokens, and complete the link via the App-Integrations POST + PATCH. Your code never does this, so the integration would never become active.

## 2. OAuth scopes

**WRONG as modeled; scopes are not a space-separated env string.** In the docs, scopes are selected in the Developer Portal at app creation in four groups (`dev_portal/configure.md` — "API Scopes"):

- **Cameras and Doorbells** (toggled as a whole): "Motion events, doorbell press events, livestream, video download" — all Ring camera and doorbell models. This one group covers your motion events, doorbell press, and device discovery/list needs (`GET /v1/devices` is a core API capability gated by the device scope groups you select).
  - Additional capability under it: **Two-Way Talk** — "Let a customer talk to a visitor through a doorbell's speaker and microphone from your app. Ring reviews your use case during certification."
- **Sensors** (per sensor type), **Chimes** (with an **Audio controls** capability: "Play and change chime audio, ring tones, snoozes, and audio settings"), and **Account and Lifecycle** (always granted: integration status, device add/remove, device statuses, subscription changes).

There is no per-scope string you request at link time. The token response carries `scope: "ava"`; the only documented scope *parameter* value is `ava.v1:read`, and it applies solely to the invitation-only partner-initiated authorize URL. The FAQ also references `ava.devices` as an example of matching scopes to requirements (`dev_portal/develop-faq-best-practices.md`). So `RING_SCOPES=` should be dropped in favor of selecting "Cameras and Doorbells (+ Two-Way Talk)" in the console. Note also: scopes can be added after certification but not removed.

## 3. Playing audio through an Indoor Cam / Video Doorbell speaker

**WRONG — this is a product-level problem, not just a config one.**

- On a camera: rejected outright. `amazon_vision_api/live_stream/two_way_talk.md`: "**Doorbells only**: Works on Ring doorbells, not Ring cameras" and "A request to start a Two-Way Talk session on a Ring camera is rejected as not authorized."
- Even on a doorbell, it is not an autoplay/deterrent channel. Same doc: "Two-Way Talk lets a customer talk to a visitor at their Ring doorbell from your app… sends the customer's microphone audio to the doorbell's speaker, in one WebRTC session," and "**Customer-initiated**: A session stays open only when the customer started it." Sessions run over WebRTC (`POST /v1/devices/{device_id}/media/streaming/webrtc/sessions`) with an SDP offer whose audio transceiver is `sendrecv` carrying the customer's microphone — there is no documented "play this audio file on the doorbell" API.
- The only documented audio *playback* endpoint is for chimes: `POST /v1/devices/{device_id}/media/audio/playback` — "Play audio on a chime (requires the Audio controls capability)" (`amazon_vision_api/api_reference.md`, `dev_portal/configure.md`).

Consequences: Whisper Mode on an Indoor Cam cannot work at all (Indoor Cams report `two_way_audio` only as a Ring-app feature; the partner API rejects them). Hero Mode's automated fair-warning-then-send-off voice is also outside the documented model — Two-Way Talk is a live, customer-initiated session on a doorbell that supports it (`two_way_audio.supported: true` and `button_press.supported: true`, per `amazon_vision_api/device_discovery/capabilities.md`). The closest doc-compatible redesigns: hero "voice" delivered as a push/notification in your own app, or a live Two-Way Talk session the customer starts when your alert tells them someone is lingering.

## 4. Webhook format

**Headers/verification — `x-webhook-secret`: NOT IN DOCS (remove it). `x-signature`: right header, right algorithm, wrong comparison.** `amazon_vision_api/notifications.md`:

- Ring sends `X-Signature: sha256=<hmac_signature>` — HMAC-SHA256 over the **raw request body bytes**, keyed with the **HMAC Signature Key** credential issued at app creation (same key as nonce validation; UTF-8 bytes, do not Base64-decode), output as lowercase hex prefixed with `sha256=`.
- Your `routes/webhook.js` computes bare hex and compares the whole header value against it, so every real Ring delivery would fail with 401. Strip the `sha256=` prefix before comparing (your timing-safe compare and raw-body capture via the `verify` callback are fine — equivalent to the `express.raw` approach the docs recommend).
- Keep the key in an env var if you like, but it is the console-issued HMAC Signature Key, not a secret you invent and share with Ring; and fail closed — the accept-when-unset mode will not survive certification.

**Event payload — WRONG.** All webhooks use the v1.1 JSON:API envelope with `meta.version`, `meta.time`, `meta.request_id`, `meta.account_id`, and `data.id` / `data.type` / `data.attributes.source` (device id), `source_type: "devices"`, `timestamp` (epoch ms), plus `relationships.devices`. Your `normalizeEvent` reads top-level `event_type`/`device_id`/`account_id`, none of which exist. Motion events (`amazon_vision_api/notifications/motion_detection.md`): `data.type` is always `motion_detected`, with classification in `data.attributes.sub_type` — `motion` (Smart Alerts off) or `human`, `vehicle`, `package_delivery`, `other_motion` (Smart Alerts on), plus `glass_break` from glass-break sensors and `component_ids` on multi-camera devices.

**Suspicious-activity events: NOT IN DOCS.** Searches for suspicious-activity events/payloads return nothing, and the event-type table has no such event and no `suspicious` field in any payload. The doc-supported proxy is `sub_type: human` (+ your own linger/repeat logic, optionally via the Event History API). Your site copy ("flags suspicious behavior," privacy page's "detection result that came with the event") currently promises data Ring does not send.

Also missing versus the docs: idempotency via `meta.request_id` (retries happen — up to 7 attempts), responding within 5 seconds (yours does), returning 5xx (not 4xx) for transient errors, and cleanup/token revocation on `app_integration_removed`.

## 5. Certification/testing on an Indoor Cam, and the Feb 15, 2027 date

- **Indoor Cam for testing: CONFIRMED as sufficient in general.** `dev_portal/getting-started.md` lists the platform requirement as "At least one Ring device for testing (camera or doorbell)," and the Test phase supports "Developer testing — Use your personal Ring account and devices." There is also a **Ring Emulator** ("virtual users, cameras, and doorbells, and send events to your app on demand") if you want event/webhook testing without hardware. An Indoor Cam will exercise motion webhooks, device discovery, capabilities, and event history fine.
- **But not for your audio features.** Two-Way Talk is doorbell-only and separately certified ("Ring reviews your use case during certification, and customers grant it separately on the consent screen"), so plan on a Video Doorbell reporting `two_way_audio.supported: true` for any voice-related certification demo — or drop voice from the certified scope.
- **Feb 15, 2027 deadline: NOT IN DOCS.** No challenge, milestone, or deadline date appears anywhere in the knowledge base (checked across program requirements, schedule, certification, and getting-started docs). Treat it as unverified.
- Other submission gates that will apply to you (`dev_portal/certify.md`, `dev_portal/program-requirements.md`): production account-linking validation on the Test page before certifying; the Privacy & Legal questionnaire; reviewer notes explaining account creation, linking, and end-to-end testing; identity verification (IVV); and — because you price at $4.99/mo — billing setup must be complete before certification, sales must go through the Ring Billing System (monthly-only subscriptions), and you must revoke access on `subscription_deactivated`.

## 6. The four listing-form URLs

**Mostly CONFIRMED, with behavior rules your endpoints must satisfy** (`dev_portal/configure.md` — "Account Linking", plus the FAQ checklist):

| Field | What it must be | Porch Guardian |
|---|---|---|
| Account Link URL | A page Ring redirects the user to. For one-way linking it receives `nonce` and `time`, signs the user in (passwordless via the nonce-matched token's Ring email is recommended), then completes the link. It is **not** an OAuth redirect generator. | `BASE_URL/link` is the right URL, but the page's current behavior (redirect to `RING_AUTH_URL`) is wrong |
| Token Exchange URL | Backend endpoint accepting the form-encoded `code`/`client_id` POST, exchanging within 60s, returning HTTP 200; non-2xx fails the link with no retry | `BASE_URL/auth/token-exchange` fits; apply the exchange fixes from item 1 |
| App Homepage URL | "A single link that handles routing for all users — e.g., your web app or a smart routing link"; Ring falls back to it when no platform link applies | `BASE_URL/` is fine |
| Webhook URL | Your POST endpoint for events; must accept JSON, return 200 promptly, and validate the HMAC signature. "Webhook URL is required even if you plan to poll" | `BASE_URL/webhook` fits; fix signature verification and payload parsing |

Format rules: **all URLs must be HTTPS**; public apps configure separate Staging and Production tabs (values do not carry over); changing the Account Link, Homepage, or Token Exchange URL requires re-validating that environment; redirect URIs (partner-initiated flow only) are exact-match with no wildcards. Your additional Website/Support/Privacy/Terms URLs map correctly to the App Information "Additional" tab fields.

---

## Fix before deploy

- Replace the `/link` OAuth-redirect flow with the one-way linking flow: accept `nonce`/`time`, validate the HMAC nonce (URL-safe Base64, 10-min window), sign the user in, claim the token, then POST + PATCH `app-integrations` to `status: completed`.
- Token exchange: send `client_id`/`client_secret` in the form body (drop Basic auth), exchange within 60s, store the Account ID from `GET /v1/users/me`, and add refresh-token handling (access ~4h, refresh ~30d).
- Webhook verification: compare against `sha256=` + hex (strip the prefix), remove the `x-webhook-secret` path, fail closed when the key is unset.
- Rewrite event normalization for the v1.1 envelope (`data.type`, `data.attributes.source`, `meta.account_id`, `attributes.sub_type`) and add `meta.request_id` idempotency; treat `sub_type: human` as the escalation signal instead of a nonexistent `suspicious` field.
- Drop `RING_SCOPES` and `RING_AUTH_URL`; select Cameras and Doorbells (+ Two-Way Talk if you keep any voice feature) in the console.
- Rewrite or re-scope Hero Mode / Whisper Mode: no automated speaker playback exists in the API; doorbell-only Two-Way Talk is customer-initiated, and cameras are rejected outright. Update the landing, FAQ, and privacy copy that promises suspicious-activity detection and spoken greetings.

## Fine as-is

- `RING_TOKEN_URL=https://oauth.ring.com/oauth/token`.
- The four URL paths pasted into the Ring form (`/link`, `/`, `/auth/token-exchange`, `/webhook`), plus support/privacy/terms URLs.
- Form-encoded parsing on the token-exchange route, raw-body capture for HMAC, masked token logging, JSON-file store for the challenge build, and the paid-app device posture (paid apps support cameras and doorbells, which matches your target devices).

## Ask Ring at Office Hours

- Whether the Feb 15, 2027 challenge deadline and any challenge-specific submission requirements exist — nothing in the docs mentions them.
- Whether an automated "fair warning then send-off" voice is certifiable under Two-Way Talk given the customer-initiated session rule, and whether any doorbell audio-playback API is on the roadmap (the FAQ invites partner input on device control).
- Whether partner-initiated OAuth (which would let you keep a browser OAuth flow with `ava.v1:read`) can be enabled for your app, since it is currently invitation-only.
- Confirm the final certified feature set you should demo given that suspicious-activity classification and camera speaker playback are outside the documented API.
