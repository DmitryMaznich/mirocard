import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

// LAVA_TOP_* must be set before importing the module, since config.mjs
// reads process.env at import time.
process.env.LAVA_TOP_API_KEY = "lava_test_key";
process.env.LAVA_TOP_WEBHOOK_SECRET = "lava_test_webhook_secret";

const { createInvoice, verifyLavaTopWebhookAuth, parseLavaTopWebhookEvent } =
  await import("../lib/billing-providers/lava-top.mjs");

function withStubbedFetch(stub, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = stub;
  return fn().finally(() => { globalThis.fetch = original; });
}

test("createInvoice posts to Lava Top's invoice endpoint and returns the hosted URL", async () => {
  let capturedUrl, capturedInit;
  await withStubbedFetch(async (url, init) => {
    capturedUrl = url;
    capturedInit = init;
    return { ok: true, json: async () => ({ id: "contract_1", paymentUrl: "https://pay.lava.top/contract_1" }) };
  }, async () => {
    const result = await createInvoice({ orderId: "order-2", amountMinor: 8990, currency: "EUR", accountEmail: "buyer@example.com" });
    assert.equal(result.checkoutUrl, "https://pay.lava.top/contract_1");
    assert.equal(result.externalId, "contract_1");
  });

  assert.equal(capturedUrl, "https://gate.lava.top/api/v3/invoice");
  assert.equal(capturedInit.headers["X-Api-Key"], "lava_test_key");
  const sentBody = JSON.parse(capturedInit.body);
  assert.equal(sentBody.email, "buyer@example.com");
  assert.equal(sentBody.amount, 89.9); // amountMinor/100
  assert.equal(sentBody.clientUtm.orderId, "order-2");
});

test("createInvoice throws with Lava Top's error body on a non-ok response", async () => {
  await withStubbedFetch(async () => ({ ok: false, status: 400, text: async () => "bad request" }), async () => {
    await assert.rejects(
      () => createInvoice({ orderId: "o", amountMinor: 990, currency: "EUR", accountEmail: "a@b.com" }),
      /Lava Top API error 400: bad request/
    );
  });
});

test("verifyLavaTopWebhookAuth accepts the configured shared secret", () => {
  assert.ok(verifyLavaTopWebhookAuth("lava_test_webhook_secret"));
});

test("verifyLavaTopWebhookAuth rejects a wrong or missing secret", () => {
  assert.equal(verifyLavaTopWebhookAuth("wrong"), false);
  assert.equal(verifyLavaTopWebhookAuth(undefined), false);
});

test("parseLavaTopWebhookEvent extracts orderId and amount from a payment.success event", () => {
  const rawBody = JSON.stringify({
    eventType: "payment.success",
    contractId: "contract_1",
    amount: 89.9,
    currency: "EUR",
    clientUtm: { orderId: "order-2" },
  });
  const event = parseLavaTopWebhookEvent(rawBody);
  assert.equal(event.eventType, "payment.success");
  assert.equal(event.externalId, "contract_1");
  assert.equal(event.orderId, "order-2");
  assert.equal(event.amountMinor, 8990);
  assert.equal(event.currency, "EUR");
});
