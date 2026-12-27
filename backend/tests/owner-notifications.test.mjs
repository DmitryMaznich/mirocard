import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { initDb } from "../lib/db.mjs";
import { createAccount } from "../lib/account-repository.mjs";
import { eraseAccount } from "../lib/account-lifecycle.mjs";
import { createOrder } from "../lib/billing-repository.mjs";
import { processPaddleEvent } from "../lib/billing-subscriptions.mjs";
import { createTelegramDispatcher, formatNotification } from "../lib/telegram-notifications.mjs";
import { createSupportReplies, isTelegramWebhookAuthentic, telegramWebhookSecret } from "../lib/support-replies.mjs";
import { findTextPart, listAttachments, toPlainText } from "../lib/letter-text.mjs";
import { checkMailbox, createMailboxPoller, FIRST_SCAN_OTHERS } from "../lib/mailbox-watch.mjs";

const MAILBOX = "hello@example.test";
const rows = (db) => db.prepare("SELECT * FROM telegram_notifications ORDER BY rowid").all();
function setup() {
  const db = initDb(":memory:");
  const acc = createAccount(db, { email: "anna@example.test", passwordHash: "h", firstName: "Анна" });
  db.exec("DELETE FROM telegram_notifications");
  return { db, acc };
}
const take = (db) => { const r = rows(db); db.exec("DELETE FROM telegram_notifications"); return r; };

let n = 0;
const event = (kind, eventType, data) => ({ eventId: `evt_${++n}`, eventType, kind, [kind]: data });
const subscription = (acc, over = {}) => event("subscription", "subscription.updated", {
  subscriptionId: "sub_1", customerId: "ctm_1", status: "trialing", plan: "monthly",
  periodStart: "2026-12-01T00:00:00Z", periodEnd: "2026-12-16T00:00:00Z", scheduledCancelAt: null,
  canceledAt: null, pausedAt: null, updatedAt: `2026-12-01T00:00:${String(++n % 60).padStart(2, "0")}Z`, accountId: acc.id, ...over,
});
const transaction = (acc, amountMinor) => event("transaction", "transaction.completed", {
  transactionId: "txn", subscriptionId: "sub_1", customerId: "ctm_1", orderId: "order-1", accountId: acc.id, amountMinor, currency: "EUR",
});

test("a subscription's life is reported once per real change", () => {
  const { db, acc } = setup();
  n = 0;
  createOrder(db, acc.id, { provider: "paddle", plan: "monthly", orderId: "order-1", currency: "EUR", amountMinor: 990 });
  const types = (e) => { processPaddleEvent(db, e); return take(db).map((r) => r.type); };

  assert.deepEqual(types(subscription(acc)), []);
  const started = transaction(acc, 0);
  assert.deepEqual(types(started), ["subscription_trial"]);
  assert.deepEqual(types(started), []);                  // repeated delivery
  assert.deepEqual(types(transaction(acc, 0)), []);      // card update
  assert.deepEqual(types(subscription(acc, { status: "active" })), []);

  processPaddleEvent(db, transaction(acc, 990));
  const [charge] = take(db);
  assert.equal(charge.type, "payment_renewal");
  assert.match(formatNotification(charge), /Списание[\s\S]*Анна · anna@example\.test[\s\S]*Тариф: Месяц[\s\S]*Сумма: 9,90 EUR/);

  const cancelAt = "2027-01-16T00:00:00Z";
  assert.deepEqual(types(subscription(acc, { status: "active", scheduledCancelAt: cancelAt })), ["subscription_cancel_scheduled"]);
  assert.deepEqual(types(subscription(acc, { status: "active", scheduledCancelAt: cancelAt })), []);
  assert.deepEqual(types(subscription(acc, { status: "active" })), ["subscription_cancel_undone"]);
  assert.deepEqual(types(subscription(acc, { status: "active", plan: "annual" })), ["subscription_plan_changed"]);
  assert.deepEqual(types(subscription(acc, { status: "past_due", plan: "annual" })), ["subscription_past_due"]);
  assert.deepEqual(types(subscription(acc, { status: "canceled", plan: "annual" })), ["subscription_canceled"]);
  const refund = (status) => event("adjustment", "adjustment.updated", { action: "refund", status, type: "full", subscriptionId: "sub_1", accountId: acc.id, amountMinor: 990, currency: "EUR" });
  assert.deepEqual(types(refund("pending_approval")), []);
  assert.deepEqual(types(refund("approved")), ["refund"]);
  db.close();
});

