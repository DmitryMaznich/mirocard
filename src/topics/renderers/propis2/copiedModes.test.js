import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { buildGlyphMap } from "./pageTask.js";
import { cardGlyphs } from "./letterCards.js";
import { cardLetters, topicAlphabet } from "./alphabet.js";
import { generateTasks } from "./engine.js";
import { layoutWideLinesIntoRows } from "../../../handwriting/wordEngine.js";

const wide = JSON.parse(readFileSync("tools/handwriting/cyrillic/wide.json", "utf-8"));
const topic = JSON.parse(readFileSync("tools/propis2/topic.json", "utf-8"));
const rec = { ...topic, wide: wide.glyphs, elements: JSON.parse(readFileSync("tools/handwriting/cyrillic/elements.json", "utf-8")).elements };
const map = buildGlyphMap(rec);
const mode = (type) => topic.modes.find((m) => m.type === type);
// «Тексты» is switched off in the deck (0.8.3, words first); its code stays and is tested with the level switched on again
const dictWithTexts = (() => { const m = structuredClone(mode("dictation")); delete m.params.level.disabledValues; return m; })();

describe("modes copied from `propis` («Прописи старые») (2026-10-10)", () => {
  it("capitals Ё and Й exist (Е / И with the marks of ё / й above them) and lay out", () => {
    for (const [cap, base] of [["Ё", "Е"], ["Й", "И"]]) {
      const g = map.get(cap);
      expect(g.strokes.length).toBeGreaterThan(map.get(base).strokes.length);
      expect(g.strokes.every((s) => !/NaN/.test(s.d))).toBe(true);
      const nums = g.strokes.slice(map.get(base).strokes.length).flatMap((s) => s.d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2 === 1));
      const capTop = Math.min(...map.get(base).strokes.flatMap((s) => s.d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2 === 1)));
      expect(Math.max(...nums)).toBeLessThan(capTop); // the marks stand above the capital
      expect(layoutWideLinesIntoRows([`${cap}#1`], map, undefined, false, 0.5).placed).toHaveLength(1);
    }
  });
  it("every letter of the cards has this topic's ink, in the card's space (baseline 88, x-height 26)", () => {
    const letters = cardLetters(topicAlphabet(rec)); // no glyph map: every Russian capital must have ink
    const cards = cardGlyphs(map, letters);
    expect(letters.filter((l) => !cards[l])).toEqual([]);
    const a = cards["а"].strokes.flatMap((d) => d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2 === 1));
    expect(Math.max(...a)).toBeGreaterThan(84);
    expect(Math.min(...a)).toBeGreaterThan(55);
    expect(cards["а"].width).toBeGreaterThan(5);
  });
  it("«Узнай букву», «Строчная и заглавная», «Диктант» give the tasks of `propis`", () => {
    expect(generateTasks(mode("letters_recognize"), rec, 500, {}).length).toBeGreaterThan(5);
    expect(generateTasks(mode("letters_case"), rec, 500, { variant: "sort" })[0].type).toBe("sort_case");
    const [letters] = generateTasks(mode("dictation"), rec, 500, { level: "letters", itemCount: 12 });
    expect(letters.type).toBe("dictation");
    expect(letters.items).toHaveLength(12);
    expect(letters.items.every((it) => /^(up|lo)_/.test(it.key))).toBe(true);
    const [words] = generateTasks(mode("dictation"), rec, 500, { level: "words", itemCount: 5 });
    expect(words.items.every((it) => it.key && it.display)).toBe(true);
    const [texts] = generateTasks(dictWithTexts, rec, 500, { level: "texts", itemCount: 2 });
    expect(generateTasks(mode("dictation"), rec, 500, { level: "texts", itemCount: 2 })[0].level).toBe("letters"); // switched off: the default
    expect(texts.items[0].sentences.length).toBeGreaterThan(0);
    expect(generateTasks(mode("builder"), rec, 500, { lines: ["а"] })[0].type).toBe("page");
  });
});

