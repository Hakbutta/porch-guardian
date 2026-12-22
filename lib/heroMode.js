'use strict';
/**
 * Hero Mode (FEATURES.md #1) + Alert Style Picker (FEATURES.md #7).
 *
 * RE-SCOPED Dec 22, 2026 per the Kiro / Ring-docs audit (KIRO-AUDIT.md §3):
 * there is NO documented API for an app to play audio through a Ring
 * camera/doorbell speaker automatically. Cameras are rejected outright for
 * Two-Way Talk; on doorbells, Two-Way Talk is a live, owner-initiated
 * WebRTC session only. So Hero Mode no longer "speaks" — it ALERTS:
 *
 *   motion event -> instant owner alert
 *   person (sub_type=human) lingering (repeat human events in a window)
 *     -> escalated owner alert: "tap to start a live Two-Way Talk"
 *
 * The owner then talks live, in their own voice, if they choose. The
 * superhero/villain picker now styles OUR OWN app's alert (tone + label +
 * suggested line for the owner to say) — it is not a voice Ring plays.
 *
 * Event model is Ring's v1.1 JSON:API webhook envelope (audit §4):
 *   meta: { version, time, request_id, account_id }
 *   data: { id, type, attributes: { source, source_type, timestamp,
 *           sub_type }, relationships: { devices } }
 * There is NO "suspicious" field anywhere in Ring payloads. The escalation
 * signal is data.attributes.sub_type === 'human' plus our own linger logic.
 */

const store = require('./store');
const alerts = require('./alerts');
const config = require('./config');

// ---------- Alert Style Picker (Feature #7) ----------

/** The two alert personalities the owner can pick from. These style the
 *  alert in OUR app (tone, label, suggested line) — nothing is played
 *  through the Ring device. */
const VOICES = {
  superhero: {
    id: 'superhero',
    label: 'Superhero',
    alertTone: 'heroic chime',
    suggestedLine: 'Step away from the package — this home is protected!',
  },
  villain: {
    id: 'villain',
    label: 'Villain',
    alertTone: 'ominous chime',
    suggestedLine: 'Leave now… while you still can.',
  },
};

// Back-compat alias: older code/tests referenced sendOffLine.
for (const v of Object.values(VOICES)) v.sendOffLine = v.suggestedLine;

const WARNING_LINE = 'Hi there — this porch is protected. Please leave any packages and step back.';

/**
 * Owner's Hero Mode settings. Sensible defaults; a real settings store
 * lands with the account system.
 *   voice:       'superhero' | 'villain' (alert style in our app)
 *   volume:      0–100 (alert volume in our app)
 *   activeHours: { start: 'HH:MM', end: 'HH:MM' } | null (null = always on)
 */
const DEFAULT_SETTINGS = { voice: 'superhero', volume: 80, activeHours: null };

function normalizeSettings(settings) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  if (!VOICES[s.voice]) s.voice = DEFAULT_SETTINGS.voice;
  s.volume = Math.min(100, Math.max(0, Number(s.volume) || 0));
  return s;
}

