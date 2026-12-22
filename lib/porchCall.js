'use strict';
/**
 * Porch Call (FEATURES.md #4) — re-scoped Dec 22, 2026 per the Kiro /
 * Ring-docs audit (KIRO-AUDIT.md §3).
 *
 * Porch Call IS the owner-initiated live Two-Way Talk session: the owner
 * gets our alert, taps once, and talks live with the person at the door
 * through their Ring Video Doorbell. Per the docs:
 *   - Doorbells ONLY. Cameras are rejected as not authorized.
 *   - Customer-initiated: "A session stays open only when the customer
 *     started it." We can never auto-open a call.
 *   - Sessions run over WebRTC: POST /v1/devices/{device_id}/media/
 *     streaming/webrtc/sessions with an SDP offer (sendrecv audio
 *     transceiver carrying the owner's microphone).
 *   - No phone numbers are involved — the session is addressed by Ring
 *     account + device.
 * Live subtitles still need a transcription source (TBD); the flag is
 * carried through but not promised in listing copy.
 */

/**
 * Start an owner-initiated Porch Call (live Two-Way Talk) session.
 * STUB — logs what would happen and returns a placeholder session.
 * TODO(RING-API): create the WebRTC session for deviceId using
 * store.getTokens(accountId) once RING_API_BASE is set (TODO(RING-CONSOLE))
 * and the owner has tapped to start the call from our alert.
 */
async function startPorchCall({ accountId = null, deviceId = null, subtitles = true } = {}) {
  console.log(
    `[porch-call] WOULD START owner-initiated live Two-Way Talk on doorbell ${deviceId || 'unknown'} ` +
      `(subtitles=${subtitles ? 'on' : 'off'}, no phone numbers shared) ` +
      '[TODO(RING-API): WebRTC session not implemented yet; doorbells only, owner must initiate]'
  );
  return {
    executed: false,
    stub: true,
    kind: 'porch_call',
    deviceId,
    subtitles,
    ownerInitiated: true,
    doorbellOnly: true,
    sessionId: null, // TODO(RING-API): real WebRTC session id once implemented
  };
}

module.exports = { startPorchCall };
