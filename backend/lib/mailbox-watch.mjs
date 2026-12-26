import { ImapFlow } from "imapflow";
import { withTransaction } from "./db.mjs";
import { enqueueMailNotification } from "./telegram-notifications.mjs";

// Watches the support mailbox (hello@mironium.com, cPanel IMAP) and tells the
// owner in Telegram who wrote. Only the envelope is read -- sender, subject,
// date -- never the text, and the mailbox is opened read-only: nothing is
// marked as read, moved or deleted.

const DAY_MS = 86400000;
export const FIRST_SCAN_DAYS = 100;
// On the first scan every letter from a user is reported, but only this many
// of the latest from strangers (a public address collects spam).
export const FIRST_SCAN_OTHERS = 30;
const POLL_MS = 2 * 60_000;
const MAX_DELAY_MS = 30 * 60_000;
const FAILURES_BEFORE_ALERT = 3;

function isAutomatic(message) {
  const headers = message.headers?.toString("utf8") ?? "";
  return /^(list-unsubscribe|list-id):/im.test(headers)
    || /^auto-submitted:\s*(?!no\b)\S/im.test(headers)
    || /^precedence:\s*(bulk|list|junk)/im.test(headers)
    || /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply)\b/i.test(message.envelope?.from?.[0]?.address ?? "");
}

// `messages`: imapflow fetch results. Queues notifications and moves the
// position forward in one transaction, so a crash neither loses nor repeats any.
export function recordMessages(db, { mailbox, uidValidity, messages, firstScan }) {
  const findAccount = db.prepare("SELECT id FROM accounts WHERE email = ?");
  const letters = [];
  let automatic = 0;
  for (const message of [...messages].sort((a, b) => a.uid - b.uid)) {
    const from = message.envelope?.from?.[0] ?? {};
    const email = String(from.address ?? "").trim().toLowerCase();
    if (email === mailbox.toLowerCase()) continue;
    const accountId = email ? findAccount.get(email)?.id : undefined;
    // A user's letter is always reported, even if it looks automatic.
    if (!accountId && isAutomatic(message)) { automatic += 1; continue; }
    letters.push({ accountId, payload: {
      registered: Boolean(accountId), name: from.name || "", email,
      subject: message.envelope?.subject || "", receivedAt: new Date(message.internalDate).toISOString(),
    } });
  }

  const others = letters.filter((l) => !l.accountId);
  const omitted = new Set(firstScan ? others.slice(0, Math.max(0, others.length - FIRST_SCAN_OTHERS)) : []);

  withTransaction(db, () => {
    if (firstScan) {
      enqueueMailNotification(db, "mail_summary", {
        mailbox, days: FIRST_SCAN_DAYS, fromUsers: letters.length - others.length,
        fromOthers: others.length, omitted: omitted.size, automatic,
      });
    }
    for (const letter of letters) {
      if (!omitted.has(letter)) enqueueMailNotification(db, "mail", letter.payload, { accountId: letter.accountId });
    }
    const previous = getState(db, mailbox);
    const sameNumbering = previous?.uid_validity === uidValidity;
    const lastUid = Math.max(sameNumbering ? previous.last_uid : 0, ...messages.map((m) => m.uid));
    const lastReceived = Math.max(
      previous ? Date.parse(previous.last_received_at) : 0,
      ...messages.map((m) => new Date(m.internalDate).getTime()),
    );
    db.prepare(`INSERT INTO mailbox_state (mailbox, uid_validity, last_uid, last_received_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(mailbox) DO UPDATE SET uid_validity = excluded.uid_validity, last_uid = excluded.last_uid,
        last_received_at = excluded.last_received_at`)
      .run(mailbox, uidValidity, lastUid, new Date(lastReceived || Date.now()).toISOString());
  });
  return letters.length;
}

function getState(db, mailbox) {
  return db.prepare("SELECT * FROM mailbox_state WHERE mailbox = ?").get(mailbox) ?? null;
}

