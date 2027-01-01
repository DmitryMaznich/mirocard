// Who uses the app: the admin page's summary and the owner's weekly Telegram report.
// Totals only — no names, addresses or students leave this module.
import { readTopicInventory } from "./topic-catalog.mjs";
import { enqueueOwnerReport } from "./telegram-notifications.mjs";
import { withTransaction } from "./db.mjs";

const DAY = 86_400_000;
const PERIOD_DAYS = 30;
const CORE_DAYS = 4; // days with activity within the period
const WEEKLY_CORE_DAYS = 3;
const REPORT_HOUR = 9;
const WEEKS = 12;
const CACHE_MS = 10 * 60_000;
// The developer's account would drown everyone else's hours; our own domain is technical accounts.
// Free access for good (all_access) is a gift to real users: they count.
const isInternal = (a) => parseFlags(a.feature_flags).includes("catalog_all_access") || a.email.endsWith("@mironium.com");

const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Ljubljana", year: "numeric", month: "2-digit", day: "2-digit" });
const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Ljubljana", hour: "2-digit", hourCycle: "h23" });
// Dates are kept as local "YYYY-MM-DD" strings: they compare and shift without time-zone arithmetic.
export const localDay = (time) => dayFormat.format(new Date(time));
export const shiftDay = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const mondayOf = (day) => shiftDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

const parseFlags = (text) => { try { return JSON.parse(text) ?? []; } catch { return []; } };
const age = (iso, now) => (iso ? now - Date.parse(iso) : Infinity);
const returnedAfterWeek = (a) => Boolean(a.last_seen_at) && Date.parse(a.last_seen_at) - Date.parse(a.created_at) >= 7 * DAY;

function loadAccounts(db) {
  const all = db.prepare(`SELECT id, email, role, status, created_at, last_seen_at, marketing_opt_in, referral_source, feature_flags, browser_language,
    (SELECT ui_language FROM account_settings s WHERE s.account_id = a.id AND s.language_revision > 0) AS chosen_language,
    (SELECT COUNT(*) FROM account_topics t WHERE t.account_id = a.id AND t.deleted_at IS NULL) AS topics FROM accounts a`).all();
  const accounts = all.filter((a) => !isInternal(a));
  return { accounts, internal: all.length - accounts.length };
}

// Active days and hours per topic, for local days from..to. The server has one thread and the
// event log is large, so it is read one account at a time (by index), letting requests in between.
async function readActivity(db, accounts, from, to) {
  const since = new Date(Date.parse(`${from}T00:00:00Z`) - DAY).toISOString();
  const until = new Date(Date.parse(`${to}T00:00:00Z`) + 2 * DAY).toISOString();
  const events = db.prepare(`SELECT substr(occurred_at, 1, 13) AS hour, topic_id, SUM(active_ms) AS ms FROM usage_events
    WHERE account_id = ? AND occurred_at >= ? AND occurred_at < ? GROUP BY hour, topic_id`);
  // Lessons sent by old app versions come without events.
  const sessions = db.prepare(`SELECT substr(started_at, 1, 13) AS hour, topic_id, 0 AS ms FROM sessions
    WHERE account_id = ? AND started_at >= ? AND started_at < ? GROUP BY hour, topic_id`);
  const result = new Map();
  for (const { id, last_seen_at } of accounts) {
    if (!last_seen_at || last_seen_at < since) continue;
    const days = new Map(); // day -> Map(topic -> ms)
    for (const row of [...events.all(id, since, until), ...sessions.all(id, since, until)]) {
      const day = localDay(`${row.hour}:00:00Z`);
      if (day < from || day > to) continue;
      if (!days.has(day)) days.set(day, new Map());
      const topics = days.get(day);
      topics.set(row.topic_id, (topics.get(row.topic_id) ?? 0) + row.ms);
    }
    if (days.size) result.set(id, days);
    await new Promise((resolve) => setImmediate(resolve));
  }
  return result;
}

