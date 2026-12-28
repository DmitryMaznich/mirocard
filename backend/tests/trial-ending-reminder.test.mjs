// The reminder before the first charge after a Paddle free trial (terms §6:
// "at least 3 days before the trial ends") and the confirmation sent when a
// subscription starts.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.RESEND_API_KEY = "test_resend_key";

const { initDb } = await import("../lib/db.mjs");
const { createAccount, activateAccount } = await import("../lib/account-repository.mjs");
const { findTrialsEndingSoon } = await import("../lib/billing-repository.mjs");
const { applySubscriptionState } = await import("../lib/billing-subscriptions.mjs");
const { sendSubscriptionStartedEmail } = await import("../lib/mailer.mjs");
const { runReminderSweepOnce } = await import("../../scripts/entitlement-reminder-loop.mjs");

const DAY = 86400000;
let n = 0;
function setup({ status = "trialing", endsInDays = 3.5, scheduledCancel = false, uiLanguage = null } = {}) {
  const db = initDb(":memory:");
  n += 1;
  const acc = createAccount(db, { email: `trial${n}@example.com`, passwordHash: "h" });
  activateAccount(db, acc.id);
  if (uiLanguage) {
    db.prepare("INSERT OR IGNORE INTO account_settings (account_id) VALUES (?)").run(acc.id);
    db.prepare("UPDATE account_settings SET ui_language = ? WHERE account_id = ?").run(uiLanguage, acc.id);
  }
  const start = new Date().toISOString();
  const end = new Date(Date.now() + endsInDays * DAY).toISOString();
  applySubscriptionState(db, acc.id, {
    subscriptionId: `sub_${n}`, customerId: `ctm_${n}`, status, plan: "annual",
    periodStart: start, periodEnd: end, scheduledCancelAt: scheduledCancel ? end : null,
    canceledAt: null, pausedAt: null, updatedAt: start,
  });
  return { db, acc };
}

async function capturingEmails(fn) {
  const sent = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
  };
  try { await fn(); } finally { globalThis.fetch = originalFetch; }
  return sent;
}

test("a trial ending within 4 days is due; later, cancelled or already paid ones are not", () => {
  assert.equal(findTrialsEndingSoon(setup().db).length, 1);
  assert.equal(findTrialsEndingSoon(setup({ endsInDays: 10 }).db).length, 0, "too early");
  assert.equal(findTrialsEndingSoon(setup({ scheduledCancel: true }).db).length, 0, "cancelled: nothing will be charged");
  assert.equal(findTrialsEndingSoon(setup({ status: "active" }).db).length, 0, "not a trial");
});

test("the sweep sends the reminder once, in the account's language, with the date and the price", async () => {
  const { db, acc } = setup({ uiLanguage: "sl" });
  const sent = await capturingEmails(async () => {
    assert.equal(await runReminderSweepOnce(db, { expiry: false }), 1);
    assert.equal(await runReminderSweepOnce(db, { expiry: false }), 0, "never twice");
  });
  assert.equal(sent.length, 1);
  assert.ok([sent[0].to].flat().includes(acc.email));
  assert.match(sent[0].subject, /Preizkusno obdobje/);
  assert.match(sent[0].text, /89,90\s€/);
  assert.match(sent[0].text, /prekličite/);
});

test("the subscription-started email names the trial's end as the first charge", async () => {
  const end = new Date(Date.now() + 15 * DAY).toISOString();
  const sent = await capturingEmails(() => sendSubscriptionStartedEmail("x@example.com", {
    plan: "monthly", amountMinor: 990, currency: "EUR", trialEndsAt: end, locale: "en", legalDocsVersion: "test",
  }));
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /free trial runs until/);
  assert.match(sent[0].text, /€9\.90/);
  assert.match(sent[0].text, /Paddle\.com Market Ltd/);
  assert.match(sent[0].text, /\/en\/terms/);
});

test("after a promo code the confirmation names today's price and the regular one", async () => {
  const [mail] = await capturingEmails(() => sendSubscriptionStartedEmail("x@example.com", {
    plan: "annual", amountMinor: 4495, renewalMinor: 8990, currency: "EUR", nextChargeAt: "2028-01-10T00:00:00.000Z", locale: "ru",
  }));
  assert.match(JSON.stringify(mail), /44,95.€ по промокоду.*10 января 2028.*89,90.€, по обычной цене/);
});
