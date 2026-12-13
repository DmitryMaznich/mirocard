# Paddle sandbox E2E checklist

Every purchase goes through Paddle as Merchant of Record (owner's decision,
2026-12-13; design in `docs/monetization-eu-plan.md`, account setup in
`docs/paddle-registration.md`). Unit and integration tests cover the server
logic with stubbed Paddle calls; this checklist is the real run against
Paddle's **sandbox**, by a human or a session that has the sandbox keys.
It has not been run yet.

Do not paste live/production keys anywhere in this process. Sandbox only.

## Setup

- [ ] Railway variables on the environment under test: `PADDLE_ENV=sandbox`,
      `PADDLE_API_KEY`, `PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`,
      `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_HALF_YEAR`, `PADDLE_PRICE_ANNUAL`
      (sandbox values).
- [ ] Sandbox notification destination pointing at
      `<host>/api/billing/webhook/paddle`, subscribed to the transaction and
      subscription events `backend/lib/billing-providers/paddle.mjs` parses.
- [ ] A test account with the `billing_preview` flag (admin → «Подписка
      Paddle (тест)») while paid plans are paused.
- [ ] Compare the fields marked `[sandbox]` in `paddle.mjs` with the real
      sandbox events; fix the parser first if any differ.

## Subscription lifecycle

- [ ] **Subscribe**: plan `monthly`, Paddle test card. The overlay closes,
      «Проверяем оплату» resolves to active access; `provider_subscriptions`
      has the subscription, the entitlement ends at the period end.
- [ ] **Close the overlay without paying**: no access granted, the order
      stays pending, the screen does not claim success.
- [ ] **3-D Secure** test card: completes after the challenge.
- [ ] **Declined card**: Paddle shows the error; no access granted.
- [ ] **Second subscription** on the same account: refused with
      «уже оформлена» (409), no second charge.
- [ ] **Renewal**: use a short billing interval or Paddle's simulation to
      renew; the entitlement extends, no duplicate grant.
- [ ] **Failed renewal** (`past_due`): access stays for the grace days, the
      screen asks to update the card; updating it through the portal
      restores `active`.
- [ ] **Cancel in the portal**: the screen shows the end date; access lasts
      to the period end, then ends. **Resume** before the end works.
- [ ] **Plan change** in the portal: the new plan and period end appear.
- [ ] **Refund** (full) from the sandbox dashboard: access is revoked.
- [ ] **Chargeback/dispute** if the sandbox can simulate one: access revoked.
- [ ] **Account deletion** with a live subscription: the subscription is
      cancelled in Paddle before the account is deleted.

## Webhook robustness

- [ ] **Duplicate delivery** (replay an event from the dashboard): no double
      grant.
- [ ] **Out-of-order delivery**: an older event after a newer one does not
      roll the state back.
- [ ] **Bad signature** (`curl` with a wrong `Paddle-Signature`): 401, no
      state change.
- [ ] **Daily reconciliation**: change a subscription in the dashboard
      without delivering the webhook; the next reconciliation picks it up.

## Devices

- [ ] **iOS Safari** (real iPhone): the overlay opens and completes; the
      portal links open in a new tab without a popup-blocker warning.
- [ ] **Android Chrome**: same.
- [ ] Interface in Russian and in Slovenian: the overlay opens in the
      matching language.

## Sign-off

- [ ] Record the date, who ran this, which scenarios passed/failed and the
      sandbox event/transaction ids used, in `docs/release-evidence.md`.
      Do not open production checkout on unit/integration tests alone.
