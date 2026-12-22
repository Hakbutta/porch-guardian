'use strict';
/**
 * Ring one-way (Ring-driven) account linking — token exchange.
 *
 * Rewritten Dec 22, 2026 per the Kiro / Ring-docs audit (KIRO-AUDIT.md §1):
 * there is NO authorization URL we redirect users to. The flow is:
 *
 *   1. The user starts linking in the Ring Appstore.
 *   2. Ring POSTs the authorization code to POST /auth/token-exchange
 *      (server-to-server, form-encoded: code + client_id). The code is
 *      single-use and expires in 60 seconds, so we exchange IMMEDIATELY:
 *      POST to https://oauth.ring.com/oauth/token with client_id and
 *      client_secret in the form BODY (no HTTP Basic variant in the docs).
 *   3. We call GET /v1/users/me to learn the Ring Account ID and store it
 *      with the tokens (needed for /link nonce matching + event correlation).
 *   4. Ring redirects the user's browser to GET /link?nonce=...&time=...
 *      (routes/pages.js), which validates the nonce and finalizes the link
 *      via POST + PATCH on /v1/accounts/me/app-integrations.
 *
 * Refresh: access tokens live ~4h, refresh tokens ~30d. refreshAccountTokens()
 * uses grant_type=refresh_token against the same token endpoint.
 */
const express = require('express');
const config = require('../lib/config');
const store = require('../lib/store');
const ringApi = require('../lib/ringApi');

const router = express.Router();

function mask(v) {
  if (!v) return '(none)';
  return v.length <= 6 ? '***' : `${v.slice(0, 3)}…${v.slice(-2)}`;
}

router.post('/auth/token-exchange', async (req, res) => {
  const { code, client_id: clientId } = req.body || {};
  if (!code) {
    return res.status(400).json({ ok: false, error: 'missing_code', message: 'Request body must include the authorization "code".' });
  }
  if (!config.ring.configured) {
    console.error('[auth] token exchange refused: Ring credentials not configured');
    return res.status(503).json({ ok: false, error: 'not_configured', message: 'Ring OAuth is not configured: set RING_CLIENT_ID and RING_CLIENT_SECRET (see .env.example).' });
  }
  if (clientId && clientId !== config.ring.clientId) {
    console.warn('[auth] token exchange refused: client_id mismatch');
    return res.status(401).json({ ok: false, error: 'client_mismatch', message: 'client_id does not match this app.' });
  }

  console.log(`[auth] token exchange requested (code=${mask(String(code))}) — exchanging immediately (codes expire in 60s)`);
  try {
    const tokens = await ringApi.exchangeCode(String(code));
    let ringAccountId = null;
    try {
      const me = await ringApi.getMe(tokens.access_token);
      if (me && !me.stub) ringAccountId = me.id || me.account_id || null;
      if (me?.stub) console.log(`[auth] GET /v1/users/me skipped: ${me.reason}`);
    } catch (e) {
      console.error(`[auth] GET /v1/users/me failed [${e.code || 'ERROR'}]: ${e.message} (tokens still stored; account id pending)`);
    }
    const id = store.saveTokens(tokens, { ringAccountId: ringAccountId || undefined, linkStatus: 'pending_nonce' });
    console.log(`[auth] tokens stored for account ${id} (ringAccountId=${ringAccountId || 'pending'}, access=${mask(tokens.access_token)}, refresh=${mask(tokens.refresh_token)})`);
    return res.json({ ok: true, account_id: id, ring_account_id: ringAccountId, token_type: tokens.token_type || 'Bearer', expires_in: tokens.expires_in || null, scope: tokens.scope || null });
  } catch (e) {
    console.error(`[auth] token exchange failed [${e.code || 'ERROR'}]: ${e.message}`);
    const status = e.code === 'TOKEN_EXCHANGE_FAILED' && e.status ? e.status : 502;
    return res.status(status).json({ ok: false, error: (e.code || 'token_exchange_failed').toLowerCase(), message: e.message });
  }
});

/** POST /auth/refresh-token { account_id } — manual refresh trigger
 *  (also used automatically by ringApi.getValidAccessToken). */
router.post('/auth/refresh-token', async (req, res) => {
  const accountId = (req.body || {}).account_id;
  const rec = accountId ? store.getTokens(String(accountId)) : null;
  if (!rec) return res.status(404).json({ ok: false, error: 'unknown_account' });
  try {
    const updated = await ringApi.refreshTokens(rec);
    console.log(`[auth] tokens refreshed for account ${accountId} (access=${mask(updated.accessToken)})`);
    return res.json({ ok: true, account_id: accountId, expires_at: updated.expiresAt });
  } catch (e) {
    console.error(`[auth] token refresh failed [${e.code || 'ERROR'}]: ${e.message}`);
    return res.status(502).json({ ok: false, error: (e.code || 'token_refresh_failed').toLowerCase(), message: e.message });
  }
});

module.exports = router;
