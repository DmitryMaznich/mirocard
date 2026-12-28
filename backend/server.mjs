import { assignWordProblemsPreview } from "./lib/word-problems-preview.mjs";
import { getUsageReport } from "./lib/usage-repository.mjs";
import { recordStorageReport, getStorageOverview } from "./lib/storage-reports.mjs";
import { patchAccountLanguages } from "./lib/account-languages.mjs";
import { isLessonLanguage } from "../shared/languages.mjs";
import { alignTopicSettingsOnce, applyCatalogOverrides, topicRegistry, updateTopicCatalog } from "./lib/topic-catalog.mjs";
import { createServer } from "node:http";
import { downloadParts, withoutDownloadUrls } from "../shared/topic-delivery.mjs";
import { randomUUID, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, createReadStream, statSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DATA_DIR, PORT, DEPLOY_TOKEN, DEPLOY_FRONTEND_DIR, ADMIN_TOKEN,
  VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBJECT, SERVE_STATIC, LEGAL_DOCS_VERSION, PAYWALL_ENFORCED,
  PADDLE_ENV, PADDLE_API_KEY, PADDLE_CLIENT_TOKEN, SUBSCRIPTION_TRIAL_DAYS,
  CORS_ALLOWED_ORIGINS, EMAIL_DAILY_CAP, EMAIL_SIGNUP_CAP, EMAIL_MATERIALS_CAP, NEWSLETTER_DAILY_CAP, NEWSLETTER_FROM, GOOGLE_CLIENT_ID, GOOGLE_JWKS_URL, APP_BASE_URL,
} from "./lib/config.mjs";
import { verifyGoogleIdToken } from "./lib/google-auth.mjs";
import { createOneTimeCode, consumeOneTimeCode } from "./lib/one-time-codes.mjs";
import { createEmailBudget } from "./lib/email-budget.mjs";
import { setMarketingConsent } from "./lib/marketing-consent.mjs";
import { getDb, withTransaction } from "./lib/db.mjs";
import { startTelegramNotifications } from "./lib/telegram-notifications.mjs";
import { createAudienceSummary, startWeeklyReport } from "./lib/audience-report.mjs";
import {
  deleteDraft, listNewsletters, previewNewsletter, saveNewsletter, sendTest, setPaused, startNewsletter, startNewsletterLoop, unsubscribeByToken,
} from "./lib/newsletters.mjs";
import { startMailboxWatch } from "./lib/mailbox-watch.mjs";
import { createSupportReplies, isTelegramWebhookAuthentic, keepTelegramWebhook } from "./lib/support-replies.mjs";
import {
  createAccount, findAccountByEmail, findAccountByEmailAny, findAccountById,
  updateAccount, updateAccountPasswordHash, activateAccount,
  serializeAccount,
  storeAuthToken, findAccountByToken, deleteAuthToken, renewAuthToken, deleteAccountTokens,
  getAccountSettings, updateAccountSettings,
  getRevision,
  createPasswordResetToken, consumePasswordResetToken,
  createEmailVerificationToken, consumeEmailVerificationToken,
  upsertStudent, getStudents, softDeleteStudent,
  appendSession, getSessions,
  upsertAccountTopic, getAccountTopics, softDeleteAccountTopic,
  getAccountTopicByTopicId, claimAccountTopic, setAccountFeatureFlags,
  assignAccountTopic, getAssignedAccountTopicIds, revokeAccountTopicAssignment,
  listAllAccounts, revokeAccountTopic, touchAccountSeen, recordHeartbeat,
  upsertStudentTopicLink, getStudentTopicLinks,
  upsertConceptProgress,
  upsertPushSubscription, getAllPushSubscriptions, removePushSubscription,
  getPhoto, migratePhotoData, extractAndStorePhoto, migrateStudentPeopleData,
  getAccountKvByPrefixes,
  incrementRevision,
  createMaterialsLead, findMaterialsLeadByToken,
} from "./lib/account-repository.mjs";
import {
  createPasswordHash, verifyPasswordHash,
} from "./lib/security.mjs";
import { writeJson, writeNoContent, readJsonBody, readRawBody, readFormBody, parseCookies, writeAudio, getBearerToken, getClientIp, applyCors } from "./lib/http.mjs";
import { createRateLimiter } from "./lib/rate-limit.mjs";
import {
  sendPasswordResetEmail, sendEmailVerificationEmail, sendPromoGrantEmail, sendPurchaseConfirmationEmail, sendSubscriptionStartedEmail,
  sendMaterialsLinkEmail, sendDeletionSurveyEmail, sendSupportReplyEmail, sendNewsletterEmail, setEmailBudget,
} from "./lib/mailer.mjs";
import { buildBootstrap } from "./lib/snapshot-builder.mjs";
import { sessionToApi, getSessionStatistics, restoreSessionHistory } from "./lib/session-statistics.mjs";
import { processSync } from "./lib/sync-processor.mjs";
import { configureWebPush, sendPushNotification } from "./lib/push.mjs";
import { isKnownUiLanguage, legalUiLanguages } from "../shared/ui-languages.mjs";
import {
  createOrder, getOrderByExternalId, getEntitlementForOrder, getActiveSubscriptionForAccount,
  hasActiveEntitlement, validatePromoCode, redeemFreeGrantCode,
  createPromoCode, listPromoCodes, recordCheckoutConsent, getCheckoutConsentForOrder,
} from "./lib/billing-repository.mjs";
import { PLAN_CATALOG, applyDiscount } from "./lib/billing-plans.mjs";
import {
  createCheckoutSession as createStripeCheckoutSession,
  verifyStripeWebhookSignature, parseStripeWebhookEvent,
} from "./lib/billing-providers/stripe.mjs";
import {
  createInvoice as createLavaTopInvoice,
  verifyLavaTopWebhookAuth, parseLavaTopWebhookEvent,
} from "./lib/billing-providers/lava-top.mjs";
import { processBillingEvent } from "./lib/billing-orchestrator.mjs";
import {
  verifyPaddleWebhookSignature, parsePaddleWebhookEvent, isPaddleConfiguredFor,
  createPaddleTransaction, createPaddlePortalSession, getPaddleSubscription, paddlePriceFor,
  resumePaddleSubscription, cancelPaddleSubscriptionAtPeriodEnd,
} from "./lib/billing-providers/paddle.mjs";
import {
  processPaddleEvent, getLatestProviderSubscriptionForAccount, getProviderSubscriptionSummary,
  reconcileProviderSubscriptions, applySubscriptionState, hasUsedSubscriptionTrial, subscriptionWithProvider,
  retireSandboxSubscriptions,
} from "./lib/billing-subscriptions.mjs";
import { gitSha } from "../scripts/git-sha.mjs";
import { pruneBackups, DEFAULT_KEEP as DEFAULT_BACKUP_KEEP } from "../scripts/railway-backup-loop.mjs";
import { prepareDeletion, confirmDeletion, blockAccount, restoreAccount, cancelScheduledErasure, archiveAccount, eraseAccount, eraseStudent } from "./lib/account-lifecycle.mjs";
import { reportError, trackEvent } from "./lib/observability.mjs";
import { startDeletionSurveyLoop, getDeletionSurveyStatus } from "./lib/deletion-survey.mjs";
import { DELETION_SURVEY_FROM, DELETION_SURVEY_REPLY_TO, SUPPORT_REPLY_FROM } from "./lib/config.mjs";

// ─── Init ──────────────────────────────────────────────────────────────────────

const BACKEND_DIR = path.dirname(fileURLToPath(import.meta.url));

// The backups share the Railway volume with the database: drop the old ones
// before the database is opened, so startup migrations have room even when
// the volume filled up (2026-10-19: "database or disk is full" at startup).
const BACKUP_KEEP = Number(process.env.BACKUP_KEEP || DEFAULT_BACKUP_KEEP);
if (process.env.RAILWAY_ENVIRONMENT) {
  try { pruneBackups({ dataDir: DATA_DIR, keep: BACKUP_KEEP }); } catch (err) { console.error("[backup] prune failed:", err); }
}

const db = getDb();

// Free Resend plan: count our own sends and pause email signups before the
// quota runs out (see lib/email-budget.mjs, docs/superpowers/specs/2026-09-26-*).
const emailBudget = createEmailBudget(db, { dailyCap: EMAIL_DAILY_CAP, signupCap: EMAIL_SIGNUP_CAP });
setEmailBudget(emailBudget);

let lastBudgetAlertAt = 0;
function signupPaused() {
  if (emailBudget.canStartSignup()) return false;
  if (Date.now() - lastBudgetAlertAt > 12 * 60 * 60 * 1000) {
    lastBudgetAlertAt = Date.now();
    reportError(new Error("email signup paused: daily budget reached"), { scope: "email_budget", used: emailBudget.used() });
  }
  return true;
}