test("a purchase without a trial is a first payment", () => {
  const { db, acc } = setup();
  createOrder(db, acc.id, { provider: "paddle", plan: "annual", orderId: "order-1", currency: "EUR", amountMinor: 7990 });
  processPaddleEvent(db, transaction(acc, 7990));
  assert.match(formatNotification(rows(db)[0]), /Покупка подписки[\s\S]*Тариф: Год[\s\S]*79,90 EUR/);
  db.close();
});

const DAY = 86400000;
const letter = (uid, address, over = {}) => ({
  uid, internalDate: new Date(Date.now() - DAY + uid * 1000), headers: Buffer.from(over.headers ?? ""),
  bodyStructure: { type: "text/plain" },
  envelope: { from: [{ name: over.name ?? "", address }], subject: over.subject ?? `Письмо ${uid}`, messageId: `<m${uid}@x>`, replyTo: over.replyTo },
});
function fakeMailbox(box) {
  return () => ({
    usable: true, on() {}, close() {},
    async download(uid, part) { assert.equal(part, "1"); return { content: [Buffer.from(`Текст ${uid}`)] }; },
    async connect() { if (box.error) throw box.error; },
    async mailboxOpen(_name, options) { assert.equal(options.readOnly, true); return { uidValidity: BigInt(box.validity) }; },
    async search(q) {
      if (q.uid) { // like a real server: "N:*" matches the newest message even below N
        const from = Number(q.uid.split(":")[0]);
        const max = Math.max(...box.messages.map((m) => m.uid));
        return box.messages.map((m) => m.uid).filter((u) => u >= Math.min(from, max));
      }
      return box.messages.filter((m) => m.internalDate >= new Date(q.since.toISOString().slice(0, 10))).map((m) => m.uid);
    },
    async *fetch(uids) { for (const m of box.messages) if (uids.includes(m.uid)) yield m; },
  });
}

test("first scan summarises and lists letters; later checks report only new ones", async () => {
  const { db, acc } = setup();
  const box = { validity: 1, messages: [
    { ...letter(1, "old@example.test"), internalDate: new Date(Date.now() - 200 * DAY) },
    letter(2, "Anna@Example.test", { name: "Анна", subject: "Не открывается\r\nтема" }),
    letter(3, "stranger@example.test"),
    letter(4, "news@shop.test", { headers: "List-Unsubscribe: <x>\r\n" }),
    letter(5, MAILBOX),
  ] };
  const check = () => checkMailbox(db, { mailbox: MAILBOX, createClient: fakeMailbox(box) });
  await check();
  const [summary, user, stranger, ...rest] = take(db);
  assert.equal(rest.length, 0);
  assert.match(formatNotification(summary), /пользователей Mironium — 1\nот других людей — 1\nрассылок и автоматических — 1/);
  assert.equal(user.account_id, acc.id);
  assert.match(formatNotification(user), /^✉️ Письмо от пользователя\nАнна · anna@example\.test\nТема: Не открывается {2}тема\nПолучено: .*\n\nТекст 2$/);
  assert.match(formatNotification(stranger), /адреса нет среди пользователей/);

  await check();
  assert.equal(rows(db).length, 0);
  box.messages.push(letter(6, "anna@example.test", { headers: "Auto-Submitted: auto-replied\r\n" }));
  await check();
  assert.equal(rows(db).length, 1); // a user's letter is never filtered out

  // The server renumbered the mailbox: nothing repeats, new letters still arrive.
  db.exec("DELETE FROM telegram_notifications");
  box.validity = 2;
  box.messages.forEach((m, i) => { m.uid = i + 100; });
  await check();
  assert.equal(rows(db).length, 0);
  box.messages.push({ ...letter(106, "anna@example.test"), internalDate: new Date() });
  await check();
  assert.equal(rows(db).length, 1);
  eraseAccount(db, acc.id);
  assert.deepEqual(rows(db).map((r) => r.type), ["erased"]);
  db.close();
});

