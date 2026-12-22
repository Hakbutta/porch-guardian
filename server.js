'use strict';
/**
 * Porch Guardian web server.
 *   Public pages:  /  /link  /support  /privacy  /terms
 *   Linking:       POST /auth/token-exchange   (Ring one-way linking)
 *                  GET  /link?nonce=...&time=... (nonce validation + finalize)
 *   Webhook:       POST /webhook
 *   Health:        GET  /health
 */
const path = require('path');
const express = require('express');
const config = require('./lib/config');
const pagesRoutes = require('./routes/pages');
const authRoutes = require('./routes/auth');
const webhookRoutes = require('./routes/webhook');

const app = express();
app.disable('x-powered-by');

// Capture the raw body so the webhook route can verify HMAC signatures.
app.use(
  express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: false }));

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) =>
  res.json({ ok: true, service: 'porch-guardian-web', ringConfigured: config.ring.configured, hmacKeySet: config.hmacKeySet })
);

app.use(pagesRoutes.router);
app.use(authRoutes);
app.use(webhookRoutes);

app.use((req, res) => {
  if (req.path.startsWith('/auth') || req.path.startsWith('/webhook')) {
    return res.status(404).json({ ok: false, error: 'not_found' });
  }
  return res.status(404).send('Not found — <a href="/">Porch Guardian home</a>');
});

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[server] error:', err.message);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ ok: false, error: 'invalid_json' });
  return res.status(500).json({ ok: false, error: 'internal_error' });
});

app.listen(config.port, () => {
  console.log(`Porch Guardian web listening on port ${config.port}`);
  console.log(`  BASE_URL        = ${config.baseUrl}`);
  console.log(`  Ring linking    = ${config.ring.configured ? 'configured' : 'NOT configured (placeholders) — set RING_CLIENT_ID / RING_CLIENT_SECRET'}`);
  console.log(`  Ring API base   = ${config.ring.apiBase || 'NOT set — /v1 calls stubbed [TODO(RING-CONSOLE): set RING_API_BASE]'}`);
  console.log(`  HMAC key        = ${config.hmacKeySet ? 'set' : 'NOT set — webhook will fail closed (503) until HMAC_SIGNATURE_KEY is set'}`);
});
