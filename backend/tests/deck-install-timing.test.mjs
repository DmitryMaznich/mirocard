import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dataDir = mkdtempSync(path.join(tmpdir(), "mirocard-deck-timing-"));
process.env.MIROCARD_DATA_DIR = dataDir;
process.env.ERROR_REPORTING_WEBHOOK_URL = "";
process.env.ANALYTICS_WEBHOOK_URL = "";

const { router } = await import("../server.mjs");
const { getDb } = await import("../lib/db.mjs");
const { createAccount, activateAccount, storeAuthToken } = await import("../lib/account-repository.mjs");
const db = getDb();
const account = createAccount(db, { email: "deck-timing@example.test", passwordHash: "unused" });
activateAccount(db, account.id);
const token = "test-deck-timing-token";
storeAuthToken(db, { accountId: account.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: "2099-01-01T00:00:00.000Z" });

const server = createServer(router);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/api/client/deck-install-timing`;
test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  rmSync(dataDir, { recursive: true, force: true });
});

function post(body, headers = {}) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
}

test("logs one sanitized line per reported deck install", async (t) => {
  const lines = [];
  t.mock.method(console, "log", (line) => lines.push(String(line)));
  const res = await post({
    topicId: "phonetic_analysis<script>",
    version: "2.11.2",
    bytes: 5787957,
    background: true,
    timings: { response: 120.4, download: 900, dbWrite: 41000, total: 75000, files: 312, secret: 5, extract: "x" },
  }, { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) Chrome/158.0" });
  assert.equal(res.status, 204);
  const line = lines.find((l) => l.startsWith("[deck-install] "));
  assert.ok(line);
  assert.deepEqual(JSON.parse(line.slice("[deck-install] ".length)), {
    account: account.id,
    topic: "phonetic_analysisscript",
    version: "2.11.2",
    bytes: 5787957,
    background: true,
    device: "Android tablet",
    ms: { response: 120, download: 900, dbWrite: 41000, total: 75000, files: 312 },
  });
});

test("refuses a report without a valid session", async () => {
  const res = await post({ topicId: "x", timings: {} });
  assert.equal(res.status, 401);
});
