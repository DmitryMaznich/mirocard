// Proofreading by link, without an account: one link = one reader, one topic, one language.
// The reader's answers never change the lessons; the owner reads them in the admin page and the texts are
// corrected in the sources. docs/localization/proofreading.md
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const DIR = new URL("../generated/reviews/", import.meta.url);
const fail = (status, message) => { throw { status, message }; };
const packs = new Map();

export function initTranslationReviewSchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS translation_review_links (
    code TEXT PRIMARY KEY,
    topic TEXT NOT NULL,
    language TEXT NOT NULL,
    person TEXT NOT NULL,
    created_at TEXT NOT NULL,
    revoked_at TEXT
  ); CREATE TABLE IF NOT EXISTS translation_review_answers (
    code TEXT NOT NULL REFERENCES translation_review_links(code) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    rev TEXT NOT NULL,
    verdict TEXT NOT NULL CHECK(verdict IN ('ok','fix')),
    data_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (code, item_id)
  );`);
}

export function reviewPacks() {
  if (!existsSync(DIR)) return [];
  return readdirSync(DIR).filter((f) => /^[a-z0-9_]+\.[a-z]{2}\.json$/.test(f)).map((f) => { const [topic, language] = f.split("."); return { topic, language }; });
}
function pack(topic, language) {
  const key = `${topic}.${language}`;
  if (!reviewPacks().some((p) => `${p.topic}.${p.language}` === key)) fail(404, "Нет материала для вычитки.");
  if (!packs.has(key)) packs.set(key, JSON.parse(readFileSync(new URL(`${key}.json`, DIR), "utf8")));
  return packs.get(key);
}

const linkOf = (db, code) => db.prepare("SELECT * FROM translation_review_links WHERE code=? AND revoked_at IS NULL").get(code) ?? fail(404, "Link not found");
// Only answers to the text as it stands now. When the recordings are new, «Correct» and the marks on the old
// recordings no longer count, but a corrected text, picture or comment does.
function currentAnswers(db, link) {
  const items = new Map(pack(link.topic, link.language).items.map((i) => [i.id, i]));
  return db.prepare("SELECT * FROM translation_review_answers WHERE code=?").all(link.code)
    .filter((a) => items.get(a.item_id)?.rev === a.rev)
    .map((a) => {
      const { soundRev, ...data } = JSON.parse(a.data_json);
      const heard = soundRev === items.get(a.item_id).soundRev;
      return { id: a.item_id, verdict: a.verdict, heard, ...data, badSounds: heard ? data.badSounds ?? [] : [], at: a.updated_at };
    })
    .filter((a) => a.heard || (a.verdict === "fix" && (Object.keys(a.fields).length || a.wrongPictures.length || a.comment)))
    .map(({ heard: _heard, ...a }) => a);
}

export function readReview(db, code) {
  const link = linkOf(db, code);
  const { topic, language, title, items } = pack(link.topic, link.language);
  return { topic, language, title, person: link.person, items, answers: currentAnswers(db, link) };
}

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
export function saveAnswer(db, code, itemId, body) {
  const link = linkOf(db, code);
  const item = pack(link.topic, link.language).items.find((i) => i.id === itemId) ?? fail(404, "Item not found");
  if (body?.rev !== item.rev || body.soundRev !== item.soundRev) fail(409, "The text has changed");
  if (body.verdict === null) {
    db.prepare("DELETE FROM translation_review_answers WHERE code=? AND item_id=?").run(code, itemId);
    return { ok: true };
  }
  if (!["ok", "fix"].includes(body.verdict)) fail(400, "Bad answer");
  const pictures = new Set(item.pictures.map((p) => p.id));
  const fields = Object.fromEntries(Object.keys(item.fields).map((k) => [k, text(body.fields?.[k], 200)]).filter(([k, v]) => v && v !== item.fields[k]));
  const data = {
    fields,
    wrongPictures: Array.isArray(body.wrongPictures) ? [...new Set(body.wrongPictures)].filter((p) => pictures.has(p)) : [],
    badSounds: Array.isArray(body.badSounds) ? (item.sounds ?? []).map((s) => s.key).filter((k) => body.badSounds.includes(k)) : [],
    soundRev: item.soundRev,
    comment: text(body.comment, 1000),
  };
  db.prepare(`INSERT INTO translation_review_answers (code,item_id,rev,verdict,data_json,updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(code,item_id) DO UPDATE SET rev=excluded.rev, verdict=excluded.verdict, data_json=excluded.data_json, updated_at=excluded.updated_at`)
    .run(code, itemId, item.rev, body.verdict, JSON.stringify(data), new Date().toISOString());
  return { ok: true };
}

export function createReviewLink(db, body) {
  const person = text(body?.person, 80) || fail(400, "Укажите, кто проверяет.");
  const { topic, language } = pack(String(body?.topic), String(body?.language));
  const code = randomBytes(18).toString("base64url");
  db.prepare("INSERT INTO translation_review_links (code,topic,language,person,created_at) VALUES (?,?,?,?,?)").run(code, topic, language, person, new Date().toISOString());
  return { code };
}
export const revokeReviewLink = (db, code) => ({ ok: db.prepare("UPDATE translation_review_links SET revoked_at=? WHERE code=? AND revoked_at IS NULL").run(new Date().toISOString(), code).changes === 1 });

export function listReviews(db) {
  return {
    packs: reviewPacks().map((p) => ({ ...p, title: pack(p.topic, p.language).title.ru })),
    links: db.prepare("SELECT * FROM translation_review_links WHERE revoked_at IS NULL ORDER BY created_at DESC").all()
      .filter((l) => reviewPacks().some((p) => p.topic === l.topic && p.language === l.language))
      .map((l) => {
        const { items, title } = pack(l.topic, l.language);
        const answers = currentAnswers(db, l);
        const byId = new Map(items.map((i) => [i.id, i]));
        return {
          code: l.code, title: title.ru, language: l.language, person: l.person, createdAt: l.created_at,
          total: items.length, done: answers.length,
          fixes: answers.filter((a) => a.verdict === "fix").map((a) => ({ ...a, source: byId.get(a.id).source, shown: byId.get(a.id).fields, badSounds: a.badSounds.map((k) => byId.get(a.id).sounds.find((s) => s.key === k).text) })),
        };
      }),
  };
}
