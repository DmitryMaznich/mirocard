import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { useEffect } from "react";
import { useAppStore } from "@/core/store";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { showsPaidPlans } from "./entitlement";
import PaddleSubscriptionScreen from "./PaddleSubscriptionScreen";

export default function SubscriptionScreen() {
  const account = useAppStore((s) => s.account);
  // Every purchase goes through Paddle. While paid plans are paused only
  // billing-preview accounts see it; everyone else gets the free-for-now note.
  return showsPaidPlans(account) ? <PaddleSubscriptionScreen /> : <FreeForNowScreen />;
}

// Every path that still leads here (a ?plan= link, a locked topic, the checkout-return screen)
// lands on this note while paid plans are paused, so nobody can pay for nothing.
function FreeForNowScreen() {
  const { t: tr } = useUiTranslation();
  const setScreen = useAppStore((s) => s.setScreen);
  const setPendingCheckoutPlan = useAppStore((s) => s.setPendingCheckoutPlan);
  useEffect(() => { setPendingCheckoutPlan?.(null); }, [setPendingCheckoutPlan]);
  return (
    <div className="screen subscription-screen">
      <div className="screen-header">
        <button className="back-btn" onClick={() => setScreen("home")}><BackArrowIcon /></button>
        <h1 className="screen-title">{tr("account.subscription")}</h1>
      </div>
      <div className="subscription-body">
        <div className="subscription-status">
          <span className="subscription-status__label">{tr("billing.freeTitle")}</span>
          <span className="subscription-status__value">{tr("billing.freeValue")}</span>
        </div>
        <p className="subscription-free-note">{tr("billing.freeNote")}</p>
      </div>
    </div>
  );
}
