import { erasePeopleLearningCache } from './peopleLearningCache';
import { migrateSettings } from "./settingsMigration.js";
import { kv } from "@/core/db";
import { getUiLanguage, hydrateUiLanguage } from "@/shared/i18n/uiLanguage.js";
import { accountLanguages } from "./languageSync.js";
import { migrateStudentPeople, mergePeopleRecords } from "../../shared/student-people.mjs";
import { mergeRewardVideoViews } from "@/shared/utils/rewardVideoViews";
import { useAppStore } from "@/core/store";
import { listTopicRecords, listTopicSummaries, installFirstPartyDeckIfNeeded } from "@/topics/topicLoader";
import { normalizeActiveSessionSnapshot } from "@/features/session/activeSession";
import { recoverActiveSessionResult } from "@/features/session/recoverActiveSessionResult";
import { FIRST_PARTY_DECK_IDS, applyBuiltinVisibility } from "@/topics/builtinTopics";
import { mergeSessionHistory, recoverHistoricalSession } from "../../shared/historical-session-statistics.mjs";

function sameHistoryAccount(current, incoming) {
  if (incoming === undefined) return true;
  if (!current || !incoming) return false;
  if (current.id || incoming.id) return Boolean(current.id && current.id === incoming.id);
  return current.email === "local" && incoming.email === "local";
}

export function isDeletedStudent(student) {
  return Boolean(student?.deletedAt);
}

export function activeStudents(students) {
  return (students ?? []).filter((student) => !isDeletedStudent(student));
}

function myPersonChangeTime(person) {
  return person?.deletedAt ?? person?.updatedAt ?? person?.createdAt ?? "";
}

// A personal network is edited as individual cards.  Merge its item records
// rather than treating the whole array as one last-write-wins field, so a
// stale device cannot make another device's newly added person disappear.
export function mergeMyPeople(local, server) {
  return mergePeopleRecords(local, server);
}

// Important dates (birthdays/holidays/events for the "Сегодня" screen) are
// edited card by card too, so they merge exactly like My People. Each card
// carries at most one photo.
export function mergeImportantDates(local, server) {
  const byId = new Map();
  for (const item of [...(local ?? []), ...(server ?? [])]) {
    if (!item?.id) continue;
    const current = byId.get(item.id);
    const sameEdit = current && myPersonChangeTime(item) === myPersonChangeTime(current);
    if (current && sameEdit && String(current.photo ?? "").startsWith("/api/photos/") && String(item.photo ?? "").startsWith("data:")) continue;
    if (!current || myPersonChangeTime(item) >= myPersonChangeTime(current)) {
      byId.set(item.id, item);
    }
  }
  return [...byId.values()];
}

function studentChangeTime(student) {
  return student?.deletedAt ?? student?.updatedAt ?? student?.createdAt ?? "";
}