migratePhotoData(db);
// The live Paddle account doesn't know sandbox subscriptions (see retireSandboxSubscriptions).
if (PADDLE_ENV === "production") {
  try {
    const n = retireSandboxSubscriptions(db);
    if (n) console.log(`[billing] retired ${n} sandbox subscription(s)`);
  } catch (err) { console.error("[billing] retiring sandbox subscriptions failed:", err); }
}
migrateStudentPeopleData(db);
// «Контрольные по математике» to everyone who has «Прописи» (owner, 2026-12-08): the same catalog flags as propis2.
try {
  const r = alignTopicSettingsOnce(db, { fromId: "propis2", toId: "math_tests", action: "align_with_propis2" });
  console.log(`[catalog] math_tests ← propis2: ${r.done ? `applied (propis2 override: ${r.from ?? "none"}; math_tests had: ${r.before ?? "none"})` : "already done"}`);
} catch (err) { console.error("[catalog] math_tests ← propis2 failed:", err); }

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  configureWebPush(VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBJECT);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hashToken(raw) {
  return createHash("sha256").update(raw).digest("hex");
}

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// A second copy of the sign-in token, out of reach of a browser that wipes the app's storage
// (docs/storage-resilience-plan.md). No request is ever authorized by it: only /auth/restore and
// /auth/logout read it, so the API itself stays header-only and immune to CSRF.
const SESSION_COOKIE = "mc_session";
function setSessionCookie(res, raw) {
  const secure = APP_BASE_URL.startsWith("https:") ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${raw}; HttpOnly; SameSite=Strict; Path=/api/auth; Max-Age=${raw ? TOKEN_TTL_MS / 1000 : 0}${secure}`);
}

function makeToken(accountId) {
  const raw = randomUUID();
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
  storeAuthToken(db, { tokenHash, accountId, expiresAt });
  return raw;
}

function requireAuth(req) {
  const raw = getBearerToken(req);
  if (!raw) throw { status: 401, message: "Missing token" };
  const account = findAccountByToken(db, hashToken(raw));
  if (!account) throw { status: 401, message: "Invalid or expired token" };
  return account;
}

function requireAdmin(req) {
  const raw = getBearerToken(req);
  const expected = createHash("sha256").update(ADMIN_TOKEN).digest();
  const received = createHash("sha256").update(raw ?? "").digest();
  if (!raw || !timingSafeEqual(expected, received)) {
    if (!checkAdminAttempt(getClientIp(req))) throw { status: 429, message: "Слишком много неверных попыток. Повторите вход через 15 минут." };
    throw { status: 403, message: "Admin access required" };
  }
}

// ─── Catalog helpers ─────────────────────────────────────────────────────────

const DECKS_DIR = path.join(DEPLOY_FRONTEND_DIR, "decks");

function loadBaseCatalog() {
  return JSON.parse(readFileSync(path.join(DECKS_DIR, "catalog.json"), "utf8"));
}
function loadCatalog() {
  return applyCatalogOverrides(db, loadBaseCatalog());
}

function getCatalogEntry(topicId) {
  const catalog = loadCatalog();
  return (catalog.decks ?? []).find((d) => d.id === topicId) ?? null;
}

if (process.env.RAILWAY_ENVIRONMENT_NAME === "production") {
  const entry = getCatalogEntry("word_problems");
  if (entry?.status === "individual" && entry.assignedOnly === true) {
    const { status, accountId } = assignWordProblemsPreview(db);
    const download = accountId ? (hasPaidAccess(accountId) ? "; download enabled" : "; entitlement required") : "";
    console.info(`[word-problems-preview] ${status}${download}`);
  }
}

function isGranted(source) {
  return ["free", "grant", "paid", "assigned"].includes(source);
}

function getTopicPublication(entry) {
  if (entry.status === "archived") return "archived";
  if (entry.hidden || entry.status === "hidden") return "hidden";
  return entry.status ?? "release";
}

function accountHasFeatureFlag(account, flag) {
  try {
    const flags = JSON.parse(account?.feature_flags ?? "[]");
    return Array.isArray(flags) && flags.includes(flag);
  } catch {
    return false;
  }
}

function isCatalogEntryVisible(entry, assignedTopicIds, hasCatalogAllAccess = false, accountId = null) {
  const publication = getTopicPublication(entry);
  if (publication === "archived") return false;
  // Personal trials marked assignedOnly require a current administrator assignment.
  if (publication === "individual" && entry.assignedOnly) {
    return accountId !== null && Boolean(db.prepare(`
      SELECT 1 FROM account_topic_assignments
      WHERE account_id = ? AND topic_id = ? AND assigned_as = 'individual' AND revoked_at IS NULL
    `).get(accountId, entry.id));
  }
  // The developer flag exposes the rest of the catalog, independently of billing.
  if (hasCatalogAllAccess || publication === "release") return true;
  if (publication === "hidden") return false;
  return assignedTopicIds.has(entry.id);
}

// ─── Resend verification rate limit ─────────────────────────────────────────
// Simple in-memory: max 3 resends per email per hour
const _resendLimiter = new Map();

function checkResendLimit(email) {
  const now = Date.now();
  const entry = _resendLimiter.get(email);
  if (!entry || now - entry.windowStart > 60 * 60 * 1000) {
    _resendLimiter.set(email, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= 3) return false;
  entry.count++;
  return true;
}

// ─── Rate limits (see lib/rate-limit.mjs for what these do and don't cover) ────
const HOUR_MS = 60 * 60 * 1000;
const checkRegisterLimit  = createRateLimiter({ max: 10, windowMs: HOUR_MS });        // per IP
const checkLoginLimit     = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 }); // per email, 15min
const checkForgotPwLimit  = createRateLimiter({ max: 5,  windowMs: HOUR_MS });        // per email
// Only failed admin credentials consume the limit. A scan must not lock the
// actual administrator out, and the panel's background refresh is not a login.
const checkAdminAttempt = createRateLimiter({ max: 20, windowMs: 15 * 60 * 1000 });
const checkPromoLimit     = createRateLimiter({ max: 20, windowMs: HOUR_MS });        // per account
const checkCheckoutLimit  = createRateLimiter({ max: 20, windowMs: HOUR_MS });        // per account
const checkWebhookLimit   = createRateLimiter({ max: 600, windowMs: 60 * 1000 });     // per provider, coarse flood guard
const checkMaterialsEmailLimit = createRateLimiter({ max: 5,  windowMs: HOUR_MS });   // per recipient email
const checkMaterialsIpLimit    = createRateLimiter({ max: 15, windowMs: HOUR_MS });   // per IP: no spraying other people's inboxes

// Email is the only way into a new account (login is blocked until the
// address is verified), so a failed send must be visible, not just logged.
// The Resend error message can echo the recipient, so it is not forwarded.
function reportEmailFailure(kind, err) {
  // Budget refusals are an expected state; signupPaused() already alerted.
  if (err?.code === "email_budget_exhausted") {
    trackEvent("email_send_failed", { kind, status: "budget" });
    return;
  }
  const status = err?.resendStatus ?? null;
  console.error(err);
  reportError(new Error(`email send failed (${kind}, status ${status ?? "network"})`), { scope: "email", kind, status });
  trackEvent("email_send_failed", { kind, status });
}

// Answers to "Как узнали о Mironium?" -- shared by email and Google signup.
const REFERRAL_SOURCES = ["instagram", "friend", "developer", "other"];

function rateLimited(res) {
  writeJson(res, 429, { error: "Too many requests, try again later" });
}

function requireDeployToken(req) {
  const token = getBearerToken(req);
  if (token !== DEPLOY_TOKEN) throw { status: 403, message: "Invalid deploy token" };
}

function sanitizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

// What a device says about its storage: its state once a day, and every wipe and restore.
async function handleStorageReport(req, res) {
  const account = requireAuth(req);
  recordStorageReport(db, {
    accountId: account.id, tokenHash: hashToken(getBearerToken(req)),
    device: parseDevice(req.headers["user-agent"]), report: await readJsonBody(req),
  });
  writeNoContent(res);
}

function parseDevice(ua) {
  if (!ua) return null;
  const s = ua.toLowerCase();
  if (s.includes("iphone"))                          return "iPhone";
  if (s.includes("ipad"))                            return "iPad";
  if (s.includes("android") && s.includes("mobile")) return "Android";
  if (s.includes("android"))                         return "Android tablet";
  if (s.includes("windows"))                         return "Windows";
  if (s.includes("macintosh") || s.includes("mac os x")) return "Mac";
  if (s.includes("linux"))                           return "Linux";
  return "Desktop";
}

function safeJson(value, fallback) {
  try { return JSON.parse(value ?? "null") ?? fallback; } catch { return fallback; }
}

function normalizeApiPath(pathname) {
  if (pathname === "/api") return "/";
  return pathname.startsWith("/api/") ? pathname.slice(4) : pathname;
}

function getLegacyPasswordHashesPath() {
  return process.env.MIROCARD_LEGACY_PASSWORD_HASHES_PATH ||
    path.join(DATA_DIR, "legacy-password-hashes.json");
}

function readLegacyPasswordHashes(strict = false) {
  const legacyPath = getLegacyPasswordHashesPath();
  if (!existsSync(legacyPath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(legacyPath, "utf8"));
    if (strict && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) throw new Error("Invalid legacy credential store");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (strict) throw err;
    return {};
  }
}

function getLegacyPasswordHashes(email) {
  const hashes = readLegacyPasswordHashes()[sanitizeEmail(email)];
  return Array.isArray(hashes) ? hashes.filter((hash) => typeof hash === "string") : [];
}

function clearLegacyPasswordHashes(email, strict = false) {
  const legacyPath = getLegacyPasswordHashesPath();
  if (!existsSync(legacyPath)) return;
  const legacy = readLegacyPasswordHashes(strict);
  const key = sanitizeEmail(email);
  if (!(key in legacy)) return;
  delete legacy[key];
  try {
    writeFileSync(legacyPath, `${JSON.stringify(legacy, null, 2)}\n`);
  } catch (err) {
    if (strict) throw err;
    console.error("Failed to clear legacy password hashes:", err);
  }
}

function serializeStudent(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    comment: row.comment,
    primaryLanguage: row.primary_language,
    preferredLessonLanguage: row.preferred_lesson_language ?? null,
    rewardVideos: safeJson(row.reward_videos, []),
    rewardSettings: safeJson(row.reward_settings, {}),
    lessonFlow: safeJson(row.lesson_flow, {}),
    lessonFlowUpdatedAt: row.lesson_flow_updated_at ?? null,
    rewardSettingsUpdatedAt: row.reward_settings_updated_at ?? null,
    rewardVideoViews: safeJson(row.reward_video_views, {}),
    rewardVideosUpdatedAt: row.reward_videos_updated_at ?? null,
    closeAdults:  safeJson(row.close_adults, []),
    closeAdultsUpdatedAt: row.close_adults_updated_at ?? null,
    myPeople: safeJson(row.my_people, []),
    myPeopleUpdatedAt: row.my_people_updated_at ?? null,
    myPeopleProfile: safeJson(row.my_people_profile, {}),
    myPeopleProfileUpdatedAt: row.my_people_profile_updated_at ?? null,
    healthDataConsent: !!row.health_data_consent,
    healthDataConsentAt: row.health_data_consent_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? null,
  };
}

// ─── Auth handlers ─────────────────────────────────────────────────────────────

async function handleRegister(req, res) {
  if (!checkRegisterLimit(getClientIp(req))) return rateLimited(res);
  // Before any account is created: an account whose verification email can't
  // be sent would be stuck in "pending".
  if (signupPaused()) return writeJson(res, 503, { error: "signup_paused_email_budget" });
  const body = await readJsonBody(req);
  const email = sanitizeEmail(body?.email);
  const password = String(body?.password || "");
  const firstName = String(body?.firstName || "").trim();
  const lastName = String(body?.lastName || "").trim();
  const role = String(body?.role || "");
  const referralSource = String(body?.referralSource || "");
  const consentPersonalData = body?.consentPersonalData === true;

  if (!email || !email.includes("@")) return writeJson(res, 400, { error: "Invalid email" });
  if (password.length < 8) return writeJson(res, 400, { error: "Password must be at least 8 characters" });
  if (!firstName) return writeJson(res, 400, { error: "First name is required" });
  if (!["parent", "specialist"].includes(role)) return writeJson(res, 400, { error: "Invalid role" });
  if (!REFERRAL_SOURCES.includes(referralSource)) return writeJson(res, 400, { error: "Invalid referral source" });
  if (!consentPersonalData) return writeJson(res, 400, { error: "Consent to personal data processing is required" });
  if (findAccountByEmailAny(db, email)) return writeJson(res, 409, { error: "Email already registered" });

  let account;
  try {
    account = createAccount(db, {
      email,
      passwordHash: createPasswordHash(password),
      notificationMethod: "email",
      firstName,
      lastName,
      role,
      referralSource,
      consentPersonalDataAt: new Date().toISOString(),
    });
  } catch (e) {
    if (String(e?.message).includes("UNIQUE constraint failed")) {
      return writeJson(res, 409, { error: "Email already registered" });
    }
    throw e;
  }

  // No free access at sign-up: the trial starts with the subscription, card
  // first (terms §6, docs/landing.md «Оплата»).
  // Always recorded: the signup form asked, so the one-time prompt is answered.
  setMarketingConsent(db, account.id, { optIn: body?.marketingOptIn === true, source: "register" });
  trackEvent("registration_completed", { role, referralSource, method: "email" });

  const rawToken = randomUUID();
  createEmailVerificationToken(db, { tokenHash: hashToken(rawToken), accountId: account.id });
  sendEmailVerificationEmail(account.email, rawToken).catch((err) => reportEmailFailure("verification", err));

  writeJson(res, 201, { message: "Check your email" });
}

async function handleLogin(req, res) {
  const body = await readJsonBody(req);
  const email = sanitizeEmail(body?.email);
  const password = String(body?.password || "");

  if (!checkLoginLimit(email || getClientIp(req))) return rateLimited(res);

  const anyAccount = email ? findAccountByEmailAny(db, email) : null;

  if (anyAccount?.status === "pending") {
    return writeJson(res, 403, { error: "email_not_verified" });
  }

  const account = anyAccount?.status === "active" ? anyAccount : null;
  let passwordMatches = account && verifyPasswordHash(password, account.password_hash);

  if (account && !passwordMatches) {
    const matchedLegacyPassword = getLegacyPasswordHashes(email).some((hash) =>
      verifyPasswordHash(password, hash)
    );
    if (matchedLegacyPassword) {
      updateAccountPasswordHash(db, account.id, createPasswordHash(password));
      passwordMatches = true;
    }
  }

  if (!account || !passwordMatches) {
    return writeJson(res, 401, { error: "Invalid email or password" });
  }

  clearLegacyPasswordHashes(email);

  const token = makeToken(account.id);
  const settings = getAccountSettings(db, account.id);

  writeJson(res, 200, {
    account: serializeAccount(account),
    settings,
    token,
  });
}

async function handleLogout(req, res) {
  for (const raw of [getBearerToken(req), parseCookies(req)[SESSION_COOKIE]]) {
    if (raw) deleteAuthToken(db, hashToken(raw));
  }
  setSessionCookie(res, "");
  writeNoContent(res);
}

// The app found its storage empty: 204 means "nobody was signed in here", the usual first visit.
async function handleRestoreSession(req, res) {
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin") return writeJson(res, 403, { error: "Same origin only" });
  const raw = parseCookies(req)[SESSION_COOKIE];
  if (!raw) return writeNoContent(res);
  const account = findAccountByToken(db, hashToken(raw));
  if (!account) {
    setSessionCookie(res, "");
    return writeNoContent(res);
  }
  writeJson(res, 200, { account: serializeAccount(account), token: raw });
}

async function handleForgotPassword(req, res) {
  const body = await readJsonBody(req);
  const email = sanitizeEmail(body?.email);

  if (!checkForgotPwLimit(email || getClientIp(req))) return rateLimited(res);
  if (!emailBudget.canSend()) return writeJson(res, 503, { error: "email_budget_exhausted" });

  const account = email ? findAccountByEmail(db, email) : null;
  if (account) {
    const rawToken = randomUUID();
    createPasswordResetToken(db, { tokenHash: hashToken(rawToken), accountId: account.id });
    sendPasswordResetEmail(account.email, rawToken).catch((err) => reportEmailFailure("password_reset", err));
  }

  writeJson(res, 200, { ok: true });
}

async function handleResetPassword(req, res) {
  const body = await readJsonBody(req);
  const rawToken = String(body?.token || "");
  const newPassword = String(body?.newPassword || "");

  if (newPassword.length < 8) return writeJson(res, 400, { error: "Password must be at least 8 characters" });

  const accountId = consumePasswordResetToken(db, hashToken(rawToken));
  if (!accountId) return writeJson(res, 400, { error: "Invalid or expired reset token" });

  updateAccountPasswordHash(db, accountId, createPasswordHash(newPassword));
  // Sign-ins no longer run out while in use, so a new password has to end the old ones.
  deleteAccountTokens(db, accountId);

  const account = findAccountById(db, accountId);
  clearLegacyPasswordHashes(account.email);
  const token = makeToken(account.id);
  const settings = getAccountSettings(db, account.id);

  writeJson(res, 200, {
    account: serializeAccount(account),
    settings,
    token,
  });
}

async function handleVerifyEmail(req, res) {
  const url = new URL(req.url, "http://localhost");
  const rawToken = url.searchParams.get("token") || "";

  if (!rawToken) return writeJson(res, 400, { error: "Missing token" });

  const accountId = consumeEmailVerificationToken(db, hashToken(rawToken));
  if (!accountId) return writeJson(res, 400, { error: "invalid_or_expired_token" });

  activateAccount(db, accountId);
  trackEvent("email_verified", {});
  const account = findAccountById(db, accountId);
  const token = makeToken(account.id);
  const settings = getAccountSettings(db, account.id);

  writeJson(res, 200, {
    account: serializeAccount(account),
    settings,
    token,
  });
}

// ─── Google sign-in ──────────────────────────────────────────────────────────
// Redirect mode: Google posts the ID token to /auth/google/callback, we answer
// with a short-lived one-time code in the URL, and the SPA exchanges it. A new
// person gets the "one more step" screen; the account is created only after
// personal-data consent (complete-signup). Google verifies the email, so none
// of this spends the daily email budget.
const GOOGLE_ERROR_CODES = new Set(["malformed", "bad_signature", "bad_issuer", "bad_audience", "expired", "email_unverified", "unknown_key"]);
const GOOGLE_SIGNUP_TTL_MS = 30 * 60 * 1000;

function googleRedirect(res, params, headers = {}) {
  res.writeHead(303, { Location: `/?${new URLSearchParams(params)}`, ...headers });
  res.end();
}

// Binds a one-time code to the browser that actually went through Google, so a
// ?google_code= link sent to someone else can't sign them into another account.
const GOOGLE_NONCE_COOKIE = "mc_google_nonce";
function newGoogleNonce() {
  const raw = randomBytes(24).toString("base64url");
  const secure = APP_BASE_URL.startsWith("https:") ? "; Secure" : "";
  return {
    hash: hashToken(raw),
    cookie: `${GOOGLE_NONCE_COOKIE}=${raw}; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=1800${secure}`,
  };
}
function nonceMatches(req, payload) {
  const raw = parseCookies(req)[GOOGLE_NONCE_COOKIE];
  return Boolean(raw && payload?.nonceHash && hashToken(raw) === payload.nonceHash);
}

function findAccountByGoogleSubject(sub) {
  return db.prepare(`
    SELECT a.* FROM account_identities i JOIN accounts a ON a.id = i.account_id
     WHERE i.provider = 'google' AND i.subject = ? AND a.status != 'deleted'
  `).get(sub) ?? null;
}

function linkGoogle(accountId, { sub, email }) {
  db.prepare("INSERT OR IGNORE INTO account_identities (provider, subject, account_id, email, created_at) VALUES ('google', ?, ?, ?, ?)")
    .run(sub, accountId, email, new Date().toISOString());
}

function loginPayload(accountId) {
  const account = findAccountById(db, accountId);
  return { account: serializeAccount(account), settings: getAccountSettings(db, accountId), token: makeToken(accountId) };
}

async function handleGoogleCallback(req, res) {
  if (!GOOGLE_CLIENT_ID) return googleRedirect(res, { google_error: "disabled" });
  const form = await readFormBody(req);
  // Google's double-submit cookie: the same random value in the body and in a cookie on our origin.
  if (!form.g_csrf_token || form.g_csrf_token !== parseCookies(req).g_csrf_token) {
    return googleRedirect(res, { google_error: "csrf" });
  }

  let id;
  try {
    id = await verifyGoogleIdToken(form.credential, { clientId: GOOGLE_CLIENT_ID, jwksUrl: GOOGLE_JWKS_URL });
  } catch (e) {
    return googleRedirect(res, { google_error: GOOGLE_ERROR_CODES.has(e.code) ? e.code : "failed" });
  }

  let account = findAccountByGoogleSubject(id.sub);
  if (!account) {
    // Google verified this address, so an *active* account with it is the same
    // person. A *pending* one was never verified — anyone could have registered
    // it with their own password — so it goes through the signup step instead
    // (see handleGoogleCompleteSignup), never straight in.
    const byEmail = findAccountByEmailAny(db, id.email);
    if (byEmail?.status === "active") {
      linkGoogle(byEmail.id, id);
      account = byEmail;
    }
  }
  const nonce = newGoogleNonce();
  const cookie = { "Set-Cookie": nonce.cookie };
  if (account) {
    trackEvent("login_completed", { method: "google" });
    const code = createOneTimeCode(db, { kind: "google_login", payload: { accountId: account.id, nonceHash: nonce.hash } });
    return googleRedirect(res, { google_code: code }, cookie);
  }
  const code = createOneTimeCode(db, { kind: "google_signup", payload: { ...id, nonceHash: nonce.hash }, ttlMs: GOOGLE_SIGNUP_TTL_MS });
  return googleRedirect(res, { google_code: code }, cookie);
}

async function handleGoogleExchange(req, res) {
  const body = await readJsonBody(req);
  const hit = consumeOneTimeCode(db, body?.code, null);
  if (!hit || !["google_login", "google_signup"].includes(hit.kind) || !nonceMatches(req, hit.payload)) {
    return writeJson(res, 400, { error: "invalid_or_expired_code" });
  }
  if (hit.kind === "google_login") {
    if (!findAccountById(db, hit.payload.accountId)) return writeJson(res, 400, { error: "invalid_or_expired_code" });
    return writeJson(res, 200, loginPayload(hit.payload.accountId));
  }
  // New person: the exchanged code is spent; hand out one for complete-signup.
  const { nonceHash: _nonce, ...identity } = hit.payload;
  const signupCode = createOneTimeCode(db, { kind: "google_signup_confirm", payload: identity, ttlMs: GOOGLE_SIGNUP_TTL_MS });
  writeJson(res, 200, {
    needsProfile: true, signupCode, email: hit.payload.email,
    firstName: hit.payload.givenName, lastName: hit.payload.familyName,
  });
}

function takeOverPendingAccount(account, { id, role, referralSource, marketingOptIn }) {
  const ts = new Date().toISOString();
  const firstName = id.givenName || id.email.split("@")[0];
  db.prepare(`
    UPDATE accounts
       SET password_hash = '', first_name = ?, last_name = ?, display_name = ?, role = ?, referral_source = ?,
           consent_personal_data_at = ?, updated_at = ?
     WHERE id = ?
  `).run(firstName, id.familyName, [firstName, id.familyName].filter(Boolean).join(" "), role, referralSource, ts, ts, account.id);
  for (const table of ["auth_tokens", "password_reset_tokens", "email_verification_tokens"]) {
    db.prepare(`DELETE FROM ${table} WHERE account_id = ?`).run(account.id);
  }
  clearLegacyPasswordHashes(account.email);
  activateAccount(db, account.id);
  setMarketingConsent(db, account.id, { optIn: marketingOptIn, source: "google_signup" });
  trackEvent("registration_completed", { role, referralSource, method: "google" });
}

async function handleGoogleCompleteSignup(req, res) {
  const body = await readJsonBody(req);
  const role = String(body?.role || "");
  const referralSource = String(body?.referralSource || "");
  // Validate before consuming the code, so a rejected attempt can be retried.
  if (!["parent", "specialist"].includes(role)) return writeJson(res, 400, { error: "Invalid role" });
  if (!REFERRAL_SOURCES.includes(referralSource)) return writeJson(res, 400, { error: "Invalid referral source" });
  if (body?.consentPersonalData !== true) return writeJson(res, 400, { error: "Consent to personal data processing is required" });

  const hit = consumeOneTimeCode(db, body?.signupCode, "google_signup_confirm");
  if (!hit) return writeJson(res, 400, { error: "invalid_or_expired_code" });
  const id = hit.payload;

  let account = findAccountByEmailAny(db, id.email);
  if (account && !["active", "pending"].includes(account.status)) return writeJson(res, 409, { error: "Account access is closed" });
  if (!account) {
    account = createAccount(db, {
      email: id.email,
      passwordHash: "", // Google-only: verifyPasswordHash("") is always false
      notificationMethod: "google",
      firstName: id.givenName || id.email.split("@")[0],
      lastName: id.familyName,
      role,
      referralSource,
      consentPersonalDataAt: new Date().toISOString(),
    });
    activateAccount(db, account.id);
    setMarketingConsent(db, account.id, { optIn: body?.marketingOptIn === true, source: "google_signup" });
    trackEvent("registration_completed", { role, referralSource, method: "google" });
  } else if (account.status === "pending") {
    // Never verified, so everything on it may come from someone else who typed
    // this address: the owner's answers replace it and the old password,
    // sessions and emailed links stop working.
    takeOverPendingAccount(account, { id, role, referralSource, marketingOptIn: body?.marketingOptIn === true });
  }
  linkGoogle(account.id, id);
  writeJson(res, 201, loginPayload(account.id));
}

async function handleSignupStatus(req, res) {
  writeJson(res, 200, {
    emailSignupOpen: emailBudget.canStartSignup(),
    google: GOOGLE_CLIENT_ID ? { clientId: GOOGLE_CLIENT_ID } : null,
    // Same gate as handleBillingCheckout: lets the subscription screen say
    // "оплата скоро" instead of sending people into a guaranteed 503.
    checkoutEnabled: LEGAL_DOCS_VERSION !== "draft",
    // Paddle subscriptions (docs/monetization-eu-plan.md): what the
    // subscription screen offers once paid plans are back.
    paddle: { enabled: isPaddleCheckoutOpen(), environment: PADDLE_ENV },
  });
}

async function handleResendVerification(req, res) {
  const body = await readJsonBody(req);
  const email = sanitizeEmail(body?.email);

  if (!email || !checkResendLimit(email)) {
    return writeJson(res, 200, { message: "ok" });
  }
  if (!emailBudget.canSend()) return writeJson(res, 503, { error: "email_budget_exhausted" });

  const account = findAccountByEmailAny(db, email);
  if (account?.status === "pending") {
    // Deliberately does not invalidate tokens from earlier sends: a user
    // who resent out of impatience and then opens an older email should
    // still be able to use that link, not hit "invalid or expired" on a
    // token that's only a few minutes old.
    const rawToken = randomUUID();
    createEmailVerificationToken(db, { tokenHash: hashToken(rawToken), accountId: account.id });
    sendEmailVerificationEmail(account.email, rawToken).catch((err) => reportEmailFailure("verification", err));
  }

  writeJson(res, 200, { message: "ok" });
}

// ─── Account handlers ──────────────────────────────────────────────────────────

async function handlePatchMarketing(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  setMarketingConsent(db, account.id, { optIn: body?.optIn === true, source: String(body?.source || "") });
  writeJson(res, 200, { account: serializeAccount(findAccountById(db, account.id)) });
}

async function handlePatchAccount(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);

  const firstName = body?.firstName !== undefined ? String(body.firstName).trim() : undefined;
  const lastName = body?.lastName !== undefined ? String(body.lastName).trim() : undefined;
  const role = body?.role !== undefined ? String(body.role) : undefined;

  if (firstName === "") return writeJson(res, 400, { error: "First name is required" });
  if (role !== undefined && !["parent", "specialist"].includes(role)) {
    return writeJson(res, 400, { error: "Invalid role" });
  }

  updateAccount(db, account.id, { firstName, lastName, role });
  const updated = findAccountById(db, account.id);
  writeJson(res, 200, serializeAccount(updated));
}

async function handleChangePassword(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  const currentPassword = String(body?.currentPassword || "");
  const newPassword = String(body?.newPassword || "");

  if (!verifyPasswordHash(currentPassword, account.password_hash)) {
    return writeJson(res, 400, { error: "Current password is incorrect" });
  }
  if (newPassword.length < 8) {
    return writeJson(res, 400, { error: "New password must be at least 8 characters" });
  }

  updateAccountPasswordHash(db, account.id, createPasswordHash(newPassword));
  deleteAccountTokens(db, account.id, hashToken(getBearerToken(req)));
  clearLegacyPasswordHashes(account.email);
  writeJson(res, 200, { ok: true });
}

async function handleDeleteAccount(req, res) {
  const account = requireAuth(req);
  await stopRenewingSubscriptionBeforeDeletion(account.id);
  archiveAccount(db, account.id, "self");
  setSessionCookie(res, "");
  writeNoContent(res);
}

async function handlePatchSettings(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  const allowed = {
    uiLanguage: "ui_language", cardLanguage: "card_language",
    adultPinHash: "adult_pin_hash",
    pushAppUpdates: "push_app_updates",
    pushTopicUpdates: "push_topic_updates",
    pushReminders: "push_reminders",
  };
  const patch = {};
  // Language writes use an account-scoped operation and server revision.
  // Keep old clients compatible while refusing invalid language codes.
  if (("uiLanguage" in body && !isKnownUiLanguage(body.uiLanguage)) ||
      ("cardLanguage" in body && !isLessonLanguage(body.cardLanguage))) {
    return writeJson(res, 400, { error: "Invalid language preference" });
  }
  for (const [key, col] of Object.entries(allowed)) {
    if (key in body) patch[col] = body[key];
  }
  updateAccountSettings(db, account.id, patch);
  writeJson(res, 200, getAccountSettings(db, account.id));
}

async function handlePatchLanguages(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  try {
    writeJson(res, 200, patchAccountLanguages(db, account.id, body));
  } catch (error) {
    if (error.status === 400) return writeJson(res, 400, { error: error.message });
    throw error;
  }
}

async function handleHeartbeat(req, res) {
  requireAuth(req);
  const raw = getBearerToken(req);
  const body = await readJsonBody(req);
  const device = parseDevice(req.headers["user-agent"]);
  const topicId = typeof body?.topicId === "string" ? body.topicId || null : null;
  recordHeartbeat(db, hashToken(raw), {
    device,
    topicId,
    screen: typeof body?.screen === "string" ? body.screen.slice(0, 60) : null,
    version: typeof body?.version === "string" ? body.version.slice(0, 30) : null,
  });
  writeNoContent(res);
}

// A device reports how long a deck install took, stage by stage; it lands in the
// service log as one line ("[deck-install] …") — nothing is stored. Added after a deck
// took over a minute to install on a tablet while the server sent it in 0.1 s (2026-11-29).
const DECK_INSTALL_STAGES = ["response", "download", "openDb", "unzipIndex", "manifest", "extract", "prepare", "dbWrite", "total", "files"];
async function handleDeckInstallTiming(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  const id = (v) => (typeof v === "string" ? v.replace(/[^\w.-]/g, "").slice(0, 60) : null);
  const num = (v) => (Number.isFinite(v) ? Math.min(1e7, Math.max(0, Math.round(v))) : null);
  const timings = {};
  for (const key of DECK_INSTALL_STAGES) {
    const value = num(body?.timings?.[key]);
    if (value !== null) timings[key] = value;
  }
  console.log(`[deck-install] ${JSON.stringify({
    account: account.id,
    topic: id(body?.topicId),
    version: id(body?.version),
    bytes: num(body?.bytes),
    background: body?.background === true,
    device: parseDevice(req.headers["user-agent"]),
    ms: timings,
  })}`);
  writeNoContent(res);
}

async function handleBootstrap(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const since = Number(url.searchParams.get("since") || 0);
  touchAccountSeen(db, account.id);
  // Every way of signing in and every start of the app come through here.
  const raw = getBearerToken(req);
  renewAuthToken(db, hashToken(raw), new Date(Date.now() + TOKEN_TTL_MS).toISOString());
  setSessionCookie(res, raw);
  const archivedTopicIds = (loadCatalog().decks ?? []).filter(d => getTopicPublication(d) === "archived").map(d => d.id);
  writeJson(res, 200, { ...buildBootstrap(db, account.id, since), archivedTopicIds });
}

async function handleGetAccountKv(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const prefixes = url.searchParams.getAll("prefix");
  const items = getAccountKvByPrefixes(db, account.id, prefixes);
  writeJson(res, 200, { kv: items });
}

// ─── Student handlers ──────────────────────────────────────────────────────────

async function handleGetStudents(req, res) {
  const account = requireAuth(req);
  writeJson(res, 200, getStudents(db, account.id).map(serializeStudent));
}

async function handleUpsertStudent(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  const id = body?.id || randomUUID();

  if (!body?.name?.trim()) return writeJson(res, 400, { error: "name is required" });

  upsertStudent(db, account.id, {
    id,
    name: String(body.name).trim(),
    comment: String(body.comment ?? ""),
    primaryLanguage: body.primaryLanguage,
    lessonFlow: body.lessonFlow,
    preferredLessonLanguage: body.preferredLessonLanguage,
    rewardVideos: Array.isArray(body.rewardVideos)
      ? body.rewardVideos
          .map((item) => {
            if (!item) return null;
            if (typeof item === "object" && item.url) return item;
            const s = String(item).trim();
            return s || null;
          })
          .filter(Boolean)
      : [],
    closeAdults: Array.isArray(body.closeAdults)
      ? body.closeAdults.filter((a) => a && typeof a === "object" && a.id && a.name)
      : [],
    healthDataConsent: body.healthDataConsent === true,
    healthDataConsentAt: body.healthDataConsent === true ? (body.healthDataConsentAt || null) : null,
  });

  writeJson(res, 200, serializeStudent(getStudents(db, account.id).find((s) => s.id === id)));
}

async function handleDeleteStudent(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const studentId = url.pathname.split("/").at(-1);
  softDeleteStudent(db, account.id, studentId);
  writeNoContent(res);
}

// ─── Session handlers ──────────────────────────────────────────────────────────

async function handleGetStatistics(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const studentId = url.searchParams.get("studentId");
  const topicId = url.searchParams.get("topicId");
  const since = url.searchParams.get("since");
  const until = url.searchParams.get("until");
  const timeZone = url.searchParams.get("timeZone") || "UTC";
  try { new Intl.DateTimeFormat("en", { timeZone }); } catch { return writeJson(res, 400, { error: "invalid_statistics_filters" }); }
  if (!studentId || [since, until].some(value => value && !Number.isFinite(Date.parse(value))) || (since && until && Date.parse(since) >= Date.parse(until))) return writeJson(res, 400, { error: "invalid_statistics_filters" });
  const report = getSessionStatistics(db, account.id, { studentId, topicId, since, until, timeZone });
  writeJson(res, 200, report);
}

async function handleRestoreStatistics(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  if (!Array.isArray(body?.sessions) || body.sessions.length > 100) return writeJson(res, 400, { error: "invalid_history_batch" });
  writeJson(res, 200, restoreSessionHistory(db, account.id, body.sessions));
}

async function handleGetSessions(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const studentId = url.searchParams.get("studentId");
  const limit = Math.min(200, Number(url.searchParams.get("limit") || 50));
  const before = url.searchParams.get("before") || null;
  const rows = getSessions(db, account.id, { studentId, limit, before });
  writeJson(res, 200, rows.map(sessionToApi));
}

async function handleAppendSession(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  if (!body?.id || !body?.studentId || !body?.topicId) {
    return writeJson(res, 400, { error: "id, studentId, topicId required" });
  }
  appendSession(db, account.id, body);
  writeJson(res, 201, { ok: true });
}

// ─── Topic handlers ───────────────────────────────────────────────────────────

async function handleGetTopics(req, res) {
  const account = requireAuth(req);
  writeJson(res, 200, getAccountTopics(db, account.id).filter(t => getCatalogEntry(t.topicId)?.status !== "archived"));
}

// Topics anyone can download without an active subscription — the
// marketing "free core" hook from the landing page. Empty until product
// decides which specific topics stay free; add topic ids here later.
export const FREE_TOPIC_IDS = [];

// The one gate for paid catalog decks: an active entitlement, or no paywall
// at all while paid plans are paused (PAYWALL_ENFORCED off).
function hasPaidAccess(accountId) {
  return !PAYWALL_ENFORCED || hasActiveEntitlement(db, accountId);
}

async function handleAcquireTopic(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  if (!body?.topicId || !body?.topicVersion) {
    return writeJson(res, 400, { error: "topicId, topicVersion required" });
  }
  const entry = getCatalogEntry(body.topicId);
  if (getTopicPublication(entry ?? {}) === "archived"
    || (entry?.assignedOnly && !isCatalogEntryVisible(entry, new Set(), false, account.id))) {
    return writeJson(res, 404, { error: "Deck not available for this account" });
  }
  if (!FREE_TOPIC_IDS.includes(body.topicId) && !hasPaidAccess(account.id)) {
    return writeJson(res, 402, { error: "Subscription required" });
  }
  upsertAccountTopic(db, account.id, {
    id: randomUUID(),
    topicId: body.topicId,
    topicVersion: body.topicVersion,
    source: body.source ?? "download",
  });
  writeJson(res, 200, { ok: true });
}

async function handleDeleteTopic(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const id = url.pathname.split("/").at(-1);
  softDeleteAccountTopic(db, account.id, id);
  writeNoContent(res);
}

// ─── Decks catalog + claim + download ────────────────────────────────────────

// The ZIP's size, so «Загрузить все» can say how much it is going to download.
function withDownloadSize(entry) {
  if (!/^\.\/decks\/[\w.-]+\.zip$/.test(entry.url ?? "")) return entry;
  try { return { ...entry, bytes: statSync(path.join(DECKS_DIR, path.basename(entry.url))).size }; }
  catch { return entry; }
}

async function handleGetDecksCatalog(req, res) {
  // Auth is optional here on purpose: local-mode / logged-out visitors need
  // to see the free catalog too. What must never happen regardless of auth
  // state is a paid entry's static `url` leaking out of this response --
  // that URL is a direct, unauthenticated path to the ZIP (see
  // handleDownloadDeck / trySpaFallback), so paid downloads must always go
  // through the entitlement-checked /decks/:id/download endpoint instead.
  let accountId = null;
  let assignedTopicIds = new Set();
  let hasCatalogAllAccess = false;
  try {
    const account = requireAuth(req);
    accountId = account.id;
    assignedTopicIds = new Set(getAssignedAccountTopicIds(db, account.id));
    hasCatalogAllAccess = accountHasFeatureFlag(account, "catalog_all_access");
  } catch {
    // anonymous caller — sees the public release catalog only
  }
  const catalog = loadCatalog();
  const decks = (catalog.decks ?? [])
    .flatMap((d) => {
      if (!isCatalogEntryVisible(d, assignedTopicIds, hasCatalogAllAccess, accountId)) {
        // A beta topic the caller can't open is still listed, as a "coming soon"
        // teaser: no download URL, and claim/download keep refusing it (they
        // check isCatalogEntryVisible, not this listing).
        if (getTopicPublication(d) !== "beta") return [];
        return [{ ...withoutDownloadUrls(d), comingSoon: true }];
      }
      const sized = withDownloadSize(d);
      return [(d.access ?? "free") === "free" ? sized : withoutDownloadUrls(sized)];
    });
  const archivedTopicIds = (catalog.decks ?? []).filter(d => getTopicPublication(d) === "archived").map(d => d.id);
  writeJson(res, 200, { ...catalog, decks, archivedTopicIds });
}

async function handleClaimDeck(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  // req.url still carries the /api prefix here (only the router's local `p`
  // is normalized) — normalize before splitting or index [2] lands on
  // "decks" instead of the topic id. Pre-existing bug, never triggered
  // before because no catalog entry had ever used access:"paid".
  const topicId = normalizeApiPath(url.pathname).split("/")[2];

  const entry = getCatalogEntry(topicId);
  if (!entry) return writeJson(res, 404, { error: "Deck not found in catalog" });
  const assignedTopicIds = new Set(getAssignedAccountTopicIds(db, account.id));
  const hasCatalogAllAccess = accountHasFeatureFlag(account, "catalog_all_access");
  if (!isCatalogEntryVisible(entry, assignedTopicIds, hasCatalogAllAccess, account.id)) {
    return writeJson(res, 404, { error: "Deck not available for this account" });
  }

  const access = entry.access ?? "free";
  const existing = getAccountTopicByTopicId(db, account.id, topicId);

  if (existing && isGranted(existing.source)) {
    // A previous "paid" claim only stays granted while the entitlement that
    // earned it is still active -- otherwise this would keep telling the
    // client "granted" forever even after the subscription/trial/promo
    // period that justified it has expired. Any paid catalog deck, including
    // a beta or individual assignment, follows the same subscription rule.
    if (access === "free" || hasPaidAccess(account.id)) {
      return writeJson(res, 200, { status: "granted", topicId });
    }
    return writeJson(res, 200, { status: "locked", topicId });
  }
  if (existing && existing.source === "request") {
    return writeJson(res, 200, { status: "pending", topicId });
  }

  if (access === "free") {
    claimAccountTopic(db, account.id, { topicId, topicVersion: entry.version, source: "free" });
    return writeJson(res, 200, { status: "granted", topicId });
  }

  // paid — automatic grant for an entitled account, otherwise the caller
  // needs to subscribe. Replaces the older manual-approval "request" flow,
  // which was never exercised by any live catalog entry.
  if (hasPaidAccess(account.id)) {
    const source = getTopicPublication(entry) === "individual" ? "assigned" : "paid";
    claimAccountTopic(db, account.id, { topicId, topicVersion: entry.version, source });
    return writeJson(res, 200, { status: "granted", topicId });
  }
  return writeJson(res, 200, { status: "locked", topicId });
}

async function handleDownloadDeck(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const topicId = normalizeApiPath(url.pathname).split("/")[2];

  const entry = getCatalogEntry(topicId);
  if (!entry) return writeJson(res, 404, { error: "Deck not found" });
  const assignedTopicIds = new Set(getAssignedAccountTopicIds(db, account.id));
  const hasCatalogAllAccess = accountHasFeatureFlag(account, "catalog_all_access");
  if (!isCatalogEntryVisible(entry, assignedTopicIds, hasCatalogAllAccess, account.id)) {
    return writeJson(res, 403, { error: "Deck not available for this account" });
  }

  const row = getAccountTopicByTopicId(db, account.id, topicId);
  if (!row || !isGranted(row.source)) {
    return writeJson(res, 403, { error: "No access to this deck" });
  }
  // A paid catalog deck is downloadable only while the entitlement is
  // active. Assignment affects visibility; it never becomes a separate,
  // permanent entitlement to a beta or individual topic.
  if ((entry.access ?? "free") !== "free" && !hasPaidAccess(account.id)) {
    return writeJson(res, 403, { error: "Entitlement expired" });
  }

  // entry.url is like "./decks/foo_v1.0.zip" — resolve relative to DECKS_DIR parent
  const part = url.searchParams.get("part");
  const language = url.searchParams.get("language");
  const artifact = !part ? { url: entry.url }
    : part === "core" ? entry.languageDownload?.core
      : part === "language" && Object.hasOwn(entry.languageDownload?.languages ?? {}, language) ? entry.languageDownload.languages[language] : null;
  if (!artifact?.url || !/^\.\/decks\/[\w./-]+\.zip$/.test(artifact.url) || artifact.url.split("/").some((segment) => segment === "..")) return writeJson(res, 404, { error: "Deck part not found" });
  const zipRelPath = artifact.url.replace(/^\.\/decks\//, "");
  const zipPath = path.join(DECKS_DIR, zipRelPath);

  if (!existsSync(zipPath)) return writeJson(res, 404, { error: "Deck file not found" });

  const stat = statSync(zipPath);
  res.writeHead(200, {
    "Content-Type": "application/zip",
    "Content-Length": stat.size,
    "Content-Disposition": `attachment; filename="${path.basename(zipPath)}"`,
    // This endpoint's URL does not contain the deck version. Its response
    // must not outlive a catalog update and conceal a newer ZIP.
    "Cache-Control": "no-store",
  });
  createReadStream(zipPath).pipe(res);
}

// ─── Materials (free PDF library on the landing page) ──────────────────────────
// The landing asks for an email, we mail a 30-day download link. The PDFs and
// their catalog live in backend/materials/.

const MATERIALS_DIR = path.join(BACKEND_DIR, "materials");

function loadMaterialsCatalog() {
  return JSON.parse(readFileSync(path.join(MATERIALS_DIR, "catalog.json"), "utf8")).materials ?? [];
}

function getMaterialEntry(materialId) {
  return loadMaterialsCatalog().find((m) => m.id === materialId) ?? null;
}

async function handleGetMaterialsCatalog(req, res) {
  const materials = loadMaterialsCatalog().map(({ id, title, description, category }) => (
    { id, title, description, category }
  ));
  writeJson(res, 200, { materials });
}

async function handleRequestMaterial(req, res) {
  const body = await readJsonBody(req);
  const email = sanitizeEmail(body?.email);
  const materialId = String(body?.materialId || "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return writeJson(res, 400, { error: "Valid email is required" });

  const material = getMaterialEntry(materialId);
  if (!material) return writeJson(res, 404, { error: "Material not found" });

  if (!checkMaterialsIpLimit(getClientIp(req)) || !checkMaterialsEmailLimit(email)) return rateLimited(res);
  if (emailBudget.used() >= EMAIL_MATERIALS_CAP) return writeJson(res, 503, { error: "email_budget_exhausted" });

  const rawToken = randomUUID();
  createMaterialsLead(db, { email, materialId, tokenHash: hashToken(rawToken) });
  sendMaterialsLinkEmail(email, material, rawToken).catch((err) => reportEmailFailure("materials_link", err));

  writeJson(res, 200, { ok: true });
}

async function handleDownloadMaterial(req, res) {
  const url = new URL(req.url, "http://localhost");
  const rawToken = url.searchParams.get("token") || "";
  if (!rawToken) return writeJson(res, 400, { error: "Missing token" });

  const lead = findMaterialsLeadByToken(db, hashToken(rawToken));
  if (!lead) return writeJson(res, 400, { error: "invalid_or_expired_token" });

  const material = getMaterialEntry(lead.material_id);
  if (!material) return writeJson(res, 404, { error: "Material not found" });

  const filePath = path.join(MATERIALS_DIR, material.file);
  if (!existsSync(filePath)) return writeJson(res, 404, { error: "File not found" });

  const stat = statSync(filePath);
  res.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Length": stat.size,
    "Content-Disposition": `inline; filename="${path.basename(filePath)}"`,
    "Cache-Control": "private, max-age=3600",
  });
  createReadStream(filePath).pipe(res);
}

// ─── Admin ────────────────────────────────────────────────────────────────────

const getAudienceSummary = createAudienceSummary(db);

// ─── Newsletters (lib/newsletters.mjs) ───────────────────────────────────────

const NEWSLETTER_TEST_TO = process.env.NEWSLETTER_TEST_TO || DELETION_SURVEY_REPLY_TO;
const sendNewsletter = (mail, key) => sendNewsletterEmail({ ...mail, from: NEWSLETTER_FROM }, key);

async function handleAdminNewsletters(req, res, id, action) {
  requireAdmin(req);
  const list = () => listNewsletters(db, { perDay: NEWSLETTER_DAILY_CAP, testTo: NEWSLETTER_TEST_TO });
  if (req.method === "GET" && !id) return writeJson(res, 200, list());
  if (req.method !== "POST") return writeJson(res, 404, { error: "Not found" });
  const body = await readJsonBody(req) ?? {};
  if (id === "preview") return writeJson(res, 200, previewNewsletter(body, { baseUrl: APP_BASE_URL }));
  if (!id) return writeJson(res, 200, { id: saveNewsletter(db, body).id });
  if (action === "test") {
    try {
      await sendTest(db, id, { send: sendNewsletter, to: NEWSLETTER_TEST_TO, baseUrl: APP_BASE_URL });
    } catch (err) {
      if (err?.status) throw err;
      reportEmailFailure("newsletter_test", err);
      return writeJson(res, 502, { error: "Пробное письмо не ушло: почтовая служба не приняла его или исчерпан дневной лимит." });
    }
  } else if (action === "send") {
    if (body.confirmed !== true) return writeJson(res, 400, { error: "Подтвердите отправку." });
    startNewsletter(db, id, { expected: Number(body.expected) });
  } else if (action === "pause" || action === "resume") setPaused(db, id, action === "pause");
  else if (action === "delete") deleteDraft(db, id);
  else return writeJson(res, 404, { error: "Not found" });
  writeJson(res, 200, list());
}

// GET only shows a button: mail filters open every link in a letter. POST unsubscribes; mail apps send it themselves (RFC 8058).
async function handleNewsletterUnsubscribe(req, res) {
  const token = new URL(req.url, "http://localhost").searchParams.get("t") ?? "";
  const known = /^[\w-]{20,60}$/.test(token);
  const done = req.method === "POST" && known && unsubscribeByToken(db, token);
  const content = done
    ? "<h1>Вы отписались</h1><p>Писем с новостями больше не будет. Аккаунт и занятия остались как были. Подписаться снова можно в приложении, в разделе «Аккаунт».</p>"
    : req.method === "GET" && known
      ? `<h1>Отписаться от новостей Mironium?</h1><p>Письма о входе и оплате продолжат приходить, это служебные письма.</p><form method="post" action="?t=${token}"><button>Отписаться</button></form>`
      : "<h1>Ссылка не сработала</h1><p>Откройте её ещё раз из письма или напишите на hello@mironium.com, мы отпишем вас сами.</p>";
  res.writeHead(done || (req.method === "GET" && known) ? 200 : 400, {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
  });
  res.end(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mironium</title><style>body{margin:0;background:#f7f1e7;color:#263131;font:18px/1.6 Nunito,"Segoe UI",Arial,sans-serif}main{max-width:520px;margin:12vh auto;padding:0 24px}h1{font-size:26px;line-height:1.3}button{font:700 18px/1.2 inherit;font-size:18px;color:#fff;background:#2a6b60;border:0;border-radius:12px;padding:16px 28px;cursor:pointer}</style></head><body><main>${content}</main></body></html>`);
}

