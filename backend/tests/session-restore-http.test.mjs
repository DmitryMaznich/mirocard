// The sign-in cookie: brings a wiped device back, authorizes nothing else, dies with the sign-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const frontendDir = mkdtempSync(path.join(tmpdir(), "mirocard-restore-dist-"));
mkdirSync(path.join(frontendDir, "decks"), { recursive: true });
writeFileSync(path.join(frontendDir, "decks", "catalog.json"), JSON.stringify({ decks: [] }));
process.env.MIROCARD_DATA_DIR = mkdtempSync(path.join(tmpdir(), "mirocard-restore-data-"));
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.AUTH_SECRET = "test-auth-secret";
process.env.ACCOUNT_SECRET = "test-account-secret";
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
const setCookie = (r) => r.headers.get("set-cookie") ?? "";
const cookieOf = (r) => setCookie(r).split(";")[0];
const hash = (raw) => createHash("sha256").update(raw).digest("hex");
const expiry = (token) => db.prepare("SELECT expires_at e FROM auth_tokens WHERE token_hash = ?").get(hash(token))?.e;

let n = 0;
async function signedIn() {
  const email = `restore${++n}@example.test`;
  const account = createAccount(db, { email, passwordHash: createPasswordHash("password1"), role: "parent" });
  const id = account?.id ?? account ?? db.prepare("SELECT id FROM accounts WHERE email = ?").get(email).id;
  activateAccount(db, id);
  const token = await login(email);
  const boot = await call("GET", "/account/bootstrap", { token });
  return { email, id, token, boot, cookie: cookieOf(boot) };
}

test("the cookie is locked down and gives the same sign-in back", async () => {
  const { id, token, boot, cookie } = await signedIn();
  for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=2592000"]) assert.ok(setCookie(boot).includes(part), part);
  const r = await call("POST", "/auth/restore", { cookie });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.token, token);
  assert.equal(body.account.id, id);
});

test("the cookie alone authorizes no other request", async () => {
  const { cookie } = await signedIn();
  assert.equal((await call("GET", "/account/bootstrap", { cookie })).status, 401);
  assert.equal((await call("DELETE", "/account", { cookie })).status, 401);
});

test("no cookie, an unknown one, another site: nothing is given", async () => {
  const { cookie } = await signedIn();
  assert.equal((await call("POST", "/auth/restore")).status, 204);
  const unknown = await call("POST", "/auth/restore", { cookie: "mc_session=nope" });
  assert.equal(unknown.status, 204);
  assert.match(setCookie(unknown), /Max-Age=0/);
  for (const site of ["same-site", "cross-site"]) {
    assert.equal((await call("POST", "/auth/restore", { cookie, headers: { "Sec-Fetch-Site": site } })).status, 403);
  }
});

test("signing out ends it, also when only the cookie is left", async () => {
  for (const by of ["token", "cookie"]) {
    const s = await signedIn();
    const out = await call("POST", "/auth/logout", { [by]: s[by] });
    assert.match(setCookie(out), /Max-Age=0/);
    assert.equal((await call("POST", "/auth/restore", { cookie: s.cookie })).status, 204);
    assert.equal((await call("GET", "/account/bootstrap", { token: s.token })).status, 401);
  }
});

test("starting the app renews the sign-in, but never revives an expired one", async () => {
  const { token, cookie } = await signedIn();
  const set = (days) => db.prepare("UPDATE auth_tokens SET expires_at = ? WHERE token_hash = ?").run(new Date(Date.now() + days * 86400000).toISOString(), hash(token));
  set(2);
  assert.equal((await call("GET", "/account/bootstrap", { token })).status, 200);
  assert.ok(Date.parse(expiry(token)) > Date.now() + 29 * 86400000);
  set(-1);
  assert.equal((await call("GET", "/account/bootstrap", { token })).status, 401);
  assert.equal((await call("POST", "/auth/restore", { cookie })).status, 204);
});

test("a new password signs the other devices out and keeps this one", async () => {
  const { email, token } = await signedIn();
  const other = await login(email);
  assert.equal((await call("POST", "/account/change-password", { token, body: { currentPassword: "password1", newPassword: "password2" } })).status, 200);
  assert.equal((await call("GET", "/account/bootstrap", { token })).status, 200);
  assert.equal((await call("GET", "/account/bootstrap", { token: other })).status, 401);
});

test("deleting the account ends it", async () => {
  const { token, cookie } = await signedIn();
  const r = await call("DELETE", "/account", { token });
  assert.equal(r.status, 204);
  assert.match(setCookie(r), /Max-Age=0/);
  assert.equal((await call("POST", "/auth/restore", { cookie })).status, 204);
});
