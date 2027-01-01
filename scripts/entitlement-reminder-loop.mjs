import { readAccountLanguages } from "../backend/lib/account-languages.mjs";
import { getDb } from "../backend/lib/db.mjs";
import { findEntitlementsNeedingReminders, findTrialsEndingSoon, markReminderSent } from "../backend/lib/billing-repository.mjs";
import { sendEntitlementReminderEmail, sendTrialEndingEmail } from "../backend/lib/mailer.mjs";
import { PLAN_CATALOG } from "../backend/lib/billing-plans.mjs";
import { legalLanguageFor } from "../shared/ui-languages.mjs";
import { trackEvent, reportError } from "../backend/lib/observability.mjs";

const HOUR_MS = 60 * 60 * 1000;

// expiry: the "your access is ending/ended" emails, only while access is
// enforced. The trial reminder always runs: a subscription in its free trial
// is a real one whatever the paywall says.
export async function runReminderSweepOnce(db, { expiry = true } = {}) {
  const due = expiry ? findEntitlementsNeedingReminders(db) : [];
  for (const { kind, entitlement, email } of due) {
    try {
      await sendEntitlementReminderEmail(email, { kind, endsAt: entitlement.ends_at, plan: entitlement.plan, language: readAccountLanguages(db, entitlement.account_id).uiLanguage });
      markReminderSent(db, entitlement.id, kind);
      trackEvent("expiry_reminder_sent", { kind, plan: entitlement.plan });
    } catch (err) {
      // Leave the reminder unmarked so the next hourly sweep retries it --
      // an email provider hiccup must not silently skip the reminder
      // forever, only delay it.
      reportError(err, { scope: "entitlement-reminder", kind, entitlementId: entitlement.id });
    }
  }
  return due.length + await sendTrialEndingReminders(db);
}

// The reminder before the first charge after a free trial (terms §6), in the
// account's interface language when the legal documents exist in it.
async function sendTrialEndingReminders(db) {
  const due = findTrialsEndingSoon(db);
  for (const { entitlementId, plan, endsAt, email, uiLanguage } of due) {
    const price = PLAN_CATALOG[plan];
    if (!price) continue;
    try {
      await sendTrialEndingEmail(email, {
        plan, amountMinor: price.amountMinor, currency: price.currency, endsAt, locale: legalLanguageFor(uiLanguage),
      });
      markReminderSent(db, entitlementId, "trial_ending");
      trackEvent("trial_ending_reminder_sent", { plan });
    } catch (err) {
      reportError(err, { scope: "trial-ending-reminder", entitlementId });
    }
  }
  return due.length;
}

export function startReminderLoop({ intervalMs = HOUR_MS, expiry = true } = {}) {
  const db = getDb();
  runReminderSweepOnce(db, { expiry }).catch((err) => console.error("[entitlement-reminder] sweep failed:", err));
  return setInterval(() => {
    runReminderSweepOnce(db, { expiry }).catch((err) => console.error("[entitlement-reminder] sweep failed:", err));
  }, intervalMs);
}

if (process.argv[1]?.endsWith("entitlement-reminder-loop.mjs")) {
  const once = process.argv.includes("--once");
  if (once) {
    await runReminderSweepOnce(getDb());
  } else {
    startReminderLoop();
  }
}