async function handleAdminSetFlags(req, res) {
  requireAdmin(req);
  const body = await readJsonBody(req);
  if (!body?.email || !Array.isArray(body.flags)) {
    return writeJson(res, 400, { error: "email and flags[] required" });
  }
  const account = findAccountByEmailAny(db, body.email);
  if (!account) return writeJson(res, 404, { error: "Account not found" });
  if (!["active", "pending"].includes(account.status)) return writeJson(res, 409, { error: "Account is not editable" });
  setAccountFeatureFlags(db, account.id, body.flags);
  writeJson(res, 200, { ok: true, email: account.email, flags: body.flags });
}

async function handleAdminGrant(req, res) {
  requireAdmin(req);
  const body = await readJsonBody(req);
  if (!body?.email || !body?.topicId) {
    return writeJson(res, 400, { error: "email and topicId required" });
  }
  const account = findAccountByEmailAny(db, body.email);
  if (!account) return writeJson(res, 404, { error: "Account not found" });
  if (!["active", "pending"].includes(account.status)) return writeJson(res, 409, { error: "Account is not editable" });

  const entry = getCatalogEntry(body.topicId);
  if (!entry) return writeJson(res, 404, { error: "Deck not found in catalog" });
  const publication = getTopicPublication(entry);
  if (!["beta", "individual"].includes(publication)) {
    return writeJson(res, 409, { error: "Only beta or individual topics can be assigned" });
  }
  assignAccountTopic(db, account.id, { topicId: entry.id, assignedAs: publication });
  writeJson(res, 200, { ok: true, email: account.email, topicId: entry.id, publication });
}