export async function checkMailbox(db, { mailbox, createClient, now = Date.now }) {
  const client = createClient();
  // imapflow also emits socket errors as events; without a listener they
  // would crash the whole server.
  client.on("error", () => {});
  try {
    await client.connect();
    const box = await client.mailboxOpen("INBOX", { readOnly: true });
    const uidValidity = String(box.uidValidity);
    const state = getState(db, mailbox);
    const continues = state?.uid_validity === uidValidity;

    let uids;
    if (continues) {
      // "N:*" always matches the newest message, even one already seen.
      uids = (await client.search({ uid: `${state.last_uid + 1}:*` }, { uid: true }) || []).filter((uid) => uid > state.last_uid);
    } else {
      // First scan, or the server renumbered the mailbox: go by date.
      const since = state ? new Date(state.last_received_at) : new Date(now() - FIRST_SCAN_DAYS * DAY_MS);
      uids = await client.search({ since }, { uid: true }) || [];
    }
    if (continues && uids.length === 0) return 0;

    let messages = [];
    if (uids.length) {
      for await (const message of client.fetch(uids, {
        uid: true, envelope: true, internalDate: true,
        headers: ["list-unsubscribe", "list-id", "auto-submitted", "precedence"],
      }, { uid: true })) messages.push(message);
    }
    if (state && !continues) {
      // SEARCH SINCE works in whole days: drop what was already reported.
      const seen = messages.filter((m) => new Date(m.internalDate).getTime() <= Date.parse(state.last_received_at));
      const lastSeenUid = Math.max(0, ...seen.map((m) => m.uid));
      messages = messages.filter((m) => !seen.includes(m));
      if (!messages.length) {
        db.prepare("UPDATE mailbox_state SET uid_validity = ?, last_uid = ? WHERE mailbox = ?").run(uidValidity, lastSeenUid, mailbox);
        return 0;
      }
    }
    return recordMessages(db, { mailbox, uidValidity, messages, firstScan: !state });
  } finally {
    client.close();
  }
}

// Never the raw error: it may echo the login command.
function describeFailure(err) {
  if (err?.authenticationFailed && err.serverResponseCode !== "UNAVAILABLE") return "почтовый сервер не принял логин или пароль";
  return `нет связи с почтовым сервером (${err?.code ?? "ошибка"})`;
}

// Polls with a growing pause after failures (a wrong password repeated every
// two minutes would get the server's address banned by cPanel), and tells the
// owner once when checking has stopped working.
export function createMailboxPoller(db, { mailbox, createClient, logger = console }) {
  let failures = 0;
  return async function poll() {
    try {
      await checkMailbox(db, { mailbox, createClient });
      failures = 0;
    } catch (err) {
      failures += 1;
      const reason = describeFailure(err);
      logger.warn(`[mailbox] check failed (${failures}): ${reason}`);
      if (failures === FAILURES_BEFORE_ALERT) enqueueMailNotification(db, "mail_failed", { mailbox, reason });
    }
    return Math.min(MAX_DELAY_MS, POLL_MS * 2 ** Math.min(failures, 10));
  };
}

export function startMailboxWatch(db, env = process.env) {
  const { SUPPORT_IMAP_HOST: host, SUPPORT_IMAP_USER: user, SUPPORT_IMAP_PASSWORD: pass } = env;
  if (env.TELEGRAM_ACCOUNT_NOTIFICATIONS !== "1" || !host || !user || !pass) return;
  const createClient = () => new ImapFlow({
    host: host.trim(), port: 993, secure: true, auth: { user: user.trim(), pass }, logger: false,
    connectionTimeout: 20_000, greetingTimeout: 20_000, socketTimeout: 60_000,
  });
  const poll = createMailboxPoller(db, { mailbox: user.trim(), createClient });
  const run = async () => { setTimeout(run, await poll()).unref(); };
  void run();
}
