// End-to-end paywall regression tests, exercised over a real HTTP server
// (createServer(router)) rather than calling repository functions directly
// -- the bug this guards against lived in the static-file layer
// (trySpaFallback) and in the download/claim handlers, not in the
// repository. A repository-level test alone would never have caught it.
//
// Fixture setup (env vars + fixture files) must happen BEFORE server.mjs
// (and the config.mjs it imports) is loaded, since config.mjs reads
// process.env at module-evaluation time. That's why this file uses a
// dynamic `await import("../server.mjs")` instead of a static import.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dataDir = mkdtempSync(path.join(tmpdir(), "mirocard-paywall-data-"));
const frontendDir = mkdtempSync(path.join(tmpdir(), "mirocard-paywall-dist-"));
const decksDir = path.join(frontendDir, "decks");
mkdirSync(decksDir, { recursive: true });

writeFileSync(path.join(frontendDir, "index.html"), "<html>spa shell</html>");
writeFileSync(path.join(decksDir, "free_deck_v1.zip"), "FREE-ZIP-BYTES");
writeFileSync(path.join(decksDir, "paid_deck_v1.zip"), "PAID-ZIP-BYTES");
writeFileSync(path.join(decksDir, "beta_deck_v1.zip"), "BETA-ZIP-BYTES");
writeFileSync(path.join(decksDir, "personal_deck_v1.zip"), "PERSONAL-ZIP-BYTES");
writeFileSync(path.join(decksDir, "owner_trial_v1.zip"), "OWNER-TRIAL-ZIP-BYTES");
writeFileSync(path.join(decksDir, "hidden_deck_v1.zip"), "HIDDEN-ZIP-BYTES");
writeFileSync(path.join(decksDir, "archived_deck_v1.zip"), "ARCHIVED-ZIP-BYTES");

const catalog = {
  decks: [
    {
      id: "archived_deck", version: "1", status: "archived", access: "free",
      url: "./decks/archived_deck_v1.zip", title: { ru: "Архивная" }, hidden: true,
    },
    {
      id: "free_deck", version: "1", status: "release", access: "free",
      url: "./decks/free_deck_v1.zip", title: { ru: "Бесплатная" },
    },
    {
      id: "paid_deck", version: "1", status: "release", access: "paid",
      url: "./decks/paid_deck_v1.zip", title: { ru: "Платная" },
    },
    {
      id: "beta_deck", version: "1", status: "beta", access: "paid",
      url: "./decks/beta_deck_v1.zip", title: { ru: "Бета" },
    },
    {
      id: "personal_deck", version: "1", status: "individual", access: "paid",
      url: "./decks/personal_deck_v1.zip", title: { ru: "Личная" },
    },
    {
      id: "owner_trial", version: "1", status: "individual", access: "paid", assignedOnly: true,
      url: "./decks/owner_trial_v1.zip", title: { ru: "Личная проба" },
    },
    {
      id: "hidden_deck", version: "1", status: "hidden", access: "paid",
      url: "./decks/hidden_deck_v1.zip", title: { ru: "Скрытая" }, hidden: true,
    },
  ],
};
for (const entry of catalog.decks) {
  const directory = path.join(decksDir, "languages", entry.id);
  mkdirSync(directory, { recursive: true });
  entry.languageDownload = { schemaVersion: 1, core: { url: entry.url, bytes: 14, sha256: "a".repeat(64) }, languages: {} };
  for (const language of ["ru", "sl"]) {
    writeFileSync(path.join(directory, `${language}_v1.zip`), `${entry.id}-${language}-PACKAGE`);
    entry.languageDownload.languages[language] = { url: `./decks/languages/${entry.id}/${language}_v1.zip`, bytes: 42, sha256: "b".repeat(64), language };
  }
}
writeFileSync(path.join(decksDir, "catalog.json"), JSON.stringify(catalog));

process.env.MIROCARD_DATA_DIR = dataDir;
process.env.MIROCARD_DEPLOY_FRONTEND_DIR = frontendDir;
process.env.SERVE_STATIC = "1";
process.env.MIROCARD_ADMIN_TOKEN = "test-admin-token";
process.env.AUTH_SECRET = "test-auth-secret";
process.env.ACCOUNT_SECRET = "test-account-secret";
process.env.MIROCARD_DEPLOY_TOKEN = "test-deploy-token";
process.env.APP_BASE_URL = "http://localhost:5174";
// These tests are about the paywall itself, so it must be on (off by default
// while paid plans are paused -- see tests/paywall-paused.test.mjs).
process.env.PAYWALL_ENFORCED = "1";

