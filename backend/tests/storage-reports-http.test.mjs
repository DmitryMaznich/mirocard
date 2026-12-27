// Storage reports: the state before a wipe is kept with it, guesses are filtered, the admin sees totals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const frontendDir = mkdtempSync(path.join(tmpdir(), "mirocard-storage-dist-"));
mkdirSync(path.join(frontendDir, "decks"), { recursive: true });
writeFileSync(path.join(frontendDir, "decks", "catalog.json"), JSON.stringify({ decks: [] }));
process.env.MIROCARD_DATA_DIR = mkdtempSync(path.join(tmpdir(), "mirocard-storage-data-"));
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.AUTH_SECRET = "test-auth-secret";
process.env.ACCOUNT_SECRET = "test-account-secret";
process.env.MIROCARD_ADMIN_TOKEN = "test-admin-token-0123456789";
process.env.APP_BASE_URL = "https://app.example.test";

const { router, db } = await import("../server.mjs");
const { createAccount, activateAccount } = await import("../lib/account-repository.mjs");
const { createPasswordHash } = await import("../lib/security.mjs");
const server = createServer(router);
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/api`;
test.after(() => server.close());

const call = (method, p, { token, cookie, body, headers } = {}) => fetch(base + p, {
  method,
  headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...(cookie && { Cookie: cookie }), ...headers },
  body: body && JSON.stringify(body),
});
const login = async (email, password = "password1") => (await (await call("POST", "/auth/login", { body: { email, password } })).json()).token;

let n = 0;
async function signedIn() {
  const email = `restore${++n}@example.test`;
  const account = createAccount(db, { email, passwordHash: createPasswordHash("password1"), role: "parent" });
  const id = account?.id ?? account ?? db.prepare("SELECT id FROM accounts WHERE email = ?").get(email).id;
  activateAccount(db, id);
  const token = await login(email);
  return { email, id, token };
}

const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15";
const state = (over) => ({ usedMB: 90, quotaMB: 1000, topics: 12, persistence: "not_granted", standalone: false, ...over });
const report = (token, body, ua = IPAD) => call("POST", "/client/storage", { token, headers: { "User-Agent": ua }, body: { touch: true, version: "1.2.3", ...body } });
const events = (id) => db.prepare("SELECT * FROM storage_events WHERE account_id = ? ORDER BY id").all(id).map((e) => ({ ...e, data: JSON.parse(e.data_json) }));
const seen = (token) => call("POST", "/heartbeat", { token, body: {}, headers: { "User-Agent": IPAD } });

test("a wipe is stored with what the device looked like before it", async () => {
  const { id, token } = await signedIn();
  assert.equal((await report(token, { kind: "state", state: state({ student: "Имя" }) })).status, 204);
  await report(token, { kind: "wiped", ok: true, state: state({ usedMB: 1, topics: 0 }), secret: "x" });
  const [event] = events(id);
  assert.equal(event.device, "iPad");
  assert.equal(event.version, "1.2.3");
  const { at, ...before } = event.data.before;
  assert.ok(at);
  assert.deepEqual(before, { ...state(), device: "iPad" });
  assert.deepEqual(Object.keys(event.data).sort(), ["before", "ok"]);
});

test("the first start from the home screen is not a wipe", async () => {
  const { id, token } = await signedIn();
  await report(token, { kind: "state", state: state() });
  await report(token, { kind: "wiped", ok: true, state: state({ standalone: true }) });
  assert.equal(events(id).length, 0);
});

test("an empty sign-in counts only if the same type of device was in use lately", async () => {
  const { id, email, token } = await signedIn();
  await report(token, { kind: "empty_login", state: state() });
  assert.equal(events(id).length, 0);
  await report(token, { kind: "state", state: state() });
  await seen(token);
  const next = await login(email);
  await report(next, { kind: "empty_login", state: state() }, "Mozilla/5.0 (Windows NT 10.0)");
  assert.equal(events(id).length, 0);
  await report(next, { kind: "empty_login", state: state() });
  assert.equal(events(id)[0].data.before.usedMB, 90);
});

test("bad input stores nothing, a runaway device is capped, old events go", async () => {
  const { id, token } = await signedIn();
  for (const body of [{ kind: "constructor" }, { kind: "state", state: "x" }, {}]) assert.equal((await report(token, body)).status, 204);
  assert.equal(events(id).length, 0);
  assert.equal((await call("POST", "/client/storage", { body: { kind: "wiped" } })).status, 401);
  db.prepare("INSERT INTO storage_events (account_id, kind, at, data_json) VALUES (?, 'wiped', '2020-01-01T00:00:00.000Z', '{}')").run(id);
  for (let i = 0; i < 25; i++) await report(token, { kind: "topics_restored", total: 3, done: 2, failed: 1, seconds: 9 });
  assert.equal(events(id).length, 20);
  assert.deepEqual(events(id)[0].data, { total: 3, done: 2, failed: 1, noSpace: false, seconds: 9 });
});

test("the admin overview needs the admin and sums devices up", async () => {
  const { email, token } = await signedIn();
  await report(token, { kind: "state", state: state({ persistence: "granted", standalone: true }) }, "Mozilla/5.0 (Linux; Android 10; K) Chrome/158.0");
  await report(token, { kind: "topics_restored", total: 1, done: 1, failed: 0, seconds: 1 });
  assert.equal((await call("GET", "/admin/storage", { token })).status, 403);
  assert.equal((await call("GET", "/admin/audience", { token })).status, 403);
  assert.equal((await (await call("GET", "/admin/audience", { token: process.env.MIROCARD_ADMIN_TOKEN })).json()).periodDays, 30);
  const r = await (await call("GET", "/admin/storage?days=7", { token: process.env.MIROCARD_ADMIN_TOKEN })).json();
  assert.equal(r.days, 7);
  assert.deepEqual(r.devices.find((d) => d.device === "Android tablet"), { device: "Android tablet", count: 1, protected: 1, standalone: 1, usedMB: 90, quotaMB: 1000 });
  assert.equal(r.events[0].email, email);
});
