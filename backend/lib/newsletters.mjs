// Newsletters: the owner writes a letter on the admin page and sends it to a group of users who agreed to
// news. Docs: docs/newsletters.md. Only people with marketing_opt_in, checked again right before each send.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { withTransaction } from "./db.mjs";
import { MARKETING_CONSENT_VERSION } from "./marketing-consent.mjs";
import { isInternalAccount, returnedAfterWeek } from "./audience-report.mjs";
import { buildNewsletterEmail, newsletterProblems, readerName } from "./newsletter-email.mjs";

const DAY = 86_400_000;
export const AUDIENCES = ["loyal", "recent", "away", "all"];
// The consent text promises «не чаще пары раз в месяц».
const MAX_PER_MONTH = 2;
const RETRY_WINDOW = 23 * 3_600_000; // Resend forgets an idempotency key after 24 hours.
const MAX_FAILURES_IN_ROW = 5;
const iso = (ms) => new Date(ms).toISOString();
const fail = (status, message) => { throw { status, message }; };

const hashOf = (n) => createHash("sha256").update(JSON.stringify([n.subject, n.preview, n.body])).digest("hex");
const parseFlags = (text) => { try { return JSON.parse(text) ?? []; } catch { return []; } };

// ─── Who ─────────────────────────────────────────────────────────────────────

function groupOf(a, now) {
  if (!a.last_seen_at || now - Date.parse(a.last_seen_at) > 30 * DAY) return "away";
  return returnedAfterWeek(a) ? "loyal" : "recent";
}

function readers(db, now) {
  const recent = new Map(db.prepare(`SELECT account_id, COUNT(*) AS n FROM newsletter_recipients
    WHERE state = 'sent' AND sent_at > ? GROUP BY account_id`).all(iso(now - 30 * DAY)).map((r) => [r.account_id, r.n]));
  return db.prepare(`SELECT a.id, a.email, a.created_at, a.last_seen_at, a.feature_flags, s.ui_language FROM accounts a
    LEFT JOIN account_settings s ON s.account_id = a.id WHERE a.status = 'active' AND a.marketing_opt_in = 1`).all()
    // Letters are written in Russian.
    .filter((a) => !isInternalAccount(a) && (!a.ui_language || a.ui_language === "ru"))
    .map((a) => ({
      id: a.id, group: groupOf(a, now),
      freeAccess: parseFlags(a.feature_flags).includes("all_access"),
      tired: (recent.get(a.id) ?? 0) >= MAX_PER_MONTH,
    }));
}

const picks = (n) => (r) => !r.tired && (n.audience === "all" || r.group === n.audience) && !(n.skip_free_access && r.freeAccess);

// ─── Drafts ──────────────────────────────────────────────────────────────────

const get = (db, id) => db.prepare("SELECT * FROM newsletters WHERE id = ?").get(id) ?? fail(404, "Письмо не найдено.");

export function saveNewsletter(db, input, now = Date.now()) {
  const text = (v, max) => String(v ?? "").slice(0, max);
  const n = {
    subject: text(input.subject, 200), preview: text(input.preview, 200), body: text(input.body, 20_000),
    audience: AUDIENCES.includes(input.audience) ? input.audience : fail(400, "Неизвестная группа."),
    skip: input.skipFreeAccess === true ? 1 : 0,
  };
  if (input.id) {
    if (get(db, input.id).state !== "draft") fail(409, "Это письмо уже отправляется, изменить его нельзя.");
    db.prepare("UPDATE newsletters SET subject=?, preview=?, body=?, audience=?, skip_free_access=?, updated_at=? WHERE id=?")
      .run(n.subject, n.preview, n.body, n.audience, n.skip, iso(now), input.id);
    return get(db, input.id);
  }
  const id = randomUUID();
  db.prepare(`INSERT INTO newsletters (id, subject, preview, body, audience, skip_free_access, state, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?)`).run(id, n.subject, n.preview, n.body, n.audience, n.skip, iso(now), iso(now));
  return get(db, id);
}

export function deleteDraft(db, id) {
  if (get(db, id).state !== "draft") fail(409, "Удалить можно только черновик.");
  db.prepare("DELETE FROM newsletters WHERE id = ?").run(id);
}

export function previewNewsletter(input, { baseUrl }) {
  const letter = { subject: String(input.subject ?? ""), preview: String(input.preview ?? ""), body: String(input.body ?? "") };
  const { subject, html } = buildNewsletterEmail({ ...letter, name: "Анна", unsubscribeUrl: `${baseUrl}/`, assetBase: baseUrl });
  return { subject, html, problems: newsletterProblems(letter) };
}

