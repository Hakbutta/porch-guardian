'use strict';
/**
 * Guest Pass (FEATURES.md #3).
 *
 * The host issues a one-time QR pass for a visitor or Airbnb guest. Issuing
 * is our own backend (below — works today, stored server-side, single-use,
 * expiring). The Ring-dependent part is *verification at the door*: the
 * guest presents the QR code to the doorbell/camera and Ring must tell this
 * app about it. That is marked TODO(RING-API) — Ring has not yet confirmed
 * what a doorbell/camera can detect and report to an app.
 *
 * Pass records live in DATA_DIR/guestpasses.json. SERVER-SIDE ONLY — the
 * pass code is a bearer credential for one visit; never log it in full.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const FILE = 'guestpasses.json';
const DEFAULT_TTL_HOURS = 12;

function readAll() {
  try {
    return JSON.parse(fs.readFileSync(path.join(config.dataDir, FILE), 'utf8'));
  } catch (_) {
    return {};
  }
}

function writeAll(all) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = path.join(config.dataDir, FILE + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
  fs.renameSync(tmp, path.join(config.dataDir, FILE));
}

/**
 * Issue a one-time guest pass.
 * Returns the pass record including the one-time `code` the QR encodes.
 * The QR image itself is rendered by the client/host app from `code`.
 */
async function createGuestPass({ accountId = null, guestName = null, ttlHours = DEFAULT_TTL_HOURS } = {}) {
  const pass = {
    id: crypto.randomUUID(),
    code: crypto.randomBytes(16).toString('hex'),
    accountId,
    guestName,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + ttlHours * 3600 * 1000).toISOString(),
    usedAt: null,
  };
  const all = readAll();
  all[pass.id] = pass;
  writeAll(all);
  console.log(`[guest-pass] issued pass ${pass.id} for guest "${guestName || 'unnamed'}" (expires ${pass.expiresAt})`);
  return pass;
}

/**
 * Check a presented code against issued passes. Purely local — the open
 * question is how the presented code reaches us from the doorbell.
 * TODO(RING-API): receive the QR presentation event from Ring (webhook
 * event type / payload field TBD by Ring), extract the code, then call
 * this. On success, trigger Whisper Mode (lib/whisperMode.js) and log the
 * arrival (lib/alerts.js / store.logEvent).
 */
function verifyGuestPass(code) {
  const all = readAll();
  const pass = Object.values(all).find((p) => p.code === code);
  if (!pass) return { ok: false, reason: 'not_found' };
  if (pass.usedAt) return { ok: false, reason: 'already_used', pass };
  if (new Date(pass.expiresAt) < new Date()) return { ok: false, reason: 'expired', pass };
  return { ok: true, pass };
}

/** Mark a pass used (single-use). Called after a successful verify. */
function redeemGuestPass(passId) {
  const all = readAll();
  if (!all[passId]) return null;
  all[passId].usedAt = new Date().toISOString();
  writeAll(all);
  return all[passId];
}

module.exports = { createGuestPass, verifyGuestPass, redeemGuestPass };
