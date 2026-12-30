// Latin capitals for the screen modes (Slovenian and English; docs/print-letters-languages.md), in the same
// notebook-cell geometry as the Cyrillic letters of tools/print_letters/topic.json: 100 units tall = 2 cells, 50 wide =
// 1 cell, or 66.665 (`wide`). A letter that looks like a Cyrillic one (A B C E H K M O P T X) is that very drawing — kept
// so by latinLetters.test.js; only the stroke order may differ by language. Here, not in the deck, because the tasks are
// made by the app's engine and a card's id is its language and letter («sl:Č»): A is one letter in each language.
//
// Order: Slovenian — the stroke-order chart «Za začetek», p. 54 (docs/propis2-sl.md): T stem first, A M N from the
// bottom left up, the caron last; English — tools/latin_letters/glyphs/print.mjs. Where a school writes several lines
// without lifting the pen, each line is still its own stroke here and starts where the last one ended.
const W = 66.665, T = 33.333;
const line = (x1, y1, x2, y2, name) => ({ d: `M ${x1},${y1} L ${x2},${y2}`, name });
const stick = line(0, 0, 0, 100, "палочка");
const stickUp = line(0, 100, 0, 0, "палочка");
const top = line(0, 0, 50, 0, "верхняя черта");
const middle = line(0, 50, 50, 50, "средняя черта");
const bottom = line(0, 100, 50, 100, "нижняя черта");
const caron = { d: "M 16,-23 L 25,-13 L 34,-23", name: "гачек" };
const oval = { d: "M 25,0 C 11.192,0 0,22.385 0,50 C 0,77.615 11.192,100 25,100 C 38.808,100 50,77.615 50,50 C 50,22.385 38.808,0 25,0", name: "овал" };
const bowl = { d: "M 0,0 L 22,0 C 37.464,0 50,11.192 50,25 C 50,38.808 37.464,50 22,50 L 0,50", name: "полуовал" };
const C = { d: "M 46,15 C 41.5,5.7 33.9,0 25,0 C 11.19,0 0,22.39 0,50 C 0,77.61 11.19,100 25,100 C 33.9,100 41.5,94.3 46,85", name: "полуовал" };
const S = { d: "M 46,14 C 42,5 34,0 25,0 C 12,0 3,10 3,25 C 3,52 48,47 48,75 C 48,90 38,100 25,100 C 14,100 6,95 2,86", name: "змейка" };
const Z = [top, line(50, 0, 0, 100, "наклонная"), bottom];
const legR = line(T, 0, W, 100, "правая наклонная");
const barA = line(13.333, 60, 53.332, 60, "перекладина");
const M = [line(0, 0, T, W, "наклонная вниз"), line(T, W, W, 0, "наклонная вверх"), line(W, 0, W, 100, "правая палочка")];
const N = [line(0, 0, 50, 100, "наклонная"), line(50, 100, 50, 0, "правая палочка")];

const base = {
  I: [stick],
  L: [stick, bottom],
  T: [line(T, 0, T, 100, "палочка"), line(0, 0, W, 0, "верхняя черта")],
  F: [stick, top, middle],
  E: [stick, top, middle, bottom],
  H: [stick, line(50, 0, 50, 100, "правая палочка"), line(0, 50, 50, 50, "перекладина")],
  V: [line(0, 0, 25, 100, "наклонная вниз"), line(25, 100, 50, 0, "наклонная вверх")],
  Z,
  K: [stick, { d: "M 50,0 L 0,50 L 50,100", name: "уголок" }],
  O: [oval],
  C: [C],
  G: [{ d: "M 46,15 C 41.5,5.7 33.9,0 25,0 C 11.19,0 0,22.39 0,50 C 0,77.61 11.19,100 25,100 C 39,100 50,90 50,72 L 50,50 L 25,50", name: "полуовал с полочкой" }],
  S: [S],
  J: [{ d: "M 50,0 L 50,75 C 50,88.8 38.8,100 25,100 C 11.2,100 0,88.8 0,75", name: "крючок" }],
  U: [{ d: "M 0,0 L 0,75 C 0,88.8 11.2,100 25,100 C 38.8,100 50,88.8 50,75 L 50,0", name: "дуга" }],
  D: [stick, { d: "M 0,0 L 16,0 C 36,0 50,20 50,50 C 50,80 36,100 16,100 L 0,100", name: "полуовал" }],
  P: [stick, bowl],
  R: [stick, bowl, line(22, 50, 50, 100, "наклонная")],
  B: [stick,
    { d: "M 0,0 L 20,0 C 33.255,0 44,11.192 44,25 C 44,38.808 33.255,50 20,50 L 0,50", name: "верхний полуовал" },
    { d: "M 0,50 L 22,50 C 37.464,50 50,61.192 50,75 C 50,88.808 37.464,100 22,100 L 0,100", name: "нижний полуовал" }],
};
const STROKES = {
  sl: {
    ...base,
    A: [line(0, 100, T, 0, "левая наклонная"), legR, barA],
    M: [stickUp, ...M],
    N: [stickUp, ...N],
    "Č": [C, caron], "Š": [S, caron], "Ž": [...Z, caron],
  },
  en: {
    ...base,
    A: [line(T, 0, 0, 100, "левая наклонная"), legR, barA],
    M: [stick, ...M],
    N: [stick, ...N],
    W: [line(0, 0, 16.667, 100, "наклонная вниз"), line(16.667, 100, T, 0, "наклонная вверх"), line(T, 0, 50, 100, "наклонная вниз"), line(50, 100, W, 0, "наклонная вверх")],
    X: [line(0, 0, 50, 100, "наклонная слева направо"), line(50, 0, 0, 100, "наклонная справа налево")],
    Y: [line(0, 0, 25, 50, "левая наклонная"), line(50, 0, 25, 50, "правая наклонная"), line(25, 50, 25, 100, "палочка")],
    Q: [oval, line(28, 72, 50, 100, "хвостик")],
  },
};
const WIDE = new Set(["A", "M", "T", "W"]);

// The order of teaching, by the shape of the strokes; the Slovenian groups are those of Pečjak 2009 (ZRSS, p. 44–45).
export const LATIN_FAMILIES = {
  sl: { straight: "ILTEFH", slant: "AVNMKZŽ", oval: "OCČGSŠ", mixed: "DPBRJU" },
  en: { straight: "ILTEFH", slant: "AVWNMKXYZ", oval: "OCGQS", mixed: "DPBRJU" },
};

export const LATIN_LETTERS = Object.fromEntries(Object.entries(LATIN_FAMILIES).map(([lang, families]) => [
  lang,
  Object.entries(families).flatMap(([family, letters]) => [...letters].map((ch) => {
    const wide = WIDE.has(ch);
    return {
      id: `${lang}:${ch}`, type: "letter", lang, label: ch, family,
      cells: wide ? 1.3333 : 1, ...(wide ? { wide } : {}), viewBox: `0 0 ${wide ? W : 50} 100`, strokes: STROKES[lang][ch],
    };
  })),
]));

export const ALL_LATIN = Object.values(LATIN_LETTERS).flat();
