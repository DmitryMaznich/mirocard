// Every letter exists in every interface language, with nothing left over from another one.
import { test } from "node:test";
import assert from "node:assert/strict";
process.env.RESEND_API_KEY = "test_resend_key";
const mailer = await import("../lib/mailer.mjs");
const { buildDeletionSurveyEmail } = await import("../lib/deletion-survey-email.mjs");
const { initDb } = await import("../lib/db.mjs");
const { createAccount, activateAccount } = await import("../lib/account-repository.mjs");
const { grantTrialSubscription } = await import("../lib/billing-repository.mjs");
const { patchAccountLanguages } = await import("../lib/account-languages.mjs");
const { runReminderSweepOnce } = await import("../../scripts/entitlement-reminder-loop.mjs");
const { UI_LANGUAGE_REGISTRY } = await import("../../shared/ui-languages.mjs");

const sent = [];
globalThis.fetch = async (_url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, json: async () => ({ id: "1" }) }; };
const endsAt = "2027-09-24T10:00:00.000Z";

for (const { code: language } of UI_LANGUAGE_REGISTRY) {
  test(`letters in ${language}`, async () => {
    sent.length = 0;
    await mailer.sendEmailVerificationEmail("a@example.test", "t", language);
    await mailer.sendPasswordResetEmail("a@example.test", "t", language);
    await mailer.sendPromoGrantEmail("a@example.test", { code: "CODE31", endsAt, language });
    for (const kind of ["days5", "days1", "expired"]) await mailer.sendEntitlementReminderEmail("a@example.test", { kind, endsAt, plan: "free_grant", language });
    sent.push(buildDeletionSurveyEmail({ email: "a@example.test", first_name: "Anna", created_at: endsAt }, endsAt, { language }));
    assert.equal(new Set(sent.map((l) => l.subject)).size, 7);
    for (const letter of sent) {
      const all = [letter.subject, letter.text, letter.html, letter.from].join(" ");
      assert.doesNotMatch(all, /undefined|null|\[object/);
      assert.equal(/[А-Яа-я]/.test(letter.subject + letter.text + letter.html), language === "ru", letter.subject);
    }
    assert.match(sent[2].text, /2027/);
    assert.equal(sent[6].text.match(/^\d+\. /gm).length, 10);
    assert.ok(sent[6].html.includes(`lang="${language}"`));
  });
}

test("the hourly reminder is written in the account's language", async () => {
  const db = initDb(":memory:");
  const account = createAccount(db, { email: "sl@example.test", passwordHash: "h" });
  activateAccount(db, account.id);
  patchAccountLanguages(db, account.id, { operationId: "op", expectedRevision: 0, patch: { uiLanguage: "sl" } });
  grantTrialSubscription(db, account.id, { trialDays: 30 });
  db.prepare("UPDATE entitlements SET ends_at=? WHERE account_id=?").run(new Date(Date.now() + 4 * 86400000).toISOString(), account.id);
  sent.length = 0;
  await runReminderSweepOnce(db);
  assert.equal(sent[0].subject, "Dostop se izteče čez 5 dni — Mironium");
  assert.match(sent[0].text, /preizkusno obdobje/);
});
