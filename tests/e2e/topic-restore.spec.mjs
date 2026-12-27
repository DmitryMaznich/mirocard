import { test, expect } from "@playwright/test";
import { uniqueEmail, createVerifiedAccountViaApi, loginViaUi, asDistinctClient, addFirstStudent, openDeck, collectPageErrors, expectNoPageErrors, APP } from "./helpers.mjs";

// What a tablet short of storage does: everything of the site is gone at once.
async function wipeDevice(page) {
  await page.goto("/api/healthz"); // no app page holding the database open
  const client = await page.context().newCDPSession(page);
  await client.send("Storage.clearDataForOrigin", { origin: new URL(page.url()).origin, storageTypes: "all" });
}

test("браузер стёр хранилище: темы видны и возвращаются одной кнопкой", async ({ page }, info) => {
  const sink = collectPageErrors(page);
  const email = uniqueEmail("restore");
  const { token } = await createVerifiedAccountViaApi({ email });
  const announcement = page.getByRole("button", { name: "Понятно" });
  await page.addLocatorHandler(announcement, () => announcement.click());
  await asDistinctClient(page);
  await loginViaUi(page, { email });
  await addFirstStudent(page);
  const installed = page.locator(".topic-ui-installed-grid .topic-ui-tile:not(.topic-ui-tile--missing)");
  const missing = page.locator(".topic-ui-tile--missing");
  for (const title of ["Рисуем по клеткам", "Рисование"]) {
    await openDeck(page, title);
    await page.goto("/");
    await expect(page.locator(`.topic-ui-installed-grid strong`, { hasText: title })).toBeVisible({ timeout: 20_000 });
  }
  const before = await installed.count();
  await expect(page.locator(".topic-restore")).toHaveCount(0);

  // a topic with language packages, added on another device
  await fetch(`${APP}/api/decks/comparison/claim`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  await wipeDevice(page);
  await loginViaUi(page, { email });
  await expect(missing).toHaveCount(3, { timeout: 20_000 });
  await page.screenshot({ path: `output/topic-restore-${info.project.name}.png`, fullPage: true });
  await page.locator(".topic-restore__primary").click();
  await expect(missing).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator(".topic-restore")).toHaveCount(0);
  await expect(installed).toHaveCount(before + 1);
  await page.reload();
  await expect(installed).toHaveCount(before + 1, { timeout: 20_000 });

  // Deleted on purpose: the next wipe must not offer it again.
  await page.locator(".topic-ui-tile", { hasText: "Рисование" }).locator(".topic-ui-more").click();
  await page.getByRole("button", { name: /Удалить/ }).click();
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/sync") && r.request().postData()?.includes("topics:removed:"));
  await page.getByRole("button", { name: "Удалить", exact: true }).last().click();
  await saved;
  await wipeDevice(page);
  await loginViaUi(page, { email });
  await expect(missing).toHaveCount(2, { timeout: 20_000 });
  await expectNoPageErrors(sink);
});
