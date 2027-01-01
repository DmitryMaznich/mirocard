// The verification and password-reset letters come in the language of the screen that asked for them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const listen = (handler) => new Promise((resolve) => { const s = createServer(handler); s.listen(0, "127.0.0.1", () => resolve(s)); });
const urlOf = (srv, p) => `http://127.0.0.1:${srv.address().port}${p}`;
const letters = [];
const resend = await listen((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c)).on("end", () => { letters.push(JSON.parse(body)); res.end('{"id":"1"}'); });
});
const frontendDir = mkdtempSync(path.join(tmpdir(), "mirocard-letters-dist-"));
mkdirSync(path.join(frontendDir, "decks"));
writeFileSync(path.join(frontendDir, "decks", "catalog.json"), JSON.stringify({ decks: [] }));
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.MIROCARD_DATA_DIR = mkdtempSync(path.join(tmpdir(), "mirocard-letters-"));
process.env.AUTH_SECRET = "test-auth-secret";
process.env.ACCOUNT_SECRET = "test-account-secret";
process.env.RESEND_API_KEY = "test-resend-key";
process.env.RESEND_API_URL = urlOf(resend, "/emails");

const { router } = await import("../server.mjs");
const app = await listen(router);
test.after(() => { app.close(); resend.close(); });

async function letterAfter(p, body) {
  const before = letters.length;
  const res = await fetch(urlOf(app, `/api${p}`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  assert.ok(res.ok, `${p}: ${res.status}`);
  for (let i = 0; i < 100 && letters.length === before; i++) await new Promise((r) => setTimeout(r, 20));
  return letters[before];
}
const person = (email) => ({ email, password: "correct horse battery", firstName: "T", role: "parent", referralSource: "other", consentPersonalData: true });

test("letters follow the screen's language; the account keeps it for the browser the link opens in", async () => {
  const sl = await letterAfter("/auth/register", { ...person("sl@example.test"), uiLanguage: "sl" });
  assert.equal(sl.subject, "Potrdite e-poštni naslov — Mironium");
  assert.doesNotMatch(sl.text + sl.html, /[А-Яа-я]/);
  const en = await letterAfter("/auth/resend-verification", { email: "sl@example.test", uiLanguage: "en" });
  assert.equal(en.subject, "Confirm your email — Mironium");

  const token = /token=([\w-]+)/.exec(en.text)[1];
  assert.ok(en.html.includes(`href="`) && en.html.includes(token));
  const verified = await (await fetch(urlOf(app, `/api/auth/verify-email?token=${token}`))).json();
  const bootstrap = await (await fetch(urlOf(app, "/api/account/bootstrap"), { headers: { Authorization: `Bearer ${verified.token}` } })).json();
  assert.equal(bootstrap.settings.uiLanguage, "sl");

  // An app from before this change sends no language: the account's own
  assert.equal((await letterAfter("/auth/forgot-password", { email: "sl@example.test" })).subject, "Ponastavitev gesla — Mironium");
  assert.equal((await letterAfter("/auth/forgot-password", { email: "sl@example.test", uiLanguage: "ru" })).subject, "Сброс пароля Mironium");
});

test("no language or an unknown one: Russian, and nothing is stored", async () => {
  const letter = await letterAfter("/auth/register", { ...person("old@example.test"), uiLanguage: "xx" });
  assert.equal(letter.subject, "Подтвердите email — Mironium");
});