// ─── Sending ─────────────────────────────────────────────────────────────────

export async function sendTest(db, id, { send, to, baseUrl }) {
  const n = get(db, id);
  const problems = newsletterProblems(n);
  if (problems.length) fail(400, problems.join(" "));
  const mail = buildNewsletterEmail({ ...n, name: "Дмитрий", unsubscribeUrl: `${baseUrl}/`, assetBase: baseUrl });
  await send({ ...mail, to, subject: `[Проба] ${mail.subject}` }, `newsletter-test-${randomUUID()}`);
  db.prepare("UPDATE newsletters SET tested_hash = ? WHERE id = ?").run(hashOf(n), id);
}

// `expected` is the number the owner saw on the button: if the group has changed, ask again.
export function startNewsletter(db, id, { expected }, now = Date.now()) {
  return withTransaction(db, () => {
    const n = get(db, id);
    if (n.state !== "draft") fail(409, "Это письмо уже отправляется.");
    if (n.tested_hash !== hashOf(n)) fail(409, "Сначала отправьте пробное письмо себе: текст менялся после пробы.");
    const ids = readers(db, now).filter(picks(n)).map((r) => r.id);
    if (!ids.length) fail(409, "В этой группе сейчас некому писать.");
    if (ids.length !== expected) fail(409, `Получателей теперь ${ids.length}. Проверьте число и отправьте ещё раз.`);
    const add = db.prepare("INSERT INTO newsletter_recipients (newsletter_id, account_id, state) VALUES (?, ?, 'pending')");
    for (const accountId of ids) add.run(id, accountId);
    db.prepare("UPDATE newsletters SET state='sending', started_at=?, updated_at=? WHERE id=?").run(iso(now), iso(now), id);
    return ids.length;
  });
}

export function setPaused(db, id, paused, now = Date.now()) {
  const [from, to] = paused ? ["sending", "paused"] : ["paused", "sending"];
  const { changes } = db.prepare("UPDATE newsletters SET state=?, pause_reason=NULL, updated_at=? WHERE id=? AND state=?").run(to, iso(now), id, from);
  if (!Number(changes)) fail(409, paused ? "Это письмо сейчас не отправляется." : "Это письмо не остановлено.");
}

function tokenFor(db, accountId) {
  db.prepare("INSERT OR IGNORE INTO newsletter_tokens (account_id, token) VALUES (?, ?)").run(accountId, randomBytes(24).toString("base64url"));
  return db.prepare("SELECT token FROM newsletter_tokens WHERE account_id = ?").get(accountId).token;
}

