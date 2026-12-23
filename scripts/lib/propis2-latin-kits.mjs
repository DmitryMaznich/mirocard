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

// The elements before the letters. `elements`: one element fills the page, two share it; `mix`: elements met before, each traced, fading out
// and once, `rows` — two in turn («uk-stick uk-hook-down»). A blank row wherever a leg would run into a tall one (`null` in the list).
const el = (r) => ({ ...r, kind: "element" });
const chain = (t) => /garland|arcade/.test(t); // one unbroken line along the row: it has no copies to fade
export function elementPage({ title, elements }) {
  const part = (t, n) => (chain(t)
    ? [...Array.from({ length: n / 2 }, () => el(row(t, "all"))), ...Array.from({ length: n / 2 }, () => el(once(t)))]
    : [...Array(n / 8).fill("all"), ...Array(n / 4).fill("fade")].map((r) => el(row(t, r))).concat(Array.from({ length: n / 4 }, () => el(row(t, "one", "all", { asText: false }))), Array.from({ length: n - n / 8 - n / 2 }, () => el(once(t)))));
  return { title, rows: elements.flatMap((t) => part(t, UK_ROWS / elements.length)) };
}
export const elementMix = ({ title, mix }) => ({ title, rows: [...mix.map((t) => (t === null ? blank() : t.startsWith("=") ? el(once(t.slice(1))) : el(row(t, chain(t) ? "all" : "fade")))), ...Array.from({ length: UK_ROWS - mix.length }, blank)] });
// Four syllables fading out, then six words with them: each word fading out, then once and the child's own.
export const syllablesToWords = ({ title, from, words }) => ({ title, rows: [...from.map(faded), ...words.flatMap(word)] });
// Sentences to copy: each once, an empty row under it.
export const sentencePage = ({ title, paper, sentences }) => ({ title, ...(paper ? { paper } : {}), rows: sentences.flatMap((t) => [once(paper ? digits(t) : t), blank()]) });
// Print to cursive: the sentence once in print («Книжные», black, no red dots — as in the Russian notebook), an empty row to write it in cursive.
export const printedPage = ({ title, printed }) => ({ title, rows: printed.flatMap((t) => [row(t, "one", "none", { style: "book", ink: "black", asText: true }), blank()]) });
// A page of the digits notebook (its own `paper`): one string per row, "" an empty one. The last character is the kind of the row: «~» fading
// out, «:» once with a dot at the start of every copy the child writes, «*» repeated all along with no dots, «|» once, no dots.
// Digits and signs are typed as they are, the row holds the labels of the glyphs («№5»).
const PLAIN = { "~": ["fade", "all"], ":": ["one", "all"], "*": ["all", "none"], "|": ["one", "none"] };
const digits = (t) => t.replace(/[0-9+\-=<>]/g, "№$&");
export const plainPage = ({ title, paper, plain }) => ({ title, ...(paper ? { paper } : {}), rows: plain.map((t) => {
  if (!t) return blank();
  const kind = PLAIN[t.at(-1)];
  if (!kind) throw new Error(`page «${title}», row «${t}»: no kind`);
  return row(digits(t.slice(0, -1)), ...kind, { asText: false });
}) });
// Syllables of the letters just met: each fading out, then once and the child's own.
export const syllablePage = ({ title, words }) => ({ title, rows: words.flatMap(word) });

export function buildLatinKits(spec) {
  return spec.kits.map(({ pages, ...kit }) => ({
    ...kit,
    page: { ...spec.page, ...(kit.page ?? {}) },
    pages: pages.map((p) => (p.elements ? elementPage(p) : p.mix ? elementMix(p) : p.printed ? printedPage(p) : p.plain ? plainPage(p) : p.sentences ? sentencePage(p) : p.from ? syllablesToWords(p) : p.only ? syllablePage({ ...p, words: p.only }) : p.syllables ? drillPage(p) : p.pairs ? drillReview(p) : p.review ? reviewPage(p.review) : p.letter ? letterPage(p) : p.pair ? pairPage(p) : seriesPage(p))),
  }));
}