function topicTotals(activity, from = "", to = "9999") {
  const titles = new Map(readTopicInventory().map((t) => [t.id, typeof t.title === "string" ? t.title : t.title?.ru]));
  const totals = new Map();
  for (const days of activity.values()) {
    const own = new Map();
    for (const [day, topics] of days) {
      if (day < from || day > to) continue;
      for (const [id, ms] of topics) if (id) own.set(id, (own.get(id) ?? 0) + ms);
    }
    for (const [id, ms] of own) {
      const t = totals.get(id) ?? { id, title: titles.get(id) ?? id, people: 0, ms: 0 };
      t.people++;
      t.ms += ms;
      totals.set(id, t);
    }
  }
  return [...totals.values()].map(({ ms, ...t }) => ({ ...t, hours: Math.round(ms / 360_000) / 10 }))
    .sort((a, b) => b.hours - a.hours || b.people - a.people);
}

const count = (list, test) => list.reduce((n, x) => n + (test(x) ? 1 : 0), 0);
const paying = (db, ids) => count(
  db.prepare("SELECT DISTINCT account_id FROM provider_subscriptions WHERE status IN ('active', 'past_due')").all(), (r) => ids.has(r.account_id));

export async function buildAudienceSummary(db, now = Date.now()) {
  const { accounts, internal } = loadAccounts(db);
  const active = accounts.filter((a) => a.status === "active");
  const today = localDay(now);
  const activity = await readActivity(db, active, shiftDay(today, 1 - PERIOD_DAYS), today);
  const seen = (a, days) => age(a.last_seen_at, now) <= days * DAY;
  // Coming back after a week can be judged only a week after signing up.
  const retention = (list) => {
    const old = list.filter((a) => age(a.created_at, now) >= 7 * DAY);
    return { old: old.length, returned: count(old, returnedAfterWeek) };
  };

  const letters = active.filter((a) => a.marketing_opt_in);
  const recent = letters.filter((a) => seen(a, 30));
  const loyal = count(recent, returnedAfterWeek);

  const thisWeek = mondayOf(today);
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const from = shiftDay(thisWeek, -7 * i);
    const to = shiftDay(from, 6);
    const joined = active.filter((a) => { const d = localDay(a.created_at); return d >= from && d <= to; });
    return { from, to, joined: joined.length, ...retention(joined), complete: to < today && joined.every((a) => age(a.created_at, now) >= 7 * DAY) };
  });

  // By the browser's language; `chosen` — the app language picked by those who picked one: a German
  // browser with Russian chosen is most likely a Russian-speaking family.
  const languages = new Map();
  for (const a of active) {
    const entry = languages.get(a.browser_language) ?? { language: a.browser_language, people: 0, seen30: 0, chosen: {} };
    entry.people++;
    if (seen(a, 30)) entry.seen30++;
    if (a.chosen_language) entry.chosen[a.chosen_language] = (entry.chosen[a.chosen_language] ?? 0) + 1;
    languages.set(a.browser_language, entry);
  }

  const sources = new Map();
  for (const a of active) {
    const key = a.referral_source || "other";
    sources.set(key, [...(sources.get(key) ?? []), a]);
  }

  return {
    generatedAt: new Date(now).toISOString(),
    periodDays: PERIOD_DAYS, coreDays: CORE_DAYS, internal,
    totals: {
      active: active.length,
      specialists: count(active, (a) => a.role === "specialist"),
      parents: count(active, (a) => a.role === "parent"),
      pending: count(accounts, (a) => a.status === "pending"),
      removed: count(accounts, (a) => ["archived", "deleted", "purged"].includes(a.status)),
      withoutTopics: count(active, (a) => a.topics === 0),
      seen7: count(active, (a) => seen(a, 7)),
      seen30: count(active, (a) => seen(a, 30)),
      core: count([...activity.values()], (days) => days.size >= CORE_DAYS),
      paying: paying(db, new Set(active.map((a) => a.id))),
      ...retention(active),
    },
    letters: { total: letters.length, loyal, recent: recent.length - loyal, away: letters.length - recent.length },
    weeks,
    sources: [...sources].map(([source, list]) => ({ source, joined: list.length, ...retention(list) })).sort((a, b) => b.joined - a.joined),
    languages: [...languages.values()].sort((a, b) => (a.language === null) - (b.language === null) || b.people - a.people),
    topics: topicTotals(activity),
  };
}

