// Languages of «Глаголы» (tools/verbs_v2/content): complete, and the proofreading page shows the current text.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { verbsReview } from "../../../../scripts/build-translation-review.mjs";
import { choiceTexts, eitherText } from "./choiceTexts.js";

const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const deck = json("tools/verbs_v2/deck.json");
const concepts = [...new Set(deck.cards.map((c) => c.conceptId))];

describe.each(["sl", "uk", "en"])("verbs in %s", (language) => {
  const content = json(`tools/verbs_v2/content/${language}.json`);
  it("has every verb once, and a command where Russian has one", () => {
    expect(Object.keys(content.verbs)).toEqual(concepts);
    expect(new Set(Object.values(content.verbs).map((v) => v.label)).size).toBe(concepts.length);
    for (const id of concepts) expect(Boolean(content.verbs[id].command)).toBe(deck.cards.some((c) => c.conceptId === id && c.imperative));
  });
  it("leaves the main picture and at least three others for every verb", () => {
    for (const [id, verb] of Object.entries(content.verbs)) {
      const cards = deck.cards.filter((c) => c.conceptId === id);
      for (const out of verb.excludePictures ?? []) expect(cards.find((c) => c.id === out && !c.primary)).toBeTruthy();
      expect(cards.length - (verb.excludePictures?.length ?? 0)).toBeGreaterThanOrEqual(4);
    }
  });
  it("has a recording of the current text for every verb", () => {
    const items = verbsReview(deck, content).filter((i) => i.pictures.length);
    for (const item of items) expect(item.sounds?.map((s) => s.key)).toEqual(["word", ...(item.fields.command ? ["command"] : []), "either", "question", "yes", "no"]);
    const files = items.flatMap((i) => i.sounds.flatMap((s) => s.files)).map((f) => f.split("?")[0]);
    expect(files.length).toBe(286);
    expect(files.filter((f) => !existsSync(`public/review/verbs_v2/${language}/${f}`))).toEqual([]);
  });
  it("has the proofreading data built from it", () => {
    expect(json(`backend/generated/reviews/verbs_v2.${language}.json`).items).toEqual(verbsReview(deck, content));
  });
});

it("has a small picture of every card for the proofreading page", () => {
  expect(deck.cards.filter((c) => !existsSync(`public/review/verbs_v2/${c.id}.webp`)).map((c) => c.id)).toEqual([]);
});

it("builds the sentences, with a verb's own form where the template is wrong", () => {
  const uk = json("tools/verbs_v2/content/uk.json");
  expect(eitherText(uk, "eats", "sleeps")).toBe("Їсть чи спить?");
  expect(choiceTexts(uk, "walks")).toEqual({ question: "Іде?", yes: "Так, іде!", no: "Ні, не йде." });
});
