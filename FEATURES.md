# Porch Guardian — Feature Spec

Every feature in the Ring Appstore listing copy, what it does, what Ring
capability it depends on, and where it stands.

**Major update Dec 22, 2026:** the Kiro audit against Ring's own docs
([KIRO-AUDIT.md](KIRO-AUDIT.md)) settled the open questions, and several
features were re-scoped to match what the documented Ring API actually
supports. The single biggest finding: **there is no documented API for an
app to play audio through a Ring camera/doorbell speaker.** Two-Way Talk
is doorbell-only, live, and owner-initiated. Listing copy, web pages, and
code were all rewritten to match — nothing anywhere promises automated
spoken warnings or greetings anymore.

Status key:
- **Decision logic done** — our server-side logic works and is exercised by the webhook today; only the Ring-side action is stubbed.
- **Stubbed** — module + function signatures exist, behavior is a logged no-op pending the Ring capability or our own build-out.
- **Cut** — not possible on the documented API; removed from copy and code paths.
- **Done** — works end to end on our side today.

---

## 1. Hero Mode (alerts + owner live talk)

- **What it does now:** When Ring reports a **person** at your door
  (motion event with `sub_type: human`) and that person **lingers**
  (repeat human events from the same device inside a configurable window,
  default 2 events in 5 minutes), the owner gets an **escalated instant
  alert**: "a person is lingering — tap to start a live Two-Way Talk."
  The owner can then talk live through their Ring Video Doorbell, in
  their own voice. The owner picks the alert style (superhero or
  villain — Feature 7) and the active hours.
- **What changed:** Hero Mode originally spoke an automated fair warning
  and then an automated send-off through the device speaker. **That does
  not exist in the documented Ring API** (audit §3): cameras reject
  Two-Way Talk outright, and doorbell Two-Way Talk is a live,
  customer-initiated WebRTC session carrying the customer's microphone —
  there is no "play this audio file" endpoint. `playWarning()` /
  `playSendOff()` in `lib/heroMode.js` remain only as NOT SUPPORTED
  tombstones and are never called by the default flow.
- **Depends on:** Ring motion webhooks with the "Cameras and Doorbells"
  scope group (console-selected), plus Two-Way Talk (doorbell only,
  owner-initiated) for the talk step. **Ring reviews the Two-Way Talk
  use case during certification**, and customers grant it separately on
  the consent screen.
- **Status:** **Decision logic done** — `lib/heroMode.js`:
  `normalizeEvent()` (v1.1 envelope), `evaluate()` (person → alert;
  person + linger → `notify_owner_live_talk`), `execute()` routes to
  `lib/alerts.js` `notifyOwner()` (push delivery stubbed, Feature 6).
  Settings shape: `{ voice: 'superhero' | 'villain', volume: 0–100,
  activeHours: { start, end } | null }`; linger tuning via
  `LINGER_THRESHOLD` / `LINGER_WINDOW_MINUTES`.

## 2. Whisper Mode — CUT

- **What it was:** Private spoken greetings — the doorbell greets an
  expected guest by name and whispers the host's directions at low volume.
- **Why it's cut:** It needs automated speaker playback, which the
  documented API does not offer at all; on the kit **Indoor Cam it is
  impossible** (Two-Way Talk requests on cameras are rejected as not
  authorized). Audit §3.
- **Status:** **Cut pending Ring Office Hours (Dec 22, 2026)** — if Ring
  ships an audio-playback API it can return. Removed from listing copy
  and web pages. Replacement today: guest greetings/directions live as
  **text in our app / host messages**, never spoken by the device.
  `playWhisper()` in `lib/whisperMode.js` is a tombstone returning
  `supported: false`.

## 3. Guest Pass

- **What it does:** The host generates a **one-time QR pass** for a visitor
  or Airbnb guest. The pass is good for that one visit, then it expires.
  A valid arrival logs for the host (Feature 6) and the host can greet the
  guest over a live Porch Call (Feature 4).
- **Depends on:** Pass *issuing* is our own backend (no Ring dependency).
  Pass *verification at the door* would need a Ring doorbell/camera event
  an app can receive when a code is presented — still unconfirmed.
- **Status:** **Stubbed** — `createGuestPass()` in `lib/guestPass.js`
  issues a local one-time pass record (code + expiry, stored server-side,
  single-use). Redemption on scan is `TODO(RING-API)`.

## 4. Porch Call (owner-initiated live Two-Way Talk)

- **What it does:** One-tap **live talk-through** between the owner/host
  and the person at the door, started from a Porch Guardian alert. **No
  phone numbers shared** in either direction — the session is addressed
  by Ring account + device.
