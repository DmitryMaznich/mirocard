// Proofreading by link: no account, answers saved per item, nothing readable without the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const frontendDir = mkdtempSync(path.join(tmpdir(), "mirocard-review-dist-"));
mkdirSync(path.join(frontendDir, "decks"));
writeFileSync(path.join(frontendDir, "decks", "catalog.json"), JSON.stringify({ decks: [] }));
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.MIROCARD_DATA_DIR = mkdtempSync(path.join(tmpdir(), "mirocard-review-"));
process.env.AUTH_SECRET = "test-auth-secret";
process.env.ACCOUNT_SECRET = "test-account-secret";
process.env.MIROCARD_ADMIN_TOKEN = "test-admin-token-0123456789";

const { router } = await import("../server.mjs");
const server = createServer(router);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
test.after(() => server.close());
async function call(method, p, { admin, body } = {}) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${p}`, { method, headers: { "Content-Type": "application/json", ...(admin && { Authorization: "Bearer test-admin-token-0123456789" }) }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const newLink = async (language) => (await call("POST", "/admin/reviews", { admin: true, body: { topic: "verbs_v2", language, person: "Reader" } })).data.code;

test("only the admin makes links and sees the list", async () => {
  assert.equal((await call("GET", "/admin/reviews")).status, 403);
  assert.equal((await call("POST", "/admin/reviews", { body: { topic: "verbs_v2", language: "uk", person: "X" } })).status, 403);
  assert.equal((await call("POST", "/admin/reviews", { admin: true, body: { topic: "verbs_v2", language: "de", person: "X" } })).status, 404);
  assert.equal((await call("POST", "/admin/reviews", { admin: true, body: { topic: "verbs_v2", language: "uk", person: " " } })).status, 400);
  assert.equal((await call("GET", `/review/${"x".repeat(24)}`)).status, 404);
});

test("answers are kept, corrected and taken back; the admin sees the corrections", async () => {
  const code = await newLink("uk");
  const first = (await call("GET", `/review/${code}`)).data;
  assert.equal(first.language, "uk");
  assert.deepEqual(first.answers, []);
  const [eats, drinks] = first.items;
  const put = (item, body) => call("PUT", `/review/${code}/items/${item.id}`, { body: { rev: item.rev, ...body } });
  assert.equal((await put(eats, { verdict: "ok" })).status, 200);
  const fix = { verdict: "fix", fields: { label: "пʼє", command: drinks.fields.command, other: "x" }, wrongPictures: [drinks.pictures[1].id, "nope"], comment: "  апостроф  " };
  assert.equal((await put(drinks, fix)).status, 200);
  assert.equal((await put(eats, { verdict: "ok", rev: "old" })).status, 409);
  assert.equal((await put(eats, { verdict: "maybe" })).status, 400);

  const again = (await call("GET", `/review/${code}`)).data.answers;
  assert.equal(again.length, 2);
  const saved = again.find((a) => a.id === drinks.id);
  assert.deepEqual([saved.fields, saved.wrongPictures, saved.comment], [{ label: "пʼє" }, [drinks.pictures[1].id], "апостроф"]);
  const listed = (await call("GET", "/admin/reviews", { admin: true })).data.links.find((l) => l.code === code);
  assert.deepEqual([listed.done, listed.fixes.length, listed.fixes[0].shown.label], [2, 1, drinks.fields.label]);

  await put(eats, { verdict: null });
  assert.equal((await call("GET", `/review/${code}`)).data.answers.length, 1);
});

test("a closed link opens nothing and saves nothing; links do not see each other", async () => {
  const [a, b] = [await newLink("en"), await newLink("en")];
  const { items } = (await call("GET", `/review/${a}`)).data;
  await call("PUT", `/review/${a}/items/${items[0].id}`, { body: { rev: items[0].rev, verdict: "ok" } });
  assert.deepEqual((await call("GET", `/review/${b}`)).data.answers, []);
  assert.equal((await call("DELETE", `/admin/reviews/${a}`)).status, 403);
  assert.equal((await call("DELETE", `/admin/reviews/${a}`, { admin: true })).data.ok, true);
  assert.equal((await call("GET", `/review/${a}`)).status, 404);
  assert.equal((await call("PUT", `/review/${a}/items/${items[0].id}`, { body: { rev: items[0].rev, verdict: "ok" } })).status, 404);
});
