import { describe, expect, it } from "vitest";
import { selectByTags, toggleWord } from "./tagFilter";

const groups = [
  { id: "c", tags: [{ id: "г" }, { id: "к" }] },
  { id: "a", tags: [{ id: "end" }, { id: "mid" }] },
];
const words = [
  { id: "snow", tags: ["г", "end"] },
  { id: "hill", tags: ["г", "mid"] },
  { id: "cat", tags: ["к", "mid"] },
];
const ids = (s) => selectByTags(words, groups, s.selected, s.excluded, s.included).map((w) => w.id);

describe("word selection: tags as a filter, hand edits on top", () => {
  it("groups narrow each other", () => {
    expect(ids({ selected: ["г", "end"] })).toEqual(["snow"]);
  });
  it("a tap takes a word out or adds it, and a second tap undoes it", () => {
    let s = { words, groups, selected: ["г", "end"], excluded: [], included: [] };
    s = { ...s, ...toggleWord("cat", s) };
    expect(ids(s)).toEqual(["snow", "cat"]);
    expect(s.included).toEqual(["cat"]);
    s = { ...s, ...toggleWord("snow", s) };
    expect(ids(s)).toEqual(["cat"]);
    s = { ...s, ...toggleWord("snow", s) };
    s = { ...s, ...toggleWord("cat", s) };
    expect(ids(s)).toEqual(["snow"]);
    expect([s.excluded, s.included]).toEqual([[], []]);
  });
  it("hand edits are kept when the tags change", () => {
    const s = { words, groups, selected: [], excluded: ["snow"], included: ["cat"] };
    expect(ids(s)).toEqual(["cat"]);
    expect(ids({ ...s, selected: null })).toEqual(["hill", "cat"]);
  });
});