// Active records use last-write-wins. Delete tombstones win over active records
// so a missing server row cannot be mistaken for a new local student.
export function mergeStudentRecords(local, server) {
  const byId = new Map();

  function put(student) {
    if (!student?.id) return;
    student = migrateStudentPeople(student);

    const current = byId.get(student.id);
    if (!current) {
      byId.set(student.id, student);
      return;
    }

    const currentDeleted = isDeletedStudent(current);
    const nextDeleted = isDeletedStudent(student);

    if (currentDeleted || nextDeleted) {
      if (currentDeleted && nextDeleted) {
        byId.set(
          student.id,
          studentChangeTime(student) >= studentChangeTime(current) ? student : current,
        );
      } else {
        byId.set(student.id, nextDeleted ? student : current);
      }
      return;
    }

    const winner = (student.updatedAt ?? "") >= (current.updatedAt ?? "") ? student : current;

    // Pick the fresher of two records by a field-specific timestamp. If neither side has
    // that timestamp (e.g. legacy data from before it existed), fall back to the
    // whole-record updatedAt so old behavior is preserved until a real edit stamps it.
    function pickByFieldTimestamp(field) {
      const a = student[field];
      const b = current[field];
      if (a || b) return (a ?? "") >= (b ?? "") ? student : current;
      return winner;
    }

    // Photo, rewardVideos and closeAdults each merge independently of the rest of the
    // student fields, by their own *UpdatedAt timestamp, so an unrelated edit on Device B
    // (which only bumps the whole-record updatedAt) can't erase something Device A added
    // to one of these fields more recently. This timestamp must be the only signal: an
    // earlier version also unconditionally preferred any local "data:" photo URL as
    // "probably unflushed", but nothing ever rewrote that URL back to the server's
    // resolved one after a sync, so every device ended up permanently stuck on whichever
    // photo it had last set itself.
    const photoWinner = pickByFieldTimestamp("photoUpdatedAt");
    const resolvedPhoto   = photoWinner.photo ?? null;
    const resolvedPhotoTs = photoWinner.photoUpdatedAt ?? null;

    const videosWinner = pickByFieldTimestamp("rewardVideosUpdatedAt");
    const lessonFlowWinner = pickByFieldTimestamp("lessonFlowUpdatedAt");
    const rewardSettingsWinner = pickByFieldTimestamp("rewardSettingsUpdatedAt");
    const resolvedVideos   = videosWinner.rewardVideos ?? [];
    const resolvedVideosTs = videosWinner.rewardVideosUpdatedAt ?? null;

    const adultsWinner = pickByFieldTimestamp("closeAdultsUpdatedAt");
    const adultsLoser = adultsWinner === student ? current : student;
    const winnerAdults = adultsWinner.closeAdults;
    const loserAdults  = adultsLoser.closeAdults;
    // If the winner has an empty adults list but the loser has adults with photos, keep
    // the loser's list — an empty winner without its own closeAdultsUpdatedAt likely just
    // means this replica hasn't received the pushOp yet, not a deliberate deletion.
    const closeAdults = winnerAdults == null
      ? winnerAdults
      : (winnerAdults.length === 0 && !adultsWinner.closeAdultsUpdatedAt && loserAdults?.length > 0
          ? loserAdults
          : winnerAdults
        ).map((adult) => {
          // Adults have no independent per-item photo timestamp, so fall back to the
          // loser's photo only when the winner doesn't have one for this adult, so a
          // replica that hasn't received the photo yet doesn't erase it.
          const loserAdultPhoto = (loserAdults ?? []).find((a) => a.id === adult.id)?.photo ?? null;
          const resolvedAdultPhoto = adult.photo ?? loserAdultPhoto ?? null;
          return resolvedAdultPhoto === adult.photo ? adult : { ...adult, photo: resolvedAdultPhoto };
        });

    const profileWinner = pickByFieldTimestamp("myPeopleProfileUpdatedAt");
    const myPeopleProfile = profileWinner.myPeopleProfile ?? {};
    const myPeopleProfileUpdatedAt = profileWinner.myPeopleProfileUpdatedAt ?? null;

    const myPeople = mergeMyPeople(current.myPeople, student.myPeople);
    const myPeopleUpdatedAt = [current.myPeopleUpdatedAt, student.myPeopleUpdatedAt]
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;

    const importantDates = mergeImportantDates(current.importantDates, student.importantDates);
    const importantDatesUpdatedAt = [current.importantDatesUpdatedAt, student.importantDatesUpdatedAt]
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;

    byId.set(student.id, {
      ...winner,
      // Legacy clients/records do not know this field. Missing differs from
      // an explicit null, which means inheriting the account preference.
      preferredLessonLanguage: winner.preferredLessonLanguage === undefined
        ? (student.preferredLessonLanguage !== undefined ? student.preferredLessonLanguage : current.preferredLessonLanguage ?? null)
        : winner.preferredLessonLanguage,
      photo:          resolvedPhoto,
      photoUpdatedAt: resolvedPhotoTs,
      sex:            student.sex   ?? current.sex   ?? null,
      rewardVideos:          resolvedVideos,
      primaryLanguage: winner.primaryLanguage === undefined
        ? (student.primaryLanguage !== undefined ? student.primaryLanguage : current.primaryLanguage ?? null)
        : winner.primaryLanguage,
      lessonFlow: lessonFlowWinner.lessonFlow ?? {},
      lessonFlowUpdatedAt: lessonFlowWinner.lessonFlowUpdatedAt ?? null,
      rewardSettings: rewardSettingsWinner.rewardSettings ?? {},
      rewardSettingsUpdatedAt: rewardSettingsWinner.rewardSettingsUpdatedAt ?? null,
      rewardVideosUpdatedAt: resolvedVideosTs,
      rewardVideoViews: mergeRewardVideoViews(current.rewardVideoViews, student.rewardVideoViews),
      closeAdults:           closeAdults,
      closeAdultsUpdatedAt:  adultsWinner.closeAdultsUpdatedAt ?? null,
      myPeopleProfile,
      myPeopleProfileUpdatedAt,
      myPeople,
      myPeopleUpdatedAt,
      importantDates,
      importantDatesUpdatedAt,
    });
  }

  for (const student of (server ?? [])) put(student);
  for (const student of (local ?? [])) put(student);

  return [...byId.values()];
}