async function handleAdminVerifyAccount(req, res) {
  requireAdmin(req);
  const body = await readJsonBody(req);
  if (!body?.email) return writeJson(res, 400, { error: "email required" });
  const account = findAccountByEmailAny(db, body.email);
  if (!account) return writeJson(res, 404, { error: "Account not found" });
  if (!["active", "pending"].includes(account.status)) return writeJson(res, 409, { error: "Account is not editable" });
  if (account.status !== "active") activateAccount(db, account.id);
  writeJson(res, 200, { ok: true, email: account.email, status: "active" });
}

async function handleAdminListAccounts(req, res) {
  requireAdmin(req);
  writeJson(res, 200, listAllAccounts(db).map(account => ({
    ...account,
    subscription: getActiveSubscriptionForAccount(db, account.id),
    studentCount: db.prepare("SELECT COUNT(*) AS n FROM students WHERE account_id = ?").get(account.id).n,
    lifecycle: db.prepare("SELECT * FROM account_lifecycle WHERE account_id = ?").get(account.id) ?? null,
    adminEvents: db.prepare("SELECT action, actor, reason, details_json AS details, created_at AS createdAt FROM admin_account_events WHERE account_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10").all(account.id),
  })));
}

async function handleAdminCatalog(req, res) {
  requireAdmin(req);
  // Administration needs the complete catalog, including individually assigned
  // topics. Do not rely on the public catalog filtered for an ordinary account.
  writeJson(res, 200, { decks: (loadCatalog().decks ?? []).map(entry => ({
    id: entry.id, title: entry.title, publication: getTopicPublication(entry),
  })) });
}