/** True when `date` falls inside the owner's active-hours window. */
function isWithinActiveHours(settings, date = new Date()) {
  const { activeHours } = normalizeSettings(settings);
  if (!activeHours || !activeHours.start || !activeHours.end) return true;
  const mins = (t) => {
    const [h, m] = String(t).split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const now = date.getHours() * 60 + date.getMinutes();
  const start = mins(activeHours.start);
  const end = mins(activeHours.end);
  // Window may wrap past midnight (e.g. 22:00 → 06:00).
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

// ---------- Event normalization (Ring v1.1 JSON:API envelope) ----------

/** Normalize a Ring v1.1 webhook payload into our internal event shape. */
function normalizeEvent(body) {
  if (!body || typeof body !== 'object') {
    return { type: 'unknown', raw: body, requestId: null, accountId: null, deviceId: null, subType: null };
  }
  const meta = body.meta || {};
  const data = body.data || {};
  const attrs = data.attributes || {};
  const relDeviceId = data.relationships?.devices?.data?.[0]?.id || null;
  return {
    type: String(data.type || 'unknown'),
    eventId: data.id || null,
    requestId: meta.request_id || null,
    accountId: meta.account_id || null,
    metaVersion: meta.version || null,
    deviceId: attrs.source || relDeviceId,
    sourceType: attrs.source_type || null,
    // Ring's own classification: motion | human | vehicle |
    // package_delivery | other_motion | glass_break (Smart Alerts).
    subType: attrs.sub_type || null,
    occurredAt: attrs.timestamp
      ? new Date(attrs.timestamp).toISOString()
      : meta.time || null,
    raw: body,
  };
}

function isMotionEvent(evt) {
  return evt.type === 'motion_detected' || /motion/i.test(evt.type);
}

function isPersonEvent(evt) {
  return isMotionEvent(evt) && evt.subType === 'human';
}

function isDeviceLifecycleEvent(evt) {
  return /(device|doorbell|camera).*(added|removed|created|deleted|registered|deregistered)/i.test(evt.type) ||
    /(added|removed)/i.test(evt.type);
}

function isIntegrationRemovedEvent(evt) {
  return /app_integration_removed/i.test(evt.type);
}

function isSubscriptionDeactivatedEvent(evt) {
  return /subscription_deactivated/i.test(evt.type);
}

/**
 * Count recent human-classified motion events for the same device inside
 * the linger window (from the stored event log). This count + the current
 * event drive the "lingering person" decision.
 */
function countRecentPersonEvents(evt, now = Date.now()) {
  const since = now - config.linger.windowMs;
  return store.recentEvents(200).filter((e) => {
    if (e.deviceId !== evt.deviceId) return false;
    if (e.subType !== 'human') return false;
    const t = new Date(e.receivedAt).getTime();
    return t >= since && t <= now;
  }).length;
}

/**
 * Decide what Porch Guardian does with an event.
 * `context.lingerCount` = prior human events for this device inside the
 * linger window (the webhook route computes it; defaults to a live count).
 */
function evaluate(evt, settings, context = {}) {
  const s = normalizeSettings(settings);
  if (isDeviceLifecycleEvent(evt)) {
    return { action: 'device_lifecycle', note: 'Device added/removed — update the account device registry.' };
  }

  if (!isMotionEvent(evt)) {
    return { action: 'log_only', note: 'No alert action for this event type.' };
  }

  if (!isWithinActiveHours(s)) {
    return { action: 'log_only', note: 'Motion outside the owner\'s Hero Mode active hours — log only.' };
  }

  const style = VOICES[s.voice];
  if (isPersonEvent(evt)) {
    const lingerCount = context.lingerCount ?? countRecentPersonEvents(evt);
    // Current event + prior ones inside the window >= threshold = lingering.
    if (lingerCount + 1 >= config.linger.threshold) {
      return {
        action: 'notify_owner_live_talk',
        voice: style.label,
        voiceId: s.voice,
        alertTone: style.alertTone,
        suggestedLine: style.suggestedLine,
        lingerCount: lingerCount + 1,
        note: 'Person lingering at the door (repeat human motion in window): escalate — alert the owner to start a live Two-Way Talk (doorbell only, owner-initiated).',
      };
    }
    return {
      action: 'owner_alert',
      voice: style.label,
      voiceId: s.voice,
      alertTone: style.alertTone,
      note: 'Person detected at the door: instant owner alert.',
    };
  }

  return {
    action: 'owner_alert',
    voice: style.label,
    voiceId: s.voice,
    alertTone: style.alertTone,
    note: `Motion at the door (Ring classification: ${evt.subType || 'motion'}): owner alert.`,
  };
}

// ---------- Playback stubs — NOT SUPPORTED by the documented Ring API ----------

/**
 * NOT SUPPORTED. The audit (KIRO-AUDIT.md §3) found no documented API to
 * play audio through a Ring camera/doorbell speaker: cameras reject
 * Two-Way Talk outright, and doorbell Two-Way Talk is a live,
 * owner-initiated WebRTC session carrying the owner's microphone — there
 * is no "play this file" endpoint. Kept only so the old design is
 * documented; the default flow NEVER calls this. Do not wire it up
 * unless Ring ships a playback API (ask at Office Hours).
 */
async function playWarning() {
  return { executed: false, supported: false, kind: 'warning', reason: 'Automated speaker playback is not in the documented Ring API (KIRO-AUDIT.md §3).' };
}

/** NOT SUPPORTED — see playWarning. */
async function playSendOff() {
  return { executed: false, supported: false, kind: 'sendoff', reason: 'Automated speaker playback is not in the documented Ring API (KIRO-AUDIT.md §3).' };
}

/**
 * Execute the action chosen by evaluate(). The supported actions are
 * owner alerts via lib/alerts.js — never device playback.
 */
async function execute(action, evt) {
  if (action.action === 'notify_owner_live_talk') {
    const res = await alerts.notifyOwner({
      accountId: evt.accountId,
      kind: 'lingering_person',
      message:
        `A person is lingering at your door (${action.lingerCount} detections in the last few minutes). ` +
        'Tap to start a live Two-Way Talk on your Ring doorbell and speak to them yourself.' +
        (action.suggestedLine ? ` Suggested line (${action.voice} style): "${action.suggestedLine}"` : ''),
    });
    return { executed: false, stub: true, alert: res, liveTalk: 'owner_initiated_only' };
  }
  if (action.action === 'owner_alert') {
    const res = await alerts.notifyOwner({
      accountId: evt.accountId,
      kind: evt.subType === 'human' ? 'person_detected' : 'motion',
      message: `Porch Guardian: ${evt.subType === 'human' ? 'a person was' : 'motion was'} detected at your door.`,
    });
    return { executed: false, stub: true, alert: res };
  }
  console.log(`[hero-mode] ${action.action}: ${action.note} (device=${evt.deviceId || 'n/a'})`);
  return { executed: false, stub: true };
}

module.exports = {
  normalizeEvent,
  evaluate,
  execute,
  playWarning,
  playSendOff,
  isMotionEvent,
  isPersonEvent,
  isDeviceLifecycleEvent,
  isIntegrationRemovedEvent,
  isSubscriptionDeactivatedEvent,
  countRecentPersonEvents,
  VOICES,
  WARNING_LINE,
  DEFAULT_SETTINGS,
  normalizeSettings,
  isWithinActiveHours,
};