// One letter per call. Problems of the mail service hold the whole queue and cost the reader nothing;
// a refused address is marked and skipped; several refusals in a row stop the letter.
export function createNewsletterDispatcher(db, { send, canSend, baseUrl, now = Date.now, logger = console }) {
  let running = false, holdUntil = 0, troubles = 0, refusedInRow = 0;
  const mark = db.prepare("UPDATE newsletter_recipients SET state=?, sent_at=?, error=? WHERE newsletter_id=? AND account_id=?");
  const pause = (id, reason) => db.prepare("UPDATE newsletters SET state='paused', pause_reason=?, updated_at=? WHERE id=?").run(reason, iso(now()), id);
  return async function dispatch() {
    if (running || now() < holdUntil) return;
    running = true;
    try {
      const n = db.prepare("SELECT * FROM newsletters WHERE state = 'sending' ORDER BY started_at LIMIT 1").get();
      if (!n) return;
      const r = db.prepare(`SELECT r.*, a.email, a.first_name, a.status, a.marketing_opt_in FROM newsletter_recipients r JOIN accounts a ON a.id = r.account_id
        WHERE r.newsletter_id = ? AND r.state = 'pending' ORDER BY r.first_attempt_at IS NULL, a.last_seen_at DESC LIMIT 1`).get(n.id);
      if (!r) {
        db.prepare("UPDATE newsletters SET state='done', finished_at=?, updated_at=? WHERE id=?").run(iso(now()), iso(now()), n.id);
        return;
      }
      if (r.status !== "active" || !r.marketing_opt_in) return void mark.run("skipped", null, "unsubscribed", n.id, r.account_id);
      if (r.first_attempt_at && now() - r.first_attempt_at > RETRY_WINDOW) return void mark.run("failed", null, "uncertain", n.id, r.account_id);
      if (!canSend()) return;
      if (!r.first_attempt_at) db.prepare("UPDATE newsletter_recipients SET first_attempt_at=? WHERE newsletter_id=? AND account_id=?").run(now(), n.id, r.account_id);
      const api = `${baseUrl}/api/newsletter/unsubscribe?t=${tokenFor(db, r.account_id)}`;
      const mail = buildNewsletterEmail({ ...n, name: readerName(r.first_name), unsubscribeUrl: api, assetBase: baseUrl });
      try {
        await send({ ...mail, to: r.email, headers: { "List-Unsubscribe": `<${api}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }, `newsletter-${n.id}-${r.account_id}`);
        mark.run("sent", iso(now()), null, n.id, r.account_id);
        troubles = refusedInRow = 0;
      } catch (err) {
        const status = err?.resendStatus;
        if (status === 400 || status === 409 || status === 422) {
          mark.run("failed", null, String(status), n.id, r.account_id);
          if (++refusedInRow >= MAX_FAILURES_IN_ROW) {
            refusedInRow = 0;
            pause(n.id, "Почтовая служба отказала несколько раз подряд.");
          }
        } else {
          holdUntil = now() + Math.min(30 * 60_000, 60_000 * 2 ** troubles++);
        }
        logger.warn(`[newsletter] send failed (${status ?? err?.code ?? "network"})`);
      }
    } finally { running = false; }
  };
}

export function startNewsletterLoop(db, options) {
  const dispatch = createNewsletterDispatcher(db, options);
  const timer = setInterval(() => dispatch().catch((err) => console.warn(`[newsletter] queue failed: ${err.message}`)), 2000);
  timer.unref();
  return () => clearInterval(timer);
}

// ─── Unsubscribe ─────────────────────────────────────────────────────────────

export function unsubscribeByToken(db, token, now = Date.now()) {
  const row = db.prepare("SELECT account_id FROM newsletter_tokens WHERE token = ?").get(String(token ?? ""));
  if (!row) return false;
  withTransaction(db, () => {
    const { changes } = db.prepare("UPDATE accounts SET marketing_opt_in = 0, updated_at = ? WHERE id = ? AND marketing_opt_in = 1").run(iso(now), row.account_id);
    if (Number(changes)) db.prepare("INSERT INTO marketing_consent_events (account_id, action, text_version, source, created_at) VALUES (?, 'withdraw', ?, 'email_link', ?)")
      .run(row.account_id, MARKETING_CONSENT_VERSION, iso(now));
  });
  return true;
}

// ─── The admin page ──────────────────────────────────────────────────────────

export function listNewsletters(db, { perDay, testTo, now = Date.now() }) {
  const all = readers(db, now);
  const counts = (skip) => Object.fromEntries(AUDIENCES.map((audience) => [audience, all.filter(picks({ audience, skip_free_access: skip })).length]));
  const stats = db.prepare(`SELECT COUNT(*) AS total, SUM(state='sent') AS sent, SUM(state='failed') AS failed, SUM(state='skipped') AS skipped, SUM(state='pending') AS pending
    FROM newsletter_recipients WHERE newsletter_id = ?`);
  // No tracking pixels: what counts is who opened the app in the week after the letter, and who left.
  const came = db.prepare(`SELECT COUNT(*) AS n FROM newsletter_recipients r WHERE r.newsletter_id = ? AND r.state = 'sent' AND EXISTS (
    SELECT 1 FROM usage_events e WHERE e.account_id = r.account_id AND e.occurred_at > r.sent_at AND e.occurred_at < strftime('%Y-%m-%dT%H:%M:%fZ', r.sent_at, '+7 days'))`);
  const left = db.prepare(`SELECT COUNT(DISTINCT r.account_id) AS n FROM newsletter_recipients r JOIN marketing_consent_events e ON e.account_id = r.account_id
    WHERE r.newsletter_id = ? AND r.state = 'sent' AND e.action = 'withdraw' AND e.source = 'email_link' AND e.created_at > r.sent_at
      AND e.created_at < strftime('%Y-%m-%dT%H:%M:%fZ', r.sent_at, '+7 days')`);
  return {
    perDay, testTo, tired: all.filter((r) => r.tired).length,
    groups: { everyone: counts(0), withoutFreeAccess: counts(1) },
    letters: db.prepare("SELECT * FROM newsletters ORDER BY created_at DESC LIMIT 50").all().map((n) => ({
      id: n.id, subject: n.subject, preview: n.preview, body: n.body, audience: n.audience, skipFreeAccess: !!n.skip_free_access,
      state: n.state, pauseReason: n.pause_reason, tested: n.tested_hash === hashOf(n),
      createdAt: n.created_at, updatedAt: n.updated_at, startedAt: n.started_at, finishedAt: n.finished_at,
      ...(n.state === "draft" ? {} : { stats: { ...stats.get(n.id), came: came.get(n.id).n, left: left.get(n.id).n } }),
    })),
  };
}
