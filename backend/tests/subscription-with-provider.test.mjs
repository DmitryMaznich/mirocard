import { test } from "node:test";
import assert from "node:assert/strict";
import { subscriptionWithProvider } from "../lib/billing-subscriptions.mjs";

const live = { provider: "paddle", plan: "monthly", status: "active", renews: true, currentPeriodEnd: "2027-01-14T00:00:00.000Z" };

test("a live Paddle subscription shows even without active access", () => {
  const out = subscriptionWithProvider(null, live);
  assert.equal(out.status, "inactive");
  assert.equal(out.provider.renews, true);
});

test("access with a Paddle subscription carries both; nothing stays null", () => {
  const access = { plan: "monthly", status: "active", currentPeriodEnd: "2027-01-14T00:00:00.000Z", cancelAtPeriodEnd: false };
  assert.deepEqual(subscriptionWithProvider(access, live), { ...access, provider: live });
  assert.deepEqual(subscriptionWithProvider(access, null), access);
  assert.equal(subscriptionWithProvider(null, null), null);
});
