// How often browsers wipe the app's storage, and on what devices (docs/storage-resilience-plan.md, step 5).
// The latest state lives on the sign-in (auth_tokens.storage_json), which outlasts a wipe: so a wipe is stored
// together with what the device looked like before it. No students, lessons or names here.
const KEEP_DAYS = 180;
const MAX_PER_DAY = 20;
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms) => new Date(ms).toISOString();

const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.min(1e7, Math.round(v)) : null);
const PERSISTENCE = ["granted", "not_granted", "unsupported", "error"];
const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

function cleanState(s) {
  if (!s || typeof s !== "object") return null;
  return {
    usedMB: num(s.usedMB), quotaMB: num(s.quotaMB), topics: num(s.topics),
    persistence: PERSISTENCE.includes(s.persistence) ? s.persistence : null,
    standalone: s.standalone === true,
  };
}

const EVENTS = {
  wiped: (r) => ({ ok: r.ok === true }),
  empty_login: () => ({}),
  topics_restored: (r) => ({ total: num(r.total), done: num(r.done), failed: num(r.failed), noSpace: r.noSpace === true, seconds: num(r.seconds) }),
};

export function recordStorageReport(db, { accountId, tokenHash, device: parsedDevice, report, now = Date.now() }) {
  const kind = report?.kind;
  // iPadOS introduces itself as a Mac; a Mac has no touch screen.
  const device = parsedDevice === "Mac" && report?.touch === true ? "iPad" : parsedDevice;
  const state = cleanState(report?.state);

  if (Object.hasOwn(EVENTS, kind)) {
    const recent = db.prepare("SELECT COUNT(*) AS n FROM storage_events WHERE account_id = ? AND at > ?").get(accountId, iso(now - DAY)).n;
    const data = EVENTS[kind](report);
    let keep = recent < MAX_PER_DAY;
    if (kind === "wiped") {
      data.before = parse(db.prepare("SELECT storage_json FROM auth_tokens WHERE token_hash = ?").get(tokenHash)?.storage_json);
      // Installing on the home screen can carry the cookie into a fresh, empty storage: not a wipe.
      if (data.before?.standalone === false && state?.standalone) keep = false;
    }
    if (kind === "empty_login") {
      // Only a guess: the account was in use on a device of the same type within a month.
      const other = db.prepare(`SELECT storage_json FROM auth_tokens WHERE account_id = ? AND token_hash != ? AND last_seen_at > ? AND storage_json IS NOT NULL
        ORDER BY last_seen_at DESC`).all(accountId, tokenHash, iso(now - 30 * DAY)).map((t) => parse(t.storage_json)).find((s) => s?.device === device);
      if (!other) keep = false;
      data.before = other ?? null;
    }
    if (keep) {
      db.prepare("INSERT INTO storage_events (account_id, kind, at, device, version, data_json) VALUES (?, ?, ?, ?, ?, ?)")
        .run(accountId, kind, iso(now), device, String(report.version ?? "").slice(0, 30), JSON.stringify(data));
    }
    db.prepare("DELETE FROM storage_events WHERE at < ?").run(iso(now - KEEP_DAYS * DAY));
  }
  // After a wipe the state is that of an empty device: it must not hide the one before until the daily report.
  if (kind === "state" && state) {
    db.prepare("UPDATE auth_tokens SET storage_json = ? WHERE token_hash = ?").run(JSON.stringify({ ...state, device, at: iso(now) }), tokenHash);
  }
}

function median(values) {
  const sorted = values.filter((v) => v !== null && v !== undefined).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
}

export function getStorageOverview(db, requestedDays, now = Date.now()) {
  const days = [7, 30, KEEP_DAYS].includes(requestedDays) ? requestedDays : 30;
  const since = iso(now - days * DAY);
  const states = db.prepare("SELECT storage_json FROM auth_tokens WHERE storage_json IS NOT NULL").all()
    .map((row) => parse(row.storage_json)).filter((s) => s && s.at >= since);
  const devices = [...new Set(states.map((s) => s.device))].map((device) => {
    const own = states.filter((s) => s.device === device);
    return {
      device, count: own.length,
      protected: own.filter((s) => s.persistence === "granted").length,
      standalone: own.filter((s) => s.standalone).length,
      usedMB: median(own.map((s) => s.usedMB)), quotaMB: median(own.map((s) => s.quotaMB)),
    };
  }).sort((a, b) => b.count - a.count);
  const counts = Object.fromEntries(db.prepare("SELECT kind, COUNT(*) AS n FROM storage_events WHERE at >= ? GROUP BY kind").all(since).map((r) => [r.kind, r.n]));
  const events = db.prepare(`SELECT e.kind, e.at, e.device, e.version, e.data_json, a.email FROM storage_events e JOIN accounts a ON a.id = e.account_id
    WHERE e.at >= ? ORDER BY e.at DESC, e.id DESC LIMIT 200`).all(since).map(({ data_json: data, ...e }) => ({ ...e, data: parse(data) ?? {} }));
  return { days, devices, counts, events };
}
