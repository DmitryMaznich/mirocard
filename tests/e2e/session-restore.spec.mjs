import { test, expect } from "@playwright/test";
import { uniqueEmail, createVerifiedAccountViaApi, loginViaUi, asDistinctClient, addFirstStudent, collectPageErrors, expectNoPageErrors, APP, ADMIN_TOKEN } from "./helpers.mjs";

// What eviction takes: every store of the site, but not its cookies.
async function evict(page) {
  await page.goto("/api/healthz");
  const client = await page.context().newCDPSession(page);
  await client.send("Storage.clearDataForOrigin", { origin: new URL(page.url()).origin, storageTypes: "indexeddb,local_storage,cache_storage,service_workers" });
  await page.goto("/");
}

test("после очистки хранилища вход сохраняется, после выхода — нет", async ({ page, context }) => {
  const sink = collectPageErrors(page);
  const email = uniqueEmail("session");
  await createVerifiedAccountViaApi({ email });
  const announcement = page.getByRole("button", { name: "Понятно" });
  await page.addLocatorHandler(announcement, () => announcement.click());
  await asDistinctClient(page);
  await loginViaUi(page, { email });
  await addFirstStudent(page);
  const home = page.locator(".home-header");
  const loginForm = page.locator('input[type="password"]');

  // the daily report, 15 s after the start: what the server will know about the device before the wipe
  await page.waitForResponse((r) => r.url().endsWith("/api/client/storage") && r.request().postDataJSON().kind === "state" && r.status() === 204, { timeout: 25_000 });
  const estimate = await page.evaluate(() => navigator.storage.estimate());
  const wiped = page.waitForResponse((r) => r.url().endsWith("/api/client/storage") && r.request().postDataJSON().kind === "wiped");
  await evict(page);
  expect((await wiped).status()).toBe(204);
  const overview = await (await fetch(`${APP}/api/admin/storage?days=7`, { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } })).json();
  const event = overview.events.find((e) => e.email === email && e.kind === "wiped");
  expect(event.data.ok).toBe(true);
  // under a megabyte without topics, so compare with the browser's own figure rather than with zero
  expect(Math.abs(event.data.before.usedMB - estimate.usage / 1e6)).toBeLessThanOrEqual(1);
  expect(event.data.before.quotaMB).toBeGreaterThan(0);
  await expect(home).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await expect(home).toBeVisible({ timeout: 20_000 });

  // Signing out with no connection: the server still knows the sign-in, the device must not use it.
  await page.evaluate(() => navigator.serviceWorker?.ready.then(() => true));
  await page.locator(".home-header button").last().click();
  await page.locator(".action-sheet__item").first().click();
  await context.setOffline(true);
  await page.locator(".account-card__logout-btn").click();
  await page.locator(".account-card__logout-yes").click();
  await expect(loginForm).toBeVisible();
  await context.setOffline(false);
  const finished = page.waitForResponse((r) => r.url().endsWith("/api/auth/logout"));
  await page.reload();
  await expect(loginForm).toBeVisible({ timeout: 20_000 });
  await finished;
  await evict(page); // the mark on the device is gone too: now only the server keeps it signed out
  await expect(loginForm).toBeVisible({ timeout: 20_000 });
  sink.errors = sink.errors.filter((e) => !e.includes("ERR_INTERNET_DISCONNECTED")); // the connection this test cut itself
  await expectNoPageErrors(sink);
});
