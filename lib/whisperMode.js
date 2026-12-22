'use strict';
/**
 * Whisper Mode (FEATURES.md #2) — CUT / NOT POSSIBLE as designed.
 *
 * Re-scoped Dec 22, 2026 per the Kiro / Ring-docs audit (KIRO-AUDIT.md §3):
 * Whisper Mode assumed an app could quietly speak a guest's name and the
 * host's directions through the device speaker. The documented Ring API
 * has no speaker-playback endpoint at all, and Two-Way Talk is rejected
 * outright on cameras ("Doorbells only... a request to start a Two-Way
 * Talk session on a Ring camera is rejected as not authorized"). A
 * whispered automated greeting is therefore impossible on the kit Indoor
 * Cam and on doorbells alike.
 *
 * Status: CUT pending Ring Office Hours (Dec 22, 2026) — if Ring ever
 * ships an audio-playback API this can come back. Until then, guest
 * greetings live in OUR app / messages (text the host sets up), never
 * spoken by the device. playWhisper() is kept as a tombstone that
 * reports supported:false so no caller can mistake it for a real path.
 */

const WHISPER_VOLUME = 25; // historical: intended low volume for the (now cut) spoken greeting

function buildGreeting({ guestName, message } = {}) {
  const name = guestName ? `Hi ${guestName} — ` : 'Hi there — ';
  return `${name}${message || 'welcome! Your host has been notified.'}`;
}

/**
 * NOT SUPPORTED — see the module header. Returns supported:false and
 * never attempts any device playback.
 */
async function playWhisper({ guestName = null, message = null } = {}) {
  const line = buildGreeting({ guestName, message });
  console.log('[whisper-mode] playWhisper called but Whisper Mode is CUT: no speaker-playback API exists in the documented Ring API (KIRO-AUDIT.md §3).');
  return { executed: false, supported: false, stub: true, kind: 'whisper', line, reason: 'No documented Ring speaker-playback API; Two-Way Talk is doorbell-only and owner-initiated.' };
}

module.exports = { playWhisper, buildGreeting, WHISPER_VOLUME };