async function handleAdminGetAccountSessions(req, res, accountId) {
  requireAdmin(req);
  const rows = getSessions(db, accountId, { limit: 30 });
  writeJson(res, 200, rows.map((s) => ({
    id: s.id,
    studentId: s.student_id,
    topicId: s.topic_id,
    mode: s.mode,
    startedAt: s.started_at,
    completedAt: s.completed_at,
    correctCount: s.correct_count,
    incorrectCount: s.incorrect_count,
    activeDurationMs: s.active_duration_ms,
    elapsedDurationMs: s.elapsed_duration_ms,
    percentCorrect: s.percent_correct,
  })));
}

async function handleAdminLifecycle(req, res, accountId, operation) {
  requireAdmin(req);
  const body = await readJsonBody(req) ?? {};
  if (operation === "erase") {
    if (body.confirmed !== true) throw {status:400,message:"Подтвердите удаление навсегда."};
    await stopRenewingSubscriptionBeforeDeletion(accountId);
    return writeJson(res, 200, eraseAccount(db, accountId));
  }
  if (body.action === "archive") {
    if (body.confirmed !== true) throw {status:400,message:"Подтвердите перенос в удалённые."};
    await stopRenewingSubscriptionBeforeDeletion(accountId);
    return writeJson(res, 200, archiveAccount(db, accountId));
  }
  if (operation === "deletion-preview") return writeJson(res, 200, prepareDeletion(db, accountId, body.mode));
  if (operation === "delete") {
    await stopRenewingSubscriptionBeforeDeletion(accountId);
    return writeJson(res, 200, confirmDeletion(db, accountId, body));
  }
  if (body.action === "block") return writeJson(res, 200, blockAccount(db, accountId, body.reason));
  if (!["unblock", "restore"].includes(body.action)) return writeJson(res, 400, { error: "Неизвестное действие с аккаунтом." });
  return writeJson(res, 200, restoreAccount(db, accountId, body.action, body.reason));
}

async function handleAdminRevoke(req, res) {
  requireAdmin(req);
  const body = await readJsonBody(req);
  if (!body?.email || !body?.topicId) {
    return writeJson(res, 400, { error: "email and topicId required" });
  }
  const account = findAccountByEmailAny(db, body.email);
  if (!account) return writeJson(res, 404, { error: "Account not found" });
  if (!["active", "pending"].includes(account.status)) return writeJson(res, 409, { error: "Account is not editable" });
  revokeAccountTopicAssignment(db, account.id, body.topicId);
  revokeAccountTopic(db, account.id, body.topicId);
  writeJson(res, 200, { ok: true });
}

async function handleAdminListPromoCodes(req, res) {
  requireAdmin(req);
  writeJson(res, 200, listPromoCodes(db));
}

async function handleAdminCreatePromoCode(req, res) {
  requireAdmin(req);
  const body = await readJsonBody(req);
  if (typeof body?.code !== "string" || !body.code.trim() || body.code.trim().length > 80
    || !["percent_off", "fixed_off", "free_grant"].includes(body.kind)) {
    return writeJson(res, 400, { error: "Укажите код (до 80 символов) и допустимый тип промокода." });
  }
  const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
  if ((body.kind === "percent_off" && (!positiveInteger(body.value) || body.value > 100))
    || (body.kind === "fixed_off" && (!positiveInteger(body.value) || !["EUR", "USD"].includes(body.currency)))
    || (body.kind === "free_grant" && !positiveInteger(body.grantDurationDays))
    || (body.maxRedemptions != null && !positiveInteger(body.maxRedemptions))
    || (body.appliesToPlan != null && !Object.hasOwn(PLAN_CATALOG, body.appliesToPlan))
    || (body.expiresAt != null && (!Number.isFinite(Date.parse(body.expiresAt)) || Date.parse(body.expiresAt) <= Date.now()))) {
    return writeJson(res, 400, { error: "Проверьте значение скидки, валюту, срок, план и лимит использований." });
  }
  if (listPromoCodes(db).some(code => code.code === body.code.trim().toUpperCase())) {
    return writeJson(res, 409, { error: "Промокод с таким названием уже существует." });
  }
  createPromoCode(db, {
    code: body.code,
    kind: body.kind,
    value: body.value ?? null,
    currency: body.currency ?? null,
    appliesToPlan: body.appliesToPlan ?? null,
    grantDurationDays: body.grantDurationDays ?? null,
    maxRedemptions: body.maxRedemptions ?? null,
    expiresAt: body.expiresAt ?? null,
    note: body.note ?? null,
    createdBy: body.createdBy ?? "admin",
  });
  writeJson(res, 200, { ok: true });
}

// ─── Billing ────────────────────────────────────────────────────────────────

const CHECKOUT_METHODS = { card: "stripe", mir_sbp: "lava_top" };
// Launch is EU/Stripe only (docs/legal-launch-inputs.md §1). Lava Top stays
// wired but refused here until its integration is verified and the legal
// docs cover it -- the checkout UI shows it disabled with "скоро".
const DISABLED_CHECKOUT_METHODS = new Set(["mir_sbp"]);

async function handleBillingCheckout(req, res) {
  const account = requireAuth(req);
  if (!checkCheckoutLimit(account.id)) return rateLimited(res);

  // Checkout must never go live pointing at unreviewed legal text -- see
  // LEGAL_DOCS_VERSION in lib/config.mjs and docs/legal-launch-inputs.md.
  // This is a deploy-configuration gate, not a per-request error, so it
  // fails the same way for every caller until an operator sets the env var.
  if (LEGAL_DOCS_VERSION === "draft") {
    return writeJson(res, 503, { error: "Checkout is not yet configured for production (legal docs not finalized)" });
  }

  const body = await readJsonBody(req);
  const { plan, method, code, consents } = body ?? {};
  // The consent wording the customer saw: only a language the legal documents exist in.
  const locale = legalUiLanguages().some(({ code }) => code === body?.locale) ? body.locale : "ru";

  const planDef = PLAN_CATALOG[plan];
  if (!planDef) return writeJson(res, 400, { error: "Unknown plan" });
  const provider = CHECKOUT_METHODS[method];
  if (!provider) return writeJson(res, 400, { error: "Unknown payment method" });
  if (DISABLED_CHECKOUT_METHODS.has(method)) {
    return writeJson(res, 400, { error: "Payment method not available yet" });
  }
  if (!consents?.termsAccepted || !consents?.pricePeriodConfirmed || !consents?.digitalContentAck) {
    return writeJson(res, 400, { error: "All checkout consents are required" });
  }

  let amountMinor = planDef.amountMinor;
  let appliedCode = null;
  if (code) {
    const validation = validatePromoCode(db, code, { accountId: account.id, plan });
    if (validation.ok && validation.kind !== "free_grant") {
      amountMinor = applyDiscount(amountMinor, validation);
      appliedCode = validation.code;
    }
  }

  const orderId = randomUUID();
  createOrder(db, account.id, {
    provider, plan, orderId, currency: planDef.currency, amountMinor, appliedCode,
  });
  const order = getOrderByExternalId(db, orderId);
  recordCheckoutConsent(db, {
    accountId: account.id, orderId: order.id, legalDocsVersion: LEGAL_DOCS_VERSION,
    termsAccepted: consents.termsAccepted, pricePeriodConfirmed: consents.pricePeriodConfirmed,
    digitalContentAck: consents.digitalContentAck, locale,
  });

  try {
    let checkoutUrl;
    if (provider === "stripe") {
      ({ checkoutUrl } = await createStripeCheckoutSession({
        orderId, planLabel: planDef.label, amountMinor, currency: planDef.currency,
        accountEmail: account.email, accountId: account.id,
      }));
    } else {
      ({ checkoutUrl } = await createLavaTopInvoice({
        orderId, amountMinor, currency: planDef.currency, accountEmail: account.email,
      }));
    }
    trackEvent("checkout_created", { plan, provider, amountMinor, currency: planDef.currency, hasPromoCode: Boolean(appliedCode) });
    writeJson(res, 200, { checkoutUrl, orderId, appliedCode });
  } catch (err) {
    // err.message can carry the payment provider's raw error response body
    // (see billing-providers/stripe.mjs and lava-top.mjs, which embed it
    // verbatim to make server-side debugging easier) -- that must never
    // reach the client as-is, only the server log.
    console.error(`[billing] checkout session creation failed for order ${orderId}:`, err.message);
    writeJson(res, 502, { error: "Payment provider error" });
  }
}

// The owner's messages to the Telegram bot: a reply to a letter is emailed to its author.
const handleSupportReply = createSupportReplies(db, {
  token: process.env.FEEDBACK_BOT_TOKEN, ownerId: process.env.FEEDBACK_BOT_OWNER_ID,
  from: SUPPORT_REPLY_FROM, send: sendSupportReplyEmail,
});

async function handleTelegramWebhook(req, res) {
  if (!isTelegramWebhookAuthentic(req.headers["x-telegram-bot-api-secret-token"], process.env.FEEDBACK_BOT_TOKEN)) {
    return writeJson(res, 401, { error: "Invalid auth" });
  }
  await handleSupportReply(await readJsonBody(req));
  writeJson(res, 200, { ok: true });
}

// ─── Paddle (auto-renewing subscriptions) ───────────────────────────────────

// Sandbox checkouts move no real money, so they're open as soon as the keys
// exist (to test before launch); production ones additionally need the
// reviewed legal docs, same rule as Stripe above.
const BILLING_PREVIEW_FLAG = "billing_preview";

function isPaddleCheckoutOpen() {
  if (!PADDLE_API_KEY || !PADDLE_CLIENT_TOKEN) return false;
  return PADDLE_ENV === "sandbox" || LEGAL_DOCS_VERSION !== "draft";
}

// A promo code's discount is paid at once: the free trial and the discount don't add up, and Paddle
// would spend the discount on the trial's zero payment. So only plans with a no-trial price take codes.
const discountPrice = (plan) => {
  const { priceId, trial } = paddlePriceFor(plan, { trialUsed: true });
  return trial ? null : priceId;
};
if (PADDLE_API_KEY) {
  const missing = Object.keys(PLAN_CATALOG).filter((plan) => !discountPrice(plan));
  if (missing.length) console.warn(`[billing] promo codes are off for: ${missing.join(", ")} (no PADDLE_PRICE_*_NO_TRIAL)`);
}

// What a code does on the subscription screen → { ok, code, percentOff, prices: { plan: minor } } | { ok: false, reason }
function paddlePromo(accountId, code) {
  const result = validatePromoCode(db, code, { accountId, plan: null });
  if (!result.ok) return { ok: false, reason: result.reason };
  const prices = {};
  if (result.kind === "percent_off" && result.value < 100) {
    for (const [plan, def] of Object.entries(PLAN_CATALOG)) {
      if ((!result.appliesToPlan || result.appliesToPlan === plan) && discountPrice(plan)) prices[plan] = applyDiscount(def.amountMinor, result);
    }
  }
  if (!Object.keys(prices).length) return { ok: false, reason: "not_applicable" };
  return { ok: true, code: result.code, percentOff: result.value, prices };
}

async function handlePaddlePromo(req, res) {
  const account = requireAuth(req);
  if (!checkPromoLimit(account.id)) return rateLimited(res);
  const body = await readJsonBody(req);
  const result = paddlePromo(account.id, body?.code);
  trackEvent("promo_validated", { ok: result.ok, reason: result.reason });
  writeJson(res, 200, result);
}

async function handlePaddleCheckout(req, res) {
  const account = requireAuth(req);
  if (!checkCheckoutLimit(account.id)) return rateLimited(res);
  const body = await readJsonBody(req);
  const plan = body?.plan;
  const planDef = PLAN_CATALOG[plan];
  if (!planDef) return writeJson(res, 400, { error: "Unknown plan" });
  if (!isPaddleCheckoutOpen() || !isPaddleConfiguredFor(plan)) {
    return writeJson(res, 503, { error: "Checkout is not open yet" });
  }
  // While paid plans are paused, only accounts the admin marked for the
  // billing preview can subscribe (the client shows the screens to them alone).
  if (!PAYWALL_ENFORCED && !accountHasFeatureFlag(account, BILLING_PREVIEW_FLAG)) {
    return writeJson(res, 503, { error: "Checkout is not open yet" });
  }
  // One live subscription per account: a second one would charge twice.
  // Changing plan is done in Paddle's portal instead.
  const current = getProviderSubscriptionSummary(db, account.id);
  if (current?.renews) return writeJson(res, 409, { error: "already_subscribed" });
  // The customer agreed to the terms (trial, automatic renewal, how to
  // cancel) in the wording of one legal language; recorded with the
  // documents' version for this order, like the one-off checkout does.
  if (body?.consents?.termsAccepted !== true) return writeJson(res, 400, { error: "consent_required" });
  const locale = legalUiLanguages().some(({ code }) => code === body?.locale) ? body.locale : "ru";

  // The screen showed the discounted price: a code that stopped working must not turn into the full one.
  const promo = body.code ? paddlePromo(account.id, body.code) : null;
  if (promo && !promo.prices?.[plan]) return writeJson(res, 400, { error: "promo_invalid" });
  const amountMinor = promo ? promo.prices[plan] : planDef.amountMinor;

  const trialUsed = Boolean(promo) || hasUsedSubscriptionTrial(db, account.id);
  const { trial } = paddlePriceFor(plan, { trialUsed });
  const orderId = randomUUID();
  createOrder(db, account.id, {
    provider: "paddle", plan, orderId, currency: planDef.currency, amountMinor, appliedCode: promo?.code ?? null,
  });
  recordCheckoutConsent(db, {
    accountId: account.id, orderId: getOrderByExternalId(db, orderId).id, legalDocsVersion: LEGAL_DOCS_VERSION,
    termsAccepted: true, pricePeriodConfirmed: true, digitalContentAck: false, locale,
  });
  try {
    const { transactionId } = await createPaddleTransaction({ plan, accountId: account.id, orderId, trialUsed, percentOff: promo?.percentOff, promoCode: promo?.code });
    trackEvent("checkout_created", { plan, provider: "paddle", amountMinor, currency: planDef.currency, hasPromoCode: Boolean(promo), trial });
    writeJson(res, 200, {
      orderId, transactionId, email: account.email,
      clientToken: PADDLE_CLIENT_TOKEN, environment: PADDLE_ENV,
      trialDays: trial ? SUBSCRIPTION_TRIAL_DAYS : 0,
    });
  } catch (err) {
    console.error(`[billing] paddle transaction creation failed for order ${orderId}:`, err.message);
    writeJson(res, 502, { error: "Payment provider error" });
  }
}

async function handlePaddleWebhook(req, res) {
  if (!checkWebhookLimit("paddle")) return rateLimited(res);
  const rawBody = (await readRawBody(req)).toString("utf8");
  if (!verifyPaddleWebhookSignature(rawBody, req.headers["paddle-signature"])) {
    return writeJson(res, 401, { error: "Invalid signature" });
  }
  let event;
  try {
    event = parsePaddleWebhookEvent(rawBody);
  } catch {
    return writeJson(res, 400, { error: "Invalid payload" });
  }
  const result = processPaddleEvent(db, event, { rawBody });
  if (!result.ok) console.error(`[billing] paddle ${event.eventType} ${event.eventId} not applied: ${result.reason}`);
  handleWebhookOutcome(result);
  writeJson(res, 200, { received: true });
}

