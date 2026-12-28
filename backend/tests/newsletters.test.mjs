import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const frontendDir = mkdtempSync(path.join(tmpdir(), "mirocard-newsletter-dist-"));
mkdirSync(path.join(frontendDir, "decks"), { recursive: true });
writeFileSync(path.join(frontendDir, "decks", "catalog.json"), JSON.stringify({ decks: [] }));
process.env.MIROCARD_DATA_DIR = mkdtempSync(path.join(tmpdir(), "mirocard-newsletter-data-"));
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.MIROCARD_ADMIN_TOKEN = "test-admin-token-0123456789";
process.env.APP_BASE_URL = "https://app.example.test";
const { router, db: serverDb } = await import("../server.mjs");
const { initDb } = await import("../lib/db.mjs");
const { createAccount } = await import("../lib/account-repository.mjs");
const { eraseAccount } = await import("../lib/account-lifecycle.mjs");
const { buildNewsletterEmail, fillName, newsletterProblems, readerName } = await import("../lib/newsletter-email.mjs");
const nl = await import("../lib/newsletters.mjs");
const server = createServer(router);
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/api`;
test.after(() => server.close());

const now = Date.parse("2026-12-28T10:00:00Z");
const baseUrl = "https://app.example.test";
const letter = { subject: "{имя}, привет", preview: "п", body: "Здравствуйте, {имя}!\n\nТекст", audience: "all" };
let n = 0;
function add(db, { created = "2026-12-01T10:00:00Z", seen = "2026-12-27T10:00:00Z", optIn = 1, status = "active", flags = [], language, name = "Анна" } = {}) {
  const { id } = createAccount(db, { email: `r${++n}@example.test`, passwordHash: "h", firstName: name });
  db.prepare("UPDATE accounts SET created_at=?, last_seen_at=?, marketing_opt_in=?, status=?, feature_flags=? WHERE id=?").run(created, seen, optIn, status, JSON.stringify(flags), id);
  if (language) {
    db.prepare("INSERT OR IGNORE INTO account_settings (account_id, updated_at) VALUES (?, ?)").run(id, created);
    db.prepare("UPDATE account_settings SET ui_language=? WHERE account_id=?").run(language, id);
  }
  return id;
}
const quiet = { warn() {} };
async function ready(db, over = {}) {
  const { id } = nl.saveNewsletter(db, { ...letter, ...over }, now);
  await nl.sendTest(db, id, { send: async () => "x", to: "owner@example.test", baseUrl });
  return id;
}
const drain = async (dispatch, times = 20) => { for (let i = 0; i < times; i++) await dispatch(); };
const states = (db, id) => Object.fromEntries(db.prepare("SELECT account_id, state FROM newsletter_recipients WHERE newsletter_id=?").all(id).map((r) => [r.account_id, r.state]));

test("the letter: name, marks, escaping, footer without the street", () => {
  const mail = buildNewsletterEmail({
    subject: "{имя}, новость", body: "Здравствуйте, {имя}!\n\n**Важно** <script>\n\n- раз\n- два\n\n[Открыть](https://app.mironium.com/)\n\n![Буква](https://app.mironium.com/email/a.jpg)",
    name: "Анна", unsubscribeUrl: "https://x.test/u?t=1", assetBase: baseUrl,
  });
  assert.equal(mail.subject, "Анна, новость");
  assert.match(mail.html, /<strong>Важно<\/strong> &lt;script&gt;/);
  assert.match(mail.html, /<li[^>]*>раз<\/li><li[^>]*>два<\/li>/);
  assert.match(mail.html, /href="https:\/\/app\.mironium\.com\/"[^>]*>Открыть<\/a>/);
  assert.match(mail.text, /Открыть: https:\/\/app\.mironium\.com\/\n/);
  assert.match(mail.text, /Отписаться: https:\/\/x\.test\/u\?t=1/);
  assert.match(mail.html + mail.text, /SMART SOLUTIONS d\.o\.o\., Словения/);
  assert.doesNotMatch(mail.html + mail.text, /Kamnica/);
  assert.doesNotMatch(mail.html, /<style/);
  assert.equal(fillName("{имя}, можно вопрос?", ""), "Можно вопрос?");
  assert.equal(fillName("Здравствуйте, {имя}!", ""), "Здравствуйте!");
  assert.deepEqual(["  Анна  Мария ", "test", "a@b.c", "$&"].map(readerName), ["Анна Мария", "", "", ""]);
});

test("a broken letter is named before it is sent", () => {
  assert.deepEqual(newsletterProblems(letter), []);
  const bad = (body, subject = "т") => newsletterProblems({ subject, body }).length;
  assert.equal(bad("", ""), 2);
  assert.equal(bad("[Кнопка](javascript:alert)"), 1);
  assert.equal(bad("![к](https://other.test/a.jpg)"), 1);
  assert.equal(bad("текст [Кнопка](https://a.test)"), 1);
  assert.equal(bad("С [дата] будет"), 1);
  assert.equal(bad("Привет, {name}"), 1);
});

test("only readers who agreed, in their group; free access can be left out", async () => {
  const db = initDb(":memory:");
  add(db);
  add(db, { flags: ["all_access"] });
  add(db, { created: "2026-12-26T10:00:00Z" });
  add(db, { created: "2026-10-01T10:00:00Z", seen: "2026-10-02T10:00:00Z", language: "ru" });
  add(db, { optIn: 0 });
  add(db, { status: "archived" });
  add(db, { language: "sl" });
  add(db, { flags: ["catalog_all_access"] });
  const { groups } = nl.listNewsletters(db, { perDay: 50, testTo: "", now });
  assert.deepEqual(groups.everyone, { loyal: 2, recent: 1, away: 1, all: 4 });
  assert.deepEqual(groups.withoutFreeAccess, { loyal: 1, recent: 1, away: 1, all: 3 });
});

test("no sending without a test of exactly this text and the number the owner saw", async () => {
  const db = initDb(":memory:");
  add(db);
  const { id } = nl.saveNewsletter(db, letter, now);
  assert.throws(() => nl.startNewsletter(db, id, { expected: 1 }, now), { status: 409 });
  await nl.sendTest(db, id, { send: async () => "x", to: "owner@example.test", baseUrl });
  nl.saveNewsletter(db, { ...letter, id, body: "Другое" }, now);
  assert.throws(() => nl.startNewsletter(db, id, { expected: 1 }, now), { message: /пробное/ });
  await nl.sendTest(db, id, { send: async () => "x", to: "owner@example.test", baseUrl });
  assert.throws(() => nl.startNewsletter(db, id, { expected: 2 }, now), { message: /теперь 1/ });
  assert.equal(nl.startNewsletter(db, id, { expected: 1 }, now), 1);
  assert.throws(() => nl.startNewsletter(db, id, { expected: 1 }, now), { status: 409 });
  assert.throws(() => nl.saveNewsletter(db, { ...letter, id }, now), { status: 409 });
  assert.throws(() => nl.deleteDraft(db, id), { status: 409 });
});

test("each reader gets one letter; those who left meanwhile get none", async () => {
  const db = initDb(":memory:");
  const [a, b] = [add(db), add(db)];
  const id = await ready(db);
  nl.startNewsletter(db, id, { expected: 2 }, now);
  db.prepare("UPDATE accounts SET marketing_opt_in=0 WHERE id=?").run(b);
  const sent = [];
  const dispatch = nl.createNewsletterDispatcher(db, { send: async (mail, key) => { sent.push([mail, key]); }, canSend: () => true, baseUrl, now: () => now, logger: quiet });
  await Promise.all([dispatch(), dispatch()]);
  await drain(dispatch);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1], `newsletter-${id}-${a}`);
  assert.match(sent[0][0].headers["List-Unsubscribe"], /^<https:\/\/app\.example\.test\/api\/newsletter\/unsubscribe\?t=[\w-]{32}>$/);
  assert.deepEqual(states(db, id), { [a]: "sent", [b]: "skipped" });
  assert.equal(db.prepare("SELECT state FROM newsletters").get().state, "done");
  // Two letters in 30 days are the limit.
  const second = await ready(db);
  nl.startNewsletter(db, second, { expected: 1 }, now);
  await drain(dispatch);
  assert.equal(sent.length, 2);
  assert.equal(nl.listNewsletters(db, { perDay: 1, testTo: "", now }).groups.everyone.all, 0);
  assert.equal(nl.listNewsletters(db, { perDay: 1, testTo: "", now }).tired, 1);
  // Erasure takes the marks with it.
  eraseAccount(db, a, now);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM newsletter_recipients WHERE account_id=?").get(a).n, 0);
});

test("trouble with the mail service holds the queue, refusals stop the letter, the daily limit and pause are kept", async () => {
  const db = initDb(":memory:");
  for (let i = 0; i < 7; i++) add(db);
  const id = await ready(db);
  nl.startNewsletter(db, id, { expected: 7 }, now);
  let time = now, open = false, answer = null, tries = 0;
  const dispatch = nl.createNewsletterDispatcher(db, { send: async () => { tries++; if (answer) throw Object.assign(new Error("x"), { resendStatus: answer }); }, canSend: () => open, baseUrl, now: () => time, logger: quiet });
  await drain(dispatch);
  assert.equal(tries, 0);
  open = true; answer = 429;
  await drain(dispatch);
  assert.equal(tries, 1);
  assert.deepEqual(new Set(Object.values(states(db, id))), new Set(["pending"]));
  time += 61_000; answer = null;
  await dispatch();
  assert.equal(Object.values(states(db, id)).filter((s) => s === "sent").length, 1);
  nl.setPaused(db, id, true, time);
  await drain(dispatch);
  assert.equal(tries, 2);
  nl.setPaused(db, id, false, time);
  answer = 422;
  await drain(dispatch);
  assert.equal(tries, 7);
  const row = db.prepare("SELECT state, pause_reason FROM newsletters").get();
  assert.equal(row.state, "paused");
  assert.match(row.pause_reason, /отказала/);
});

test("admin and unsubscribe over HTTP", async () => {
  const call = (method, p, body, token = process.env.MIROCARD_ADMIN_TOKEN) => fetch(base + p, { method, headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  for (const [m, p] of [["GET", "/admin/newsletters"], ["POST", "/admin/newsletters"], ["POST", "/admin/newsletters/preview"], ["POST", "/admin/newsletters/x/send"]])
    assert.equal((await call(m, p, m === "POST" ? {} : undefined, "wrong")).status, 403);
  const { id } = await (await call("POST", "/admin/newsletters", letter)).json();
  assert.equal((await (await call("GET", "/admin/newsletters")).json()).letters[0].id, id);
  assert.match((await (await call("POST", "/admin/newsletters/preview", letter)).json()).html, /Здравствуйте, Анна!/);
  assert.equal((await call("POST", `/admin/newsletters/${id}/send`, { confirmed: true, expected: 0 })).status, 409);

  const account = add(serverDb);
  const token = "a".repeat(32);
  serverDb.prepare("INSERT INTO newsletter_tokens VALUES (?, ?)").run(account, token);
  const opted = () => serverDb.prepare("SELECT marketing_opt_in AS o FROM accounts WHERE id=?").get(account).o;
  const page = await fetch(`${base}/newsletter/unsubscribe?t=${token}`);
  assert.match(await page.text(), /<form method="post"/);
  assert.equal(opted(), 1, "opening the link alone changes nothing");
  const oneClick = await fetch(`${base}/newsletter/unsubscribe?t=${token}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" });
  assert.equal(oneClick.status, 200);
  assert.equal(opted(), 0);
  assert.equal(serverDb.prepare("SELECT source FROM marketing_consent_events WHERE account_id=?").get(account).source, "email_link");
  assert.equal((await fetch(`${base}/newsletter/unsubscribe?t=${"b".repeat(32)}`, { method: "POST" })).status, 400);
  assert.equal((await fetch(`${base}/newsletter/unsubscribe?t=<script>`)).status, 400);
});
