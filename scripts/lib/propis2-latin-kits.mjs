// Ready notebooks of «Прописи: латиница» (tools/propis2/latin-kits.json, docs/latin-letters.md): a page per pair of letters with one
// kind of join, built to one plan on the deck's British paper (5 mm, 10 rows on A5 — latinKits.test.jsx checks it against model.js):
//   the pair as a pattern («inin»), traced all along the row;
//   the pair traced all along, then fading out, then the model once and the child's own;
//   three words with the pair, each fading out, then once and the child's own.
// The last page of a notebook (`review`): five words, each fading out and then on its own. A kit carries its writing `style`: a copy of
// it opens in that style (Propis2Home ownCopyOf).
const row = (text, repeat, dots = "all", extra = {}) => ({ text, kind: "text", repeat, dots, copies: "dash", ...extra });
const word = (w) => [row(w, "fade", "all", { gap: 1 }), row(w, "one", "one", { asText: false })];

export function pairPage({ pair, words }) {
  return {
    title: pair,
    rows: [
      row(`${pair}${pair}`, "all"),
      row(pair, "all", "all", { gap: 1 }),
      row(pair, "fade", "all", { gap: 1 }),
      row(pair, "one", "one", { asText: false }),
      ...words.flatMap(word),
    ],
  };
}

export function reviewPage(words) {
  return { title: "Повторение", rows: words.flatMap(word) };
}

// The series after the New Nelson copymasters (2026-11-10: patterns, letters, the four joins, consonant and vowel spellings, themed words,
// sentences and poems). A page holds 10 rows (the British paper on A5); what a page lists fills them from the top, blank rows after:
//   copy    — lines of words / a sentence: the model once, the row under it blank for the child (the copymasters' «eye» and «pencil» rows);
//   trace   — words: each fading out, then once and the child's own (as the pairs' words);
//   pattern — a pattern traced all along the row, then fading out;
//   fade    — one row each, fading out (the digits).
// A page may carry its own writing `style` (the print letters in a notebook of joined writing).
const ROWS = 10;
const blank = () => ({ kind: "blank" });
const fill = (rows) => [...rows, ...Array.from({ length: Math.max(0, ROWS - rows.length) }, blank)];
export function seriesPage(p) {
  // (several kinds on one page go in this order: pattern, fade, trace, copy — the Slovene «Abeceda»: the letter, then its words)
  const rows = [
    ...(p.pattern ?? []).flatMap((t) => [row(t, "all"), row(t, "fade", "all")]),
    ...(p.fade ?? []).map((t) => row(t, "fade", "all", { gap: 1 })),
    ...(p.trace ?? []).flatMap(word),
    ...(p.copy ?? []).flatMap((l) => [row(l, "one", "one", { asText: false }), blank()]),
  ];
  if (!rows.length) throw new Error(`a series page needs copy, trace, pattern or fade: ${p.title}`);
  if (rows.length > ROWS) throw new Error(`page «${p.title}»: ${rows.length} rows, a page holds ${ROWS}`);
  return { title: p.title, ...(p.style ? { style: p.style } : {}), rows: fill(rows) };
}

// A page of one letter (the Ukrainian «Літери», docs/propis2-uk.md), 16 rows of its paper on A5: the small letter traced all along the row,
// fading out, once and the child's own; the capital fading out, once and the child's own; three joins fading out; four words as everywhere (`word`).
// No leg may hang into a capital: a letter with a leg under the line (р, у …) has an empty row before its capital and before its word with a
// capital, for two joins less; ь has no capital: a fifth word instead.
const WITH_LEG = "рудзфцщ";
// Ц and Щ hang under the line too: an empty row between their two rows, one join less again
const CAPITAL_WITH_LEG = "цщ";
export function letterPage({ title, letter, joins, words }) {
  const own = (t) => [row(t, "fade", "all"), row(t, "one", "one", { asText: false })];
  const leg = WITH_LEG.includes(letter);
  const [fade, once] = own(letter.toUpperCase());
  const capitals = letter === "ь" ? [] : CAPITAL_WITH_LEG.includes(letter) ? [fade, blank(), once] : [fade, once];
  return { title, rows: [
    row(letter, "all"), ...own(letter), ...(leg ? [blank()] : []), ...capitals,
    ...joins.map((j) => row(j, "fade", "all", { gap: 1 })), ...words.flatMap((w) => [...(leg && w !== w.toLowerCase() ? [blank()] : []), ...word(w)]),
  ] };
}

// The Ukrainian series, part 1 «Літери» (docs/propis2-uk.md, «Серия»): a page per letter, 16 rows, no words. The small letter takes what the
// rest leaves (all along the row, fading out, then the child's own), the capital four rows, the pair «Аа» one, the syllables one row each.
// Legs never hang into a capital: an empty row before it (WITH_LEG), and under Ц Щ themselves (CAPITAL_WITH_LEG).
const UK_ROWS = 16;
const once = (t) => row(t, "one", "one", { asText: false });
const faded = (t) => row(t, "fade", "all", { gap: 1 });
export function drillPage({ title, letter, syllables }) {
  const cap = letter.toUpperCase(), all = (t) => row(t, "all"), fade = (t) => row(t, "fade");
  const capital = letter === "ь" ? [] : CAPITAL_WITH_LEG.includes(letter)
    ? [blank(), all(cap), blank(), fade(cap), blank(), once(cap)]
    : [...(WITH_LEG.includes(letter) ? [blank()] : []), all(cap), fade(cap), once(cap), once(cap), faded(cap + letter)];
  const n = UK_ROWS - capital.length - syllables.length;
  const guided = n > 6 ? [all, all, fade, fade] : [all, fade, fade];
  return { title, rows: [...guided.map((f) => f(letter)), ...Array.from({ length: n - guided.length }, () => once(letter)), ...capital, ...syllables.map(faded)] };
}
// A revision page: each pair «Аа» fading out, an empty row under it; then rows of letters to copy, an empty row under each.
export const drillReview = ({ title, pairs, lines }) => ({ title, rows: [...pairs.map(faded), ...lines.map(once)].flatMap((r) => [r, blank()]) });

export function buildLatinKits(spec) {
  return spec.kits.map(({ pages, ...kit }) => ({
    ...kit,
    page: { ...spec.page, ...(kit.page ?? {}) },
    pages: pages.map((p) => (p.syllables ? drillPage(p) : p.pairs ? drillReview(p) : p.review ? reviewPage(p.review) : p.letter ? letterPage(p) : p.pair ? pairPage(p) : seriesPage(p))),
  }));
}
