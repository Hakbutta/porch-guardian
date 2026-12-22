'use strict';
/**
 * Public pages + the Account Link page.
 *
 * GET /link — Ring one-way linking landing (audit KIRO-AUDIT.md §1/§6).
 * Ring redirects the user's browser here AFTER POSTing the auth code to
 * our Token Exchange URL, with query params:
 *   nonce — URL-safe Base64 (no padding) HMAC-SHA256, keyed with the HMAC
 *           Signature Key, over "<timestamp_ms>:<account_id>"
 *   time  — the timestamp_ms used in that HMAC
 * We validate the nonce against every stored token record's Ring Account
 * ID (10-minute window), then finalize the link: POST + PATCH
 * status=completed on /v1/accounts/me/app-integrations (lib/ringApi.js).
 * With no nonce/time params, /link just explains how linking works —
 * linking always STARTS in the Ring Appstore, never here.
 */
const express = require('express');
const crypto = require('crypto');
const config = require('../lib/config');
const store = require('../lib/store');
const ringApi = require('../lib/ringApi');
const pages = require('../views/pages');

const router = express.Router();

const NONCE_WINDOW_MS = 10 * 60 * 1000;

function computeNonce(timestampMs, ringAccountId) {
  return crypto
    .createHmac('sha256', config.hmacKey)
    .update(`${timestampMs}:${ringAccountId}`)
    .digest('base64url'); // URL-safe Base64, no padding
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

router.get('/', (_req, res) => res.send(pages.homePage()));
router.get('/support', (_req, res) => res.send(pages.supportPage()));
router.get('/privacy', (_req, res) => res.send(pages.privacyPage()));
router.get('/terms', (_req, res) => res.send(pages.termsPage()));

router.get('/link', async (req, res) => {
  const configured = config.ring.configured;
  const { nonce, time } = req.query;

  // Plain visit (no Ring redirect params): explain the flow.
  if (!nonce && !time) {
    return res.send(pages.linkPage({ configured, result: null }));
  }
  if (!configured || !config.hmacKeySet) {
    return res.status(503).send(pages.linkResultPage({
      ok: false,
      message: 'Account linking is not live yet: Porch Guardian\'s Ring credentials are still being activated. Please try again soon.',
    }));
  }
  const timestampMs = Number(time);
  if (!nonce || !Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > NONCE_WINDOW_MS) {
    return res.status(400).send(pages.linkResultPage({
      ok: false,
      message: 'This linking link has expired (links are valid for 10 minutes). Please start again from the Ring Appstore.',
    }));
  }

  // Match the nonce against an unclaimed (pending) token record.
  const candidate = store
    .allTokenRecords()
    .find((r) => r.ringAccountId && r.linkStatus !== 'completed' && safeEqual(computeNonce(timestampMs, r.ringAccountId), String(nonce)));

  if (!candidate) {
    console.warn('[link] nonce did not match any pending token record');
    return res.status(400).send(pages.linkResultPage({
      ok: false,
      message: 'We could not verify this linking session. Please start again from the Ring Appstore.',
    }));
  }

  try {
    const accessToken = await ringApi.getValidAccessToken(candidate.accountId);
    const fin = await ringApi.finalizeLink(accessToken);
    store.updateTokens(candidate.accountId, { linkStatus: 'completed' });
    console.log(`[link] account ${candidate.accountId} linked (finalize=${fin.stub ? 'stubbed, RING_API_BASE unset' : 'completed'})`);
    return res.send(pages.linkResultPage({
      ok: true,
      message: 'Porch Guardian will now alert you about events at your door. Head back to the app to pick your alert style: superhero or villain.',
    }));
  } catch (e) {
    console.error(`[link] finalize failed [${e.code || 'ERROR'}]: ${e.message}`);
    return res.status(502).send(pages.linkResultPage({
      ok: false,
      message: 'We could not finish linking with Ring just now. Please try again in a few minutes, or contact support.',
    }));
  }
});

module.exports = { router };
