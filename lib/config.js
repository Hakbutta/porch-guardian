'use strict';
/**
 * Central configuration. Everything Ring-specific comes from environment
 * variables so no credentials ever live in code. See .env.example.
 *
 * Updated Dec 22, 2026 per the Kiro / Ring-docs audit (KIRO-AUDIT.md):
 *  - There is NO RING_AUTH_URL and NO RING_SCOPES for a standard app.
 *    Ring uses one-way (Ring-driven) account linking, and API scopes are
 *    selected in the Ring Developer Console (Cameras and Doorbells group,
 *    + Two-Way Talk), not requested at link time.
 *  - Webhook / nonce verification uses the console-issued HMAC Signature
 *    Key (HMAC_SIGNATURE_KEY; WEBHOOK_SECRET kept as a legacy alias).
 *  - RING_API_BASE is the base for Ring API paths (/v1/...). The audit
 *    cites paths only, not a host, so there is NO default — set it from
 *    the Ring Developer Console. TODO(RING-CONSOLE).
 */
const fs = require('fs');
const path = require('path');

// Minimal .env loader (no dependency): values already in the environment win.
(function loadDotEnv() {
  try {
    const envPath = path.join(__dirname, '..', '.env');
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (m && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  } catch (_) {
    /* no .env file — fine */
  }
})();

function stripTrailingSlash(u) {
  return u ? u.replace(/\/+$/, '') : u;
}

const hmacKey = process.env.HMAC_SIGNATURE_KEY || process.env.WEBHOOK_SECRET || '';

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  baseUrl: stripTrailingSlash(process.env.BASE_URL || 'http://localhost:3000'),

  ring: {
    clientId: process.env.RING_CLIENT_ID || '',
    clientSecret: process.env.RING_CLIENT_SECRET || '',
    // Confirmed by the audit: the one token endpoint for exchange + refresh.
    tokenUrl: process.env.RING_TOKEN_URL || 'https://oauth.ring.com/oauth/token',
    // Base URL for Ring API paths (/v1/users/me, /v1/accounts/me/app-integrations).
    // No default: the audit cites paths only. TODO(RING-CONSOLE): set from console.
    apiBase: stripTrailingSlash(process.env.RING_API_BASE || ''),
  },

  // Console-issued HMAC Signature Key: verifies webhook X-Signature headers
  // AND the account-linking nonce. WEBHOOK_SECRET is a legacy alias.
  hmacKey,
  webhookSecret: hmacKey, // legacy name, kept for /health + older references

  // Hero Mode "lingering person" escalation: this many human-classified
  // motion events from the same device inside the window = lingering.
  linger: {
    threshold: parseInt(process.env.LINGER_THRESHOLD, 10) || 2,
    windowMs: (parseInt(process.env.LINGER_WINDOW_MINUTES, 10) || 5) * 60 * 1000,
  },

  dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'),
};

/** True when the value looks like a real configured value, not a placeholder. */
function isConfigured(v) {
  return Boolean(v) && !/REPLACE_WITH/i.test(v);
}

config.ring.configured =
  isConfigured(config.ring.clientId) && isConfigured(config.ring.clientSecret) && isConfigured(config.ring.tokenUrl);
config.hmacKeySet = isConfigured(hmacKey);

module.exports = config;