test("first scan limits strangers but not users", async () => {
  const { db } = setup();
  const messages = Array.from({ length: FIRST_SCAN_OTHERS + 5 }, (_, i) => letter(i + 1, `s${i}@example.test`));
  messages.push(letter(90, "anna@example.test"));
  await checkMailbox(db, { mailbox: MAILBOX, createClient: fakeMailbox({ validity: 1, messages }) });
  assert.equal(rows(db).length, 1 + FIRST_SCAN_OTHERS + 1);
  assert.match(formatNotification(rows(db)[0]), /показаны последние 30/);
  db.close();
});

test("a broken mailbox is reported once, with growing pauses and no secrets in the log", async () => {
  const { db } = setup();
  const log = [];
  const box = { validity: 1, messages: [], error: Object.assign(new Error("LOGIN secret-pass"), { authenticationFailed: true }) };
  const poll = createMailboxPoller(db, { mailbox: MAILBOX, createClient: fakeMailbox(box), logger: { warn: (m) => log.push(m) } });
  const delays = [];
  for (let i = 0; i < 6; i++) delays.push((await poll()) / 60_000);
  assert.deepEqual(delays, [4, 8, 16, 30, 30, 30]);
  assert.deepEqual(rows(db).map((r) => r.type), ["mail_failed"]);
  assert.match(formatNotification(rows(db)[0]), /не принял логин или пароль/);
  assert.doesNotMatch(log.join() + rows(db)[0].payload, /secret-pass/);
  delete box.error;
  assert.equal(await poll(), 2 * 60_000);
  db.close();
});