// What the subscription screen offers this account before it subscribes:
// the free trial, or (it was used) payment from the first day.
async function handlePaddleOffer(req, res) {
  const account = requireAuth(req);
  const trialUsed = hasUsedSubscriptionTrial(db, account.id);
  // Any plan tells whether a no-trial price exists; they are created together.
  const { trial } = paddlePriceFor("annual", { trialUsed });
  writeJson(res, 200, { trialDays: trial || !trialUsed ? SUBSCRIPTION_TRIAL_DAYS : 0 });
}

// A fresh one-time link into Paddle's customer portal (card, cancel, invoices).
async function handleBillingPortal(req, res) {
  const account = requireAuth(req);
  const row = getLatestProviderSubscriptionForAccount(db, account.id);
  if (!row?.provider_customer_id) return writeJson(res, 404, { error: "No subscription" });
  try {
    const urls = await createPaddlePortalSession({
      customerId: row.provider_customer_id, subscriptionId: row.provider_subscription_id,
    });
    writeJson(res, 200, urls);
  } catch (err) {
    console.error(`[billing] paddle portal session failed for account ${account.id}:`, err.message);
    writeJson(res, 502, { error: "Payment provider error" });
  }
}

// "Возобновить подписку": the customer cancelled in the portal (the
// cancellation takes effect at the period's end) and changed their mind.
async function handleBillingResume(req, res) {
  const account = requireAuth(req);
  const row = getLatestProviderSubscriptionForAccount(db, account.id);
  if (!row?.scheduled_cancel_at || row.status === "canceled") return writeJson(res, 409, { error: "Nothing to resume" });
  try {
    const sub = await resumePaddleSubscription(row.provider_subscription_id);
    withTransaction(db, () => applySubscriptionState(db, account.id, sub, { provider: row.provider }));
    incrementRevision(db, account.id);
    writeJson(res, 200, getProviderSubscriptionSummary(db, account.id));
  } catch (err) {
    console.error(`[billing] paddle resume failed for account ${account.id}:`, err.message);
    writeJson(res, 502, { error: "Payment provider error" });
  }
}

// Before an account is deleted: a renewing Paddle subscription would keep
// charging the card of an account that no longer exists. Cancelled at the
// end of the paid period. Throws (status 502) if Paddle can't be reached, so
// the deletion is refused and can be retried rather than leave charges running.
async function stopRenewingSubscriptionBeforeDeletion(accountId) {
  const row = getLatestProviderSubscriptionForAccount(db, accountId);
  const renews = row && ["active", "trialing", "past_due"].includes(row.status) && !row.scheduled_cancel_at;
  if (!renews) return;
  try {
    const sub = await cancelPaddleSubscriptionAtPeriodEnd(row.provider_subscription_id);
    withTransaction(db, () => applySubscriptionState(db, accountId, sub, { provider: row.provider }));
  } catch (err) {
    console.error(`[billing] paddle cancel before deletion failed for account ${accountId}:`, err.message);
    throw { status: 502, message: "Could not cancel the subscription; try again" };
  }
}

async function handleStripeWebhook(req, res) {
  // Coarse volumetric guard ahead of the (comparatively expensive) HMAC
  // signature check -- keyed by provider, not caller, since a legitimate
  // Stripe delivery can't be distinguished from a flood at this point
  // without trusting Stripe's published IP ranges, which this backend
  // doesn't currently verify.
  if (!checkWebhookLimit("stripe")) return rateLimited(res);
  const rawBody = (await readRawBody(req)).toString("utf8");
  if (!verifyStripeWebhookSignature(rawBody, req.headers["stripe-signature"])) {
    return writeJson(res, 401, { error: "Invalid signature" });
  }
  const result = processBillingEvent(db, { provider: "stripe", event: parseStripeWebhookEvent(rawBody), rawBody });
  handleWebhookOutcome(result);
  writeJson(res, 200, { received: true });
}

async function handleLavaTopWebhook(req, res) {
  if (!checkWebhookLimit("lava_top")) return rateLimited(res);
  const rawBody = (await readRawBody(req)).toString("utf8");
  if (!verifyLavaTopWebhookAuth(req.headers["x-api-key"])) {
    return writeJson(res, 401, { error: "Invalid auth" });
  }
  const result = processBillingEvent(db, { provider: "lava_top", event: parseLavaTopWebhookEvent(rawBody), rawBody });
  handleWebhookOutcome(result);
  writeJson(res, 200, { received: true });
}

// Fires the durable purchase-confirmation email exactly once, only when
// this exact webhook delivery is the one that actually completed the
// order (not a duplicate delivery, not a stale/out-of-order event that
// processBillingEvent correctly no-op'd) -- see the `kind: "completed"`
// result billing-orchestrator.mjs only returns on that specific branch.
function handleWebhookOutcome(result) {
  if (result?.kind !== "completed" && result?.kind !== "refunded") return;
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(result.orderId);
  if (!order) return;

  trackEvent(result.kind === "completed" ? "payment_success" : "refund", {
    plan: order.plan, provider: order.provider, amountMinor: order.amount_minor, currency: order.currency,
  });

  if (result.kind !== "completed") return;
  const account = findAccountById(db, result.accountId);
  if (!account) return;
  const consent = getCheckoutConsentForOrder(db, order.id);
  if (order.provider === "paddle") return sendPaddleSubscriptionStarted(account, order, consent, result);
  const sub = getActiveSubscriptionForAccount(db, result.accountId);
  sendPurchaseConfirmationEmail(account.email, {
    plan: order.plan, amountMinor: order.amount_minor, currency: order.currency,
    endsAt: sub?.currentPeriodEnd,
    locale: consent?.locale ?? "ru",
    legalDocsVersion: consent?.legal_docs_version,
  }).catch((err) => reportEmailFailure("purchase_confirmation", err));
}

// What the subscription confirmation says about the first charge. The
// subscription's own webhook may come after the transaction's, so without it
// the dates are worked out from the terms: trial length, or one plan period.
function sendPaddleSubscriptionStarted(account, order, consent, { trialStarted }) {
  const sub = getProviderSubscriptionSummary(db, account.id);
  const fromNow = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const trialEndsAt = trialStarted
    ? (sub?.status === "trialing" && sub.currentPeriodEnd ? sub.currentPeriodEnd : fromNow(SUBSCRIPTION_TRIAL_DAYS))
    : null;
  const nextChargeAt = trialStarted ? null : (sub?.currentPeriodEnd ?? fromNow(PLAN_CATALOG[order.plan]?.periodDays ?? 31));
  sendSubscriptionStartedEmail(account.email, {
    plan: order.plan, amountMinor: order.amount_minor, currency: order.currency,
    renewalMinor: order.applied_code ? PLAN_CATALOG[order.plan]?.amountMinor : null,
    trialEndsAt, nextChargeAt,
    locale: consent?.locale ?? "ru",
    legalDocsVersion: consent?.legal_docs_version,
  }).catch((err) => reportEmailFailure("subscription_started", err));
}

async function handleGetSubscription(req, res) {
  const account = requireAuth(req);
  const subscription = getActiveSubscriptionForAccount(db, account.id);
  // Paddle's view (renews / cancellation scheduled / past due) rides along
  // on an existing access object; null stays null for old clients.
  const provider = getProviderSubscriptionSummary(db, account.id);
  writeJson(res, 200, subscriptionWithProvider(subscription, provider));
}

// Answers "did this specific checkout attempt succeed" -- distinct from
// handleGetSubscription, which reports the account's current overall
// entitlement and would say "active" even while THIS order is still
// pending, if the account happens to already be entitled some other way
// (an existing subscription, a trial, all_access). The checkout-return
// screen polls this by orderId specifically so it never shows "Подписка
// активна" for an unrelated pre-existing entitlement.
async function handleGetOrderStatus(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const orderId = url.searchParams.get("orderId");
  if (!orderId) return writeJson(res, 400, { error: "orderId required" });

  const order = getOrderByExternalId(db, orderId);
  if (!order || order.account_id !== account.id) {
    return writeJson(res, 404, { error: "Order not found" });
  }

  const entitlement = order.status === "completed" ? getEntitlementForOrder(db, order.id) : null;
  writeJson(res, 200, {
    status: order.status, // 'pending' | 'completed' | 'refunded' | 'chargeback' | 'abandoned'
    plan: order.plan,
    currentPeriodEnd: entitlement?.ends_at ?? null,
  });
}

async function handleValidateCode(req, res) {
  const account = requireAuth(req);
  if (!checkPromoLimit(account.id)) return rateLimited(res);
  const body = await readJsonBody(req);
  if (!body?.code || !PLAN_CATALOG[body.plan]) {
    return writeJson(res, 400, { error: "code and a known plan are required" });
  }
  const result = validatePromoCode(db, body.code, { accountId: account.id, plan: body.plan });
  trackEvent("promo_validated", { ok: result.ok, reason: result.reason, kind: result.kind });
  if (!result.ok) return writeJson(res, 200, result);

  if (result.kind === "free_grant") return writeJson(res, 200, result);

  const original = PLAN_CATALOG[body.plan].amountMinor;
  const discounted = applyDiscount(original, result);
  writeJson(res, 200, { ...result, originalAmountMinor: original, discountedAmountMinor: discounted });
}

async function handleRedeemCode(req, res) {
  const account = requireAuth(req);
  if (!checkPromoLimit(account.id)) return rateLimited(res);
  const body = await readJsonBody(req);
  if (!body?.code) return writeJson(res, 400, { error: "code is required" });

  const result = redeemFreeGrantCode(db, body.code, account.id);
  trackEvent("promo_redeemed", { ok: result.ok, reason: result.reason, code: result.ok ? String(body.code).trim().toUpperCase() : undefined });
  if (result.ok) {
    incrementRevision(db, account.id);
    const sub = getActiveSubscriptionForAccount(db, account.id);
    sendPromoGrantEmail(account.email, { code: String(body.code).trim().toUpperCase(), endsAt: sub?.currentPeriodEnd }).catch((err) => reportEmailFailure("promo_grant", err));
  }
  writeJson(res, result.ok ? 200 : 400, result);
}

// ─── Student topic links + concept progress ────────────────────────────────────

async function handleGetStudentTopicLinks(req, res) {
  const account = requireAuth(req);
  const links = getStudentTopicLinks(db, account.id).map((l) => ({
    id: l.id, studentId: l.student_id, topicId: l.topic_id,
    selectionMode: l.selection_mode,
    selectedConceptIds: safeJson(l.selected_concept_ids, []),
    repsPerConcept: l.reps_per_concept,
  }));
  writeJson(res, 200, links);
}

async function handleUpsertStudentTopicLink(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  upsertStudentTopicLink(db, account.id, {
    id: body.id || randomUUID(),
    studentId: body.studentId,
    topicId: body.topicId,
    selectionMode: body.selectionMode ?? "auto",
    selectedConceptIds: body.selectedConceptIds ?? [],
    repsPerConcept: body.repsPerConcept ?? 1,
  });
  writeJson(res, 200, { ok: true });
}

async function handleUpsertConceptProgress(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  upsertConceptProgress(db, account.id, body);
  writeJson(res, 200, { ok: true });
}

// ─── Sync handler ──────────────────────────────────────────────────────────────

async function handleSync(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  const operations = Array.isArray(body?.operations) ? body.operations : [];
  processSync(db, account.id, operations);
  const revision = getRevision(db, account.id);
  writeJson(res, 200, { accepted: true, serverRevision: revision });
}

// ─── Admin + push handlers ────────────────────────────────────────────────────

async function handleNotifyAppUpdate(req, res) {
  requireDeployToken(req);
  const body = await readJsonBody(req);
  const version = String(body?.version || "");
  const changelog = body?.changelog ?? {};

  const subs = getAllPushSubscriptions(db);
  let sent = 0;
  for (const sub of subs) {
    try {
      await sendPushNotification(sub, {
        title: `Mironium обновился до ${version}`,
        body: changelog.ru || changelog.en || "Новая версия доступна",
        data: { type: "app_update", version },
      });
      sent++;
    } catch (err) {
      if (err?.statusCode === 410) removePushSubscription(db, sub.id);
    }
  }
  writeJson(res, 200, { ok: true, sent });
}

async function handleNotifyTopicUpdates(req, res) {
  requireDeployToken(req);
  const body = await readJsonBody(req);
  const updatedTopics = Array.isArray(body?.updatedTopics) ? body.updatedTopics : [];

  let sent = 0;
  for (const { id: topicId, version } of updatedTopics) {
    const ownerSubs = db.prepare(`
      SELECT DISTINCT ps.id, ps.endpoint, ps.keys
      FROM push_subscriptions ps
      JOIN account_topics at ON at.account_id = ps.account_id
      WHERE at.topic_id = ? AND at.topic_version != ? AND at.deleted_at IS NULL
    `).all(topicId, version);

    for (const sub of ownerSubs) {
      try {
        await sendPushNotification(
          { id: sub.id, endpoint: sub.endpoint, keys: safeJson(sub.keys, {}) },
          {
            title: `Тема обновлена до ${version}`,
            body: "Доступна новая версия",
            data: { type: "topic_update", topicId, version },
          }
        );
        sent++;
      } catch (err) {
        if (err?.statusCode === 410) removePushSubscription(db, sub.id);
      }
    }
  }
  writeJson(res, 200, { ok: true, sent });
}

async function handlePushSubscribe(req, res) {
  const account = requireAuth(req);
  const body = await readJsonBody(req);
  const { endpoint, keys } = body;
  if (!endpoint || !keys) return writeJson(res, 400, { error: "endpoint and keys required" });
  upsertPushSubscription(db, account.id, { id: randomUUID(), endpoint, keys });
  writeJson(res, 200, { ok: true });
}

// ─── Photo handler ─────────────────────────────────────────────────────────────

async function handleUploadPhoto(req, res) {
  requireAuth(req);
  const raw = await readRawBody(req, 4 * 1024 * 1024);
  const body = JSON.parse(raw.toString("utf8"));
  if (!body?.dataUrl) return writeJson(res, 400, { error: "dataUrl required" });
  const url = extractAndStorePhoto(db, body.dataUrl);
  writeJson(res, 200, { url });
}

async function handleGetPhoto(req, res) {
  // Previously unauthenticated: the hash is an unguessable 128-bit
  // content-addressed ID, but "secret by URL" alone means anyone who ever
  // sees the URL (a shared screenshot, a browser history sync, a proxy/CDN
  // log, a referrer leak) can view a child's photo indefinitely with no
  // further check. requireAuth() closes that -- only a signed-in Mironium
  // account can read any photo now. It's not further scoped to "only the
  // account that uploaded this exact photo": the `photos` table is a
  // content-addressed, cross-account dedup store (INSERT OR IGNORE on the
  // hash) with no owning-account column, and adding one naively would
  // break a legitimate second account whose student happens to share a
  // byte-identical photo with a different account's student, since only
  // the first uploader would keep access. Flagged as a residual scope
  // limitation in docs/release-evidence.md rather than introducing that
  // regression under this launch's time constraints.
  requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const hash = url.pathname.split("/").at(-1);
  const photo = getPhoto(db, hash);
  if (!photo) { res.writeHead(404); res.end(); return; }
  const buffer = Buffer.from(photo.data, "base64");
  res.writeHead(200, {
    "Content-Type": photo.content_type,
    "Content-Length": String(buffer.length),
    // Was publicly, immutably cacheable for a year -- now that this
    // requires auth, a shared/proxy cache must not serve one account's
    // photo response to a different caller.
    "Cache-Control": "private, max-age=31536000, immutable",
  });
  res.end(buffer);
}

