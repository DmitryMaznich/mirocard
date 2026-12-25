import AdultPinSettings from "./AdultPinSettings.jsx";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { useState } from "react";
import { useAppStore } from "@/core/store";
import { getDb } from "@/core/db";
import { api } from "@/core/api";
import { clearUserIdbData } from "@/core/bootstrap";
import { markSignedOut } from "@/features/account/signedOutMark";
import AccountCard from "./AccountCard";
import ChangePasswordModal from "./ChangePasswordModal";
import DangerZone from "./DangerZone";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { getPlanLabel, formatPeriodEnd, isUnlimitedPlan } from "@/features/billing/planLabels";
import { showsPaidPlans } from "@/features/billing/entitlement";
import { saveMarketingConsent } from "@/features/account/marketingConsent";

export default function AccountScreen() {
  const { t: tr } = useUiTranslation();
  const setScreen = useAppStore((s) => s.setScreen);
  const logout    = useAppStore((s) => s.logout);
  const subscription = useAppStore((s) => s.subscription);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const account = useAppStore((s) => s.account);
  const [savingMarketing, setSavingMarketing] = useState(false);

  async function handleMarketingToggle(e) {
    const optIn = e.target.checked;
    setSavingMarketing(true);
    try { await saveMarketingConsent(optIn, "settings"); } catch { /* store unchanged → toggle snaps back */ }
    finally { setSavingMarketing(false); }
  }

  async function handleLogout() {
    markSignedOut();
    try { await api.post("/auth/logout"); } catch {
      // Local logout should still proceed when the network request fails.
    }
    const db = await getDb();
    await clearUserIdbData(db);
    logout();
  }

  return (
    <div className="screen">
      <div className="screen-header">
        <button className="back-btn" onClick={() => setScreen("home")}><BackArrowIcon /></button>
        <h1 className="screen-title">{tr("nav.account")}</h1>
      </div>

      <div className="settings-body">
        <p className="settings-scope">{tr("settings.accountScope")}</p>
        <AccountCard onLogout={handleLogout} />

        {showsPaidPlans(account) && <div className="settings-section">
          <div className="settings-section-title">{tr("account.subscription")}</div>
          <div className="settings-row">
            <span className="settings-row__label">
              {!subscription || subscription.status === "inactive"
                ? tr("account.noSubscription")
                : isUnlimitedPlan(subscription.plan)
                  ? getPlanLabel("all_access")
                  : tr("billing.until", { plan: getPlanLabel(subscription.plan), date: formatPeriodEnd(subscription.currentPeriodEnd) })}
            </span>
            <button className="link-btn" onClick={() => setScreen("subscription")}>{tr("account.manageSubscription")}</button>
          </div>
        </div>}

        {account?.id && (
          <div className="settings-section">
            <div className="settings-section-title">{tr("account.mail")}</div>
            <label className="settings-row settings-row--switch">
              <span className="settings-row__label">{tr("account.marketing")}</span>
              <input
                type="checkbox"
                role="switch"
                className="settings-switch"
                name="marketingOptIn"
                checked={!!account.marketingOptIn}
                disabled={savingMarketing}
                onChange={handleMarketingToggle}
              />
            </label>
          </div>
        )}

        <div className="settings-section">
          <div className="settings-section-title">{tr("account.security")}</div>
          <AdultPinSettings />
          <div className="settings-row settings-row--action">
            <span className="settings-row__label">{tr("auth.password")}</span>
            <button className="link-btn" onClick={() => setChangePasswordOpen(true)}>{tr("account.changePassword")}</button>
          </div>
        </div>
      </div>

      <DangerZone />

      {changePasswordOpen && (
        <ChangePasswordModal onClose={() => setChangePasswordOpen(false)} />
      )}
    </div>
  );
}