const { router, db } = await import("../server.mjs");
const { findAccountByEmailAny, activateAccount } = await import("../lib/account-repository.mjs");
const { setAccountFeatureFlags } = await import("../lib/account-repository.mjs");
const { grantTrialSubscription } = await import("../lib/billing-repository.mjs");

const server = createServer(router);
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

let registerSeq = 0;
// entitled: the account holds active access (a subscription, here a plain
// entitlement row) -- registration alone gives none since 2026-12-14.
async function registerAndLogin({ allAccess = false, catalogAllAccess = false, entitled = true } = {}) {
  registerSeq += 1;
  const email = `paywall-test-${registerSeq}@example.test`;
  const password = "correct horse battery staple";

  const registerRes = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `192.0.2.${registerSeq}` },
    body: JSON.stringify({
      email, password, firstName: "Test", role: "parent",
      referralSource: "other", consentPersonalData: true,
    }),
  });
  assert.equal(registerRes.status, 201);

  const account = findAccountByEmailAny(db, email);
  activateAccount(db, account.id);
  const flags = [
    ...(allAccess ? ["all_access"] : []),
    ...(catalogAllAccess ? ["catalog_all_access"] : []),
  ];
  if (flags.length > 0) setAccountFeatureFlags(db, account.id, flags);
  if (entitled) grantTrialSubscription(db, account.id);

  const loginRes = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  const { token } = await loginRes.json();
  return { accountId: account.id, email, token };
}

function expireEntitlement(accountId) {
  db.prepare("UPDATE entitlements SET ends_at = ? WHERE account_id = ? AND status = 'active'")
    .run("2000-01-01T00:00:00.000Z", accountId);
}

// ─── 1. Unauthenticated static access to the paid ZIP / raw catalog ────────

test("unauthenticated request for a paid deck ZIP via its static URL is refused", async () => {
  const res = await fetch(`${base}/decks/paid_deck_v1.zip`);
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.notEqual(text, "PAID-ZIP-BYTES");
});

test("the raw catalog.json is never served statically (it lists every paid ZIP's URL)", async () => {
  const res = await fetch(`${base}/decks/catalog.json`);
  assert.equal(res.status, 404);
});

test("a genuinely free deck ZIP is still servable statically (local mode needs this)", async () => {
  const res = await fetch(`${base}/decks/free_deck_v1.zip`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "FREE-ZIP-BYTES");
});

test("HEAD tells a free deck's size without the body, and refuses a paid one", async () => {
  const free = await fetch(`${base}/decks/free_deck_v1.zip`, { method: "HEAD" });
  assert.equal(free.status, 200);
  assert.equal(free.headers.get("content-length"), String("FREE-ZIP-BYTES".length));
  assert.equal(await free.text(), "");
  const paid = await fetch(`${base}/decks/paid_deck_v1.zip`, { method: "HEAD" });
  assert.equal(paid.status, 404);
});

test("GET /api/decks/catalog works unauthenticated but never discloses a paid entry's url", async () => {
  const res = await fetch(`${base}/api/decks/catalog`);
  assert.equal(res.status, 200);
  const body = await res.json();
  const free = body.decks.find((d) => d.id === "free_deck");
  const paid = body.decks.find((d) => d.id === "paid_deck");
  assert.ok(free.url, "free entry keeps its url");
  assert.equal(paid.url, undefined, "paid entry's url must not be disclosed to an anonymous caller");
});

// ─── 2. Authenticated but unentitled / entitled / expired ──────────────────

test("unauthenticated request for /api/decks/:id/download returns 401", async () => {
  const res = await fetch(`${base}/api/decks/paid_deck/download`);
  assert.equal(res.status, 401);
});