export function mergeStudents(local, server) {
  return activeStudents(mergeStudentRecords(local, server));
}

// Server ownership is authoritative, EXCEPT for a locally-granted free deck
// the server doesn't know about yet (see TopicLibraryScreen's optimistic
// "free" grant on install). Bootstrap sync runs every 20s and on every
// tab-visible event, so a plain replace erases that grant before the claim
// call reaches the server, hiding a topic the device already downloaded.
export function mergeOwnedTopics(local, server) {
  const serverIds = new Set((server ?? []).map((o) => o.topicId));
  const keptLocal = (local ?? []).filter((o) => o.source === "free" && !serverIds.has(o.topicId));
  return [...(server ?? []), ...keptLocal];
}

export function markStudentDeleted(students, id, deletedAt = new Date().toISOString()) {
  const current = (students ?? []).find((student) => student?.id === id);
  const tombstone = {
    ...(current ?? { id }),
    id,
    deletedAt,
    updatedAt: deletedAt,
  };
  return mergeStudentRecords(students, [tombstone]);
}

// Atomic IDB read→merge→write: prevents a concurrent save from being overwritten.
// Opens a single readwrite transaction so no other write can slip in between the read and put.
function atomicMergeStudents(db, serverStudents, erasedIds = []) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    const getReq = store.get("students");
    getReq.onsuccess = () => {
      const current = Array.isArray(getReq.result) ? getReq.result : [];
      const merged = mergeStudentRecords(current, serverStudents).filter(s => !erasedIds.includes(s.id));
      const putReq = store.put(merged, "students");
      putReq.onsuccess = () => resolve(merged);
      putReq.onerror  = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
    tx.onerror     = () => reject(tx.error);
  });
}

// Atomic IDB read→merge→write for the same reason as atomicMergeStudents:
// prevents a concurrent write from being overwritten between read and put.
function atomicMergeOwnedTopics(db, serverOwnedTopics) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    const getReq = store.get("ownedTopics");
    getReq.onsuccess = () => {
      const current = Array.isArray(getReq.result) ? getReq.result : [];
      const merged = mergeOwnedTopics(current, serverOwnedTopics);
      const putReq = store.put(merged, "ownedTopics");
      putReq.onsuccess = () => resolve(merged);
      putReq.onerror  = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
    tx.onerror     = () => reject(tx.error);
  });
}

// Persists a single ownedTopics entry directly, independent of the next
// server round-trip. useAppStore's upsertOwnedTopic only updates in-memory
// state — the optimistic "free" grant TopicLibraryScreen sets on install
// otherwise lives only in memory until a bootstrap sync happens to persist
// it. The downloaded topic itself is durable immediately (importTopic writes
// it straight to IndexedDB), so if the app is closed before that sync
// completes, the grant is lost while the topic stays on disk — and it
// vanishes from "Мои темы" on the next cold start even though nothing was
// ever actually deleted.
export function atomicUpsertOwnedTopic(db, topic) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    const getReq = store.get("ownedTopics");
    getReq.onsuccess = () => {
      const current = Array.isArray(getReq.result) ? getReq.result : [];
      const idx = current.findIndex((o) => o.topicId === topic.topicId);
      const next = [...current];
      if (idx >= 0) next[idx] = { ...next[idx], ...topic };
      else next.push(topic);
      const putReq = store.put(next, "ownedTopics");
      putReq.onsuccess = () => resolve(next);
      putReq.onerror  = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
    tx.onerror     = () => reject(tx.error);
  });
}

export function indexStudentTopicLinks(links) {
  if (links && typeof links === "object" && !Array.isArray(links)) {
    return links;
  }
  if (!Array.isArray(links)) return {};

  return links.reduce((acc, link) => {
    if (!link?.studentId || !link?.topicId) return acc;
    acc[`${link.studentId}_${link.topicId}`] = link;
    return acc;
  }, {});
}

export function indexConceptProgress(progress) {
  if (progress && typeof progress === "object" && !Array.isArray(progress)) {
    return progress;
  }
  if (!Array.isArray(progress)) return {};

  return progress.reduce((acc, item) => {
    if (!item?.studentId || !item?.topicId || !item?.conceptId) return acc;
    acc[`${item.studentId}_${item.topicId}_${item.conceptId}`] = item;
    return acc;
  }, {});
}