// ─── Legal document pages ───────────────────────────────────────────────────
// Served as real, versioned HTML documents -- registered as explicit
// routes ahead of trySpaFallback's catch-all, so /terms etc. never
// silently falls through to the SPA shell (that was the actual bug this
// closes: none of these paths existed as real routes before, only as an
// in-app modal for /privacy and static drafts on the separate landing
// domain for /terms and /refunds -- see docs/legal-launch-inputs.md and
// docs/commercial-launch-runbook.md for what's still a draft here).

const LEGAL_DIR = path.join(BACKEND_DIR, "legal");
const LEGAL_DOCS = {
  terms: "Условия использования",
  privacy: "Политика конфиденциальности",
  refunds: "Возврат средств",
  cancellation: "Отмена подписки",
  contact: "Контакты",
};
// Slovenian versions live at /sl/<slug> (backend/legal/sl/) -- ZVPot-1
// requires Slovenian for consumer dealings in Slovenia. Russian stays the
// default at /<slug>, which is what the in-app checkout links to.
const LEGAL_DOCS_SL = {
  terms: "Splošni pogoji uporabe",
  privacy: "Politika zasebnosti",
  refunds: "Vračilo kupnine",
  cancellation: "Preklic naročnine",
  contact: "Kontakt",
};
// English versions live at /en/<slug> (backend/legal/en/): what Paddle's
// reviewers and English-speaking visitors read.
const LEGAL_DOCS_EN = {
  terms: "Terms of Use",
  privacy: "Privacy Policy",
  refunds: "Refunds",
  cancellation: "Cancelling the subscription",
  contact: "Contact",
};
const LEGAL_STRINGS = {
  ru: { version: "Версия документа" },
  sl: { version: "Različica dokumenta" },
  en: { version: "Document version" },
};

function renderLegalPage(slug, title, bodyHtml, lang = "ru") {
  const t = LEGAL_STRINGS[lang] ?? LEGAL_STRINGS.ru;
  // No "draft" banner or "version: draft" footer on the public pages (owner,
  // 2026-12-21: Paddle's domain review reads them). Checkout stays gated on
  // LEGAL_DOCS_VERSION all the same -- see handleBillingCheckout.
  const versionFooter = LEGAL_DOCS_VERSION === "draft"
    ? ""
    : `<p class="legal-footer">${t.version}: ${LEGAL_DOCS_VERSION}</p>`;
  // Every language the documents exist in (shared/ui-languages.mjs, `legal`).
  const langSwitch = `<nav class="legal-lang">${legalUiLanguages().map(({ code, nativeName }) => code === lang
    ? `<strong>${nativeName}</strong>`
    : `<a href="${legalDocPath(slug, code)}" hreflang="${code}">${nativeName}</a>`).join(" · ")}</nav>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Mironium</title>
<style>
  body { font: 16px/1.6 -apple-system, "Nunito", sans-serif; color: #23302c; max-width: 720px; margin: 0 auto; padding: 40px 20px 80px; }
  h1 { font-size: 28px; margin-bottom: 8px; }
  h2 { font-size: 18px; margin-top: 28px; }
  a { color: #2f5b57; }
  code { background: #f0ece2; padding: 1px 5px; border-radius: 4px; }
  .legal-lang { font-size: 14px; margin-bottom: 16px; }
  .legal-footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #e4dccf; font-size: 12px; color: #6b7573; }
</style>
</head>
<body>
${langSwitch}
${bodyHtml}
${versionFooter}
</body>
</html>`;
}

// Russian at /<slug> (backend/legal/), every other legal language at
// /<code>/<slug> (backend/legal/<code>/).
const LEGAL_DOC_TITLES = { ru: LEGAL_DOCS, sl: LEGAL_DOCS_SL, en: LEGAL_DOCS_EN };
const legalDocPath = (slug, lang) => lang === "ru" ? `/${slug}` : `/${lang}/${slug}`;

async function handleLegalDoc(req, res, slug, lang = "ru") {
  const title = (LEGAL_DOC_TITLES[lang] ?? LEGAL_DOCS)[slug];
  const dir = lang === "ru" ? LEGAL_DIR : path.join(LEGAL_DIR, lang);
  try {
    const bodyHtml = await readFile(path.join(dir, `${slug}.html`), "utf8");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(renderLegalPage(slug, title, bodyHtml, lang));
  } catch {
    writeJson(res, 404, { error: "Not found" });
  }
}

// ─── Version handler ───────────────────────────────────────────────────────────

// Repo root: BACKEND_DIR is <root>/backend, matching where .git/ and
// package.json actually live regardless of DEPLOY_FRONTEND_DIR (which can
// be pointed elsewhere via MIROCARD_DEPLOY_FRONTEND_DIR).
const REPO_ROOT = path.resolve(BACKEND_DIR, "..");
const GIT_SHA = gitSha(REPO_ROOT);

async function readPackageVersion() {
  try {
    // version.json was written by the old deploy-prod.mjs script for the
    // retired Windows/Caddy host. Railway builds straight from a Docker
    // image that never writes that file, so this endpoint silently returned
    // "unknown" — worthless for a client trying to detect it's stale.
    // package.json's version is bumped as its own commit on every release
    // (see DEPLOYMENT.md) and is always present in the built image.
    const content = await readFile(path.join(REPO_ROOT, "package.json"), "utf8");
    return JSON.parse(content).version ?? "unknown";
  } catch {
    return "unknown";
  }
}

async function handleVersion(req, res) {
  const version = await readPackageVersion();
  writeJson(res, 200, { version, gitSha: GIT_SHA });
}

// Newest file under <DATA_DIR>/backups -- see
// scripts/railway-backup-loop.mjs, which writes there hourly. Returns null
// (not an error) if the directory doesn't exist yet or is empty, which is
// the expected state for a fresh non-Railway checkout, not a health
// problem in itself -- /healthz's caller decides what age is acceptable.
function backupAgeMinutes() {
  try {
    const backupDir = path.join(DATA_DIR, "backups");
    if (!existsSync(backupDir)) return null;
    const files = readdirSync(backupDir);
    if (!files.length) return null;
    const newestMtimeMs = Math.max(...files.map((f) => statSync(path.join(backupDir, f)).mtimeMs));
    return Math.round((Date.now() - newestMtimeMs) / 60000);
  } catch {
    return null;
  }
}

// No auth, no PII: an uptime monitor or Railway's own health check needs
// to be able to call this without a token, and its response must never
// carry anything about a specific account/student regardless.
async function handleHealthz(req, res) {
  let dbOk = false;
  try {
    db.prepare("SELECT 1").get();
    dbOk = true;
  } catch {
    // dbOk already false
  }

  const version = await readPackageVersion();
  const healthy = dbOk;
  writeJson(res, healthy ? 200 : 503, {
    status: healthy ? "ok" : "degraded",
    version,
    gitSha: GIT_SHA,
    db: dbOk,
    backupAgeMinutes: backupAgeMinutes(),
  });
}

// ─── Audio Overrides ──────────────────────────────────────────────────────────

async function handleListAudioOverrides(req, res) {
  const account = requireAuth(req);
  const url = new URL(req.url, "http://localhost");
  const topicId = url.searchParams.get("topicId");
  const textId  = url.searchParams.get("textId");
  if (!topicId || !textId) throw { status: 400, message: "topicId and textId required" };
  const rows = db.prepare(
    "SELECT step_num, byte_size, updated_at FROM audio_overrides WHERE account_id=? AND topic_id=? AND text_id=?"
  ).all(account.id, topicId, textId);
  writeJson(res, 200, rows.map((r) => ({ stepNum: r.step_num, byteSize: r.byte_size, updatedAt: r.updated_at })));
}

async function handlePutAudioOverride(req, res) {
  const account = requireAuth(req);
  const parts = normalizeApiPath(new URL(req.url, "http://localhost").pathname).split("/").filter(Boolean);
  // parts: ["audio-overrides", topicId, textId, stepNum]
  const [, topicId, textId, stepNumStr] = parts;
  const stepNum = parseInt(stepNumStr, 10);
  if (!topicId || !textId || isNaN(stepNum)) throw { status: 400, message: "Invalid path" };
  const body = await readRawBody(req, 2 * 1024 * 1024);
  if (body.length === 0) throw { status: 400, message: "Empty body" };
  const contentType = req.headers["content-type"] || "audio/webm;codecs=opus";
  const now = Date.now();
  db.prepare(`
    INSERT INTO audio_overrides(account_id, topic_id, text_id, step_num, audio_data, content_type, byte_size, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id, topic_id, text_id, step_num)
    DO UPDATE SET audio_data=excluded.audio_data, content_type=excluded.content_type,
                  byte_size=excluded.byte_size, updated_at=excluded.updated_at
  `).run(account.id, topicId, textId, stepNum, body, contentType, body.length, now);
  writeJson(res, 200, { ok: true, byteSize: body.length, updatedAt: now });
}

async function handleGetAudioOverrideData(req, res) {
  const account = requireAuth(req);
  const parts = normalizeApiPath(new URL(req.url, "http://localhost").pathname).split("/").filter(Boolean);
  // parts: ["audio-overrides", topicId, textId, stepNum, "data"]
  const [, topicId, textId, stepNumStr] = parts;
  const stepNum = parseInt(stepNumStr, 10);
  if (!topicId || !textId || isNaN(stepNum)) throw { status: 400, message: "Invalid path" };
  const row = db.prepare(
    "SELECT audio_data, content_type FROM audio_overrides WHERE account_id=? AND topic_id=? AND text_id=? AND step_num=?"
  ).get(account.id, topicId, textId, stepNum);
  if (!row) throw { status: 404, message: "Not found" };
  writeAudio(res, row.audio_data, row.content_type);
}

async function handleDeleteAudioOverride(req, res) {
  const account = requireAuth(req);
  const parts = normalizeApiPath(new URL(req.url, "http://localhost").pathname).split("/").filter(Boolean);
  // parts: ["audio-overrides", topicId, textId, stepNum]
  const [, topicId, textId, stepNumStr] = parts;
  const stepNum = parseInt(stepNumStr, 10);
  if (!topicId || !textId || isNaN(stepNum)) throw { status: 400, message: "Invalid path" };
  db.prepare(
    "DELETE FROM audio_overrides WHERE account_id=? AND topic_id=? AND text_id=? AND step_num=?"
  ).run(account.id, topicId, textId, stepNum);
  writeJson(res, 200, { ok: true });
}

// ─── Static SPA (Railway only — Caddy handles this on the primary host) ───────

const STATIC_CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".zip": "application/zip",
  ".txt": "text/plain; charset=utf-8",
};

function serveStaticFile(res, absPath, { headOnly = false } = {}) {
  const stat = statSync(absPath);
  const contentType = STATIC_CONTENT_TYPES[path.extname(absPath).toLowerCase()] || "application/octet-stream";
  // The app is built as a single index.html.  Letting a browser cache that
  // shell means an Android PWA can resume an older JavaScript build after a
  // deployment, even though the server already has the current version.
  // The service worker and manifest must be checked fresh for the same reason.
  const fileName = path.basename(absPath);
  const isAppShell = ["index.html", "sw.js", "manifest.json", "admin.html", "admin.js", "admin-model.js", "admin-topics.js", "admin-storage.js", "admin-audience.js", "admin-newsletters.js", "admin.css", "audio-review.html", "audio-review.css", "audio-review-manifest.json", "admin-audio-review.js"].includes(fileName);
  // The catalog stays at one fixed URL while each deck ZIP has a versioned
  // filename. Cache the ZIPs, but always revalidate the catalog so a newly
  // published topic is visible as soon as the deployment switches over.
  const isDeckCatalog = fileName === "catalog.json" && path.dirname(absPath).endsWith(`${path.sep}decks`);
  if (fileName === "admin.html") {
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'self'; img-src 'self' https://app.mironium.com https://mironium.com https://www.mironium.com; font-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
  }
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": isAppShell || isDeckCatalog ? "no-store, no-cache, must-revalidate" : "public, max-age=86400",
  });
  if (headOnly) { res.end(); return; }
  createReadStream(absPath).pipe(res);
}

// Deck ZIPs and catalog.json live in DEPLOY_FRONTEND_DIR/decks alongside the
// rest of the built SPA (see CLAUDE.md "Deck-zip topics load from their
// downloaded ZIP"), so the generic static-file fallback below would
// otherwise hand out every paid deck's bytes to anyone who knows its URL --
// with no auth, no entitlement check, bypassing /decks/:id/download
// entirely. Free decks are meant to be publicly fetchable this way (that's
// the whole point of "local mode" / no-account installs); paid decks and
// the raw catalog (which lists every paid deck's static URL) are not.
const DECKS_URL_PREFIX = `decks${path.sep}`;

