import { describe, expect, it } from "vitest";
import { changedRows, chooseLevel, levelFlags, normalizeLevels, toggleRow } from "./levelsParam.js";

const def = { type: "levels", levels: 5, default: { level: 1 }, rows: [
  { id: "five", from: 1, to: 1, group: "numbers" }, { id: "ten", from: 2, group: "numbers" },
  { id: "sign", from: 3 }, { id: "nocircle", from: 4, needs: ["sign"] }, { id: "extra", from: 4 },
  { id: "bare", from: 5, needs: ["sign", "nocircle"] }, { id: "word", from: 5 },
] };

describe("levels param", () => {
  it("a level ticks its own rows", () => {
    expect(chooseLevel(def, 1)).toEqual({ level: 1, on: ["five"] });
    expect(chooseLevel(def, 3)).toEqual({ level: 3, on: ["ten", "sign"] });
    expect(chooseLevel(def, 5).on).toEqual(["ten", "sign", "nocircle", "extra", "bare", "word"]);
    expect(normalizeLevels(def, undefined)).toEqual({ level: 1, on: ["five"] });
    expect(normalizeLevels(def, { level: 9 }).level).toBe(5);
  });
  it("one-of rows: exactly one, switched by choosing the other", () => {
    const v = toggleRow(def, chooseLevel(def, 3), "five");
    expect(v.on).toEqual(["five", "sign"]);
    expect(toggleRow(def, v, "five")).toEqual(v);
    expect(normalizeLevels(def, { level: 3, on: ["sign"] }).on).toEqual(["ten", "sign"]);
    expect(normalizeLevels(def, { level: 3, on: ["five", "ten"] }).on).toEqual(["ten"]);
  });
  it("needs: on brings its rows, off takes the rows that need it", () => {
    expect(toggleRow(def, chooseLevel(def, 2), "bare").on).toEqual(["ten", "sign", "nocircle", "bare"]);
    expect(toggleRow(def, chooseLevel(def, 5), "sign").on).toEqual(["ten", "extra", "word"]);
  });
  it("tells what was changed by hand, and gives flags", () => {
    const v = toggleRow(def, chooseLevel(def, 3), "word");
    expect(changedRows(def, v)).toEqual(["word"]);
    expect(levelFlags(def, v)).toMatchObject({ ten: true, sign: true, word: true, five: false, extra: false });
  });
});
