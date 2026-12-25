import { beforeEach, afterEach, expect, it, vi } from "vitest";

let api, report;
beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 204 })));
  api = await import("./api");
  report = await import("./storageReport");
  api.setApiToken("t");
});
afterEach(() => { api.setApiToken(null); localStorage.clear(); vi.unstubAllGlobals(); });
const DAY = 24 * 60 * 60 * 1000;

it("reports the state once a day", async () => {
  const now = Date.now();
  await report.reportStorageState(now);
  await report.reportStorageState(now + DAY - 1);
  expect(fetch).toHaveBeenCalledTimes(1);
  await report.reportStorageState(now + DAY);
  expect(fetch).toHaveBeenCalledTimes(2);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/client/storage");
  expect(JSON.parse(options.body)).toMatchObject({ kind: "state", state: { usedMB: null, persistence: "unsupported", standalone: false } });
});

it("tries again after a failure, without an error on screen", async () => {
  const onError = vi.fn();
  window.addEventListener("mrc-api-error", onError);
  fetch.mockRejectedValueOnce(new TypeError("offline"));
  await report.reportStorageState();
  await report.reportStorageState();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(onError).not.toHaveBeenCalled();
  window.removeEventListener("mrc-api-error", onError);
});

it("sends nothing without an account", async () => {
  api.setApiToken(null);
  await report.reportStorageState();
  expect(fetch).not.toHaveBeenCalled();
});