describe("«Диктовать знаки препинания» (2026-10-15)", () => {
  const dict = (params) => generateTasks(params.level === "texts" ? dictWithTexts : mode("dictation"), rec, 500, params)[0];
  it("is off by default: no signs, the old audio path", () => {
    const t = dict({ level: "words", itemCount: 5 });
    expect(t.signsVoiced).toBe(false);
    expect(t.items.every((it) => !it.punct && !it.audio)).toBe(true);
  });
  it("letters and words: a comma after each, a period after the last, the sign's clip follows the item's", () => {
    for (const level of ["letters", "words"]) {
      const t = dict({ level, itemCount: 6, punctuation: true });
      expect(t.items.map((it) => it.punct)).toEqual([",", ",", ",", ",", ",", "."]);
      t.items.forEach((it, i) => expect(it.audio.map((a) => a.key)).toEqual([it.key, i < 5 ? "punct_comma" : "punct_period"]));
    }
  });
  it("texts: signs as in the text — chunks up to a comma, the sign between, the closing sign after each sentence", () => {
    const comma = topic.texts.find((t) => t.id === "t25");
    const t = dict({ level: "texts", itemCount: 40, punctuation: true });
    const item = t.items.find((it) => it.key === "text_t25");
    expect(item.audio.map((a) => a.key).slice(0, 5)).toEqual(["text_t25_s1_c1", "punct_comma", "text_t25_s1_c2", "punct_period", "text_t25_s2_c1"]);
    expect(item.audio.map((a) => a.key)).toContain("punct_question");
    expect(item.audio.map((a) => a.key)).toContain("punct_excl");
    expect(comma.text).toContain("?");
    const plain = t.items.find((it) => it.key === "text_t01");
    expect(plain.audio.map((a) => a.key)).toEqual(["text_t01_s1", "punct_period", "text_t01_s2", "punct_period", "text_t01_s3", "punct_period", "text_t01_s4", "punct_period", "text_t01_s5", "punct_period"]);
  });
  it("every clip it can ask for exists, and every sign and letter of the texts has ink", () => {
    for (const level of ["letters", "words", "texts"]) {
      const t = dict({ level, itemCount: 40, punctuation: true });
      for (const it of t.items) for (const a of it.audio) expect(existsSync(`public/audio/propis-dictation/${a.key}.mp3`), a.key).toBe(true);
    }
    for (const x of topic.texts) for (const ch of x.text.replace(/\s/g, "")) expect(map.has(ch) || map.has(ch.toLowerCase()), `${x.id} ${ch}`).toBe(true);
  });
});

describe("«По слогам» (2026-10-29)", () => {
  const words = generateTasks(mode("dictation"), rec, 500, { level: "words", itemCount: 1000 })[0].items;
  it("a word of two or more syllables gets one clip per syllable, a pause between them, none after the last", () => {
    const milk = words.find((it) => it.display === "молоко");
    expect(milk.syllableAudio.map((a) => a.key)).toEqual(["syl_мо", "syl_ло", "syl_ко"]);
    expect(milk.syllableAudio.map((a) => a.pauseAfterMs)).toEqual([450, 450, 0]);
    expect(words.find((it) => it.display === "Маша").syllableAudio[0].key).toBe("syl_ма");
    expect(words.find((it) => it.display === "дом").syllableAudio).toBeUndefined();
  });
  it("every syllable split spells its word and every syllable clip exists", () => {
    for (const w of topic.words) expect(w.syllables.join(""), w.id).toBe(w.word);
    for (const it of words) for (const a of it.syllableAudio ?? []) expect(existsSync(`public/audio/propis-dictation/${a.key}.mp3`), a.key).toBe(true);
  });
  it("the param «Повтор по слогам» off: no syllables; not for letters", () => {
    expect(generateTasks(mode("dictation"), rec, 500, { level: "words", itemCount: 50, syllables: false })[0].items.some((it) => it.syllableAudio)).toBe(false);
    expect(generateTasks(mode("dictation"), rec, 500, { level: "letters", itemCount: 5 })[0].syllablesOn).toBe(false);
  });
});