// The page may ask again and again; the log is read at most once in ten minutes.
export function createAudienceSummary(db, { now = Date.now } = {}) {
  let cached = null;
  return function get() {
    if (cached && now() - cached.at < CACHE_MS) return cached.promise;
    const entry = { at: now() };
    entry.promise = buildAudienceSummary(db, entry.at).catch((err) => { if (cached === entry) cached = null; throw err; });
    cached = entry;
    return entry.promise;
  };
}

// Totals for the week that starts on `monday`, each with the week before it.
export async function buildWeeklyReport(db, monday) {
  const { accounts } = loadAccounts(db);
  const ids = new Set(accounts.map((a) => a.id));
  const weeks = [monday, shiftDay(monday, -7)].map((from) => ({ from, to: shiftDay(from, 6) }));
  const activity = await readActivity(db, accounts.filter((a) => a.status === "active"), weeks[1].from, weeks[0].to);
  const joinedDay = new Map(accounts.map((a) => [a.id, localDay(a.created_at)]));
  const archived = db.prepare("SELECT DISTINCT account_id, created_at FROM admin_account_events WHERE action = 'archive' AND created_at >= ?")
    .all(new Date(Date.parse(`${weeks[1].from}T00:00:00Z`) - DAY).toISOString()).filter((e) => ids.has(e.account_id));

  const [current, previous] = weeks.map(({ from, to }) => {
    const inWeek = (day) => day >= from && day <= to;
    const users = [...activity].map(([id, days]) => ({ id, days: count([...days.keys()], inWeek) })).filter((u) => u.days);
    return {
      joined: count([...joinedDay.values()], inWeek),
      removed: new Set(archived.filter((e) => inWeek(localDay(e.created_at))).map((e) => e.account_id)).size,
      active: users.length,
      returning: count(users, (u) => joinedDay.get(u.id) < from),
      core: count(users, (u) => u.days >= WEEKLY_CORE_DAYS),
    };
  });
  const sources = {};
  for (const a of accounts) {
    const day = joinedDay.get(a.id);
    if (day >= weeks[0].from && day <= weeks[0].to) sources[a.referral_source || "other"] = (sources[a.referral_source || "other"] ?? 0) + 1;
  }
  return {
    ...weeks[0], coreDays: WEEKLY_CORE_DAYS, current, previous, sources,
    topics: topicTotals(activity, weeks[0].from, weeks[0].to).filter((t) => t.hours > 0).slice(0, 5),
    paying: paying(db, ids),
  };
}

// The last full week, from Monday 9:00 local time.
export function dueReportWeek(now) {
  const monday = mondayOf(localDay(now));
  const early = localDay(now) === monday && Number(hourFormat.format(new Date(now))) < REPORT_HOUR;
  return shiftDay(monday, early ? -14 : -7);
}

export async function sendDueWeeklyReport(db, now = Date.now()) {
  const week = dueReportWeek(now);
  if (db.prepare("SELECT 1 FROM owner_weekly_reports WHERE week = ?").get(week)) return false;
  const report = await buildWeeklyReport(db, week);
  return withTransaction(db, () => {
    const { changes } = db.prepare("INSERT OR IGNORE INTO owner_weekly_reports (week, created_at) VALUES (?, ?)").run(week, new Date(now).toISOString());
    if (!Number(changes)) return false;
    enqueueOwnerReport(db, report, now);
    return true;
  });
}

export function startWeeklyReport(db, env = process.env) {
  if (env.TELEGRAM_ACCOUNT_NOTIFICATIONS !== "1") return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await sendDueWeeklyReport(db); }
    catch (err) { console.warn(`[weekly-report] failed: ${err.message}`); }
    finally { running = false; }
  };
  const timer = setInterval(tick, 10 * 60_000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
