// Client-side mirror of backend/lib/billing-repository.mjs's
// hasActiveEntitlement -- used only to decide what the UI shows/allows
// (e.g. hiding "Open" on a paid topic whose subscription has lapsed since
// it was downloaded). The backend re-checks independently on every
// claim/download call; this never grants access by itself.
export function hasActiveEntitlement(account, subscription) {
  const flags = account?.featureFlags ?? [];
  if (flags.includes("all_access")) return true;
  if (!subscription || subscription.status !== "active" || !subscription.currentPeriodEnd) {
    return false;
  }
  return new Date(subscription.currentPeriodEnd).getTime() > Date.now();
}

// While the app is free for everyone (launch, 2026-10-14) there is nothing to pay for: the
// account screen hides the subscription block and the subscription screen shows a short
// "free for now" note instead of the plans. Flip back to false when paid plans return.
export const PAID_PLANS_PAUSED = true;

// What the topic library uses to lock/unlock paid topics: while paid plans
// are paused nothing is locked, whatever the trial's end date says -- the
// client half of PAYWALL_ENFORCED being off on the server.
export function hasPaidAccess(account, subscription) {
  return PAID_PLANS_PAUSED || hasActiveEntitlement(account, subscription);
}

// Paddle subscription screens (docs/monetization-eu-plan.md) are shown, while
// paid plans are paused, only to accounts the admin ticked «Подписка Paddle
// (тест)» for. The server refuses checkout to everyone else the same way.
export const BILLING_PREVIEW_FLAG = "billing_preview";

export function isBillingPreview(account) {
  const flags = account?.featureFlags;
  return Array.isArray(flags) && flags.includes(BILLING_PREVIEW_FLAG);
}

// Whether the account sees subscription screens and the account-screen block at all.
export function showsPaidPlans(account) {
  return !PAID_PLANS_PAUSED || isBillingPreview(account);
}

// Card at sign-up (terms §6, docs/landing.md «Оплата»): an account that sees
// paid plans and has no access is taken to the subscription screen when the
// app opens -- a new account straight after registering. Once per app load,
// so «Назад» leads home (paid topics stay locked there).
// The subscription screen opens by itself once per account (on this device),
// never again after the user has closed it: every later visit is their own tap
// (account screen, a locked topic). Without this mark it popped up on every
// app start for an account without a subscription.
const OFFER_KEY = "billing:subscriptionOffered:";

export function wasSubscriptionOffered(accountId) {
  try { return globalThis.localStorage?.getItem(OFFER_KEY + accountId) != null; } catch { return false; }
}

export function markSubscriptionOffered(accountId) {
  try { globalThis.localStorage?.setItem(OFFER_KEY + accountId, new Date().toISOString()); } catch { /* private mode */ }
}

export function shouldOpenSubscription(account, subscription) {
  return Boolean(account) && showsPaidPlans(account) && !hasActiveEntitlement(account, subscription);
}

// Back from the subscription screen returns to where it was opened from
// (account screen, topic catalogue, help); anything else goes home.
const SUBSCRIPTION_BACK_SCREENS = ["account", "topics", "help"];

export function subscriptionBackScreen(previousScreen) {
  return SUBSCRIPTION_BACK_SCREENS.includes(previousScreen) ? previousScreen : "home";
}