export function normalizeBootstrap(raw = {}) {
  return {
    token: raw.token ?? null,
    account: raw.account ?? null,
    // Paddle's state rides on the access object, as GET /billing/subscription returns it
    // (subscriptionWithProvider in backend/lib/billing-subscriptions.mjs): a live Paddle
    // subscription without active access still shows, so it can be managed or cancelled.
    subscription: raw.providerSubscription
      ? (raw.subscription
        ? { ...raw.subscription, provider: raw.providerSubscription }
        : { plan: raw.providerSubscription.plan, status: "inactive", currentPeriodEnd: null, cancelAtPeriodEnd: false, provider: raw.providerSubscription })
      : (raw.subscription ?? null),
    settings: raw.settings ?? null,
    students: Array.isArray(raw.students) ? raw.students.map(migrateStudentPeople) : [],
    erasedStudentIds: Array.isArray(raw.erasedStudentIds) ? raw.erasedStudentIds : [],
    ownedTopics: Array.isArray(raw.ownedTopics) ? raw.ownedTopics : [],
    builtinVisibility: raw.builtinVisibility ?? {},
    archivedTopicIds: raw.archivedTopicIds ?? [],
    topicRecords: applyBuiltinVisibility(Array.isArray(raw.topicRecords)?raw.topicRecords:[],raw.builtinVisibility??{}, raw.archivedTopicIds ?? []),
    studentTopicLinks: indexStudentTopicLinks(raw.studentTopicLinks),
    conceptProgress: indexConceptProgress(raw.conceptProgress),
    sessions: Array.isArray(raw.sessions) ? raw.sessions.map(recoverHistoricalSession) : [],
    lastContext: raw.lastContext ?? null,
    activeSession: normalizeActiveSessionSnapshot(raw.activeSession),
  };
}

export function applyBootstrapToStore(raw) {
  const bootstrap = normalizeBootstrap(raw);
  const current = useAppStore.getState();
  const account = "account" in raw ? bootstrap.account : current.account;
  const token = "token" in raw ? bootstrap.token : current.token;
  if (account?.id && token) {
    accountLanguages.reconcile({ accountId: account.id, token, settings: bootstrap.settings, accountCreatedAt: account.createdAt });
  } else hydrateUiLanguage(bootstrap.settings?.uiLanguage);
  const resumeContext = bootstrap.activeSession?.context ?? bootstrap.lastContext;

  useAppStore.setState((state) => {
    const builtinVisibility = "builtinVisibility" in raw ? bootstrap.builtinVisibility : state.builtinVisibility ?? {};
    const archivedTopicIds = "archivedTopicIds" in raw ? bootstrap.archivedTopicIds : state.archivedTopicIds ?? [];
    return ({
    ...state,
    token: "token" in raw ? bootstrap.token : state.token,
    account: "account" in raw ? bootstrap.account : state.account,
    settings: (() => {
      const merged = { ...state.settings, ...(bootstrap.settings ?? {}) };
      merged.uiLanguage = getUiLanguage();
      if (accountLanguages.getSnapshot().accountId === account?.id) merged.cardLanguage = accountLanguages.getSnapshot().cardLanguage;
      // Server null must not overwrite a locally-held PIN that hasn't synced yet.
      if (merged.adultPinHash === null && (state.settings.adultPinHash ?? null) !== null) {
        merged.adultPinHash = state.settings.adultPinHash;
      }
      return merged;
    })(),
    // Merge with current store state so a concurrent local save isn't overwritten in memory.
    students: mergeStudents(state.students, bootstrap.students).filter(s => !bootstrap.erasedStudentIds.includes(s.id)),
    ...(bootstrap.erasedStudentIds.includes(state.activeStudentId) ? {activeStudentId:null, activeSessionSnapshot:null, screen:"students"} : {}),
    ownedTopics: "ownedTopics" in raw ? mergeOwnedTopics(state.ownedTopics, bootstrap.ownedTopics) : state.ownedTopics,
    builtinVisibility,
    archivedTopicIds,
    topicRecords: ("topicRecords" in raw || "builtinVisibility" in raw || "archivedTopicIds" in raw)
      ? applyBuiltinVisibility("topicRecords" in raw ? bootstrap.topicRecords : state.topicRecords, builtinVisibility, archivedTopicIds)
      : state.topicRecords,
    subscription: "subscription" in raw ? bootstrap.subscription : state.subscription,
    studentTopicLinks: bootstrap.studentTopicLinks,
    conceptProgress: bootstrap.conceptProgress,
    sessions: ("sessions" in raw
      ? mergeSessionHistory(sameHistoryAccount(state.account, raw.account) ? state.sessions : [], bootstrap.sessions)
      : sameHistoryAccount(state.account, raw.account) ? state.sessions : [])
      .filter(session => !bootstrap.erasedStudentIds.includes(session.studentId)),
    ...("activeSession" in raw ? { activeSessionSnapshot: bootstrap.activeSession } : {}),
    // Only restore active context from local bootstrap artifacts.
    // A server-side apply without lastContext/activeSession must not clear current navigation.
    ...((bootstrap.activeSession != null || bootstrap.lastContext != null) && builtinVisibility[resumeContext?.topicId]!==false && !archivedTopicIds.includes(resumeContext?.topicId) ? {
      activeStudentId: resumeContext?.studentId ?? null,
      activeTopicId:   resumeContext?.topicId   ?? null,
      activeTextId:    resumeContext?.textId    ?? null,
      activeModeId:    resumeContext?.modeId    ?? null,
    } : {}),
    ...((builtinVisibility[state.activeTopicId]===false || archivedTopicIds.includes(state.activeTopicId) || archivedTopicIds.includes(resumeContext?.topicId)) ? {activeTopicId:null,activeModeId:null,activeSessionSnapshot:null,screen:"topics"} : {}),
    });
  });
}

