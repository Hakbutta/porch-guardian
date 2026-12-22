'use strict';
/**
 * Tiny JSON-file data store.
 *
 * Holds three collections in DATA_DIR:
 *   tokens.json           — OAuth token sets, keyed by an internal account id.
 *                           SERVER-SIDE ONLY. Never serve this file or log
 *                           full tokens. Records carry the Ring Account ID
 *                           (from GET /v1/users/me) for nonce matching and
 *                           webhook event correlation.
 *   events.json           — Ring webhook event log (most recent MAX_EVENTS kept).
 *   webhook-requests.json — seen webhook meta.request_id values, for
 *                           idempotency (Ring retries deliveries up to 7 times).
 *
 * This is fine for the challenge build / early testing. Before real users:
 * move tokens to a real database with encryption at rest.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const MAX_EVENTS = 1000;
const MAX_REQUEST_IDS = 2000;

function ensureDir() {
  fs.mkdirSync(config.dataDir, { recursive: true });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(config.dataDir, file), 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function writeJson(file, data) {
  ensureDir();
  const tmp = path.join(config.dataDir, file + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, path.join(config.dataDir, file));
}

// ---------- Tokens ----------

function saveTokens(tokenResponse, meta = {}) {
  const all = readJson('tokens.json', {});
  const accountId = meta.accountId || crypto.randomUUID();
  const existing = all[accountId] || {};
  all[accountId] = {
    ...existing,
    accountId,
    // The Ring-side Account ID (GET /v1/users/me). Needed to validate the
    // /link nonce and to correlate webhook events (meta.account_id).
    ringAccountId: meta.ringAccountId || existing.ringAccountId || null,
    accessToken: tokenResponse.access_token || existing.accessToken || null,
    refreshToken: tokenResponse.refresh_token || existing.refreshToken || null,
    tokenType: tokenResponse.token_type || 'Bearer',
    scope: tokenResponse.scope || existing.scope || null,
    expiresAt: tokenResponse.expires_in
      ? new Date(Date.now() + tokenResponse.expires_in * 1000).toISOString()
      : existing.expiresAt || null,
    // 'pending_nonce' after token exchange, 'completed' once the /link
    // nonce flow finalizes the app-integration, 'revoked' on removal.
    linkStatus: meta.linkStatus || existing.linkStatus || 'pending_nonce',
    linkedAt: existing.linkedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  writeJson('tokens.json', all);
  return accountId;
}

function updateTokens(accountId, patch) {
  const all = readJson('tokens.json', {});
  if (!all[accountId]) return null;
  all[accountId] = { ...all[accountId], ...patch, updatedAt: new Date().toISOString() };
  writeJson('tokens.json', all);
  return all[accountId];
}

function getTokens(accountId) {
  const all = readJson('tokens.json', {});
  return all[accountId] || null;
}

function findByRingAccountId(ringAccountId) {
  if (!ringAccountId) return null;
  const all = readJson('tokens.json', {});
  return Object.values(all).find((r) => r.ringAccountId === ringAccountId) || null;
}

function allTokenRecords() {
  return Object.values(readJson('tokens.json', {}));
}

function deleteTokens(accountId) {
  const all = readJson('tokens.json', {});
  if (!all[accountId]) return false;
  delete all[accountId];
  writeJson('tokens.json', all);
  return true;
}

/**
 * Revoke everything we hold for a Ring account — used when Ring sends
 * app_integration_removed or subscription_deactivated. Deletes the token
 * record outright (access must stop, per the audit's program requirements).
 */
function revokeByRingAccountId(ringAccountId) {
  const rec = findByRingAccountId(ringAccountId);
  if (!rec) return false;
  return deleteTokens(rec.accountId);
}

// ---------- Event log ----------

function logEvent(entry) {
  const events = readJson('events.json', []);
  events.push({ id: crypto.randomUUID(), receivedAt: new Date().toISOString(), ...entry });
  while (events.length > MAX_EVENTS) events.shift();
  writeJson('events.json', events);
  return events[events.length - 1];
}

function recentEvents(limit = 50) {
  const events = readJson('events.json', []);
  return events.slice(-limit).reverse();
}

// ---------- Webhook idempotency (meta.request_id dedupe) ----------

function hasSeenRequestId(requestId) {
  if (!requestId) return false;
  const seen = readJson('webhook-requests.json', []);
  return seen.some((r) => r.requestId === requestId);
}

function markRequestId(requestId) {
  if (!requestId) return;
  const seen = readJson('webhook-requests.json', []);
  if (seen.some((r) => r.requestId === requestId)) return;
  seen.push({ requestId, receivedAt: new Date().toISOString() });
  while (seen.length > MAX_REQUEST_IDS) seen.shift();
  writeJson('webhook-requests.json', seen);
}

module.exports = {
  saveTokens,
  updateTokens,
  getTokens,
  findByRingAccountId,
  allTokenRecords,
  deleteTokens,
  revokeByRingAccountId,
  logEvent,
  recentEvents,
  hasSeenRequestId,
  markRequestId,
};