describe("dictation: sign right after its word, «с заглавной буквы» (2026-12-06)", () => {
  const items = (p) => generateTasks(mode("dictation"), rec, 500, { level: "words", itemCount: 1000, ...p })[0].items;
  it("the sign follows its word at once, not after a writing pause", () => {
    const cat = items({ punctuation: true }).find((it) => it.display === "молоко");
    expect(cat.audio[0].pauseAfterMs).toBeLessThan(300);
  });
  it("the cue sounds before a capitalised word only, before its sign too; its clip exists", () => {
    const all = items({ capitalCue: true, punctuation: true });
    expect(all.find((it) => it.display === "Маша").audio.map((a) => a.key)).toEqual(["cue_capital", expect.stringMatching(/^word_/), expect.stringMatching(/^punct_/)]);
    expect(all.find((it) => it.display === "молоко").audio[0].key).toMatch(/^word_/);
    expect(items({ capitalCue: true }).find((it) => it.display === "Маша").audio.map((a) => a.key)[0]).toBe("cue_capital");
    expect(items({ capitalCue: true }).find((it) => it.display === "молоко").audio).toBeUndefined();
    expect(existsSync("public/audio/propis-dictation/cue_capital.mp3")).toBe(true);
  });
  it("off by default and never for letters", () => {
    expect(items({}).find((it) => it.display === "Маша").audio).toBeUndefined();
    expect(generateTasks(mode("dictation"), rec, 500, { level: "letters", itemCount: 66, capitalCue: true })[0].items.some((it) => it.audio)).toBe(false);
  });
});

describe("the tag cloud of the word dictation (2026-12-11)", () => {
  const dictMode = mode("dictation");
  const groups = dictMode.params.wordTags.groups;
  const run = (p) => generateTasks(dictMode, rec, 500, { level: "words", itemCount: 500, ...p })[0].items.map((it) => it.display);
  const tagsOf = (word) => topic.words.find((w) => w.word === word).tags;
  it("every word is tagged, by the rules of tools/propis2/wordTags.mjs (it was run)", async () => {
    const { tagsOf: rule } = await import("../../../../tools/propis2/wordTags.mjs");
    for (const w of topic.words) expect(w.tags, w.word).toEqual(rule(w));
    expect(groups.flatMap((g) => g.tags).length).toBeGreaterThanOrEqual(35);
  });
  it("the difficult places: «снег» Г + devoiced end, «ложка» Ж + devoiced before a voiceless one, «молоко» unstressed О", () => {
    expect(tagsOf("снег")).toEqual(expect.arrayContaining(["г", "devoice_end", "syl1"]));
    expect(tagsOf("ложка")).toEqual(expect.arrayContaining(["ж", "devoice_mid"]));
    expect(tagsOf("молоко")).toContain("unstressed_o");
    expect(tagsOf("семья")).toEqual(expect.arrayContaining(["soft_separating", "iot"]));
  });
  it("default: all words; within a group the tags add up, groups narrow each other; none picked: no words", () => {
    expect(run({}).length).toBe(topic.words.length);
    const gk = run({ wordTags: ["г", "к"] });
    expect(gk.every((w) => tagsOf(w).includes("г") || tagsOf(w).includes("к"))).toBe(true);
    expect(gk.length).toBeGreaterThan(run({ wordTags: ["г"] }).length);
    const gEnd = run({ wordTags: ["г", "devoice_end"] });
    expect(gEnd).toEqual(expect.arrayContaining(["снег", "друг"]));
    expect(gEnd.every((w) => tagsOf(w).includes("г") && tagsOf(w).includes("devoice_end"))).toBe(true);
    expect(run({ wordTags: [] })).toEqual([]);
  });
  it("«Максимум в диктанте» caps the dictation; fewer matching words make it shorter", () => {
    expect(run({ itemCount: 10 })).toHaveLength(10);
    expect(run({ itemCount: 10, wordTags: ["щ"] })).toEqual(["плащ"]);
  });
  it("«Слова»: a word taken out stays out whatever the tags are", () => {
    const id = (word) => topic.words.find((w) => w.word === word).id;
    const gEnd = run({ wordTags: ["г", "devoice_end"], wordExcluded: [id("снег")] });
    expect(gEnd).not.toContain("снег");
    expect(gEnd).toContain("друг");
    expect(run({ wordExcluded: [id("снег")] })).toHaveLength(topic.words.length - 1);
    expect(run({ wordTags: ["щ"], wordExcluded: [id("плащ")] })).toEqual([]);
  });
  it("«Слова»: a word added by hand joins what the tags let through; tags of different groups still narrow", () => {
    const id = (word) => topic.words.find((w) => w.word === word).id;
    expect(run({ wordTags: [], wordIncluded: [id("мама")] })).toEqual(["мама"]);
    const mixed = run({ itemCount: 50, wordTags: ["г", "devoice_end"], wordIncluded: [id("мама")] });
    expect(mixed).toEqual(expect.arrayContaining(["снег", "друг", "мама"]));
    expect(mixed).not.toContain("гора");
  });
});
