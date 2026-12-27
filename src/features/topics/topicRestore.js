// Bringing «Мои темы» back when the browser dropped IndexedDB (low storage) or the account
// is opened on a new device. The account knows which topics it owns (`ownedTopics`), only the
// downloaded files are gone. docs/topic-restore.md
import { create } from "zustand";
import { getDb, kv } from "@/core/db";
import { api } from "@/core/api";
import { pushOp } from "@/core/syncApi";
import { reportStorageEvent } from "@/core/storageReport";
import { requestStoragePersistence } from "@/core/storagePersistence";
import { useAppStore } from "@/core/store";
import { hasPaidAccess } from "@/features/billing/entitlement";
import { BUILTIN_TOPIC_IDS } from "@/topics/builtinTopics";
import { selectedTopicLanguage } from "../../../shared/topic-language-contract.mjs";
import { fetchCatalogTopic } from "./catalogService";

// Account-wide «the adult deleted this topic»: `{ removed, at }`, one key per topic. Ownership
// outlives deletion, so without the mark a restore would bring back what was deleted on purpose.
export const REMOVED_PREFIX = "topics:removed:";
// This device only: topics not offered on Home. It disappears together with the topics — which
// is what tells a wiped device from one where the adult simply never downloaded them.
const dismissedKey = (accountId) => `topicRestore:dismissed:${accountId}`;

const IDLE = { running: false, done: 0, total: 0, currentId: null, failedIds: [], noSpace: false };

export const useTopicRestore = create(() => ({ accountId: null, dismissed: [], removed: [], ...IDLE }));

// Owned topics the catalog can give this account now, but the device does not have.
export function missingTopicEntries({ decks, ownedTopics, topicRecords, account, subscription }) {
  const owned = new Set((ownedTopics ?? []).filter((o) => o.source !== "request").map((o) => o.topicId));
  const installed = new Set((topicRecords ?? []).map((r) => r.meta.id));
  const paid = hasPaidAccess(account, subscription);
  const seesHidden = (account?.featureFlags ?? []).includes("catalog_all_access");
  return (decks ?? []).filter((entry) => owned.has(entry.id) && !installed.has(entry.id)
    && !BUILTIN_TOPIC_IDS.has(entry.id) && !entry.comingSoon && (!entry.hidden || seesHidden) && entry.status !== "archived"
    && ((entry.access ?? "free") === "free" || paid));
}

async function readRemoved(db, ids) {
  try {
    const res = await api.get(`/account/kv?prefix=${encodeURIComponent(REMOVED_PREFIX)}`);
    return (res?.kv ?? []).filter((item) => item.value?.removed).map((item) => item.key.slice(REMOVED_PREFIX.length));
  } catch {
    const marks = await Promise.all(ids.map((id) => kv.get(db, REMOVED_PREFIX + id)));
    return ids.filter((_, index) => marks[index]?.removed);
  }
}

// First run on a device that already has some of the account's topics: whatever is missing there
// was deleted or never wanted (before this feature nothing recorded which), so do not nag about it.
export async function loadTopicRestore({ accountId, missingIds, hasDownloaded }) {
  const db = await getDb();
  let dismissed = await kv.get(db, dismissedKey(accountId));
  if (!Array.isArray(dismissed)) {
    dismissed = hasDownloaded ? missingIds : [];
    await kv.set(db, dismissedKey(accountId), dismissed);
  }
  const removed = await readRemoved(db, missingIds);
  if (useAppStore.getState().account?.id !== accountId) return;
  useTopicRestore.setState({ accountId, dismissed, removed });
}

async function markRemoved(topicId, removed) {
  const value = { removed, at: Date.now() };
  await kv.set(await getDb(), REMOVED_PREFIX + topicId, value);
  if (useAppStore.getState().token) await pushOp("kv.upsert", { key: REMOVED_PREFIX + topicId, value });
  useTopicRestore.setState((s) => ({
    removed: removed ? [...new Set([...s.removed, topicId])] : s.removed.filter((id) => id !== topicId),
  }));
}

export function rememberTopicDeleted(topicId) {
  return markRemoved(topicId, true);
}

export async function rememberTopicAdded(topicId) {
  const mark = await kv.get(await getDb(), REMOVED_PREFIX + topicId);
  if (mark?.removed || useTopicRestore.getState().removed.includes(topicId)) await markRemoved(topicId, false);
}

export async function dismissMissingTopics(accountId, ids) {
  const dismissed = [...new Set([...useTopicRestore.getState().dismissed, ...ids])];
  useTopicRestore.setState({ dismissed, failedIds: [], noSpace: false });
  await kv.set(await getDb(), dismissedKey(accountId), dismissed);
}

// The material languages the account's students had chosen; otherwise the account's card language.
export function restoreLanguages(entry, { studentTopicLinks, settings } = {}) {
  const packages = entry.languageDownload?.languages;
  if (!packages) return [];
  const chosen = Object.values(studentTopicLinks ?? {}).filter((link) => link?.topicId === entry.id)
    .map((link) => selectedTopicLanguage({ languageContract: { packages } }, link.params ?? {})).filter(Boolean);
  if (chosen.length) return [...new Set(chosen)];
  const fallback = [settings?.cardLanguage, settings?.uiLanguage].find((code) => code && Object.hasOwn(packages, code));
  return [fallback ?? Object.keys(packages)[0]].filter(Boolean);
}

// Total download, or null when the server did not say the size of some topic.
export function restoreBytes(entries, state) {
  let total = 0;
  for (const entry of entries) {
    const bytes = entry.languageDownload
      ? restoreLanguages(entry, state).reduce((sum, code) => sum + entry.languageDownload.languages[code].bytes, entry.languageDownload.core.bytes)
      : entry.bytes;
    if (!(bytes > 0)) return null;
    total += bytes;
  }
  return total;
}

// One topic at a time: a deck is unpacked in memory, and the devices that lose their storage are
// the weak ones. Lives outside the screen, so leaving Home does not stop it. Each topic appears
// as soon as it is ready; one failed topic does not stop the rest, a full device does.
export async function restoreTopics(entries) {
  if (useTopicRestore.getState().running || !entries.length) return;
  const { account, buildInfo } = useAppStore.getState();
  useTopicRestore.setState({ ...IDLE, running: true, total: entries.length });
  void requestStoragePersistence({ force: true });
  const startedAt = Date.now();
  const failedIds = [];
  let noSpace = false;
  let done = 0;
  try {
    for (const [index, entry] of entries.entries()) {
      if (useAppStore.getState().account?.id !== account?.id) return;
      useTopicRestore.setState({ done: index, currentId: entry.id });
      // The adult may have added it from the catalog while the queue was running.
      if (useAppStore.getState().topicRecords.some((r) => r.meta.id === entry.id)) continue;
      try {
        // A deck without language packages is one download.
        const languages = entry.languageDownload ? restoreLanguages(entry, useAppStore.getState()) : [undefined];
        for (const contentLanguage of languages) {
          const record = await fetchCatalogTopic(entry, buildInfo.version, { contentLanguage });
          if (useAppStore.getState().account?.id !== account?.id) return;
          useAppStore.getState().upsertTopicRecord(record);
        }
        done += 1;
      } catch (error) {
        failedIds.push(entry.id);
        if (error?.name === "QuotaExceededError") { noSpace = true; break; }
      }
    }
  } finally {
    useTopicRestore.setState({ ...IDLE, failedIds, noSpace });
    reportStorageEvent("topics_restored", { total: entries.length, done, failed: failedIds.length, noSpace, seconds: Math.round((Date.now() - startedAt) / 1000) });
  }
}