test("a freshly registered account has no access until it subscribes", async () => {
  const { token } = await registerAndLogin({ entitled: false });
  const claimRes = await fetch(`${base}/api/decks/paid_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal((await claimRes.json()).status, "locked");
});

test("an account with active access can claim and download a paid deck", async () => {
  const { token } = await registerAndLogin();

  const claimRes = await fetch(`${base}/api/decks/paid_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(claimRes.status, 200);
  assert.equal((await claimRes.json()).status, "granted");

  const downloadRes = await fetch(`${base}/api/decks/paid_deck/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(downloadRes.status, 200);
  assert.equal(await downloadRes.text(), "PAID-ZIP-BYTES");
});

test("an account with no active entitlement gets 'locked' on claim and 403 on download", async () => {
  const { accountId, token } = await registerAndLogin();
  expireEntitlement(accountId); // simulate a lapsed/never-granted trial

  const claimRes = await fetch(`${base}/api/decks/paid_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(claimRes.status, 200);
  assert.equal((await claimRes.json()).status, "locked");

  const downloadRes = await fetch(`${base}/api/decks/paid_deck/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(downloadRes.status, 403);
});

test("entitlement expiring AFTER a successful claim blocks further downloads and re-claims", async () => {
  const { accountId, token } = await registerAndLogin();

  const claimRes = await fetch(`${base}/api/decks/paid_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal((await claimRes.json()).status, "granted");

  const firstDownload = await fetch(`${base}/api/decks/paid_deck/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(firstDownload.status, 200);

  expireEntitlement(accountId);

  const reclaimRes = await fetch(`${base}/api/decks/paid_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal((await reclaimRes.json()).status, "locked",
    "a stale 'paid' claim row must not keep reporting granted forever");

  const secondDownload = await fetch(`${base}/api/decks/paid_deck/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(secondDownload.status, 403,
    "download must re-check entitlement, not just trust the original claim");
});

test("an all_access (grandfathered) account is unaffected -- claim and download keep working", async () => {
  const { accountId, token } = await registerAndLogin({ allAccess: true });
  // Grandfathered accounts have no entitlements row at all (see
  // backend/scripts/grant-all-access-to-existing-accounts.mjs) -- remove
  // the trial entitlement registration granted to prove access comes
  // purely from the all_access feature flag, same as production
  // grandfathering.
  db.prepare("DELETE FROM entitlements WHERE account_id = ?").run(accountId);

  const claimRes = await fetch(`${base}/api/decks/paid_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal((await claimRes.json()).status, "granted");

  const downloadRes = await fetch(`${base}/api/decks/paid_deck/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(downloadRes.status, 200);
  assert.equal(await downloadRes.text(), "PAID-ZIP-BYTES");
});

test("a free deck claim/download never depends on entitlement at all", async () => {
  const { accountId, token } = await registerAndLogin();
  expireEntitlement(accountId);

  const claimRes = await fetch(`${base}/api/decks/free_deck/claim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal((await claimRes.json()).status, "granted");

  const downloadRes = await fetch(`${base}/api/decks/free_deck/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(downloadRes.status, 200);
});

test("beta and individual decks require an assignment as well as active access", async () => {
  const { accountId, email, token } = await registerAndLogin();
  const auth = { Authorization: `Bearer ${token}` };

  const initialCatalog = await fetch(`${base}/api/decks/catalog`, { headers: auth });
  const initialDecks = (await initialCatalog.json()).decks;
  const initialIds = initialDecks.map((deck) => deck.id);
  // An unassigned beta deck is listed only as a "coming soon" teaser, with no download URL.
  const betaTeaser = initialDecks.find((deck) => deck.id === "beta_deck");
  assert.equal(betaTeaser?.comingSoon, true);
  assert.equal(betaTeaser.url, undefined);
  assert.ok(!initialIds.includes("personal_deck"));

  for (const topicId of ["beta_deck", "personal_deck"]) {
    const claim = await fetch(`${base}/api/decks/${topicId}/claim`, {
      method: "POST", headers: auth,
    });
    assert.equal(claim.status, 404, `${topicId} must not be directly claimable before assignment`);
  }

  for (const topicId of ["beta_deck", "personal_deck"]) {
    const grant = await fetch(`${base}/api/admin/grant`, {
      method: "POST",
      headers: {
        Authorization: "Bearer test-admin-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, topicId }),
    });
    assert.equal(grant.status, 200);
  }

  const assignedCatalog = await fetch(`${base}/api/decks/catalog`, { headers: auth });
  const assignedDecks = (await assignedCatalog.json()).decks;
  const assignedIds = assignedDecks.map((deck) => deck.id);
  assert.ok(assignedIds.includes("beta_deck"));
  assert.equal(assignedDecks.find((deck) => deck.id === "beta_deck").comingSoon, undefined);
  assert.ok(assignedIds.includes("personal_deck"));

  for (const [topicId, bytes] of [["beta_deck", "BETA-ZIP-BYTES"], ["personal_deck", "PERSONAL-ZIP-BYTES"]]) {
    const claim = await fetch(`${base}/api/decks/${topicId}/claim`, {
      method: "POST", headers: auth,
    });
    assert.equal((await claim.json()).status, "granted");
    const download = await fetch(`${base}/api/decks/${topicId}/download`, { headers: auth });
    assert.equal(download.status, 200);
    assert.equal(await download.text(), bytes);
  }

  expireEntitlement(accountId);
  const lockedClaim = await fetch(`${base}/api/decks/personal_deck/claim`, {
    method: "POST", headers: auth,
  });
  assert.equal((await lockedClaim.json()).status, "locked");
  const lockedDownload = await fetch(`${base}/api/decks/personal_deck/download`, { headers: auth });
  assert.equal(lockedDownload.status, 403);

  const revoke = await fetch(`${base}/api/admin/revoke`, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-admin-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, topicId: "beta_deck" }),
  });
  assert.equal(revoke.status, 200);
  const revokedDownload = await fetch(`${base}/api/decks/beta_deck/download`, { headers: auth });
  assert.equal(revokedDownload.status, 403);
});

test("catalog_all_access lets a developer inspect and use every catalog publication", async () => {
  const { token } = await registerAndLogin({ allAccess: true, catalogAllAccess: true });
  const auth = { Authorization: `Bearer ${token}` };

  const catalogRes = await fetch(`${base}/api/decks/catalog`, { headers: auth });
  const ids = (await catalogRes.json()).decks.map((deck) => deck.id);
  assert.ok(ids.includes("beta_deck"));
  assert.ok(ids.includes("personal_deck"));
  assert.ok(ids.includes("hidden_deck"));

  for (const [topicId, bytes] of [
    ["beta_deck", "BETA-ZIP-BYTES"],
    ["personal_deck", "PERSONAL-ZIP-BYTES"],
    ["hidden_deck", "HIDDEN-ZIP-BYTES"],
  ]) {
    const claim = await fetch(`${base}/api/decks/${topicId}/claim`, {
      method: "POST", headers: auth,
    });
    assert.equal((await claim.json()).status, "granted");
    const download = await fetch(`${base}/api/decks/${topicId}/download`, { headers: auth });
    assert.equal(download.status, 200);
    assert.equal(await download.text(), bytes);
  }
});


test("an assigned-only trial requires a live individual assignment to be seen or downloaded", async () => {
  const { assignAccountTopic, grantAccountTopic, revokeAccountTopicAssignment } = await import("../lib/account-repository.mjs");
  const { accountId, token } = await registerAndLogin({ allAccess: true, catalogAllAccess: true });
  const headers = { Authorization: `Bearer ${token}` };
  const id = "owner_trial";
  grantAccountTopic(db, accountId, { topicId: id, topicVersion: "1" });
  const listing = async () => (await (await fetch(`${base}/api/decks/catalog`, { headers })).json()).decks.some(d => d.id === id);
  const download = () => fetch(`${base}/api/decks/${id}/download`, { headers });
  assert.equal(await listing(), false);
  assert.equal((await download()).status, 403);
  assert.equal((await fetch(`${base}/decks/owner_trial_v1.zip`)).status, 404);
  assignAccountTopic(db, accountId, { topicId: id, assignedAs: "individual" });
  assert.equal(await listing(), true);
  assert.equal(await (await download()).text(), "OWNER-TRIAL-ZIP-BYTES");
  revokeAccountTopicAssignment(db, accountId, id);
  assert.equal(await listing(), false);
  assert.equal((await download()).status, 403);
});

test("archive is admin-only despite free access, assignment, ownership and catalog_all_access", async () => {
  const staticRes = await fetch(base + "/decks/archived_deck_v1.zip");
  assert.equal(staticRes.status, 404);
  const { assignAccountTopic, claimAccountTopic } = await import("../lib/account-repository.mjs");
  for (const catalogAllAccess of [false, true]) {
    const { accountId, token } = await registerAndLogin({ allAccess: true, catalogAllAccess });
    assignAccountTopic(db, accountId, { topicId: "archived_deck", assignedAs: "beta" });
    claimAccountTopic(db, accountId, { topicId: "archived_deck", topicVersion: "1", source: "free" });
    const headers = { Authorization: "Bearer " + token };
    const list = await (await fetch(base + "/api/decks/catalog", { headers })).json();
    assert.ok(!list.decks.some(d => d.id === "archived_deck"));
    assert.ok(list.archivedTopicIds.includes("archived_deck"));
    const bootstrap = await (await fetch(base + "/api/account/bootstrap", { headers })).json();
    assert.ok(bootstrap.archivedTopicIds.includes("archived_deck"));
    assert.equal((await fetch(base + "/api/decks/archived_deck/claim", { method: "POST", headers })).status, 404);
    assert.equal((await fetch(base + "/api/decks/archived_deck/download", { headers })).status, 403);
    assert.equal((await fetch(base + "/api/account-topics", {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ topicId: "archived_deck", topicVersion: "1" }),
    })).status, 404);
  }
  const admin = await fetch(base + "/api/admin/catalog", { headers: { Authorization: "Bearer test-admin-token" } });
  assert.equal(admin.status, 200);
  assert.ok((await admin.json()).decks.some(d => d.id === "archived_deck" && d.publication === "archived"));
});


test("language artifact catalog strips paid and teaser URLs at every level", async () => {
  const body = await (await fetch(`${base}/api/decks/catalog`)).json();
  const free = body.decks.find((d) => d.id === "free_deck");
  assert.ok(free.languageDownload.core.url);
  assert.ok(free.languageDownload.languages.sl.url);
  for (const id of ["paid_deck", "beta_deck"]) {
    const entry = body.decks.find((d) => d.id === id);
    assert.equal(entry.url, undefined);
    assert.equal(entry.languageDownload.core.url, undefined);
    assert.equal(entry.languageDownload.languages.ru.url, undefined);
    assert.equal(entry.languageDownload.languages.sl.url, undefined);
  }
});

test("static language archives are public only for a current free topic", async () => {
  const free = await fetch(`${base}/decks/languages/free_deck/sl_v1.zip`);
  assert.equal(free.status, 200);
  assert.equal(await free.text(), "free_deck-sl-PACKAGE");
  for (const id of ["paid_deck", "beta_deck", "hidden_deck", "archived_deck", "unknown_deck"]) {
    assert.equal((await fetch(`${base}/decks/languages/${id}/sl_v1.zip`)).status, 404);
  }
});

test("each language download enforces authentication, ownership and current entitlement", async () => {
  assert.equal((await fetch(`${base}/api/decks/paid_deck/download?part=language&language=sl`)).status, 401);
  const { token, accountId } = await registerAndLogin();
  const headers = { Authorization: `Bearer ${token}` };
  assert.equal((await fetch(`${base}/api/decks/paid_deck/download?part=language&language=sl`, { headers })).status, 403);
  await fetch(`${base}/api/decks/paid_deck/claim`, { method: "POST", headers });
  const downloaded = await fetch(`${base}/api/decks/paid_deck/download?part=language&language=sl`, { headers });
  assert.equal(downloaded.status, 200);
  assert.equal(await downloaded.text(), "paid_deck-sl-PACKAGE");
  assert.equal(downloaded.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(`${base}/api/decks/paid_deck/download?part=core`, { headers })).status, 200);
  for (const query of ["part=language&language=__proto__", "part=language&language=missing", "part=unknown", "part=language&language=..%2Fru"]) {
    assert.equal((await fetch(`${base}/api/decks/paid_deck/download?${query}`, { headers })).status, 404);
  }
  expireEntitlement(accountId);
  assert.equal((await fetch(`${base}/api/decks/paid_deck/download?part=language&language=sl`, { headers })).status, 403);
});
