import { comparePeopleDocuments, isPeopleDocumentKey } from '../../shared/my-people-v2.mjs';
import { normalizeLessonFlow } from "../../shared/lesson-flow.mjs";
import { randomUUID, createHash } from "node:crypto";
import { normalizeRewardSettings } from "../../shared/reward-policy.mjs";
import { isLessonLanguage } from "../../shared/languages.mjs";
import { enqueueAccountNotification } from "./telegram-notifications.mjs";
import { studentPeople, legacyAdults, applyLegacyAdults, mergePeopleRecords } from "../../shared/student-people.mjs";
import { mergeRewardVideoViews } from "../../src/shared/utils/rewardVideoViews.js";
import { isKnownUiLanguage } from "../../shared/ui-languages.mjs";

export function recordStudentVideoViews(db, accountId, { studentId, views }) {
  const student = db.prepare(
    "SELECT reward_video_views FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!student) return;
  const merged = mergeRewardVideoViews(safeJson(student.reward_video_views, {}), views);
  db.prepare("UPDATE students SET reward_video_views = ? WHERE id = ? AND account_id = ?")
    .run(JSON.stringify(merged), studentId, accountId);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function now() { return new Date().toISOString(); }

function safeJson(value, fallback) {
  try { return JSON.parse(value ?? "null") ?? fallback; }
  catch { return fallback; }
}

// Every write reached from a client (sync ops, REST) names rows by ids the
// client sent. Scope each one to the caller's account, or one account could
// rename, delete or rewrite another account's students and settings just by
// knowing (or guessing) an id.
//
// Child records (sessions, progress, topic links) are refused only when their
// student is someone else's. A student this server hasn't seen yet is let
// through as before: the client can sync a lesson before the student record
// itself arrives, and dropping it then would lose real data.
function studentOwnedByAnother(db, accountId, studentId) {
  if (db.prepare("SELECT 1 FROM erased_students WHERE student_id=?").get(studentId)) return true;
  const row = db.prepare("SELECT account_id FROM students WHERE id = ?").get(studentId);
  return Boolean(row && row.account_id !== accountId);
}

// ─── Photos ───────────────────────────────────────────────────────────────────

export function extractAndStorePhoto(db, dataUrl) {
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return dataUrl;
  const [, contentType, data] = match;
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 32);
  // created_at doubles as "last uploaded": a re-upload of an orphaned photo
  // must restart photo-gc's grace period, or it could be pruned before the
  // sync op that references it again arrives.
  db.prepare(
    "INSERT INTO photos (hash, content_type, data, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(hash) DO UPDATE SET created_at = excluded.created_at"
  ).run(hash, contentType, data, now());
  return `/api/photos/${hash}`;
}

function processCloseAdultPhotos(db, adults) {
  if (!Array.isArray(adults)) return adults;
  return adults.map((a) => ({
    ...a,
    photo: a.photo ? extractAndStorePhoto(db, a.photo) : null,
  }));
}

// The unified environment can have several photo variations; store
// data URLs through the shared photo store before the record is synced back to
// other devices.
function processMyPeoplePhotos(db, people) {
  if (!Array.isArray(people)) return [];
  return people.map((person) => ({
    ...person,
    // A deleted person's tombstone must not keep its photos alive: the
    // parent removed them, and photo-gc only prunes unreferenced ones.
    photos: person.deletedAt ? [] : (Array.isArray(person.photos) ? person.photos : [])
      .filter(Boolean)
      .map((photo) => extractAndStorePhoto(db, photo)),
  }));
}

function personChangeTime(person) {
  return person?.deletedAt ?? person?.updatedAt ?? person?.createdAt ?? "";
}

// Merge by person id instead of last-writing the complete list.  This lets two
// devices add or edit different people without erasing each other's work;
// deleted records remain as tombstones until every replica has received them.
function mergeMyPeople(existing, incoming) {
  return mergePeopleRecords(existing, incoming);
}

// Important dates (the "Сегодня" screen's birthdays/holidays/events) are
// edited one card at a time like My People, so they merge the same way: by
// id, newest change wins, tombstones kept. Each card has at most one photo.
function processImportantDatePhotos(db, dates) {
  if (!Array.isArray(dates)) return [];
  return dates.map((item) => ({
    ...item,
    photo: item.deletedAt || typeof item.photo !== "string" || !item.photo ? null : extractAndStorePhoto(db, item.photo),
    // Photos from the day itself, keyed by year ("2026": [...]).
    eventPhotos: item.deletedAt || !item.eventPhotos || typeof item.eventPhotos !== "object"
      ? {}
      : Object.fromEntries(Object.entries(item.eventPhotos).map(([year, photos]) => [
        year,
        (Array.isArray(photos) ? photos : []).filter((photo) => typeof photo === "string" && photo).map((photo) => extractAndStorePhoto(db, photo)),
      ])),
  }));
}

function mergeImportantDates(existing, incoming) {
  const byId = new Map();
  for (const item of [...(existing ?? []), ...(incoming ?? [])]) {
    if (!item?.id) continue;
    const current = byId.get(item.id);
    const sameEdit = current && personChangeTime(item) === personChangeTime(current);
    if (current && sameEdit && current.photo?.startsWith?.("/api/photos/") && item.photo?.startsWith?.("data:")) continue;
    if (!current || personChangeTime(item) >= personChangeTime(current)) byId.set(item.id, item);
  }
  return [...byId.values()];
}

export function getPhoto(db, hash) {
  return db.prepare("SELECT content_type, data FROM photos WHERE hash = ?").get(hash) ?? null;
}

export function migratePhotoData(db) {
  const rows = db.prepare(
    "SELECT id, photo, close_adults FROM students WHERE photo IS NOT NULL OR close_adults IS NOT NULL"
  ).all();
  for (const s of rows) {
    let changed = false;
    let newPhoto = s.photo;
    const adults = safeJson(s.close_adults, []);

    if (newPhoto && newPhoto.startsWith("data:")) {
      newPhoto = extractAndStorePhoto(db, newPhoto);
      changed = true;
    }

    const processedAdults = adults.map((a) => {
      if (a.photo && a.photo.startsWith("data:")) {
        changed = true;
        return { ...a, photo: extractAndStorePhoto(db, a.photo) };
      }
      return a;
    });

    if (changed) {
      db.prepare("UPDATE students SET photo = ?, close_adults = ? WHERE id = ?")
        .run(newPhoto, JSON.stringify(processedAdults), s.id);
    }
  }
}

// ─── Accounts ─────────────────────────────────────────────────────────────────

function findAccountByIdAny(db, id) {
  return db.prepare("SELECT * FROM accounts WHERE id = ?").get(id) ?? null;
}

export function createAccount(db, {
  email,
  passwordHash,
  displayName = "",
  firstName = "",
  lastName = "",
  role = "parent",
  referralSource = "other",
  consentPersonalDataAt = "",
  notificationMethod = null,
}) {
  // SAVEPOINT also works when the caller already owns a transaction.
  db.exec("SAVEPOINT create_account");
  try {
    const id = randomUUID();
    const ts = now();
    const computedDisplay = displayName || [firstName, lastName].filter(Boolean).join(" ") || email.split("@")[0];

    db.prepare(`
      INSERT INTO accounts
        (id, email, password_hash, display_name, first_name, last_name, role, referral_source,
         consent_personal_data_at, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, email.toLowerCase().trim(), passwordHash, computedDisplay,
           firstName, lastName, role, referralSource, consentPersonalDataAt, ts, ts);

    db.prepare(`
      INSERT INTO account_settings (account_id, updated_at) VALUES (?, ?)
    `).run(id, ts);

    db.prepare(`
      INSERT OR IGNORE INTO sync_revision (account_id, revision) VALUES (?, 0)
    `).run(id);

    const account = findAccountByIdAny(db, id);
    if (notificationMethod) enqueueAccountNotification(db, account, "registered", { method: notificationMethod });
    db.exec("RELEASE create_account");
    return account;
  } catch (err) {
    db.exec("ROLLBACK TO create_account; RELEASE create_account");
    throw err;
  }
}

export function findAccountByEmail(db, email) {
  return db.prepare(
    "SELECT * FROM accounts WHERE email = ? AND status = 'active'"
  ).get(email.toLowerCase().trim()) ?? null;
}

export function findAccountByEmailAny(db, email) {
  return db.prepare(
    "SELECT * FROM accounts WHERE email = ?"
  ).get(email.toLowerCase().trim()) ?? null;
}

export function findAccountById(db, id) {
  return db.prepare(
    "SELECT * FROM accounts WHERE id = ? AND status = 'active'"
  ).get(id) ?? null;
}

export function serializeAccount(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    firstName: row.first_name,
    lastName: row.last_name,
    role: row.role,
    featureFlags: safeJson(row.feature_flags, []),
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at ?? null,
    openCount: row.open_count ?? 0,
    marketingOptIn: !!row.marketing_opt_in,
    marketingPromptAnswered: !!row.marketing_prompt_answered_at,
  };
}

export function recordHeartbeat(db, tokenHash, { device, topicId, screen, version }) {
  const ts = new Date().toISOString();
  db.prepare(`
    UPDATE auth_tokens
    SET last_seen_at = ?,
        device = COALESCE(?, device),
        last_topic_id = ?,
        current_screen = ?,
        client_version = COALESCE(?, client_version)
    WHERE token_hash = ?
  `).run(ts, device ?? null, topicId ?? null, screen ?? null, version ?? null, tokenHash);
}

export function getActiveTokens(db, accountId, withinMs = 2 * 60 * 1000) {
  const since = new Date(Date.now() - withinMs).toISOString();
  return db.prepare(`
    SELECT device, last_topic_id, last_seen_at
    FROM auth_tokens
    WHERE account_id = ? AND last_seen_at >= ? AND expires_at > ?
    ORDER BY last_seen_at DESC
  `).all(accountId, since, new Date().toISOString());
}

export function touchAccountSeen(db, accountId) {
  const row = db.prepare("SELECT last_seen_at FROM accounts WHERE id = ?").get(accountId);
  const lastSeen = row?.last_seen_at;
  const ts = new Date().toISOString();
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  if (!lastSeen || lastSeen < tenMinAgo) {
    db.prepare(
      "UPDATE accounts SET last_seen_at = ?, open_count = COALESCE(open_count, 0) + 1 WHERE id = ?"
    ).run(ts, accountId);
  } else {
    db.prepare("UPDATE accounts SET last_seen_at = ? WHERE id = ?").run(ts, accountId);
  }
}

export function updateAccount(db, id, { firstName, lastName, role }) {
  const current = findAccountByIdAny(db, id);
  const nextFirstName = firstName ?? current.first_name;
  const nextLastName = lastName ?? current.last_name;
  const nextRole = role ?? current.role;
  const displayName = [nextFirstName, nextLastName].filter(Boolean).join(" ") || current.email.split("@")[0];

  db.prepare(`
    UPDATE accounts SET first_name = ?, last_name = ?, role = ?, display_name = ?, updated_at = ? WHERE id = ?
  `).run(nextFirstName, nextLastName, nextRole, displayName, now(), id);
}

export function updateAccountPasswordHash(db, id, passwordHash) {
  db.prepare(`
    UPDATE accounts SET password_hash = ?, updated_at = ? WHERE id = ?
  `).run(passwordHash, now(), id);
}

export function deleteAccount(db, id) {
  const ts = now();
  db.prepare("UPDATE accounts SET status = 'deleted', updated_at = ? WHERE id = ?").run(ts, id);
}

export function activateAccount(db, id) {
  db.prepare(
    "UPDATE accounts SET status = 'active', updated_at = ? WHERE id = ?"
  ).run(now(), id);
}

// ─── Account settings ─────────────────────────────────────────────────────────

export function getAccountSettings(db, accountId) {
  return db.prepare(
    "SELECT * FROM account_settings WHERE account_id = ?"
  ).get(accountId) ?? null;
}

export function updateAccountSettings(db, accountId, patch) {
  const allowed = [
    "ui_language", "card_language", "adult_pin_hash",
    "push_app_updates", "push_topic_updates", "push_reminders",
  ];
  const fields = Object.keys(patch).filter((k) => allowed.includes(k));
  if (fields.length === 0) return;
  if (("ui_language" in patch && !isKnownUiLanguage(patch.ui_language)) ||
      ("card_language" in patch && !isLessonLanguage(patch.card_language))) {
    throw Object.assign(new Error("Invalid language preference"), { status: 400 });
  }

  const sets = fields.map((f) => `${f} = ?`).join(", ");
  const values = fields.map((f) => patch[f]);
  const revision = fields.some(f => f === "ui_language" || f === "card_language") ? ", language_revision=language_revision+1" : "";
  db.prepare(`UPDATE account_settings SET ${sets}${revision}, updated_at = ? WHERE account_id = ?`)
    .run(...values, now(), accountId);
}

// ─── Auth tokens ──────────────────────────────────────────────────────────────

export function storeAuthToken(db, { tokenHash, accountId, expiresAt }) {
  db.prepare(`
    INSERT OR REPLACE INTO auth_tokens (token_hash, account_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, accountId, expiresAt, now());
}

export function findAccountByToken(db, tokenHash) {
  const row = db.prepare(`
    SELECT a.* FROM accounts a
    JOIN auth_tokens t ON t.account_id = a.id
    WHERE t.token_hash = ? AND t.expires_at > ? AND a.status = 'active'
  `).get(tokenHash, now());
  return row ?? null;
}

// A sign-in in use never runs out. Written at most once a day: bootstrap is requested often.
export function renewAuthToken(db, tokenHash, expiresAt) {
  const dayEarlier = new Date(Date.parse(expiresAt) - 24 * 60 * 60 * 1000).toISOString();
  db.prepare("UPDATE auth_tokens SET expires_at = ? WHERE token_hash = ? AND expires_at < ?")
    .run(expiresAt, tokenHash, dayEarlier);
}

export function deleteAccountTokens(db, accountId, exceptTokenHash = "") {
  db.prepare("DELETE FROM auth_tokens WHERE account_id = ? AND token_hash != ?").run(accountId, exceptTokenHash);
}

export function deleteAuthToken(db, tokenHash) {
  db.prepare("DELETE FROM auth_tokens WHERE token_hash = ?").run(tokenHash);
}

// ─── Password reset tokens ───────────────────────────────────────────────────

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export function createPasswordResetToken(db, { tokenHash, accountId }) {
  const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();
  db.prepare(`
    INSERT OR REPLACE INTO password_reset_tokens (token_hash, account_id, expires_at)
    VALUES (?, ?, ?)
  `).run(tokenHash, accountId, expiresAt);
}

export function consumePasswordResetToken(db, tokenHash) {
  const row = db.prepare(`
    SELECT account_id FROM password_reset_tokens
    WHERE token_hash = ? AND expires_at > ? AND used_at IS NULL
  `).get(tokenHash, now());

  if (!row) return null;

  db.prepare(
    "UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?"
  ).run(now(), tokenHash);

  return row.account_id;
}

// ─── Email verification tokens ────────────────────────────────────────────────

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function createEmailVerificationToken(db, { tokenHash, accountId }) {
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();
  db.prepare(`
    INSERT OR REPLACE INTO email_verification_tokens (token_hash, account_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, accountId, expiresAt, now());
}

export function consumeEmailVerificationToken(db, tokenHash) {
  const row = db.prepare(`
    SELECT account_id FROM email_verification_tokens
    WHERE token_hash = ? AND expires_at > ?
  `).get(tokenHash, now());

  if (!row) return null;

  db.prepare("DELETE FROM email_verification_tokens WHERE token_hash = ?").run(tokenHash);
  return row.account_id;
}

// Materials leads — free PDF library on the landing page. Unlike password
// reset / email verification, the link is meant to keep working if someone
// re-opens the email later, so lookup does not consume/delete the token —
// it just checks the token hasn't expired.
const MATERIALS_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function createMaterialsLead(db, { email, materialId, tokenHash }) {
  const expiresAt = new Date(Date.now() + MATERIALS_LINK_TTL_MS).toISOString();
  db.prepare(`
    INSERT INTO materials_leads (email, material_id, token_hash, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(email, materialId, tokenHash, now(), expiresAt);
}

export function findMaterialsLeadByToken(db, tokenHash) {
  return db.prepare(`
    SELECT email, material_id FROM materials_leads
    WHERE token_hash = ? AND expires_at > ?
  `).get(tokenHash, now()) ?? null;
}

// ─── Account KV ───────────────────────────────────────────────────────────────

export function upsertAccountKv(db, accountId, key, value) {
  if (isPeopleDocumentKey(key)) {
    const studentId = key.split(':')[2];
    if (value?.schemaVersion !== 2 || !Number.isSafeInteger(value.revision) || value.revision < 1 || typeof value.id !== 'string' || !value.id) return;
    if (value?.studentId !== studentId || studentOwnedByAnother(db, accountId, studentId)) return;
    const previous = db.prepare('SELECT value FROM account_kv WHERE account_id = ? AND key = ?').get(accountId, key);
    if (previous && comparePeopleDocuments(value, safeJson(previous.value, null)) <= 0) return;
  }

  const erased = db.prepare("SELECT student_id FROM erased_students WHERE account_id=?").all(accountId);
  if (erased.some((s) => key.split(":").includes(s.student_id))) return;
  db.prepare(`
    INSERT INTO account_kv (account_id, key, value, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(accountId, key, JSON.stringify(value), Date.now());
}

export function getAllAccountKv(db, accountId) {
  return db.prepare(
    "SELECT key, value FROM account_kv WHERE account_id = ? ORDER BY updated_at ASC"
  ).all(accountId).map((r) => ({ key: r.key, value: JSON.parse(r.value) }));
}

export function getAccountKvByPrefixes(db, accountId, prefixes) {
  if (!prefixes.length) return [];
  const conditions = prefixes.map(() => "key LIKE ?").join(" OR ");
  return db.prepare(
    `SELECT key, value, updated_at FROM account_kv WHERE account_id = ? AND (${conditions}) ORDER BY updated_at ASC`
  ).all(accountId, ...prefixes.map((p) => p + "%"))
    .map((r) => ({ key: r.key, value: JSON.parse(r.value), updatedAt: r.updated_at }));
}

// ─── Sync revision ────────────────────────────────────────────────────────────

export function getRevision(db, accountId) {
  const row = db.prepare(
    "SELECT revision FROM sync_revision WHERE account_id = ?"
  ).get(accountId);
  return row?.revision ?? 0;
}

export function incrementRevision(db, accountId) {
  db.prepare(`
    INSERT INTO sync_revision (account_id, revision) VALUES (?, 1)
    ON CONFLICT(account_id) DO UPDATE SET revision = revision + 1
  `).run(accountId);
  return getRevision(db, accountId);
}

// ─── Students ─────────────────────────────────────────────────────────────────

export function upsertStudent(db, accountId, {
  id,
  name,
  comment = "",
  primaryLanguage = undefined,
  preferredLessonLanguage = undefined,
  rewardSettings = undefined,
  lessonFlow = undefined,
  sex = null,
  photo = null,
  rewardVideos = [],
  closeAdults = [],
  myPeople = [],
  healthDataConsent = false,
  healthDataConsentAt = null,
  createdAt = null,
  updatedAt = null,
}) {
  const serverNow = now();
  if (preferredLessonLanguage !== undefined && preferredLessonLanguage !== null && !isLessonLanguage(preferredLessonLanguage)) {
    throw Object.assign(new Error("Invalid lesson language"), { status: 400 });
  }
  if (db.prepare("SELECT 1 FROM erased_students WHERE student_id=?").get(id)) return;
  const created = createdAt || serverNow;
  const updated = updatedAt || serverNow;
  const existing = db.prepare('SELECT primary_language, preferred_lesson_language FROM students WHERE id = ? AND account_id = ?').get(id, accountId);
  const wasExisting = Boolean(existing);
  const lessonLanguage = preferredLessonLanguage === undefined ? existing?.preferred_lesson_language ?? null : preferredLessonLanguage;
  // Photo, rewardVideos and closeAdults are each managed independently via their
  // own upsert* functions / sync ops (student.photo.upsert, student.videos.upsert,
  // student.adults.upsert). On INSERT (new student) we set their initial values;
  // on UPDATE we never touch them here, so a stale write from one device that
  // doesn't yet know about another device's additions can't erase them.
  const initialPhotoRef = photo ? extractAndStorePhoto(db, photo) : null;
  const normalizedVideos = Array.isArray(rewardVideos) ? rewardVideos : [];
  const processedAdults = processCloseAdultPhotos(db, Array.isArray(closeAdults) ? closeAdults : []);

  db.prepare(`
    INSERT INTO students (id, account_id, name, comment, primary_language, preferred_lesson_language, sex, photo, photo_updated_at, reward_videos, reward_videos_updated_at, close_adults, close_adults_updated_at, health_data_consent, health_data_consent_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      comment = excluded.comment,
      primary_language = excluded.primary_language,
      preferred_lesson_language = excluded.preferred_lesson_language,
      sex = excluded.sex,
      health_data_consent = excluded.health_data_consent,
      health_data_consent_at = excluded.health_data_consent_at,
      updated_at = excluded.updated_at
    WHERE students.account_id = excluded.account_id
  `).run(
    id,
    accountId,
    name,
    comment,
    primaryLanguage === undefined ? existing?.primary_language ?? null : primaryLanguage,
    lessonLanguage,
    sex ?? null,
    initialPhotoRef,
    initialPhotoRef ? updated : null,
    JSON.stringify(normalizedVideos),
    normalizedVideos.length ? updated : null,
    JSON.stringify(processedAdults),
    processedAdults.length ? updated : null,
    healthDataConsent ? 1 : 0,
    healthDataConsent ? (healthDataConsentAt || updated) : null,
    created,
    updated,
  );
  if (!wasExisting) {
    if (lessonFlow !== undefined) upsertStudentLessonFlow(db, accountId, { studentId: id, settings: lessonFlow, updatedAt: updated });
    if (rewardSettings !== undefined) upsertStudentRewardSettings(db, accountId, { studentId: id, settings: rewardSettings, updatedAt: updated });
    const people = studentPeople({ myPeople, closeAdults: processedAdults, closeAdultsUpdatedAt: updated });
    if (people.length) upsertStudentMyPeople(db, accountId, { studentId: id, people, updatedAt: updated });
  }
}

export function upsertStudentLessonFlow(db, accountId, { studentId, settings, updatedAt, initialize = false }) {
  if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) throw Object.assign(new Error("Invalid lesson flow timestamp"), { status: 400 });
  const stamp = new Date(updatedAt).toISOString();
  const row = db.prepare("SELECT lesson_flow_updated_at FROM students WHERE id=? AND account_id=? AND deleted_at IS NULL").get(studentId, accountId);
  if (!row || (initialize && row.lesson_flow_updated_at) || (row.lesson_flow_updated_at && row.lesson_flow_updated_at >= stamp)) return;
  db.prepare("UPDATE students SET lesson_flow=?, lesson_flow_updated_at=? WHERE id=? AND account_id=?")
    .run(JSON.stringify(normalizeLessonFlow(settings)), stamp, studentId, accountId);
}

export function upsertStudentRewardSettings(db, accountId, { studentId, settings, updatedAt }) {
  if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) throw Object.assign(new Error("Invalid reward settings timestamp"), { status: 400 });
  const stamp = new Date(updatedAt).toISOString();
  const existing = db.prepare("SELECT reward_settings, reward_settings_updated_at FROM students WHERE id=? AND account_id=? AND deleted_at IS NULL").get(studentId, accountId);
  if (!existing || (existing.reward_settings_updated_at && existing.reward_settings_updated_at > stamp)) return;
  db.prepare("UPDATE students SET reward_settings=?, reward_settings_updated_at=? WHERE id=? AND account_id=?")
    .run(JSON.stringify(normalizeRewardSettings({ ...safeJson(existing.reward_settings, {}), ...settings })), stamp, studentId, accountId);
}

export function upsertStudentPhoto(db, accountId, { studentId, photo, photoUpdatedAt }) {
  const existing = db.prepare(
    "SELECT photo_updated_at FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!existing) return;
  // Last-write-wins: skip if we already have a newer photo
  if (existing.photo_updated_at && photoUpdatedAt < existing.photo_updated_at) return;
  const photoRef = photo ? extractAndStorePhoto(db, photo) : null;
  db.prepare(
    "UPDATE students SET photo = ?, photo_updated_at = ? WHERE id = ?"
  ).run(photoRef, photoUpdatedAt, studentId);
}

export function upsertStudentVideos(db, accountId, { studentId, rewardVideos, updatedAt }) {
  const existing = db.prepare(
    "SELECT reward_videos_updated_at FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!existing) return;
  // Last-write-wins: skip if we already have a newer (or equally fresh) list.
  if (existing.reward_videos_updated_at && updatedAt < existing.reward_videos_updated_at) return;
  db.prepare(
    "UPDATE students SET reward_videos = ?, reward_videos_updated_at = ? WHERE id = ?"
  ).run(JSON.stringify(Array.isArray(rewardVideos) ? rewardVideos : []), updatedAt, studentId);
}

export function upsertStudentAdults(db, accountId, { studentId, closeAdults, updatedAt }) {
  const existing = db.prepare(
    "SELECT * FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!existing) return;
  if (existing.close_adults_updated_at && updatedAt < existing.close_adults_updated_at) return;
  const processedAdults = processCloseAdultPhotos(db, Array.isArray(closeAdults) ? closeAdults : []);
  const people = applyLegacyAdults({ myPeople: safeJson(existing.my_people, []), closeAdults: safeJson(existing.close_adults, []), closeAdultsUpdatedAt: existing.close_adults_updated_at }, processedAdults, updatedAt);
  db.prepare(
    "UPDATE students SET close_adults = ?, close_adults_updated_at = ?, my_people = ?, my_people_updated_at = ? WHERE id = ?"
  ).run(JSON.stringify(legacyAdults(people)), updatedAt, JSON.stringify(people), updatedAt, studentId);
}

export function upsertStudentMyPeopleProfile(db, accountId, { studentId, profile, updatedAt }) {
  const existing = db.prepare(
    "SELECT my_people_profile_updated_at FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!existing) return;
  if (existing.my_people_profile_updated_at && updatedAt < existing.my_people_profile_updated_at) return;
  db.prepare(
    "UPDATE students SET my_people_profile = ?, my_people_profile_updated_at = ? WHERE id = ?"
  ).run(JSON.stringify(profile && typeof profile === "object" ? profile : {}), updatedAt, studentId);
}

export function upsertStudentMyPeople(db, accountId, { studentId, people, updatedAt }) {
  const existing = db.prepare(
    "SELECT * FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!existing) return;
  const currentPeople = studentPeople({ myPeople: safeJson(existing.my_people, []), closeAdults: safeJson(existing.close_adults, []), closeAdultsUpdatedAt: existing.close_adults_updated_at });
  const merged = mergeMyPeople(currentPeople, processMyPeoplePhotos(db, people));
  const newest = [existing.my_people_updated_at, updatedAt].filter(Boolean).sort().at(-1) ?? updatedAt;
  db.prepare(
    "UPDATE students SET my_people = ?, my_people_updated_at = ?, close_adults = ?, close_adults_updated_at = ? WHERE id = ?"
  ).run(JSON.stringify(merged), newest, JSON.stringify(legacyAdults(merged)), newest, studentId);
}

// Run on startup after schema/photo migrations. Stable ids make repeated runs
// safe. Keep close_adults as an old-client projection during the transition.
export function migrateStudentPeopleData(db) {
  const rows = db.prepare('SELECT * FROM students WHERE deleted_at IS NULL').all();
  const save = db.prepare('UPDATE students SET my_people = ?, close_adults = ? WHERE id = ?');
  db.exec('SAVEPOINT migrate_student_people');
  try {
    for (const row of rows) {
      const people = studentPeople({ myPeople: safeJson(row.my_people, []), closeAdults: safeJson(row.close_adults, []), closeAdultsUpdatedAt: row.close_adults_updated_at, createdAt: row.created_at });
      save.run(JSON.stringify(people), JSON.stringify(legacyAdults(people)), row.id);
    }
    db.exec('RELEASE migrate_student_people');
  } catch (error) {
    db.exec('ROLLBACK TO migrate_student_people');
    db.exec('RELEASE migrate_student_people');
    throw error;
  }
}

export function upsertStudentImportantDates(db, accountId, { studentId, dates, updatedAt }) {
  const existing = db.prepare(
    "SELECT important_dates, important_dates_updated_at FROM students WHERE id = ? AND account_id = ? AND deleted_at IS NULL"
  ).get(studentId, accountId);
  if (!existing) return;
  const merged = mergeImportantDates(safeJson(existing.important_dates, []), processImportantDatePhotos(db, dates));
  const newest = [existing.important_dates_updated_at, updatedAt].filter(Boolean).sort().at(-1) ?? updatedAt;
  db.prepare(
    "UPDATE students SET important_dates = ?, important_dates_updated_at = ? WHERE id = ?"
  ).run(JSON.stringify(merged), newest, studentId);
}

export function getStudents(db, accountId) {
  return db.prepare(
    "SELECT * FROM students WHERE account_id = ? AND deleted_at IS NULL ORDER BY created_at ASC"
  ).all(accountId);
}

export function softDeleteStudent(db, accountId, studentId) {
  db.prepare(
    "UPDATE students SET deleted_at = ?, updated_at = ? WHERE id = ? AND account_id = ?"
  ).run(now(), now(), studentId, accountId);
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

export function appendSession(db, accountId, session) {
  if (studentOwnedByAnother(db, accountId, session.studentId ?? session.student_id)) return;
  const mistakesRaw   = session.mistakes;
  const cardEventsRaw = session.cardEvents ?? session.card_events;
  db.prepare(`
    INSERT OR IGNORE INTO sessions
      (id, account_id, student_id, topic_id, topic_version, mode,
       started_at, completed_at, correct_count, incorrect_count,
       percent_correct, mistakes, card_events, created_at, active_duration_ms, elapsed_duration_ms, entry_point,
       params_snapshot, statistics_json, completion_reason, assessments, record_state, record_revision, record_updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      completed_at = excluded.completed_at, correct_count = excluded.correct_count,
      incorrect_count = excluded.incorrect_count, percent_correct = excluded.percent_correct,
      mistakes = excluded.mistakes, assessments = excluded.assessments,
      statistics_json = excluded.statistics_json, params_snapshot = excluded.params_snapshot,
      completion_reason = excluded.completion_reason, active_duration_ms = excluded.active_duration_ms,
      elapsed_duration_ms = excluded.elapsed_duration_ms, record_state = excluded.record_state,
      record_revision = excluded.record_revision, record_updated_at = excluded.record_updated_at
    WHERE sessions.account_id = excluded.account_id AND sessions.student_id = excluded.student_id
      AND sessions.topic_id = excluded.topic_id AND sessions.topic_version = excluded.topic_version
      AND sessions.mode = excluded.mode AND sessions.started_at = excluded.started_at
      AND sessions.record_state = 'checkpoint'
      AND (excluded.record_revision > sessions.record_revision OR
        (excluded.record_revision = sessions.record_revision AND
          (excluded.record_state = 'final' OR excluded.record_updated_at > COALESCE(sessions.record_updated_at, ''))))
  `).run(
    session.id,
    accountId,
    session.studentId      ?? session.student_id,
    session.topicId        ?? session.topic_id,
    session.topicVersion   ?? session.topic_version,
    session.modeId ?? session.mode,
    session.startedAt      ?? session.started_at,
    session.completedAt    ?? session.completed_at,
    session.correctCount   ?? session.correct_count   ?? null,
    session.incorrectCount ?? session.incorrect_count ?? null,
    session.percentCorrect ?? session.percent_correct ?? null,
    Array.isArray(mistakesRaw)   ? JSON.stringify(mistakesRaw)   : (mistakesRaw   ?? "[]"),
    Array.isArray(cardEventsRaw) ? JSON.stringify(cardEventsRaw) : (cardEventsRaw ?? "[]"),
    now(),
    safeDuration(session.activeDurationMs), safeDuration(session.elapsedDurationMs),
    typeof session.entryPoint === "string" ? session.entryPoint.slice(0, 40) : null,
    session.paramsSnapshot && typeof session.paramsSnapshot === "object" ? JSON.stringify(session.paramsSnapshot) : null,
    session.statistics && typeof session.statistics === "object" ? JSON.stringify(session.statistics) : null,
    ["series_completed", "manual", "interrupted", "checkpoint"].includes(session.completionReason) ? session.completionReason : null,
    Array.isArray(session.assessments) ? JSON.stringify(session.assessments) : null,
    session.recordState === "checkpoint" ? "checkpoint" : "final",
    Number.isSafeInteger(session.recordRevision) && session.recordRevision >= 0 ? session.recordRevision : 0,
    typeof session.recordUpdatedAt === "string" && Number.isFinite(Date.parse(session.recordUpdatedAt)) ? session.recordUpdatedAt : (session.completedAt ?? session.completed_at)
  );
}
function safeDuration(value) { return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 86400000 ? Math.round(value) : null; }

export function getSessions(db, accountId, { studentId = null, limit = 50, before = null } = {}) {
  let sql = "SELECT * FROM sessions WHERE account_id = ?";
  const params = [accountId];

  if (studentId) { sql += " AND student_id = ?"; params.push(studentId); }
  if (before)    { sql += " AND completed_at < ?"; params.push(before); }
  sql += " ORDER BY completed_at DESC LIMIT ?";
  params.push(limit);

  return db.prepare(sql).all(...params);
}

export function getAllSessions(db, accountId) {
  return db.prepare(
    "SELECT * FROM sessions WHERE account_id = ? ORDER BY completed_at DESC"
  ).all(accountId);
}

// ─── Account topics ───────────────────────────────────────────────────────────

export function upsertAccountTopic(db, accountId, { id, topicId, topicVersion, source = "download", licenseToken = null }) {
  const ts = now();
  db.prepare(`
    INSERT INTO account_topics (id, account_id, topic_id, topic_version, acquired_at, source, license_token)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      topic_version = excluded.topic_version,
      source = excluded.source,
      license_token = excluded.license_token
    WHERE account_topics.account_id = excluded.account_id
  `).run(id, accountId, topicId, topicVersion, ts, source, licenseToken);
}

export function getAccountTopics(db, accountId) {
  return db.prepare(
    "SELECT * FROM account_topics WHERE account_id = ? AND deleted_at IS NULL"
  ).all(accountId);
}

export function softDeleteAccountTopic(db, accountId, id) {
  db.prepare(
    "UPDATE account_topics SET deleted_at = ? WHERE id = ? AND account_id = ?"
  ).run(now(), id, accountId);
}

export function getAccountTopicByTopicId(db, accountId, topicId) {
  return db.prepare(
    "SELECT * FROM account_topics WHERE account_id = ? AND topic_id = ? AND deleted_at IS NULL ORDER BY acquired_at DESC LIMIT 1"
  ).get(accountId, topicId) ?? null;
}

export function claimAccountTopic(db, accountId, { topicId, topicVersion, source }) {
  const existing = getAccountTopicByTopicId(db, accountId, topicId);
  if (existing) return existing;
  const ts = now();
  const id = randomUUID();
  db.prepare(
    "INSERT INTO account_topics (id, account_id, topic_id, topic_version, acquired_at, source) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, accountId, topicId, topicVersion, ts, source);
  return getAccountTopicByTopicId(db, accountId, topicId);
}

export function grantAccountTopic(db, accountId, { topicId, topicVersion }) {
  const existing = getAccountTopicByTopicId(db, accountId, topicId);
  if (existing) {
    db.prepare("UPDATE account_topics SET source = 'grant', topic_version = ? WHERE id = ?")
      .run(topicVersion, existing.id);
  } else {
    db.prepare(
      "INSERT INTO account_topics (id, account_id, topic_id, topic_version, acquired_at, source) VALUES (?, ?, ?, ?, ?, 'grant')"
    ).run(randomUUID(), accountId, topicId, topicVersion, now());
  }
}

// Restricted catalog visibility is a relationship between an account and a
// topic, not ownership of a downloaded ZIP. `assigned_as` records why it was
// opened (currently "beta" or "individual") for audit and future admin UI.
export function assignAccountTopic(db, accountId, { topicId, assignedAs }) {
  const ts = now();
  db.prepare(`
    INSERT INTO account_topic_assignments (account_id, topic_id, assigned_as, assigned_at, revoked_at)
    VALUES (?, ?, ?, ?, NULL)
    ON CONFLICT(account_id, topic_id) DO UPDATE SET
      assigned_as = excluded.assigned_as,
      assigned_at = excluded.assigned_at,
      revoked_at = NULL
  `).run(accountId, topicId, assignedAs, ts);
}

export function getAssignedAccountTopicIds(db, accountId) {
  // `source = 'grant'` is the legacy form of a one-user topic assignment.
  // Keep those accounts working under the subscription-gated model while the
  // old rows naturally age out or are explicitly re-assigned.
  return db.prepare(`
    SELECT topic_id FROM account_topic_assignments
    WHERE account_id = ? AND revoked_at IS NULL
    UNION
    SELECT topic_id FROM account_topics
    WHERE account_id = ? AND source = 'grant' AND deleted_at IS NULL
  `).all(accountId, accountId).map((row) => row.topic_id);
}

export function revokeAccountTopicAssignment(db, accountId, topicId) {
  db.prepare(`
    UPDATE account_topic_assignments
    SET revoked_at = ?
    WHERE account_id = ? AND topic_id = ? AND revoked_at IS NULL
  `).run(now(), accountId, topicId);
}

export function setAccountFeatureFlags(db, accountId, flags) {
  db.prepare("UPDATE accounts SET feature_flags = ? WHERE id = ?")
    .run(JSON.stringify(flags), accountId);
}

export function listAllAccounts(db) {
  const accounts = db.prepare(
    "SELECT * FROM accounts ORDER BY last_seen_at DESC NULLS LAST, created_at DESC"
  ).all();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const now = new Date().toISOString();
  return accounts.map((a) => ({
    ...serializeAccount(a),
    status: a.status,
    ownedTopics: db.prepare(
      "SELECT topic_id, source, acquired_at FROM account_topics WHERE account_id = ? AND deleted_at IS NULL"
    ).all(a.id).map((t) => ({ topicId: t.topic_id, source: t.source, acquiredAt: t.acquired_at })),
    topicAssignments: db.prepare(
      "SELECT topic_id, assigned_as, assigned_at FROM account_topic_assignments WHERE account_id = ? AND revoked_at IS NULL"
    ).all(a.id).map((t) => ({ topicId: t.topic_id, assignedAs: t.assigned_as, assignedAt: t.assigned_at })),
    sessions7d: db.prepare(
      "SELECT COUNT(*) as c FROM sessions WHERE account_id = ? AND completed_at >= ?"
    ).get(a.id, sevenDaysAgo)?.c ?? 0,
    sessionsTotal: db.prepare(
      "SELECT COUNT(*) as c FROM sessions WHERE account_id = ?"
    ).get(a.id)?.c ?? 0,
    activeSessions: db.prepare(`
      SELECT device, last_topic_id, last_seen_at
      FROM auth_tokens
      WHERE account_id = ? AND last_seen_at >= ? AND expires_at > ?
      ORDER BY last_seen_at DESC
    `).all(a.id, twoMinAgo, now).map(t => ({
      device: t.device,
      topicId: t.last_topic_id,
      lastSeenAt: t.last_seen_at,
    })),
  }));
}

export function revokeAccountTopic(db, accountId, topicId) {
  db.prepare(
    "UPDATE account_topics SET deleted_at = ? WHERE account_id = ? AND topic_id = ? AND deleted_at IS NULL"
  ).run(now(), accountId, topicId);
}

// ─── Student topic links ──────────────────────────────────────────────────────

// The one-time migration never replaces a newer explicit choice or any
// unrelated mode/reward parameter arriving from another device.
export function initializeTopicLanguage(db, accountId, { studentId, topicId, language }) {
  if (!/^[a-z]{2,3}$/.test(language ?? "")) throw Object.assign(new Error("Invalid material language"), { status: 400 });
  if (!db.prepare("SELECT 1 FROM students WHERE id=? AND account_id=? AND deleted_at IS NULL").get(studentId, accountId)) return;
  const row = db.prepare("SELECT id, params FROM student_topic_links WHERE student_id=? AND topic_id=? AND account_id=?").get(studentId, topicId, accountId);
  if (!row) return;
  const params = safeJson(row.params, {});
  if (params.topicContentLanguage) return;
  db.prepare("UPDATE student_topic_links SET params=?, updated_at=? WHERE id=? AND account_id=?")
    .run(JSON.stringify({ ...params, topicContentLanguage: language }), now(), row.id, accountId);
}

export function upsertStudentTopicLink(db, accountId, {
  id, studentId, topicId,
  selectionMode = "auto", selectedConceptIds = [], repsPerConcept = 1,
  params = {}, videoRewardEnabled = true, rewardThreshold = 90,
  answersPerStar = null, strictStars = null, deckPosition = null,
}) {
  if (studentOwnedByAnother(db, accountId, studentId)) return;
  const ts = now();
  const optionalInt = (value) => (Number.isFinite(value) ? Math.round(value) : null);
  // answersPerStar/strictStars/deckPosition are optional: an op that omits one
  // (an older client, the login upload) keeps the value already stored.
  db.prepare(`
    INSERT INTO student_topic_links
      (id, account_id, student_id, topic_id, selection_mode, selected_concept_ids, reps_per_concept,
       params, video_reward_enabled, reward_threshold, answers_per_star, strict_stars, deck_position,
       created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      selection_mode = excluded.selection_mode,
      selected_concept_ids = excluded.selected_concept_ids,
      reps_per_concept = excluded.reps_per_concept,
      params = excluded.params,
      video_reward_enabled = excluded.video_reward_enabled,
      reward_threshold = excluded.reward_threshold,
      answers_per_star = COALESCE(excluded.answers_per_star, student_topic_links.answers_per_star),
      strict_stars = COALESCE(excluded.strict_stars, student_topic_links.strict_stars),
      deck_position = COALESCE(excluded.deck_position, student_topic_links.deck_position),
      updated_at = excluded.updated_at
    WHERE student_topic_links.account_id = excluded.account_id
  `).run(
    id, accountId, studentId, topicId,
    selectionMode, JSON.stringify(selectedConceptIds), repsPerConcept,
    JSON.stringify(params), videoRewardEnabled ? 1 : 0, rewardThreshold,
    optionalInt(answersPerStar), typeof strictStars === "boolean" ? (strictStars ? 1 : 0) : null, optionalInt(deckPosition),
    ts, ts
  );
}

export function getStudentTopicLinks(db, accountId) {
  return db.prepare(
    "SELECT * FROM student_topic_links WHERE account_id = ? AND deleted_at IS NULL"
  ).all(accountId);
}

// ─── Concept progress ─────────────────────────────────────────────────────────

export function upsertConceptProgress(db, accountId, { studentId, topicId, conceptId, level, lastSeenAt = null }) {
  if (studentOwnedByAnother(db, accountId, studentId)) return;
  db.prepare(`
    INSERT INTO concept_progress (student_id, topic_id, concept_id, level, last_seen_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, topic_id, concept_id) DO UPDATE SET
      level = excluded.level,
      last_seen_at = excluded.last_seen_at,
      updated_at = excluded.updated_at
  `).run(studentId, topicId, conceptId, level, lastSeenAt, now());
}

export function getConceptProgress(db, studentId, topicId) {
  return db.prepare(
    "SELECT * FROM concept_progress WHERE student_id = ? AND topic_id = ?"
  ).all(studentId, topicId);
}

export function getAllConceptProgress(db, accountId) {
  return db.prepare(`
    SELECT cp.* FROM concept_progress cp
    JOIN students s ON s.id = cp.student_id
    WHERE s.account_id = ?
  `).all(accountId);
}

// ─── Push subscriptions ───────────────────────────────────────────────────────

export function upsertPushSubscription(db, accountId, { id, endpoint, keys }) {
  db.prepare(`
    INSERT OR REPLACE INTO push_subscriptions (id, account_id, endpoint, keys, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, accountId, endpoint, JSON.stringify(keys), now());
}

export function getPushSubscriptions(db, accountId) {
  return db.prepare(
    "SELECT * FROM push_subscriptions WHERE account_id = ?"
  ).all(accountId).map((r) => ({ ...r, keys: safeJson(r.keys, {}) }));
}

export function getAllPushSubscriptions(db) {
  return db.prepare("SELECT * FROM push_subscriptions").all()
    .map((r) => ({ ...r, keys: safeJson(r.keys, {}) }));
}

export function removePushSubscription(db, id) {
  db.prepare("DELETE FROM push_subscriptions WHERE id = ?").run(id);
}
