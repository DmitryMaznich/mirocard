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
writeFileSync(path.join(frontendDir, "a.mp3"), "0123456789");
process.env.SERVE_STATIC = "1";
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.MIROCARD_DATA_DIR = mkdtempSync(path.join(tmpdir(), "mirocard-review-"));
process.env.AUTH_SECRET = "test-auth-secret";
process.env.ACCOUNT_SECRET = "test-account-secret";
process.env.MIROCARD_ADMIN_TOKEN = "test-admin-token-0123456789";

const { router, db } = await import("../server.mjs");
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
  const put = (item, body) => call("PUT", `/review/${code}/items/${item.id}`, { body: { rev: item.rev, soundRev: item.soundRev, ...body } });
  assert.equal((await put(eats, { verdict: "ok" })).status, 200);
  const fix = { verdict: "fix", fields: { label: "пʼє", command: drinks.fields.command, other: "x" }, wrongPictures: [drinks.pictures[1].id, "nope"], badSounds: ["no", "nope", "word"], comment: "  апостроф  " };
  assert.equal((await put(drinks, fix)).status, 200);
  assert.equal((await put(eats, { verdict: "ok", rev: "old" })).status, 409);
  assert.equal((await put(eats, { verdict: "ok", soundRev: undefined })).status, 409);
  assert.equal((await put(eats, { verdict: "maybe" })).status, 400);

  const again = (await call("GET", `/review/${code}`)).data.answers;
  assert.equal(again.length, 2);
  const saved = again.find((a) => a.id === drinks.id);
  assert.deepEqual([saved.fields, saved.wrongPictures, saved.comment], [{ label: "пʼє" }, [drinks.pictures[1].id], "апостроф"]);
  const listed = (await call("GET", "/admin/reviews", { admin: true })).data.links.find((l) => l.code === code);
  assert.deepEqual([listed.done, listed.fixes.length, listed.fixes[0].shown.label], [2, 1, drinks.fields.label]);

  assert.deepEqual(saved.badSounds, ["word", "no"]);
  assert.deepEqual(listed.fixes[0].badSounds, drinks.sounds.filter((s) => ["word", "no"].includes(s.key)).map((s) => s.text));

  await put(eats, { verdict: null });
  assert.equal((await call("GET", `/review/${code}`)).data.answers.length, 1);
});

test("a closed link opens nothing and saves nothing; links do not see each other", async () => {
  const [a, b] = [await newLink("en"), await newLink("en")];
  const { items } = (await call("GET", `/review/${a}`)).data;
  await call("PUT", `/review/${a}/items/${items[0].id}`, { body: { rev: items[0].rev, soundRev: items[0].soundRev, verdict: "ok" } });
  assert.deepEqual((await call("GET", `/review/${b}`)).data.answers, []);
  assert.equal((await call("DELETE", `/admin/reviews/${a}`)).status, 403);
  assert.equal((await call("DELETE", `/admin/reviews/${a}`, { admin: true })).data.ok, true);
  assert.equal((await call("GET", `/review/${a}`)).status, 404);
  assert.equal((await call("PUT", `/review/${a}/items/${items[0].id}`, { body: { rev: items[0].rev, soundRev: items[0].soundRev, verdict: "ok" } })).status, 404);
});

test("after a new recording «ok» and the marks on sounds are asked again, a corrected text stays", async () => {
  const code = await newLink("sl");
  const [a, b, c] = (await call("GET", `/review/${code}`)).data.items;
  const put = (item, body) => call("PUT", `/review/${code}/items/${item.id}`, { body: { rev: item.rev, soundRev: item.soundRev, ...body } });
  await put(a, { verdict: "ok" });
  await put(b, { verdict: "fix", badSounds: ["word"] });
  await put(c, { verdict: "fix", fields: { label: "drugo" }, badSounds: ["word"] });
  db.exec("UPDATE translation_review_answers SET data_json=json_set(data_json,'$.soundRev','older')");
  const { answers } = (await call("GET", `/review/${code}`)).data;
  assert.deepEqual(answers.map((x) => [x.id, x.fields, x.badSounds]), [[c.id, { label: "drugo" }, []]]);
});

test("a recording is given in parts, as Safari asks for it", async () => {
  const get = (range) => fetch(`http://127.0.0.1:${server.address().port}/a.mp3`, { headers: range ? { Range: range } : {} });
  const part = await get("bytes=2-4");
  assert.deepEqual([part.status, part.headers.get("content-range"), await part.text()], [206, "bytes 2-4/10", "234"]);
  const rest = await get("bytes=7-");
  assert.deepEqual([rest.status, await rest.text()], [206, "789"]);
  const whole = await get();
  assert.deepEqual([whole.status, await whole.text()], [200, "0123456789"]);
});
