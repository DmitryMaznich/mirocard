// Latin capitals for «Печатные буквы» (Slovenian and English): the same notebook-cell geometry as the Cyrillic
// letters in topic.json — 100 units tall = 2 cells, 50 wide = 1 cell, or 66.665 (`wide`). A letter that looks like
// a Cyrillic one (A B C E H K M O P T X) is that very drawing; only the stroke order may differ by language.
// Order sources: Slovenian — the stroke-order chart «Za začetek», p. 54 (docs/propis2-sl.md): T stem first, A M N from
// the bottom left up, the caron last; English — tools/latin_letters/glyphs/print.mjs. Where a school writes several
// lines without lifting the pen, each line is still its own stroke here and starts where the last one ended.
import { readFileSync } from "node:fs";

const topic = JSON.parse(readFileSync(new URL("./topic.json", import.meta.url), "utf8"));
const cyr = Object.fromEntries(topic.cards.map((c) => [c.id, c.strokes.map((s) => s.d)]));
const W = 66.665, T = 33.333;
const stem = "M 0,0 L 0,100", up = "M 0,100 L 0,0", bar = "M 0,0 L 50,0";
const caron = "M 14,-24 L 25,-12 L 36,-24";
const S = "M 46,14 C 42,5 34,0 25,0 C 12,0 3,10 3,25 C 3,52 48,47 48,75 C 48,90 38,100 25,100 C 14,100 6,95 2,86";
const Z = ["M 0,0 L 50,0", "M 50,0 L 0,100", "M 0,100 L 50,100"];

const base = {
  I: [stem],
  L: [stem, "M 0,100 L 50,100"],
  T: [cyr.Т[1], cyr.Т[0]],
  F: [stem, bar, "M 0,50 L 50,50"],
  E: cyr.Е,
  H: cyr.Н,
  V: ["M 0,0 L 25,100", "M 25,100 L 50,0"],
  Z,
  K: cyr.К,
  O: cyr.О,
  C: cyr.С,
  G: ["M 46,15 C 41.5,5.7 33.9,0 25,0 C 11.19,0 0,22.39 0,50 C 0,77.61 11.19,100 25,100 C 39,100 50,90 50,72 L 50,50 L 25,50"],
  S: [S],
  J: ["M 50,0 L 50,75 C 50,88.8 38.8,100 25,100 C 11.2,100 0,88.8 0,75"],
  U: ["M 0,0 L 0,75 C 0,88.8 11.2,100 25,100 C 38.8,100 50,88.8 50,75 L 50,0"],
  D: [stem, "M 0,0 L 16,0 C 36,0 50,20 50,50 C 50,80 36,100 16,100 L 0,100"],
  P: cyr.Р,
  R: [...cyr.Р, "M 22,50 L 50,100"],
  B: cyr.В,
};
const LANG = {
  sl: {
    ...base,
    A: cyr.А,
    M: [up, cyr.М[1], cyr.М[2], cyr.М[3]],
    N: [up, "M 0,0 L 50,100", "M 50,100 L 50,0"],
    "Č": [...base.C, caron], "Š": [S, caron], "Ž": [...Z, caron],
  },
  en: {
    ...base,
    A: [`M ${T},0 L 0,100`, cyr.А[1], cyr.А[2]],
    M: cyr.М,
    N: [stem, "M 0,0 L 50,100", "M 50,100 L 50,0"],
    W: ["M 0,0 L 16.667,100", `M 16.667,100 L ${T},0`, `M ${T},0 L 50,100`, `M 50,100 L ${W},0`],
    X: [cyr.Х[1], cyr.Х[0]],
    Y: ["M 0,0 L 25,50", "M 50,0 L 25,50", "M 25,50 L 25,100"],
    Q: [...cyr.О, "M 28,72 L 50,100"],
  },
};
const WIDE = new Set(["A", "M", "T", "W"]);
// The order of teaching: by the shape of the strokes — for Slovenian the groups of Pečjak 2009 (ZRSS, p. 44–45).
export const FAMILIES = {
  sl: { straight: "ILTEFH", slant: "AVNMKZŽ", oval: "OCČGSŠ", mixed: "DPBRJU" },
  en: { straight: "ILTEFH", slant: "AVWNMKXYZ", oval: "OCGQS", mixed: "DPBRJU" },
};
export const ALPHABETS = { sl: "ABCČDEFGHIJKLMNOPRSŠTUVZŽ", en: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" };

export function latinLetters(lang) {
  return Object.entries(FAMILIES[lang]).flatMap(([family, letters]) => [...letters].map((id) => {
    const wide = WIDE.has(id);
    return { id, type: "letter", label: id, family, cells: wide ? 1.3333 : 1, ...(wide ? { wide } : {}), viewBox: `0 0 ${wide ? W : 50} 100`, strokes: LANG[lang][id].map((d) => ({ d })) };
  }));
}
