import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_DIR = path.resolve(__dirname, "..");

function readEnv(name) {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

// RAILWAY_ENVIRONMENT is injected by Railway itself and is already trusted
// elsewhere in this codebase as the "are we really running in production"
// signal (see scripts/railway-backup-loop.mjs, scripts/entitlement-reminder-loop.mjs)
// -- reused here rather than NODE_ENV, which the frontend build sets to
// "production" too and could make this fire somewhere it shouldn't.
const IS_RAILWAY_PRODUCTION = Boolean(readEnv("RAILWAY_ENVIRONMENT"));

// A secret that silently falls back to a hardcoded default is only "secret"
// until someone reads the source -- which anyone can, since this is a
// public-ish open-source-shaped repo. Previously every one of these had an
// insecure default with no check that a real value was ever set in
// production, so a misconfigured Railway deploy would start up fine and
// serve real traffic signed with e.g. "dev-admin-token-change-me". Throwing
// here instead means a missing required secret is a deploy that never comes
// up, not a silent security hole discovered later.
function requiredInProduction(name, fallback) {
  const value = readEnv(name);
  if (value) return value;
  if (IS_RAILWAY_PRODUCTION) {
    throw new Error(`FATAL: ${name} must be set in the Railway environment -- refusing to start without it (no insecure default is used in production).`);
  }
  return fallback;
}

export const DATA_DIR =
  readEnv("MIROCARD_DATA_DIR") || path.resolve(BACKEND_DIR, "../runtime/data");

export const DB_PATH = path.join(DATA_DIR, "mirocard.db");
export const PORT = Number(readEnv("PORT") || 3012);
export const ACCESS_TOKEN_TTL_SEC = Number(
  readEnv("ACCESS_TOKEN_TTL_SEC") || 60 * 60 * 24 * 30  // 30 days
);
export const AUTH_SECRET = requiredInProduction("AUTH_SECRET", "dev-auth-secret-change-me");
export const ACCOUNT_SECRET = requiredInProduction("ACCOUNT_SECRET", "dev-account-secret-change-me");
export const DEPLOY_TOKEN = requiredInProduction("MIROCARD_DEPLOY_TOKEN", "mirocard-deploy-2026");
export const DEPLOY_FRONTEND_DIR =
  readEnv("MIROCARD_DEPLOY_FRONTEND_DIR") ||
  path.resolve(BACKEND_DIR, "../dist");

// Only Railway (no Caddy in front) needs the backend to serve the built SPA itself.
export const SERVE_STATIC = readEnv("SERVE_STATIC") === "1";

// Email (password reset, verification, purchase/promo confirmation, expiry
// reminders) — sent via Resend's HTTPS API, not SMTP: Railway blocks
// outbound SMTP on the Hobby plan, so a raw SMTP client can never connect
// regardless of which mail server it targets. Without a real key,
// lib/mailer.mjs silently console.logs instead of sending -- fine for local
// dev, a genuine outage (nobody gets their verification/reset/purchase
// email) if it happened unnoticed in production, hence required here.
export const RESEND_API_KEY = requiredInProduction("RESEND_API_KEY", "");
// Overridable only so test runs can point at a local fake (scripts/test-env/fake-resend.mjs).
export const RESEND_API_URL = readEnv("RESEND_API_URL") || "https://api.resend.com/emails";
// Our own ceiling for all mail in 24 hours (backend/lib/email-budget.mjs). Resend Pro since
// 2026-10-27: 50,000 a month, no daily limit; the ceiling guards against a runaway. Signup cap
// is lower so already-registered people can still get resend/reset emails.
export const EMAIL_DAILY_CAP  = Number(readEnv("EMAIL_DAILY_CAP") || 2000);
// Newsletters stop here (counting all mail): a new sender grows its volume gradually, and
// sign-ups and password resets always keep a reserve.
export const NEWSLETTER_DAILY_CAP = Number(readEnv("NEWSLETTER_DAILY_CAP") || Math.max(0, Math.min(500, EMAIL_DAILY_CAP - 40)));
export const NEWSLETTER_FROM = readEnv("NEWSLETTER_FROM") || "Дмитрий из Mironium <hello@mironium.com>";
export const EMAIL_SIGNUP_CAP = Number(readEnv("EMAIL_SIGNUP_CAP") || 1800);
// Free landing PDFs share the same daily quota; they stop well below the signup
// cap so a burst of downloads can never lock new users out of verification.
export const EMAIL_MATERIALS_CAP = Number(readEnv("EMAIL_MATERIALS_CAP") || 1000);

// Public OAuth client id (not a secret). Empty -> the Google button is hidden.
export const GOOGLE_CLIENT_ID = readEnv("GOOGLE_CLIENT_ID");
// Overridable only for tests (local JWKS with test keys).
export const GOOGLE_JWKS_URL = readEnv("GOOGLE_JWKS_URL") || "https://www.googleapis.com/oauth2/v3/certs";
export const SMTP_FROM      = readEnv("SMTP_FROM") || "Mironium <noreply@mironium.com>";
export const DELETION_SURVEY_FROM = readEnv("DELETION_SURVEY_FROM") || "Дмитрий из Mironium <hello@mironium.com>";
export const DELETION_SURVEY_REPLY_TO = readEnv("DELETION_SURVEY_REPLY_TO") || "dmaznichenko@gmail.com";
// Answers to support letters written in Telegram (lib/support-replies.mjs).
export const SUPPORT_REPLY_FROM = readEnv("SUPPORT_REPLY_FROM") || "Дмитрий из Mironium <hello@mironium.com>";
export const APP_BASE_URL   = readEnv("APP_BASE_URL") || "http://localhost:5174";

// Admin
export const ADMIN_TOKEN = requiredInProduction("MIROCARD_ADMIN_TOKEN", "dev-admin-token-change-me");

// Anthropic
export const ANTHROPIC_API_KEY = readEnv("ANTHROPIC_API_KEY");

// Push
export const VAPID_PUBLIC_KEY  = readEnv("VAPID_PUBLIC_KEY");
export const VAPID_PRIVATE_KEY = readEnv("VAPID_PRIVATE_KEY");
export const PUSH_SUBJECT      = readEnv("PUSH_SUBJECT") || "mailto:hello@mirocard.app";

// Legal docs — "draft" (the default) means the launch checklist in
// docs/legal-launch-inputs.md hasn't been signed off yet. handleBillingCheckout
// refuses to create a real order while this is "draft", so a commercial
// checkout can never go live pointing at unreviewed legal text. Set this to
// a real version string (e.g. an ISO date the docs were approved) once
// product/legal have signed off -- see docs/legal-launch-inputs.md.
export const LEGAL_DOCS_VERSION = readEnv("LEGAL_DOCS_VERSION") || "draft";

// Paid access is not enforced until this is "1". While it's off (the app is
// free for everyone since 2026-10-14, see PAID_PLANS_PAUSED on the client),
// every paid catalog deck can be claimed and downloaded without an active
// entitlement, and the expiry-reminder emails are not sent: on 2026-11-06/07
// production was emailing "your access has ended" to trial accounts while the
// app itself said "nothing to pay". Turn on together with paid plans.
export const PAYWALL_ENFORCED = readEnv("PAYWALL_ENFORCED") === "1";

// Billing — Stripe (card rail, no longer used for new checkouts).
// 2026-12-23: Paddle replaced Stripe as the live rail, so Stripe's keys are
// optional now (requiring them crashed the quiet-launch deploy the moment
// LEGAL_DOCS_VERSION was set). Paddle's own keys are checked where checkout
// opens (isPaddleCheckoutOpen), which refuses checkout without them.
export const STRIPE_SECRET_KEY     = readEnv("STRIPE_SECRET_KEY");
export const STRIPE_WEBHOOK_SECRET = readEnv("STRIPE_WEBHOOK_SECRET");

// Billing — Lava Top (Mir/SBP rail). Deliberately NOT required-in-production:
// its integration is unverified against Lava Top's real API (see
// billing-providers/lava-top.mjs's own top-of-file note) and this launch
// can run on the Stripe rail alone. A production deploy without these set
// just means the "МИР / СБП" payment method 502s if someone tries it,
// rather than the whole service refusing to start over an optional rail.
// Billing — Paddle (merchant of record, auto-renewing subscriptions; chosen
// 2026-11-07, see docs/monetization-eu-plan.md). Sandbox unless PADDLE_ENV is
// exactly "production". All empty until the Paddle account exists: checkout
// answers 503 while any of key / client token / the plan's price id is missing.
export const PADDLE_ENV            = readEnv("PADDLE_ENV") === "production" ? "production" : "sandbox";
export const PADDLE_API_KEY        = readEnv("PADDLE_API_KEY");
export const PADDLE_WEBHOOK_SECRET = readEnv("PADDLE_WEBHOOK_SECRET");
export const PADDLE_CLIENT_TOKEN   = readEnv("PADDLE_CLIENT_TOKEN");
export const PADDLE_PRICE_IDS = {
  monthly:   readEnv("PADDLE_PRICE_MONTHLY"),
  half_year: readEnv("PADDLE_PRICE_HALF_YEAR"),
  annual:    readEnv("PADDLE_PRICE_ANNUAL"),
};
// The prices above carry the free trial (set on the price in Paddle's
// catalog: 15 days, payment method required -- docs/paddle-registration.md).
// The trial is given once per account (backend/legal/terms.html §6): a
// returning customer subscribes at these same plans without a trial. Empty
// until created in Paddle -- then a returning customer gets the trial price.
export const PADDLE_NO_TRIAL_PRICE_IDS = {
  monthly:   readEnv("PADDLE_PRICE_MONTHLY_NO_TRIAL"),
  half_year: readEnv("PADDLE_PRICE_HALF_YEAR_NO_TRIAL"),
  annual:    readEnv("PADDLE_PRICE_ANNUAL_NO_TRIAL"),
};
// What the app and the emails say the trial is; the trial itself is
// whatever is set on the Paddle price, so keep the two equal.
export const SUBSCRIPTION_TRIAL_DAYS = 15;

export const LAVA_TOP_API_KEY         = readEnv("LAVA_TOP_API_KEY");
export const LAVA_TOP_WEBHOOK_SECRET  = readEnv("LAVA_TOP_WEBHOOK_SECRET");


// CORS — see lib/http.mjs. Comma-separated list of allowed origins;
// defaults to the production app origin plus local dev ports so a missing
// env var doesn't accidentally open this back up to "*". Set
// CORS_ALLOWED_ORIGINS explicitly in Railway if the real production origin
// differs.
// The landing (mironium.com) calls the materials API cross-origin.
export const CORS_ALLOWED_ORIGINS = (readEnv("CORS_ALLOWED_ORIGINS") || "https://app.mironium.com,https://www.mironium.com,https://mironium.com,http://localhost:5174,http://localhost:4173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
