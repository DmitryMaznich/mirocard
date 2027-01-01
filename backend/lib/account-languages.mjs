import { isLessonLanguage } from "../../shared/languages.mjs";
import { isKnownUiLanguage } from "../../shared/ui-languages.mjs";

export function readAccountLanguages(db, accountId) {
  const row = db.prepare("SELECT ui_language, card_language, language_revision FROM account_settings WHERE account_id=?").get(accountId);
  return { uiLanguage: row?.ui_language ?? "ru", cardLanguage: row?.card_language ?? "ru", languageRevision: row?.language_revision ?? 0 };
}

export function patchAccountLanguages(db, accountId, body) {
  const { operationId, expectedRevision, patch, initializeOnly = false } = body ?? {};
  if (typeof operationId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(operationId) ||
      !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 ||
      typeof initializeOnly !== "boolean" || !patch || typeof patch !== "object" || Array.isArray(patch) ||
      Object.keys(patch).length === 0 || !Object.keys(patch).every((key) =>
        key === "uiLanguage" ? isKnownUiLanguage(patch[key]) : key === "cardLanguage" && isLessonLanguage(patch[key]))) {
    const error = new Error("Invalid language preference");
    error.status = 400;
    throw error;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    // Older/imported accounts can predate their settings row. An UPDATE of
    // zero rows must not be acknowledged as a saved language preference.
    const created = db.prepare("INSERT INTO account_settings(account_id,updated_at) VALUES (?,?) ON CONFLICT(account_id) DO NOTHING")
      .run(accountId, new Date().toISOString()).changes > 0;
    let result = readAccountLanguages(db, accountId);
    // A historical no-op could have been logged while this row was absent.
    // It has no stored preference to deduplicate until the row is repaired.
    const applied = !created && db.prepare("SELECT 1 FROM account_language_operations WHERE account_id=? AND operation_id=?").get(accountId, operationId);
    if (!applied && (!initializeOnly || result.languageRevision === 0)) {
      if (result.languageRevision !== expectedRevision) {
        db.exec("COMMIT");
        return { ...result, conflict: true };
      }
      const fields = Object.keys(patch);
      const columns = { uiLanguage: "ui_language", cardLanguage: "card_language" };
      db.prepare(`UPDATE account_settings SET ${fields.map(key => columns[key] + "=?").join(",")}, language_revision=language_revision+1, updated_at=? WHERE account_id=?`)
        .run(...fields.map(key => patch[key]), new Date().toISOString(), accountId);
      // Increment the usual account revision as well for existing sync clients.
      db.prepare("INSERT INTO sync_revision(account_id,revision) VALUES (?,1) ON CONFLICT(account_id) DO UPDATE SET revision=revision+1").run(accountId);
      result = readAccountLanguages(db, accountId);
    }
    if (!applied) db.prepare("INSERT INTO account_language_operations(account_id,operation_id) VALUES (?,?) ON CONFLICT(account_id,operation_id) DO NOTHING").run(accountId, operationId);
    db.exec("COMMIT");
    return { ...result, conflict: false };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// The language a browser asks for first (Accept-Language), without the region:
// "de-AT,de;q=0.9,ru;q=0.8" → "de". Null when it names none.
export function browserLanguageOf(header) {
  const [best] = String(header ?? "").slice(0, 300).split(",").map((part) => {
    const [tag, ...params] = part.trim().split(";");
    const q = params.map((p) => /^\s*q=([\d.]+)\s*$/i.exec(p)?.[1]).find(Boolean);
    return { code: tag.trim().toLowerCase().split("-")[0], q: q === undefined ? 1 : Number(q) };
  }).filter(({ code, q }) => /^[a-z]{2,3}$/.test(code) && q > 0).sort((a, b) => b.q - a.q);
  return best?.code ?? null;
}

// Which languages to translate into next is decided by these totals
// (audience-report.mjs). Called on every sync, so it writes only a change.
export function recordBrowserLanguage(db, accountId, header) {
  const code = browserLanguageOf(header);
  if (code) db.prepare("UPDATE accounts SET browser_language=? WHERE id=? AND browser_language IS NOT ?").run(code, accountId, code);
}
