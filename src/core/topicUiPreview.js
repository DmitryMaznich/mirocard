import { useCallback, useSyncExternalStore } from "react";
import { useAppStore } from "./store";

// The new interface (Home with «Продолжить» / «Мои темы», the new catalogue,
// exercise list and menus) is the default since 2026-11-29 (owner). The old
// one stays as a device-local choice, «Прежний интерфейс», for the transition:
// stored per account on this device, never in account settings, bootstrap,
// sync payloads or a URL. `enabled` = the new interface is on.
const PREFIX = "mirocard.topic-ui-preview.v1:";
const LEGACY = "legacy";
export const TOPIC_UI_PREVIEW_DEFAULT = true;
const listeners = new Set();
const memory = new Map();

export function topicUiPreviewScope(account, token) {
  if (account?.id) return `account:${account.id}`;
  return token ? null : "local";
}

// "enabled" (the old opt-in) and no value read as the new interface; only an
// explicit «Прежний интерфейс» ("legacy") turns it off.
export function readTopicUiPreview(scope) {
  if (!scope) return TOPIC_UI_PREVIEW_DEFAULT;
  if (memory.has(scope)) return memory.get(scope);
  try { return localStorage.getItem(PREFIX + scope) !== LEGACY; }
  catch { return TOPIC_UI_PREVIEW_DEFAULT; }
}

export function writeTopicUiPreview(scope, enabled) {
  if (!scope) return false;
  let saved = false;
  try {
    if (enabled) localStorage.removeItem(PREFIX + scope);
    else localStorage.setItem(PREFIX + scope, LEGACY);
    memory.delete(scope);
    saved = true;
  } catch { memory.set(scope, Boolean(enabled)); }
  listeners.forEach((notify) => notify());
  return saved;
}

function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(PREFIX)) {
      memory.clear();
      listeners.forEach((notify) => notify());
    }
  });
}

export function useTopicUiPreview() {
  const account = useAppStore((state) => state.account);
  const token = useAppStore((state) => state.token);
  const scope = topicUiPreviewScope(account, token);
  const getSnapshot = useCallback(() => readTopicUiPreview(scope), [scope]);
  const enabled = useSyncExternalStore(subscribe, getSnapshot, () => TOPIC_UI_PREVIEW_DEFAULT);
  const setEnabled = useCallback((value) => writeTopicUiPreview(scope, value), [scope]);
  return { enabled, setEnabled };
}
