/* global __APP_VERSION__: readonly */
// Tells the server how the device's storage is doing: docs/storage-resilience-plan.md, step 5.
// Never in the way: no waiting, no errors shown, nothing sent without an account.
import { api, getApiToken } from "./api";
import { getStoragePersistenceStatus } from "./storagePersistence";
import { useAppStore } from "./store";
import { isStandalone } from "@/shared/hooks/useInstallPrompt";

const SENT_KEY = "storageReport:sentAt";
const EVERY_MS = 24 * 60 * 60 * 1000;
const toMB = (bytes) => (Number.isFinite(bytes) ? Math.round(bytes / 1e6) : null);

async function readState() {
  let estimate = {};
  try { estimate = (await navigator.storage?.estimate?.()) ?? {}; } catch { /* not told by this browser */ }
  return {
    usedMB: toMB(estimate.usage), quotaMB: toMB(estimate.quota),
    persistence: await getStoragePersistenceStatus(),
    standalone: isStandalone(),
    topics: useAppStore.getState().topicRecords?.length ?? null,
  };
}

async function send(kind, details = {}) {
  if (!getApiToken()) return false;
  try {
    const state = await readState();
    await api.post("/client/storage", {
      ...details, kind, state,
      touch: navigator.maxTouchPoints > 1,
      version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev",
    });
    return true;
  } catch {
    return false;
  }
}

export function reportStorageEvent(kind, details) {
  void send(kind, details);
}

// Kept in memory too: with localStorage switched off it would otherwise go out on every call.
let sentAt = 0;
export async function reportStorageState(now = Date.now()) {
  try { sentAt = Math.max(sentAt, Number(localStorage.getItem(SENT_KEY)) || 0); } catch { /* storage unavailable */ }
  if (sentAt <= now && now - sentAt < EVERY_MS) return;
  if (!await send("state")) return;
  sentAt = now;
  try { localStorage.setItem(SENT_KEY, String(now)); } catch { /* storage unavailable */ }
}
