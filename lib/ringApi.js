'use strict';
/**
 * Thin Ring API client — only the calls the Kiro/Ring-docs audit
 * (KIRO-AUDIT.md) documents, and only against paths the audit cites:
 *
 *   POST https://oauth.ring.com/oauth/token   (exchange + refresh)
 *   GET  /v1/users/me                          (Ring Account ID)
 *   POST /v1/accounts/me/app-integrations      (finalize one-way linking)
 *   PATCH /v1/accounts/me/app-integrations     (status=completed)
 *
 * The audit cites API *paths* only, not a host, so the /v1 calls need
 * RING_API_BASE from the Ring Developer Console (config.ring.apiBase).
 * TODO(RING-CONSOLE): until RING_API_BASE is set, those calls return
 * { stub: true } instead of inventing a host.
 */
const config = require('./config');
const store = require('./store');

async function fetchJson(url, options, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: ctrl.signal });
    const text = await resp.text();
    let data = null;
    try { data = JSON.parse(text); } catch (_) { /* non-JSON body */ }
    return { resp, data, text };
  } finally {
    clearTimeout(timer);
  }
}

/** Exchange an authorization code. client_id + client_secret go in the
 *  form BODY (the docs show no HTTP Basic variant). Codes are single-use
 *  and expire in 60 seconds — call this immediately on receipt. */
async function exchangeCode(code) {
  const { clientId, clientSecret, tokenUrl } = config.ring;
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: String(code),
    client_id: clientId,
    client_secret: clientSecret,
  });
  const { resp, data, text } = await fetchJson(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  if (!resp.ok || !data || !data.access_token) {
    const err = new Error(`Token exchange failed: HTTP ${resp.status} ${data?.error || text.slice(0, 200)}`);
    err.code = 'TOKEN_EXCHANGE_FAILED';
    err.status = resp.status;
    throw err;
  }
  return data;
}

/** Refresh an access token (access ~4h, refresh ~30d per the audit). */
async function refreshTokens(record) {
  const { clientId, clientSecret, tokenUrl } = config.ring;
  if (!record?.refreshToken) {
    const err = new Error('No refresh token stored for this account.');
    err.code = 'NO_REFRESH_TOKEN';
    throw err;
  }
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: record.refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const { resp, data, text } = await fetchJson(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  if (!resp.ok || !data || !data.access_token) {
    const err = new Error(`Token refresh failed: HTTP ${resp.status} ${data?.error || text.slice(0, 200)}`);
    err.code = 'TOKEN_REFRESH_FAILED';
    err.status = resp.status;
    throw err;
  }
  store.saveTokens(data, { accountId: record.accountId, ringAccountId: record.ringAccountId, linkStatus: record.linkStatus });
  return store.getTokens(record.accountId);
}

/** Return a usable access token for the account, refreshing if expired. */
async function getValidAccessToken(accountId) {
  const rec = store.getTokens(accountId);
  if (!rec) return null;
  if (rec.expiresAt && new Date(rec.expiresAt).getTime() - Date.now() < 60 * 1000) {
    const refreshed = await refreshTokens(rec);
    return refreshed.accessToken;
  }
  return rec.accessToken;
}

/** GET /v1/users/me — the Ring Account ID for nonce matching + correlation. */
async function getMe(accessToken) {
  if (!config.ring.apiBase) return { stub: true, reason: 'RING_API_BASE not set (TODO(RING-CONSOLE))' };
  const { resp, data, text } = await fetchJson(`${config.ring.apiBase}/v1/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });
  if (!resp.ok || !data) {
    const err = new Error(`GET /v1/users/me failed: HTTP ${resp.status} ${text.slice(0, 200)}`);
    err.code = 'USERS_ME_FAILED';
    err.status = resp.status;
    throw err;
  }
  return data;
}

/**
 * Finalize one-way account linking after the /link nonce validates:
 * POST the app-integration, then PATCH it to status=completed
 * (audit §1 / §6). Without RING_API_BASE this is a stub.
 */
async function finalizeLink(accessToken) {
  if (!config.ring.apiBase) {
    console.log('[ring-api] finalizeLink skipped: RING_API_BASE not set [TODO(RING-CONSOLE)]');
    return { stub: true, reason: 'RING_API_BASE not set (TODO(RING-CONSOLE))' };
  }
  const url = `${config.ring.apiBase}/v1/accounts/me/app-integrations`;
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', Accept: 'application/json' };
  const post = await fetchJson(url, { method: 'POST', headers, body: JSON.stringify({}) });
  if (!post.resp.ok) {
    const err = new Error(`POST app-integrations failed: HTTP ${post.resp.status} ${post.text.slice(0, 200)}`);
    err.code = 'APP_INTEGRATION_POST_FAILED';
    err.status = post.resp.status;
    throw err;
  }
  const patch = await fetchJson(url, { method: 'PATCH', headers, body: JSON.stringify({ status: 'completed' }) });
  if (!patch.resp.ok) {
    const err = new Error(`PATCH app-integrations failed: HTTP ${patch.resp.status} ${patch.text.slice(0, 200)}`);
    err.code = 'APP_INTEGRATION_PATCH_FAILED';
    err.status = patch.resp.status;
    throw err;
  }
  return { stub: false, completed: true };
}

module.exports = { exchangeCode, refreshTokens, getValidAccessToken, getMe, finalizeLink };