test("an existing database loses the old type CHECK and keeps its queue", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "telegram-check-"));
  try {
    const file = path.join(dir, "old.db");
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE telegram_notifications (id TEXT PRIMARY KEY, account_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('registered', 'archived', 'erased')), payload TEXT NOT NULL,
      created_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL);
      INSERT INTO telegram_notifications VALUES ('a', 'acc', 'erased', '{}', '2026-12-01T00:00:00Z', 2, 5);`);
    old.close();
    for (let i = 0; i < 2; i++) {
      const db = initDb(file);
      assert.equal(rows(db)[0].attempts, 2);
      db.prepare("INSERT INTO telegram_notifications VALUES (?, '', 'mail', '{}', 'x', 0, 0)").run(`m${i}`);
      db.close();
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("replying to a letter in Telegram emails its author, once, in the same thread", async () => {
  const { db, acc } = setup();
  await checkMailbox(db, { mailbox: MAILBOX, createClient: fakeMailbox({ validity: 1, messages: [
    letter(7, "anna@example.test", { subject: "Вопрос", headers: "References: <a@x>\r\n <b@x>\r\n" }),
  ] }) });
  let id = 100;
  const said = [];
  const fetchImpl = async (_url, opts) => {
    said.push(JSON.parse(opts.body).text);
    return { ok: true, json: async () => ({ ok: true, result: { message_id: ++id } }) };
  };
  const dispatch = createTelegramDispatcher(db, { token: "t", chatId: "5", fetchImpl, now: () => Date.now() + 1000 });
  await dispatch(); // summary → 101
  await dispatch(); // letter → 102
  assert.equal(rows(db).length, 0);

  const sent = [];
  let fail = [];
  const handle = createSupportReplies(db, { token: "t", ownerId: "5", from: "Д <hello@example.test>", fetchImpl, logger: { warn() {} },
    send: async (email, key) => { const err = fail.shift(); if (err) throw err; sent.push({ ...email, key }); } });
  const say = (message_id, reply, over = {}) => handle({ message: {
    message_id, chat: { id: 5, type: "private" }, from: { id: 5 }, text: "Здравствуйте!\n<b>",
    ...(reply ? { reply_to_message: { message_id: reply } } : {}), ...over } });

  await say(200, 102, { from: { id: 6 } });                          // not the owner
  await say(200, 102, { chat: { id: -1, type: "supergroup" } });     // testers group
  assert.equal(sent.length, 0);
  assert.equal(said.length, 2);
  await say(201);
  assert.match(said.at(-1), /Никому не отправлено/);
  await say(202, 102, { text: undefined, photo: [{}] });
  assert.match(said.at(-1), /только текст/);
  assert.equal(sent.length, 0);

  await say(203, 102);
  assert.equal(sent[0].to, "anna@example.test");
  assert.equal(sent[0].subject, "Re: Вопрос");
  assert.deepEqual(sent[0].headers, { "In-Reply-To": "<m7@x>", References: "<a@x> <b@x> <m7@x>" });
  assert.match(sent[0].html, /Здравствуйте!\n&lt;b&gt;/);
  assert.equal(said.at(-1), "✅ Отправлено на anna@example.test");

  fail = [new Error("timeout")];
  await say(204, id); // a reply to the confirmation; the first attempt fails
  assert.equal(sent.length, 2);
  fail = [1, 2].map(() => Object.assign(new Error("x"), { resendStatus: 429 }));
  await say(205, 102);
  assert.equal(sent.length, 2);
  assert.match(said.at(-1), /не отправлено.*429/);

  eraseAccount(db, acc.id);
  assert.equal(db.prepare("SELECT count(*) n FROM support_letters").get().n, 0);
  db.close();
});

test("webhook secret", () => {
  assert.equal(isTelegramWebhookAuthentic(telegramWebhookSecret("t"), "t"), true);
  for (const [header, token] of [["x", "t"], [undefined, "t"], [telegramWebhookSecret("other"), "t"], ["", undefined]]) {
    assert.equal(isTelegramWebhookAuthentic(header, token), false);
  }
});

test("letter text: part choice, HTML, quoted history, length limit", () => {
  const structure = { type: "multipart/mixed", childNodes: [
    { type: "multipart/alternative", childNodes: [{ type: "text/html", part: "1.2" }, { type: "text/plain", part: "1.1" }] },
    { type: "image/png", part: "2", disposition: "attachment", dispositionParameters: { filename: "экран.png" } },
  ] };
  assert.deepEqual(findTextPart(structure), { part: "1.1", type: "text/plain" });
  assert.deepEqual(listAttachments(structure), ["экран.png"]);
  assert.equal(toPlainText("Спасибо!\r\n\r\n> старое\r\n> письмо\r\n", "text/plain"), "Спасибо!");
  assert.equal(toPlainText("<style>x{}</style><p>Не&nbsp;работает</p><div>5 &lt; 6 &#1071;</div><blockquote>старое</blockquote>", "text/html"), "Не работает\n5 < 6 Я");
  const text = formatNotification({ type: "mail", created_at: new Date().toISOString(), payload: JSON.stringify({
    registered: true, name: "я".repeat(500), email: "e".repeat(500), replyTo: "r".repeat(500), subject: "s".repeat(500),
    receivedAt: new Date().toISOString(), attachments: ["a".repeat(900)], text: "😀".repeat(4000) }) });
  assert.ok(text.length <= 4096);
  assert.ok(text.isWellFormed());
});
