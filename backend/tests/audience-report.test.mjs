import { test } from "node:test";
import assert from "node:assert/strict";
import { initDb } from "../lib/db.mjs";
import { createAccount } from "../lib/account-repository.mjs";
import { appendUsageEvent } from "../lib/usage-repository.mjs";
import { formatNotification } from "../lib/telegram-notifications.mjs";
import { buildAudienceSummary, createAudienceSummary, dueReportWeek, mondayOf, sendDueWeeklyReport } from "../lib/audience-report.mjs";

const now = Date.parse("2026-12-26T10:00:00Z"); // Saturday; the last full week is 14–20 December
let n = 0;
function add(db, { created, seen = created, status = "active", optIn = 0, flags = [], source = "instagram", role = "parent" }) {
  const { id } = createAccount(db, { email: `u${++n}@example.test`, passwordHash: "h", firstName: "Секретное имя", role });
  db.prepare("UPDATE accounts SET created_at=?, last_seen_at=?, status=?, marketing_opt_in=?, feature_flags=?, referral_source=? WHERE id=?")
    .run(created, seen, status, optIn, JSON.stringify(flags), source, id);
  return id;
}
const use = (db, id, at, topicId = "propis2", ms = 30000) =>
  appendUsageEvent(db, id, { id: `e${++n}`, kind: "time", occurredAt: at, topicId, foregroundMs: ms, activeMs: ms }, now);

function fixture() {
  const db = initDb(":memory:");
  const loyal = add(db, { created: "2026-12-01T10:00:00Z", seen: "2026-12-25T10:00:00Z", optIn: 1 });
  for (const d of [15, 16, 17, 25]) for (let i = 0; i < 30; i++) use(db, loyal, `2026-12-${d}T10:${String(i).padStart(2, "0")}:00Z`);
  // 23:30 UTC on Sunday the 13th is already Monday the 14th in Ljubljana.
  const fresh = add(db, { created: "2026-12-13T23:30:00Z", seen: "2026-12-13T23:40:00Z", optIn: 1, source: "friend", role: "specialist" });
  use(db, fresh, "2026-12-13T23:35:00Z");
  add(db, { created: "2026-10-27T10:00:00Z", optIn: 1 });
  add(db, { created: "2026-12-24T10:00:00Z", flags: ["all_access"] }); // a gift, still a user
  add(db, { created: "2026-12-15T10:00:00Z", status: "pending" });
  const gone = add(db, { created: "2026-11-01T10:00:00Z", status: "archived" });
  db.prepare("INSERT INTO admin_account_events VALUES ('x', ?, 'archive', 'self', '', '{}', '2026-12-16T10:00:00Z')").run(gone);
  const own = add(db, { created: "2026-05-01T10:00:00Z", seen: "2026-12-26T09:00:00Z", flags: ["all_access", "catalog_all_access"] });
  for (const d of [15, 16, 17, 18]) use(db, own, `2026-12-${d}T10:00:00Z`, "comparison");
  db.exec("DELETE FROM telegram_notifications");
  return { db, loyal };
}

test("summary counts people, returns, letters and topics without internal accounts", async () => {
  const { db, loyal } = fixture();
  db.prepare("UPDATE accounts SET browser_language='de' WHERE id=?").run(loyal);
  db.prepare("UPDATE account_settings SET ui_language='ru', language_revision=1 WHERE account_id=?").run(loyal);
  const s = await buildAudienceSummary(db, now);
  assert.equal(s.internal, 1);
  assert.deepEqual(s.totals, {
    active: 4, specialists: 1, parents: 3, pending: 1, removed: 1, withoutTopics: 4,
    seen7: 2, seen30: 3, core: 1, paying: 0, old: 3, returned: 1,
  });
  assert.deepEqual(s.letters, { total: 3, loyal: 1, recent: 1, away: 1 });
  assert.deepEqual(s.weeks[0], { from: "2026-12-21", to: "2026-12-27", joined: 1, old: 0, returned: 0, complete: false });
  assert.equal(s.weeks.find((w) => w.from === "2026-12-14").joined, 1);
  assert.deepEqual(s.sources.map((x) => [x.source, x.joined]), [["instagram", 3], ["friend", 1]]);
  assert.deepEqual(s.languages, [{ language: "de", people: 1, seen30: 1, chosen: { ru: 1 } }, { language: null, people: 3, seen30: 2, chosen: {} }]);
  assert.deepEqual(s.topics, [{ id: "propis2", title: "Прописи", people: 2, hours: 1 }]);
  assert.doesNotMatch(JSON.stringify(s), /example\.test|Секретное/);
});

test("the page's summary is computed once in ten minutes", () => {
  const { db } = fixture();
  let time = now;
  const get = createAudienceSummary(db, { now: () => time });
  const first = get();
  assert.equal(get(), first);
  time += 11 * 60_000;
  assert.notEqual(get(), first);
});

test("the weekly report is due from Monday 9:00 in Ljubljana", () => {
  assert.equal(mondayOf("2026-12-27"), "2026-12-21");
  assert.equal(dueReportWeek(now), "2026-12-14");
  assert.equal(dueReportWeek(Date.parse("2026-12-28T07:59:00Z")), "2026-12-14");
  assert.equal(dueReportWeek(Date.parse("2026-12-28T08:00:00Z")), "2026-12-21");
  assert.equal(dueReportWeek(Date.parse("2026-07-06T07:00:00Z")), "2026-06-29"); // summer time
});

test("the weekly report goes out once and holds only totals", async () => {
  const { db } = fixture();
  assert.deepEqual(await Promise.all([sendDueWeeklyReport(db, now), sendDueWeeklyReport(db, now)]).then((r) => r.sort()), [false, true]);
  assert.equal(await sendDueWeeklyReport(db, now), false);
  const rows = db.prepare("SELECT * FROM telegram_notifications").all();
  assert.equal(rows.length, 1);
  const text = formatNotification(rows[0]);
  assert.match(text, /Неделя 14\.12 – 20\.12/);
  assert.match(text, /Новые регистрации: 2 \(неделей раньше 0\)/);
  assert.match(text, /Удалили аккаунт: 1 /);
  assert.match(text, /Заходили за неделю: 2 /);
  assert.match(text, /Из них не новички: 1 /);
  assert.match(text, /Были 3 дня и больше: 1 /);
  assert.match(text, /Прописи — 0,8 ч, человек: 2/);
  assert.doesNotMatch(rows[0].payload + text, /example\.test|Секретное|Сравнение/);
  assert.equal(await sendDueWeeklyReport(db, now + 3 * 86_400_000), true);
});
