import { describe, expect, it } from "vitest";
import { pickYesNoDistractor } from "./engine";

const concept = id => ({ conceptId: id, cards: [] });
const shorts = { conceptId: "shorts", cards: [{ confusableWith: ["underwear", "skirt"] }] };
const others = ["underwear", "skirt", "hat", "boots"].map(concept);

describe("yes/no wrong word", () => {
  it("takes a word the child really mixes up when asked for a close one", () => {
    for (let i = 0; i < 40; i++) expect(["underwear", "skirt"]).toContain(pickYesNoDistractor(shorts, others, "close").conceptId);
  });

  it("never takes a close word when asked for a far one", () => {
    for (let i = 0; i < 40; i++) expect(["hat", "boots"]).toContain(pickYesNoDistractor(shorts, others, "far").conceptId);
  });

  it("falls back to any word without data", () => {
    const hat = concept("hat");
    const pool = others.filter(c => c.conceptId !== "hat");
    expect(pool).toContain(pickYesNoDistractor(hat, pool, "close"));
  });
});