- **Depends on (audit §3):** Ring **Two-Way Talk**: doorbells only,
  customer-initiated only ("a session stays open only when the customer
  started it"), over WebRTC (`POST /v1/devices/{device_id}/media/
  streaming/webrtc/sessions`, SDP offer with a sendrecv audio
  transceiver). The device must report `two_way_audio.supported: true`.
  Live subtitles additionally need a transcription source (TBD) — the
  subtitles claim was **removed from listing copy** until that exists.
- **Status:** **Stubbed** — `startPorchCall()` in `lib/porchCall.js`
  (marked doorbell-only + owner-initiated). Real session creation waits
  on `RING_API_BASE` (TODO(RING-CONSOLE)) and a certified Two-Way Talk
  use case.

## 5. Person + Lingering-Person Alerts (was "Suspicious Activity Alerts")

- **What it does:** When Ring classifies a motion event as a **person**
  (`sub_type: human`), the owner gets an instant alert. If the person
  **lingers** (repeat human events from the same device inside the
  linger window), the alert escalates to the Hero Mode live-talk alert
  (Feature 1).
- **What changed:** Ring sends **no "suspicious activity" event and no
  suspicious field** (audit §4) — no face-hidden / looking-around signals
  exist in any payload. The doc-supported signal set is Ring's own
  `sub_type` classification (`motion`, `human`, `vehicle`,
  `package_delivery`, `other_motion`, `glass_break`) plus **our own
  linger/repeat logic**. All "suspicious behavior" wording was removed
  from listing copy, web pages, and the privacy policy.
- **Status:** **Decision logic done** — signal taxonomy in
  `lib/alerts.js` (`ESCALATION_SIGNALS`); linger counting in
  `lib/heroMode.js` (`countRecentPersonEvents()`), configurable via
  `LINGER_THRESHOLD` / `LINGER_WINDOW_MINUTES`.

## 6. Instant Alerts + Full Event Log

- **What it does:** The owner gets an **instant alert** for the events
  that matter (person detected, lingering person, Guest Pass arrival)
  and can review a **full event log** afterwards — every event the
  backend received, what action was taken, and when.
- **Depends on:** Webhook delivery from Ring (the backbone of this
  backend) for the log; a push-notification channel for the instant
  alerts (owner-facing delivery is our side — push provider TBD).
- **Status:** **Event log done** — `lib/store.js` `logEvent()` /
  `recentEvents()`; every webhook event lands in `data/events.json`
  (last 1,000 kept) with the action taken; webhook deliveries are
  deduplicated on `meta.request_id`. Instant-alert delivery is
  **stubbed** — `notifyOwner()` in `lib/alerts.js`.

## 7. Alert Style Picker (Superhero or Villain)

- **What it does:** The owner picks the personality of their Porch
  Guardian **alerts in our own app**: a **superhero** style or a
  **villain** style — alert tone, label, and a suggested line the owner
  can use if they start a live talk. Combined with the owner's
  active-hours choices (Feature 1).
- **What changed:** This picker originally chose the *voice that played
  through the doorbell*. Automated playback does not exist (audit §3),
  so the picker now honestly styles **our app's alerts only**. Alert
  tones in our own app are ours to ship; spoken send-offs are not
  claimed anywhere.
- **Status:** **Decision logic done** — `VOICES` in `lib/heroMode.js`
  defines the two styles; `evaluate()` attaches the chosen style to
  every alert action.

---

## Platform facts locked by the audit (KIRO-AUDIT.md)

- **Account linking is one-way (Ring-driven):** Ring POSTs the code to
  our Token Exchange URL (form-encoded, `client_id`/`client_secret` in
  the body, code expires in 60s), then redirects the browser to `/link`
  with an HMAC `nonce` + `time`; we validate the nonce and finalize via
  POST + PATCH on `/v1/accounts/me/app-integrations`. Implemented in
  `routes/auth.js`, `routes/pages.js`, `lib/ringApi.js`.
- **Token endpoint confirmed:** `https://oauth.ring.com/oauth/token`
  (exchange + `grant_type=refresh_token`; access ~4h, refresh ~30d).
- **Scopes are console-selected**, not requested at link time: "Cameras
  and Doorbells" group + Two-Way Talk capability. No `RING_SCOPES` /
  `RING_AUTH_URL` exist anymore.
- **Webhook verification:** `X-Signature: sha256=<hex HMAC-SHA256 of raw
  body>` keyed with the console-issued **HMAC Signature Key**
  (`HMAC_SIGNATURE_KEY`); fails closed when unset. Payload is the v1.1
  JSON:API envelope; dedupe on `meta.request_id`; 5xx for transient
  errors; revoke tokens on `app_integration_removed` /
  `subscription_deactivated`. Implemented in `routes/webhook.js`.
- **Ring API base host is not in the docs** — paths only. `RING_API_BASE`
  comes from the Ring Developer Console (TODO(RING-CONSOLE)); the /v1
  calls stub out until it is set.
- **Indoor Cam is fine for general testing/certification** (at least one
  Ring device is the requirement; a Ring Emulator also exists) — but NOT
  for voice: any Two-Way Talk certification demo needs a Video Doorbell
  with `two_way_audio.supported: true`, or voice drops from the
  certified scope.
- **Billing:** subscriptions must be sold through the **Ring Billing
  System**, **monthly-only**; billing setup must be complete **before
  certification**; access must be revoked on `subscription_deactivated`
  (implemented in the webhook).
- **Feb 15, 2027 deadline: NOT IN DOCS** — unverified; ask Ring.

## Dependency summary

| Capability / fact | Features affected | Status |
|---|---|---|
| Automated speaker playback by an app | (was 1, 2, 7) | **Does not exist** in documented API — features re-scoped/cut |
| Two-Way Talk (doorbell only, owner-initiated, certified use case) | 1 Hero Mode talk step, 4 Porch Call | Documented; stubbed pending RING_API_BASE + certification |
| Motion webhooks + `sub_type` classification | 1, 5, 6 | Documented; implemented |
| Linger/repeat logic (ours) | 1, 5 | Implemented |
| QR scan / presentment event at the doorbell | 3 Guest Pass (verification) | Unconfirmed — Office Hours |
| Live transcription for subtitles | 4 Porch Call | TBD; claim removed from copy |
| Indoor Cam certification (general) | All | Confirmed sufficient for testing; doorbell needed for voice demo |
| One-way linking + nonce + app-integrations finalize | Account linking | Implemented per audit; needs console credentials |
| HMAC Signature Key webhook verification | 6 log integrity | Implemented; fail-closed |
| Ring Billing System (monthly only, pre-certification) | Subscription | Copy updated; billing setup still to do |