function isPubliclyServableDeckAsset(relative) {
  // `relative` still carries its leading separator here (path.normalize
  // doesn't strip it, and path.join tolerates it) -- strip it before
  // matching the "decks/" prefix, or every request would short-circuit
  // through the `return true` below and skip this check entirely.
  const withoutLeadingSep = relative.replace(/^[/\\]+/, "");
  if (!withoutLeadingSep.startsWith(DECKS_URL_PREFIX)) return true;
  const rest = withoutLeadingSep.slice(DECKS_URL_PREFIX.length);
  // The catalog itself is only ever served through GET /api/decks/catalog,
  // which strips the `url` field from every non-free entry before
  // responding -- the raw file on disk still has every URL, so it must
  // never be handed out verbatim.
  if (rest === "catalog.json") return false;
  let catalog;
  try {
    catalog = loadCatalog();
  } catch {
    return false;
  }
  const entry = (catalog.decks ?? []).find((d) => {
    return [{ url: d.url }, ...downloadParts(d)].some((part) => (part.url ?? "").replace(/^\.\/decks\//, "") === rest.split(path.sep).join("/"));
  });
  // An unrecognized filename under decks/ (stale build artifact, directory
  // listing probe, etc.) is refused the same as a paid one -- there is no
  // legitimate reason for a path under decks/ to be servable without a
  // matching free catalog entry.
  return Boolean(entry) && getTopicPublication(entry) !== "archived" && (entry.access ?? "free") === "free";
}

function trySpaFallback(req, res, pathname) {
  // HEAD gets the same answer as GET without the body: the topic catalog
  // asks a free deck's size before the download. Same access rules below.
  if (!SERVE_STATIC || (req.method !== "GET" && req.method !== "HEAD")) return false;
  const headOnly = req.method === "HEAD";

  // url.pathname is percent-encoded (WHATWG URL never decodes it), so non-ASCII
  // filenames -- e.g. propis dictation audio named after Cyrillic letters --
  // need decoding before hitting the filesystem, or existsSync always misses
  // and every request for them silently falls through to the SPA shell below.
  let decodedPathname = pathname;
  try {
    decodedPathname = decodeURIComponent(pathname);
  } catch {
    // malformed percent-encoding -- fall through to the SPA shell as before
  }
  const relative = path.normalize(decodedPathname).replace(/^([.][.][/\\])+/, "");

  if (!isPubliclyServableDeckAsset(relative)) {
    writeJson(res, 404, { error: "Not found" });
    return true;
  }

  const candidate = path.join(DEPLOY_FRONTEND_DIR, relative);
  if (candidate.startsWith(DEPLOY_FRONTEND_DIR) && existsSync(candidate) && statSync(candidate).isFile()) {
    serveStaticFile(res, candidate, { headOnly });
    return true;
  }

  const indexPath = path.join(DEPLOY_FRONTEND_DIR, "index.html");
  if (!existsSync(indexPath)) return false;
  serveStaticFile(res, indexPath, { headOnly });
  return true;
}

// ─── Router ────────────────────────────────────────────────────────────────────

function resolveAllowedOrigin(req) {
  const origin = req.headers.origin;
  return origin && CORS_ALLOWED_ORIGINS.includes(origin) ? origin : null;
}

async function router(req, res) {
  const url = new URL(req.url, "http://localhost");
  const method = req.method.toUpperCase();
  const p = normalizeApiPath(url.pathname);

  applyCors(res, resolveAllowedOrigin(req));

  if (method === "OPTIONS") return writeNoContent(res);

  try {
    // Auth
    if (method === "POST"   && p === "/auth/register")            return await handleRegister(req, res);
    if (method === "POST"   && p === "/auth/login")               return await handleLogin(req, res);
    if (method === "POST"   && p === "/auth/logout")              return await handleLogout(req, res);
    if (method === "POST"   && p === "/auth/restore")             return await handleRestoreSession(req, res);
    if (method === "POST"   && p === "/auth/forgot-password")     return await handleForgotPassword(req, res);
    if (method === "POST"   && p === "/auth/reset-password")      return await handleResetPassword(req, res);
    if (method === "GET"    && p === "/auth/verify-email")        return await handleVerifyEmail(req, res);
    if (method === "POST"   && p === "/auth/resend-verification") return await handleResendVerification(req, res);
    if (method === "GET"    && p === "/auth/signup-status")        return await handleSignupStatus(req, res);
    if (method === "POST"   && p === "/auth/google/callback")        return await handleGoogleCallback(req, res);
    if (method === "POST"   && p === "/auth/google/exchange")        return await handleGoogleExchange(req, res);
    if (method === "POST"   && p === "/auth/google/complete-signup") return await handleGoogleCompleteSignup(req, res);

    // Account
    if (method === "POST"   && p === "/heartbeat")                 return await handleHeartbeat(req, res);
    if (method === "POST"   && p === "/client/storage")            return await handleStorageReport(req, res);
    if (method === "POST"   && p === "/client/deck-install-timing") return await handleDeckInstallTiming(req, res);
    if (method === "GET"    && p === "/account/bootstrap")        return await handleBootstrap(req, res);
    if (method === "GET"    && p === "/account/kv")              return await handleGetAccountKv(req, res);
    if (method === "PATCH"  && p === "/account")                  return await handlePatchAccount(req, res);
    if (method === "POST"   && p === "/account/change-password")  return await handleChangePassword(req, res);
    if (method === "DELETE" && p === "/account")                  return await handleDeleteAccount(req, res);
    if (method === "PATCH"  && p === "/account/marketing")        return await handlePatchMarketing(req, res);
    if (method === "PATCH"  && p === "/account/settings")         return await handlePatchSettings(req, res);
    if (method === "PATCH"  && p === "/account/languages")        return await handlePatchLanguages(req, res);

    // Students
    if (method === "GET"    && p === "/students")                 return await handleGetStudents(req, res);
    if (method === "POST"   && p === "/students")                 return await handleUpsertStudent(req, res);
    if (method === "DELETE" && /^\/students\/[^/]+$/.test(p))    return await handleDeleteStudent(req, res);

    // Sessions
    if (method === "GET"    && p === "/sessions")                 return await handleGetSessions(req, res);
    if (method === "GET"    && p === "/statistics")               return await handleGetStatistics(req, res);
    if (method === "POST"   && p === "/statistics/restore")       return await handleRestoreStatistics(req, res);
    if (method === "POST"   && p === "/sessions")                 return await handleAppendSession(req, res);

    // AI analysis is unavailable throughout the beta, including to older
    // clients. Do not import the AI module or expose cached reports. Before
    // reintroducing it, implement account ownership checks and spend limits.
    if (p === "/analysis/topic") return writeJson(res, 410, { error: "ai_analysis_disabled" });

    // Topics
    if (method === "GET"    && p === "/account-topics")           return await handleGetTopics(req, res);
    if (method === "POST"   && p === "/account-topics")           return await handleAcquireTopic(req, res);
    if (method === "DELETE" && /^\/account-topics\/[^/]+$/.test(p)) return await handleDeleteTopic(req, res);

    if (method === "GET"    && p === "/decks/catalog")                             return await handleGetDecksCatalog(req, res);
    if (method === "POST"   && /^\/decks\/[^/]+\/claim$/.test(p))                 return await handleClaimDeck(req, res);
    if (method === "GET"    && /^\/decks\/[^/]+\/download$/.test(p))              return await handleDownloadDeck(req, res);

    // Materials (free PDF library, landing page)
    { const m = p.match(/^\/admin\/accounts\/([^/]+)\/students(?:\/([^/]+)\/erase)?$/);
      if (m && (method === "GET" || method === "POST")) {
        requireAdmin(req);
        if (!db.prepare("SELECT id FROM accounts WHERE id=?").get(m[1])) return writeJson(res,404,{error:"Аккаунт не найден."});
        if (method === "GET" && !m[2]) return writeJson(res,200,db.prepare("SELECT id,name,deleted_at AS deletedAt FROM students WHERE account_id=? ORDER BY created_at").all(m[1]));
        if (method === "POST" && m[2]) {
          const body = await readJsonBody(req);
          if (body?.confirmed !== true) return writeJson(res,400,{error:"Подтвердите удаление ученика."});
          return writeJson(res,200,eraseStudent(db,m[1],m[2]));
        }
      }
    }
    if (method === "GET"    && p === "/materials/catalog")                        return await handleGetMaterialsCatalog(req, res);
    if (method === "POST"   && p === "/materials/request")                        return await handleRequestMaterial(req, res);
    if (method === "GET"    && p === "/materials/download")                       return await handleDownloadMaterial(req, res);
    { const m = p.match(/^\/admin\/accounts\/([^/]+)\/(lifecycle|deletion-preview|delete|erase)$/);
      if (method === "POST" && m) return await handleAdminLifecycle(req, res, m[1], m[2]); }
    if (method === "GET" && /^\/admin\/accounts\/[^/]+\/usage$/.test(p)) {
      requireAdmin(req);
      const id = p.split("/")[3];
      if (!db.prepare("SELECT id FROM accounts WHERE id = ?").get(id)) return writeJson(res, 404, {error:"Account not found"});
      return writeJson(res, 200, getUsageReport(db, id, new URL(req.url, "http://localhost").searchParams.get("period") ?? "30"));
    }
    if ((method === "GET" || method === "POST") && p === "/newsletter/unsubscribe") return await handleNewsletterUnsubscribe(req, res);
    { const m = p.match(/^\/admin\/newsletters(?:\/([\w-]+)(?:\/([a-z]+))?)?$/);
      if (m) return await handleAdminNewsletters(req, res, m[1], m[2]); }
    if (method === "GET" && p === "/admin/audience") {
      requireAdmin(req);
      return writeJson(res, 200, await getAudienceSummary());
    }
    if (method === "GET" && p === "/admin/storage") {
      requireAdmin(req);
      return writeJson(res, 200, getStorageOverview(db, Number(url.searchParams.get("days"))));
    }
    if (method === "GET" && p === "/admin/deletion-surveys") {
      requireAdmin(req);
      return writeJson(res, 200, getDeletionSurveyStatus(db));
    }
    if (method === "GET"    && p === "/admin/accounts")                            return await handleAdminListAccounts(req, res);
    if (method === "GET"    && p === "/admin/catalog")                             return await handleAdminCatalog(req, res);
    if (p === "/admin/topics" && method === "GET") {
      requireAdmin(req);
      return writeJson(res,200,{topics:topicRegistry(db,loadBaseCatalog(),DECKS_DIR)});
    }
    { const m=p.match(/^\/admin\/topics\/([^/]+)$/);
      if(m && method === "POST") {
        requireAdmin(req);
        return writeJson(res,200,updateTopicCatalog(db,loadBaseCatalog(),DECKS_DIR,m[1],await readJsonBody(req)));
      }
    }
    { const m = p.match(/^\/admin\/accounts\/([^/]+)\/sessions$/);
      if (method === "GET" && m) return await handleAdminGetAccountSessions(req, res, m[1]); }
    if (method === "POST"   && p === "/admin/account/flags")                       return await handleAdminSetFlags(req, res);
    if (method === "POST"   && p === "/admin/grant")                               return await handleAdminGrant(req, res);
    if (method === "POST"   && p === "/admin/revoke")                              return await handleAdminRevoke(req, res);
    if (method === "POST"   && p === "/admin/verify-account")                      return await handleAdminVerifyAccount(req, res);
    if (method === "GET"  && p === "/admin/promo-codes") return await handleAdminListPromoCodes(req, res);
    if (method === "POST" && p === "/admin/promo-codes") return await handleAdminCreatePromoCode(req, res);

    // Student topic links + concept progress
    if (method === "GET"    && p === "/student-topic-links")      return await handleGetStudentTopicLinks(req, res);
    if (method === "POST"   && p === "/student-topic-links")      return await handleUpsertStudentTopicLink(req, res);
    if (method === "POST"   && p === "/concept-progress")         return await handleUpsertConceptProgress(req, res);

    // Billing
    if (method === "POST" && p === "/billing/checkout") return await handleBillingCheckout(req, res);
    if (method === "POST" && p === "/telegram/webhook")          return await handleTelegramWebhook(req, res);
    if (method === "POST" && p === "/billing/webhook/stripe")    return await handleStripeWebhook(req, res);
    if (method === "POST" && p === "/billing/webhook/lava-top")  return await handleLavaTopWebhook(req, res);
    if (method === "POST" && p === "/billing/paddle/checkout")   return await handlePaddleCheckout(req, res);
    if (method === "GET"  && p === "/billing/paddle/offer")      return await handlePaddleOffer(req, res);
    if (method === "POST" && p === "/billing/webhook/paddle")    return await handlePaddleWebhook(req, res);
    if (method === "POST" && p === "/billing/portal")            return await handleBillingPortal(req, res);
    if (method === "POST" && p === "/billing/resume")            return await handleBillingResume(req, res);
    if (method === "GET"  && p === "/billing/subscription")      return await handleGetSubscription(req, res);
    if (method === "GET"  && p === "/billing/order-status")      return await handleGetOrderStatus(req, res);
    if (method === "POST" && p === "/billing/paddle/promo") return await handlePaddlePromo(req, res);
    if (method === "POST" && p === "/billing/validate-code") return await handleValidateCode(req, res);
    if (method === "POST" && p === "/billing/redeem-code")   return await handleRedeemCode(req, res);

    // Sync
    if (method === "POST"   && p === "/sync")                     return await handleSync(req, res);

    // Audio overrides
    if (method === "GET"    && p === "/audio-overrides")                                        return await handleListAudioOverrides(req, res);
    if (method === "PUT"    && /^\/audio-overrides\/[^/]+\/[^/]+\/\d+$/.test(p))               return await handlePutAudioOverride(req, res);
    if (method === "GET"    && /^\/audio-overrides\/[^/]+\/[^/]+\/\d+\/data$/.test(p))         return await handleGetAudioOverrideData(req, res);
    if (method === "DELETE" && /^\/audio-overrides\/[^/]+\/[^/]+\/\d+$/.test(p))               return await handleDeleteAudioOverride(req, res);

    // Admin + push
    if (method === "POST"   && p === "/admin/notify-app-update")    return await handleNotifyAppUpdate(req, res);
    if (method === "POST"   && p === "/admin/notify-topic-updates") return await handleNotifyTopicUpdates(req, res);
    if (method === "POST"   && p === "/push/subscribe")             return await handlePushSubscribe(req, res);

    // Photos (upload requires auth; read is content-addressable, no auth required)
    if (method === "POST"   && p === "/photos")                   return await handleUploadPhoto(req, res);
    if (method === "GET"    && /^\/photos\/[^/]+$/.test(p))       return await handleGetPhoto(req, res);

    // Version
    if (method === "GET"    && p === "/version")                  return await handleVersion(req, res);
    if (method === "GET"    && p === "/healthz")                  return await handleHealthz(req, res);

    // Legal pages
    if (method === "GET") {
      for (const { code } of legalUiLanguages()) {
        const legalSlug = Object.keys(LEGAL_DOC_TITLES[code] ?? {}).find((slug) => p === legalDocPath(slug, code));
        if (legalSlug) return await handleLegalDoc(req, res, legalSlug, code);
      }
    }

    if (!url.pathname.startsWith("/api/") && trySpaFallback(req, res, url.pathname)) return;

    writeJson(res, 404, { error: "Not found" });
  } catch (err) {
    if (err?.status) {
      writeJson(res, err.status, { error: err.message });
    } else {
      reportError(err, { method, path: p });
      writeJson(res, 500, { error: "Internal server error" });
    }
  }
}

export { router, db };

// Only bind a real listener (and start the backup loop) when this file is
// run directly (`node backend/server.mjs`, exactly what the Dockerfile's
// CMD does) -- not when it's imported, e.g. by backend/tests/*.test.mjs to
// exercise `router` against an isolated in-process HTTP server. Without
// this guard, importing server.mjs for testing would also try to bind
// PORT for real and race whatever's already listening on it.
const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMainModule) {
  cancelScheduledErasure(db);
  startTelegramNotifications(db);
  // The first hourly backup (below) blocks the process for half a minute right
  // after the start, long enough for open connections to time out: connect after it.
  setTimeout(() => {
    startMailboxWatch(db);
    startWeeklyReport(db);
    startNewsletterLoop(db, { send: sendNewsletter, canSend: () => emailBudget.used() < NEWSLETTER_DAILY_CAP, baseUrl: APP_BASE_URL });
    keepTelegramWebhook({ baseUrl: APP_BASE_URL });
  }, 5000);
  startDeletionSurveyLoop(db, {
    send: sendDeletionSurveyEmail,
    // Keep the existing reserve for verification retries and password resets.
    canSend: () => emailBudget.canStartSignup(),
    from: DELETION_SURVEY_FROM,
    replyTo: DELETION_SURVEY_REPLY_TO,
  });
  createServer(router).listen(PORT, () => {
    console.log(`Mirocard2 backend running on port ${PORT}`);
  });

  // Railway has no Windows Task Scheduler for hourly SQLite backups, so the
  // running service does it in-process instead. RAILWAY_ENVIRONMENT is
  // injected by Railway itself, so this never runs on the home host.
  if (process.env.RAILWAY_ENVIRONMENT) {
    import("../scripts/railway-backup-loop.mjs")
      .then(({ startBackupLoop }) => startBackupLoop({ dataDir: DATA_DIR, keep: BACKUP_KEEP }))
      .catch((err) => console.error("[backup] failed to start backup loop:", err));

    import("./lib/photo-gc.mjs")
      .then(({ startPhotoGcLoop }) => startPhotoGcLoop(db))
      .catch((err) => console.error("[photo-gc] failed to start:", err));

    // Daily: re-read live Paddle subscriptions in case a webhook was lost.
    if (PADDLE_API_KEY) {
      const reconcile = () => reconcileProviderSubscriptions(db, getPaddleSubscription)
        .then((n) => { if (n) console.log(`[billing] reconciled ${n} paddle subscription(s)`); })
        .catch((err) => console.error("[billing] paddle reconcile failed:", err));
      setTimeout(reconcile, 60 * 1000);
      setInterval(reconcile, 24 * HOUR_MS);
    }
    // No "your access is ending/ended" emails while access isn't enforced;
    // the reminder before the first charge after a trial runs as soon as
    // Paddle subscriptions can exist.
    if (PAYWALL_ENFORCED || PADDLE_API_KEY) {
      import("../scripts/entitlement-reminder-loop.mjs")
        .then(({ startReminderLoop }) => startReminderLoop({ expiry: PAYWALL_ENFORCED }))
        .catch((err) => console.error("[entitlement-reminder] failed to start reminder loop:", err));
    }
  }
}
