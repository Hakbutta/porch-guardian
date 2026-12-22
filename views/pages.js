'use strict';
const config = require('../lib/config');

function layout(title, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — Porch Guardian</title>
<meta name="description" content="Porch Guardian watches your Ring doorbell and camera events: instant alerts when a person is at your door or lingering, one-tap live talk-through on supported doorbells, Guest Pass, and a full event log.">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="site"><div class="wrap">
  <a class="brand" href="/"><span class="shield">🛡️</span> Porch Guardian</a>
  <nav class="main">
    <a href="/#how">How it works</a>
    <a href="/#pricing">Pricing</a>
    <a href="/support">Support</a>
    <a href="/link">Link your Ring</a>
  </nav>
</div></header>
${body}
<footer class="site"><div class="wrap">
  <div style="margin-bottom:10px">
    <a href="/">Home</a><a href="/link">Link your Ring account</a><a href="/support">Support</a>
    <a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a>
  </div>
  <div>Porch Guardian is an independent app and is not affiliated with Ring LLC or Amazon. Ring is a trademark of its respective owner.</div>
  <div style="margin-top:6px">© ${new Date().getFullYear()} Porch Guardian. Developer: Hak Butta.</div>
</div></footer>
</body>
</html>`;
}

function homePage() {
  const body = `
<div class="hero"><div class="wrap">
  <h1>Your porch, <span class="gold">guarded in real time.</span></h1>
  <p class="lede">Porch Guardian watches your Ring doorbell and camera events for you. When a person is at your door — and especially when they linger — you get an instant alert in your chosen superhero or villain style, and one tap lets you talk live through your doorbell. You get a full event log of everything.</p>
  <a class="btn" href="/link">Link your Ring account</a>
  <a class="btn ghost" href="#how" style="margin-left:10px">See how it works</a>
</div></div>

<section id="how"><div class="wrap">
  <h2>How it works</h2>
  <p class="sub">Four ways Porch Guardian watches the door so you don't have to.</p>
  <div class="grid">
    <div class="card"><div class="ico">🦸</div><h3>Hero Mode Alerts</h3>
      <p>When Ring reports a person at your door and they linger, Hero Mode sends you an escalated instant alert in the style <strong>you</strong> picked — superhero or villain (that styles the alert in our app: tone, label, and a suggested line). You choose the style and the hours it is active.</p></div>
    <div class="card"><div class="ico">👀</div><h3>Person + Linger Alerts</h3>
      <p>Ring tells us when a person (not just motion) is at your door. If they keep triggering events instead of leaving, Porch Guardian treats it as lingering and escalates your alert — so you know while it is happening, not after.</p></div>
    <div class="card"><div class="ico">📞</div><h3>Porch Call: Live Talk-Through</h3>
      <p>Got an alert? One tap starts a live two-way talk session on your supported Ring Video Doorbell, so you can speak to the person at your door yourself, in your own voice. No phone numbers are shared on either side. (Live talk is doorbell-only and always started by you — Porch Guardian never speaks on its own.)</p></div>
    <div class="card"><div class="ico">🔑</div><h3>Guest Pass + Event Log</h3>
      <p>Guests and Airbnb visitors get a one-time Guest Pass, and hosts can send them directions and house tips right in the app. Every alert, visit, and action lands in your full event log.</p></div>
  </div>
</div></section>

<section id="pricing"><div class="wrap">
  <div class="price">
    <div class="amount">$4.99<span style="font-size:1.1rem;color:#d7e7f3">/month</span></div>
    <p>Every feature included. Hero Mode person and linger alerts, Guest Pass, Porch Call live talk-through, and your full event log. Billed monthly through the Ring Billing System. Cancel anytime.</p>
    <a class="btn" href="/link">Get started</a>
  </div>
</div></section>

<section id="faq"><div class="wrap">
  <h2>Frequently asked questions</h2>
  <p class="sub">The short answers. More help on the <a href="/support">support page</a>.</p>
  <details><summary>What do I need to use Porch Guardian?</summary>
    <p>A compatible Ring doorbell or camera, a Ring account, and a stable Wi-Fi connection. Cameras and doorbells both get alerts and the event log. Live talk-through (Porch Call) requires a Ring Video Doorbell with two-way talk. A Ring Protect plan is recommended for video history in the Ring app.</p></details>
  <details><summary>Does Porch Guardian record or store my video?</summary>
    <p>No. Your video and audio stay with Ring. Porch Guardian works from doorbell event notifications (like motion, and Ring's person classification) and keeps an event log of what happened at your door and what Porch Guardian did. See our <a href="/privacy">Privacy Policy</a>.</p></details>
  <details><summary>Does Porch Guardian talk to people at my door by itself?</summary>
    <p>No — and it never pretends to. Ring does not let apps play automated messages through device speakers. Porch Guardian alerts <em>you</em>, and if you want to speak, one tap starts a live talk session on your doorbell where you do the talking, in your own voice.</p></details>
  <details><summary>What is the superhero / villain choice?</summary>
    <p>Your alert style in the Porch Guardian app: the alert tone, the label, and a suggested line you can use if you start a live talk. It changes how your alerts feel — it is not a voice that plays at your door.</p></details>
  <details><summary>How do I cancel?</summary>
    <p>Cancel anytime from your subscription settings where you subscribed. You keep access until the end of the current billing period, and you can delete your event log and unlink your Ring account at any time.</p></details>
  <details><summary>Is Porch Guardian made by Ring?</summary>
    <p>No. Porch Guardian is an independent app built to work with Ring devices. It is not affiliated with Ring LLC or Amazon.</p></details>
</div></section>`;
  return layout('Your porch, guarded in real time', body);
}

function linkPage({ configured, result }) {
  const status = result
    ? ''
    : configured
      ? `<div class="note" style="margin-top:16px">Linking starts in the Ring Appstore: find Porch Guardian there, tap link, and Ring brings you back to this page to finish. There is nothing to tap here until Ring sends you.</div>`
      : `<span class="btn disabled" aria-disabled="true">Ring linking is not live yet</span>
         <div class="note" style="margin-top:16px">Account linking opens as soon as Porch Guardian's Ring developer credentials are activated. Check back soon — everything else on this page is how it will work.</div>`;
  const body = `
<section><div class="wrap">
  <h2>Link your Ring account</h2>
  <p class="sub">Linking lets Porch Guardian hear about events at your door (like motion and person detection) so it can alert you, keep your event log, and — on a supported Ring Video Doorbell — let you start a live talk session from an alert.</p>
  <div class="prose">
    <h2>How linking works</h2>
    <ol class="steps">
      <li><strong>Start in the Ring Appstore.</strong> Find Porch Guardian in the Ring Appstore and tap to link your account. Porch Guardian never sees your Ring password.</li>
      <li><strong>Approve in Ring.</strong> Ring shows you exactly what Porch Guardian is asking to access. Approve only if it looks right.</li>
      <li><strong>Ring connects us directly.</strong> Ring securely sends Porch Guardian a one-time code behind the scenes; we exchange it for access tokens, stored on our server — never in your browser.</li>
      <li><strong>Ring sends you back here.</strong> This page verifies a secure, signed nonce from Ring and finishes the link.</li>
      <li><strong>Pick your alert style.</strong> Superhero or villain, set your hours, and your porch is guarded.</li>
    </ol>
    <h2>What linking lets Porch Guardian do</h2>
    <p>Receive event notifications from your linked devices (motion with Ring's event classification, device added or removed), send you alerts, keep your event log, and let you start a live two-way talk session on a supported doorbell when you tap from an alert. Porch Guardian cannot play automated messages through your devices, and it never starts a talk session on its own. You can unlink at any time from your Ring account settings or by contacting <a href="/support">support</a>; unlinking immediately stops all Porch Guardian activity on your devices.</p>
    ${status}
  </div>
</div></section>`;
  return layout('Link your Ring account', body);
}

function linkResultPage({ ok, message }) {
  const body = `
<section><div class="wrap">
  <div class="prose" style="text-align:center">
    <div style="font-size:2.4rem">${ok ? '✅' : '⚠️'}</div>
    <h2>${ok ? 'Your Ring account is linked' : 'Linking did not finish'}</h2>
    <p>${message}</p>
    <p><a class="btn" href="/">Back to Porch Guardian</a></p>
  </div>
</div></section>`;
  return layout(ok ? 'Account linked' : 'Linking issue', body);
}

function supportPage() {
  const body = `
<section><div class="wrap">
  <h2>Support</h2>
  <p class="sub">Real help from the Porch Guardian team.</p>
  <div class="prose">
    <h2>Contact us</h2>
    <p>Email: <a href="mailto:support@porchguardian.app">support@porchguardian.app</a> — we aim to reply within 2 business days.<br>
    <em style="color:#5a6b78">(Placeholder address — replace with the live support mailbox before launch.)</em></p>
    <h2>Common fixes</h2>
    <details><summary>I am not getting Hero Mode alerts</summary>
      <p>Check that your device is online in the Ring app, that Hero Mode is on for that device, and that the current time is inside the active hours you set. Make sure notifications are enabled for Porch Guardian on your phone, and that your Ring account is still linked (Ring can require re-linking after a password change).</p></details>
    <details><summary>Live talk (Porch Call) will not connect</summary>
      <p>Live talk-through works only on Ring Video Doorbells with two-way talk, and only when you start it from an alert — Porch Guardian cannot open a session on its own, and cameras do not support talk sessions through apps. Check the doorbell is online and try again.</p></details>
    <details><summary>How do I unlink my Ring account?</summary>
      <p>Remove Porch Guardian from your Ring account's authorized apps, or email support and we will unlink you and delete your stored tokens and event log on request.</p></details>
    <details><summary>Billing questions</summary>
      <p>Subscriptions are $4.99/month, billed monthly through the Ring Billing System, and can be cancelled anytime; access continues to the end of the paid period. If you were charged in error, email support with the date of the charge.</p></details>
    <h2>Report a problem at your door</h2>
    <p>If Porch Guardian sent you an alert at the wrong time, tell us the date and approximate time — your event log lets us look it up and fix the trigger.</p>
  </div>
</div></section>`;
  return layout('Support', body);
}

function privacyPage() {
  const body = `
<section><div class="wrap">
  <h2>Privacy Policy</h2>
  <p class="sub">Last updated: December 22, 2026</p>
  <div class="prose">
    <div class="draft">DRAFT — for review before publication. This draft describes Porch Guardian's intended data practices and must be checked against the final product and applicable law before it is relied on.</div>
    <h2>What Porch Guardian is</h2>
    <p>Porch Guardian is an independent app that works with Ring doorbells and cameras you choose to link. It reacts to doorbell events, alerts you when a person is at your door or lingering, lets you start a live talk session on a supported doorbell, manages Guest Passes, and keeps an event log for you.</p>
    <h2>Information we collect</h2>
    <p><strong>Account and linking data.</strong> When you link your Ring account, Ring sends us authorization tokens that let the app receive events from your linked devices. We store those tokens on our server. We never see or store your Ring password.</p>
    <p><strong>Event data.</strong> When your doorbell or camera reports an event (for example motion, a device being added or removed), we receive event metadata: the device identifier, the event type, Ring's own classification for the event (for example, that a person was detected), and the time. Ring does not send us any "suspicious activity" determination; when events repeat in a short window, our own logic decides to escalate your alert to a "lingering person" alert.</p>
    <p><strong>Event log.</strong> We keep a log of events at your door and the actions Porch Guardian took (for example, that a person alert was sent at 7:42 PM). The event log exists so you can see what happened at your door.</p>
    <p><strong>Guest information you provide.</strong> If you create a Guest Pass or write guest directions or house tips in the app, we store the guest name and details you enter, only so the pass and your messages can work.</p>
    <p><strong>Support messages.</strong> If you email support, we keep the message so we can help you.</p>
    <h2>What we do NOT collect</h2>
    <p>Porch Guardian does <strong>not</strong> record, receive, or store your doorbell's video or audio. Video and audio are handled by Ring under Ring's own privacy policy. Porch Guardian works from event notifications, not from your camera feed. If you start a live talk session, your voice goes through Ring's two-way talk like any Ring call; we do not record it.</p>
    <h2>How we use information</h2>
    <p>To operate the features you turn on (Hero Mode alerts, Guest Pass, Porch Call, event log), to show you your event log, to provide support, and to keep the service secure. We do not use your event data for advertising.</p>
    <h2>We do not sell your data</h2>
    <p>We do not sell personal information, and we do not share it with data brokers or advertisers. We share information only with the service providers needed to run Porch Guardian (for example, our hosting provider), with Ring/Amazon as required for the integration to function, or when required by law.</p>
    <h2>Retention</h2>
    <p>Event log entries are kept for 90 days and then automatically deleted, unless you delete them sooner. If you unlink your Ring account or delete your Porch Guardian account, we delete your stored tokens promptly and your event log within 30 days, except where we must keep a record for legal or billing reasons.</p>
    <h2>Your choices</h2>
    <p>You can unlink your Ring account at any time, which immediately stops Porch Guardian from receiving events or acting on your devices. You can ask us to export or delete your event log and any guest information by emailing support. Depending on where you live, you may have additional rights under laws such as the CCPA/CPRA or GDPR; we honor access, correction, and deletion requests.</p>
    <h2>Security</h2>
    <p>Tokens are stored server-side and transmitted over HTTPS. No system is perfectly secure, but we limit what we collect to what the features need.</p>
    <h2>Children</h2>
    <p>Porch Guardian is for adults managing their own homes and is not directed to children under 13.</p>
    <h2>Changes and contact</h2>
    <p>We will post changes to this policy on this page and update the date above. Questions: <a href="mailto:support@porchguardian.app">support@porchguardian.app</a> (placeholder address — replace before launch).</p>
  </div>
</div></section>`;
  return layout('Privacy Policy', body);
}

function termsPage() {
  const body = `
<section><div class="wrap">
  <h2>Terms of Service</h2>
  <p class="sub">Last updated: December 22, 2026</p>
  <div class="prose">
    <div class="draft">DRAFT — for review before publication. These draft terms must be checked against the final product, the Ring App Challenge rules, and applicable law before they are relied on.</div>
    <h2>1. The service</h2>
    <p>Porch Guardian is an independent app that works with compatible Ring doorbells and cameras. It provides person-detection and lingering-person alerts (Hero Mode), one-tap live talk-through on supported Ring Video Doorbells (Porch Call), Guest Pass, and a full event log. Porch Guardian does not play automated messages through your devices. Porch Guardian is not affiliated with Ring LLC or Amazon.</p>
    <h2>2. Your account and linking</h2>
    <p>You must link your own Ring account and only devices you own or are authorized to manage. You are responsible for the alert styles, messages, hours, and settings you configure.</p>
    <h2>3. Subscription and billing</h2>
    <p>Porch Guardian costs $4.99 per month, billed monthly through the Ring Billing System. Subscriptions renew automatically each month until cancelled. You can cancel anytime; access continues until the end of the current billing period, and partial months are not refunded except where required by law. Prices may change with notice before your next renewal.</p>
    <h2>4. Acceptable use</h2>
    <p>Porch Guardian is an alerting and guest-welcome tool. You agree not to use it to harass, threaten, or target any person or protected group; not to record or intercept communications in violation of law; and not to use it on devices or property you do not own or manage. You are responsible for complying with local laws about audio devices, recording, and notice at your door.</p>
    <h2>5. No guarantee of security</h2>
    <p>Porch Guardian is a convenience and deterrent aid. It is not an alarm or monitoring service, it does not contact emergency services, and it cannot guarantee that theft, intrusion, or harm will be prevented. Always use appropriate locks and, where needed, a monitored security system.</p>
    <h2>6. Availability and changes</h2>
    <p>Features depend on Ring's platform, your devices, and your internet connection. We may update, add, or remove features, and we will note material changes on this page or in the app.</p>
    <h2>7. Liability</h2>
    <p>To the maximum extent allowed by law, Porch Guardian's liability for any claim arising from the service is limited to the amounts you paid in the three months before the claim. The service is provided "as is" without warranties beyond those that cannot be waived by law.</p>
    <h2>8. Ending your use</h2>
    <p>You may stop using Porch Guardian and unlink your Ring account at any time. We may suspend accounts that violate these terms. Sections about billing for periods already paid, liability, and this section survive ending your use.</p>
    <h2>9. Contact</h2>
    <p>Questions about these terms: <a href="mailto:support@porchguardian.app">support@porchguardian.app</a> (placeholder address — replace before launch).</p>
  </div>
</div></section>`;
  return layout('Terms of Service', body);
}

module.exports = { layout, homePage, linkPage, linkResultPage, supportPage, privacyPage, termsPage };