export async function loadLocalBootstrap(db) {
  const [token, account, settings, students, ownedTopics, studentTopicLinks, conceptProgress, sessions, lastContext, activeSession, topicRecords] =
    await Promise.all([
      kv.get(db, "token"),
      kv.get(db, "account"),
      kv.get(db, "settings"),
      kv.get(db, "students"),
      kv.get(db, "ownedTopics"),
      kv.get(db, "studentTopicLinks"),
      kv.get(db, "conceptProgress"),
      kv.get(db, "sessions"),
      kv.get(db, "lastContext"),
      kv.get(db, "activeSession"),
      (async () => {
        await Promise.all([...FIRST_PARTY_DECK_IDS].map((id) => installFirstPartyDeckIfNeeded(db, id)));
        return listTopicRecords(db);
      })(),
    ]);

  const migration = await migrateSettings(db, { students: (students ?? []).map(migrateStudentPeople), studentTopicLinks: indexStudentTopicLinks(studentTopicLinks), topicRecords, settings: settings ?? {} });
  const migratedStudents = migration.students;
  if (JSON.stringify(migratedStudents) !== JSON.stringify(students ?? [])) {
    await kv.set(db, 'students', migratedStudents);
  }
  const recoveredCheckpoint = await recoverActiveSessionResult(db, activeSession, migratedStudents.filter(student => !isDeletedStudent(student)).map(student => student.id));
  const recoveredSessions = mergeSessionHistory(sessions ?? [], recoveredCheckpoint ? [recoveredCheckpoint] : []).map(recoverHistoricalSession);
  if (JSON.stringify(recoveredSessions) !== JSON.stringify(sessions ?? [])) await kv.set(db, "sessions", recoveredSessions);
  return normalizeBootstrap({
    builtinVisibility: await kv.get(db,"builtinVisibility")??{},
    archivedTopicIds: await kv.get(db,"archivedTopicIds") ?? [],
    token,
    account,
    settings,
    students: migratedStudents,
    ownedTopics,
    topicRecords,
    studentTopicLinks: migration.studentTopicLinks,
    conceptProgress,
    sessions: recoveredSessions,
    lastContext,
    activeSession,
  });
}

// IDB keys that belong to a specific user account.
// Clear all of these when switching accounts so data doesn't leak between users.
const USER_IDB_KEYS = [
  "token", "account", "accountId",
  "students", "sessions", "studentTopicLinks", "conceptProgress",
  "ownedTopics", "lastContext", "activeSession", "settings", "builtinVisibility", "archivedTopicIds",
];

// public/sw.js serves /api/photos/* cache-first, keyed by URL alone, so a
// photo cached for one account would still be served on this device to
// whoever signs in next. Every path that drops an account's local data
// (logout, a different account logging in, account deletion) comes through
// clearUserIdbData, so the photo cache goes with it.
export async function clearCachedPhotos() {
  if (typeof caches === "undefined") return;
  try {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (new URL(request.url).pathname.startsWith("/api/photos/")) await cache.delete(request);
      }
    }
  } catch {
    // Cache Storage can be unavailable (private mode, storage pressure);
    // logging out must not fail because of it.
  }
}

