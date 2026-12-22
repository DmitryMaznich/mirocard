import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { splitAfter } from "./shared/utils/splitAfter.js";
import { toClassicMediaQueries } from "./topics/rendererLoader.js";

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(file);
    return /\.(jsx?|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [file] : [];
  });
}

describe("old Safari (before 16.4)", () => {
  it("has no regex lookbehind: one is enough to keep the whole app on the splash", () => {
    const found = [...sources("src"), ...sources("shared")].filter((file) =>
      readFileSync(file, "utf8").split("\n").some((line) => !/^\s*(\/\/|\*)/.test(line) && /\(\?<[=!]/.test(line)));
    expect(found).toEqual([]);
  });

  it("splitAfter gives what the lookbehind split gave", () => {
    const old = (text, source) => text.split(new RegExp(source));
    for (const text of ["", "Один.", "Один. Два!  Три? Четыре", "Стой... Иди. 5 минут", "а, б,  в,г"]) {
      expect(splitAfter(text, /([.!?])\s+/g)).toEqual(old(text, "(?<=[.!?])\\s+"));
      expect(splitAfter(text, /(,)\s+/g)).toEqual(old(text, "(?<=,)\\s+"));
      expect(splitAfter(text, /([.!]) (?=[А-ЯЁа-яёA-Za-z(])/g)).toEqual(old(text, "(?<=[.!]) (?=[А-ЯЁа-яёA-Za-z(])"));
    }
  });

  it("rewrites range media queries of deck CSS", () => {
    expect(toClassicMediaQueries("@media (orientation:landscape) and (height<=520px){.a{width:1px}}@media (width>=900px){b{}}"))
      .toBe("@media (orientation:landscape) and (max-height:520px){.a{width:1px}}@media (min-width:900px){b{}}");
  });
});
