'use strict';
/**
 * Person / Lingering-Person Alerts (FEATURES.md #5) + Instant Alerts (#6).
 *
 * Updated Dec 22, 2026 per the Kiro / Ring-docs audit (KIRO-AUDIT.md §4):
 * Ring does NOT send any "suspicious activity" event or field. The only
 * classification an app receives is data.attributes.sub_type on motion
 * events (motion / human / vehicle / package_delivery / other_motion /
 * glass_break). Our escalation signal is therefore:
 *
 *   sub_type === 'human'  +  repeat events inside a window  =  a person
 *   lingering at the door (our own logic, configured in lib/config.js).
 *
 * The full event log already works: routes/webhook.js logs every event via
 * store.logEvent() into data/events.json. This module adds instant owner
 * alerts — stubbed until a push provider is hooked up (delivery is our
 * side; no Ring API needed).
 */

const store = require('./store');

/** The escalation signals we actually have (Ring-confirmed per the audit). */
const ESCALATION_SIGNALS = [
  { id: 'human_detected', label: 'Person detected', source: 'Ring sub_type=human on a motion event', ringConfirmed: true },
  { id: 'lingering_person', label: 'Lingering person', source: 'Our repeat-event logic: human events from one device inside the linger window', ringConfirmed: false },
];

function describeEscalationSignals() {
  return ESCALATION_SIGNALS.map((s) => ({ ...s }));
}

/**
 * Send the owner an instant alert about an event.
 * STUB — records the alert in the event log and logs what would be pushed.
 * TODO: hook up a real push channel (provider TBD) once owner accounts
 * exist.
 */
async function notifyOwner({ accountId = null, kind = 'event', message = '' } = {}) {
  const entry = store.logEvent({
    source: 'alert',
    type: 'owner_alert',
    accountId,
    alertKind: kind,
    message,
    delivered: false,
    stub: true,
  });
  console.log(`[alerts] WOULD PUSH to owner (account=${accountId || 'n/a'}): [${kind}] ${message} [TODO: push provider not hooked up yet]`);
  return { delivered: false, stub: true, alertId: entry.id };
}

module.exports = { notifyOwner, describeEscalationSignals, ESCALATION_SIGNALS };
