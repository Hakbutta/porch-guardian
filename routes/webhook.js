'use strict';
/**
 * POST /webhook — the "Webhook URL" pasted into the Ring form.
 *
 * Rewritten Dec 22, 2026 per the Kiro / Ring-docs audit (KIRO-AUDIT.md §4):
 *
 * Verification — Ring sends ONE form:
 *   header  X-Signature: sha256=<lowercase hex HMAC-SHA256 of the raw body>
 * keyed with the console-issued HMAC Signature Key (HMAC_SIGNATURE_KEY,
 * WEBHOOK_SECRET accepted as a legacy alias). The old x-webhook-secret
 * header form is NOT in Ring's docs and is removed. Verification FAILS
 * CLOSED: if no key is configured, every call is rejected.
 *
 * Payload — Ring's v1.1 JSON:API envelope (see lib/heroMode.js
 * normalizeEvent). Deliveries are deduplicated on meta.request_id (Ring
 * retries up to 7 times). Transient processing errors return 5xx so Ring
 * retries; a bad signature returns 401.
 *
 * Lifecycle: app_integration_removed / subscription_deactivated trigger
 * token revocation for that Ring account (audit §4/§5).
 */
const express = require('express');
const crypto = require('crypto');
const config = require('../lib/config');
const store = require('../lib/store');
const heroMode = require('../lib/heroMode');

const router = express.Router();

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function verify(req) {
  if (!config.hmacKeySet) return { ok: false, mode: 'no_key_configured' };
  const sig = req.get('x-signature');
  if (!sig || !req.rawBody) return { ok: false, mode: 'missing_signature' };
  const match = /^sha256=([0-9a-fA-F]+)$/.exec(sig.trim());
  if (!match) return { ok: false, mode: 'malformed_signature' };
  const expected = crypto.createHmac('sha256', config.hmacKey).update(req.rawBody).digest('hex');
  return safeEqual(match[1].toLowerCase(), expected)
    ? { ok: true, mode: 'hmac-sha256' }
    : { ok: false, mode: 'bad_signature' };
}

router.post('/webhook', async (req, res) => {
  const v = verify(req);
  if (!v.ok) {
    if (v.mode === 'no_key_configured') {
      console.error('[webhook] rejected call: HMAC_SIGNATURE_KEY is not configured (fail closed)');
      return res.status(503).json({ ok: false, error: 'hmac_key_not_configured' });
    }
    console.warn(`[webhook] rejected call: signature verification failed (${v.mode})`);
    store.logEvent({ source: 'webhook', verified: false, rejected: true, type: 'rejected' });
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }

  try {
    const evt = heroMode.normalizeEvent(req.body);

    // Idempotency: Ring retries deliveries; process each request_id once.
    if (evt.requestId && store.hasSeenRequestId(evt.requestId)) {
      console.log(`[webhook] duplicate delivery ignored (request_id=${evt.requestId})`);
      return res.json({ ok: true, received: true, duplicate: true, request_id: evt.requestId });
    }
    if (evt.requestId) store.markRequestId(evt.requestId);

    // Lifecycle: integration removed or subscription deactivated -> revoke.
    if (heroMode.isIntegrationRemovedEvent(evt) || heroMode.isSubscriptionDeactivatedEvent(evt)) {
      const revoked = store.revokeByRingAccountId(evt.accountId);
      const logged = store.logEvent({
        source: 'webhook',
        verified: true,
        type: evt.type,
        accountId: evt.accountId,
        requestId: evt.requestId,
        action: 'tokens_revoked',
        tokensRevoked: revoked,
        payload: evt.raw,
      });
      console.log(`[webhook] ${evt.type} for ring account ${evt.accountId || 'n/a'}: tokens ${revoked ? 'revoked/deleted' : 'not found'} (event ${logged.id})`);
      return res.json({ ok: true, received: true, event_id: logged.id, action: 'tokens_revoked', tokens_revoked: revoked });
    }

    const lingerCount = heroMode.isPersonEvent(evt) ? heroMode.countRecentPersonEvents(evt) : 0;
    const action = heroMode.evaluate(evt, undefined, { lingerCount });
    const logged = store.logEvent({
      source: 'webhook',
      verified: true,
      verifyMode: v.mode,
      type: evt.type,
      subType: evt.subType,
      deviceId: evt.deviceId,
      accountId: evt.accountId,
      requestId: evt.requestId,
      action: action.action,
      payload: evt.raw,
    });
    console.log(`[webhook] event ${logged.id}: type=${evt.type} sub_type=${evt.subType || 'n/a'} device=${evt.deviceId || 'n/a'} -> ${action.action}`);

    const result = await heroMode.execute(action, evt);
    return res.json({ ok: true, received: true, event_id: logged.id, action: action.action, execution: result });
  } catch (e) {
    // Transient failure: 5xx (not 4xx) so Ring retries, per the audit.
    console.error('[webhook] processing error (returning 500 for retry):', e.message);
    return res.status(500).json({ ok: false, error: 'internal_error' });
  }
});

module.exports = router;