export async function clearUserIdbData(db) {
  await Promise.all([
    ...USER_IDB_KEYS.map((key) => kv.del(db, key)),
    clearCachedPhotos(),
  ]);
}

export async function persistBootstrap(db, raw) {
  if ("students" in raw) {
    const [localStudents, localSettings, records, localLinks, localAccount] = await Promise.all([kv.get(db, "students"), kv.get(db, "settings"), listTopicSummaries(db), kv.get(db, "studentTopicLinks"), kv.get(db, "account")]);
    const sameAccount = sameHistoryAccount(localAccount, raw.account);
    const migration = await migrateSettings(db, { students: mergeStudents(sameAccount ? localStudents ?? [] : [], raw.students ?? []), settings: { ...localSettings, ...raw.settings }, topicRecords: records,
      studentTopicLinks: { ...indexStudentTopicLinks(sameAccount ? localLinks : {}), ...indexStudentTopicLinks(raw.studentTopicLinks) } });
    raw.students = migration.students;
    raw.studentTopicLinks = migration.studentTopicLinks;
  }
  const bootstrap = normalizeBootstrap(raw);
  if ("sessions" in raw) {
    const [localSessions, localAccount, localAccountId] = await Promise.all([kv.get(db, "sessions"), kv.get(db, "account"), kv.get(db, "accountId")]);
    const owner = localAccount?.id ? localAccount : localAccountId ? { id: localAccountId } : localAccount;
    bootstrap.sessions = mergeSessionHistory(sameHistoryAccount(owner, raw.account) ? localSessions ?? [] : [], bootstrap.sessions)
      .filter(session => !bootstrap.erasedStudentIds.includes(session.studentId));
    // Callers apply this same payload to memory after persisting it. Carry the
    // preserved evidence forward so a server refresh cannot discard it there.
    raw.sessions = bootstrap.sessions;
  }
  const writes = [];

  if ("archivedTopicIds" in raw) writes.push(kv.set(db,"archivedTopicIds",bootstrap.archivedTopicIds));
  if ("builtinVisibility" in raw) writes.push(kv.set(db,"builtinVisibility",bootstrap.builtinVisibility));
  if ("token" in raw) writes.push(kv.set(db, "token", bootstrap.token));
  if ("account" in raw) writes.push(kv.set(db, "account", bootstrap.account));
  if ("settings" in raw) {
    const settings = { ...await kv.get(db, "settings"), ...bootstrap.settings };
    // Preserve locally-set PIN if server returns null (race: API call may not have completed).
    const localPinHash = useAppStore.getState().settings.adultPinHash ?? null;
    if (settings.adultPinHash === null && localPinHash !== null) {
      settings.adultPinHash = localPinHash;
    }
    writes.push(kv.set(db, "settings", settings));
  }
  if ("students" in raw) writes.push(atomicMergeStudents(db, bootstrap.students, bootstrap.erasedStudentIds));
  if ("ownedTopics" in raw) writes.push(atomicMergeOwnedTopics(db, bootstrap.ownedTopics));
  if ("studentTopicLinks" in raw) writes.push(kv.set(db, "studentTopicLinks", bootstrap.studentTopicLinks));
  if ("conceptProgress" in raw) writes.push(kv.set(db, "conceptProgress", bootstrap.conceptProgress));
  if ("sessions" in raw) writes.push(kv.set(db, "sessions", bootstrap.sessions));
  if ("lastContext" in raw) writes.push(kv.set(db, "lastContext", bootstrap.lastContext));
  if ("activeSession" in raw) writes.push(kv.set(db, "activeSession", bootstrap.activeSession));
  if (Array.isArray(raw.kvStore)) {
    for (const { key, value } of raw.kvStore) {
      writes.push(kv.set(db, key, value));
    }
  }

  await Promise.all(writes);
  if (bootstrap.erasedStudentIds.length) {
    await erasePeopleLearningCache(db, bootstrap.erasedStudentIds);
    for (const key of ["lastContext", "activeSession"]) {
      const value = await kv.get(db, key);
      const studentId = value?.context?.studentId ?? value?.studentId;
      if (bootstrap.erasedStudentIds.includes(studentId)) await kv.set(db,key,null);
    }
  }
}
