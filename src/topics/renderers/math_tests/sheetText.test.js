import { describe, it, expect } from "vitest";
import { sheetText, sheetTitle, sheetLangFor, SHEET_LANGS } from "./sheetText.js";
import { LIBRARY, libraryTest, testFromLibrary, myVariantTitle, isAutoTitle, normalizeTest, newTest } from "./store.js";
import { layoutTest, pagePrimitives } from "./layout.js";
import { blockTitle, blockInstruction } from "./blocks.js";
import { MASK_PRESETS, PRESET_GROUPS } from "./mask.js";
import { NUNITO_900 } from "./nunitoWidths.js";

const texts = (test) => {
  const layout = layoutTest(test);
  return layout.pages.flatMap((_, i) => pagePrimitives(layout, i, { test }).filter((p) => p.k === "text").map((p) => p.text));
};

describe("math_tests: the sheet's language", () => {
  it("a sheet saved before has none and stays Russian; a new one takes the app's language", () => {
    expect(normalizeTest({ title: "x" }).lang).toBe("ru");
    expect(newTest({ lang: "sl" })).toMatchObject({ lang: "sl", title: "Nov list" });
    expect(sheetLangFor("sl")).toBe("sl");
    expect(sheetLangFor("xx")).toBe("en");
    expect(SHEET_LANGS).toEqual(["ru", "sl", "en"]);
  });

  it("every ready sheet, its blocks and the ready masks have Slovenian and English text", () => {
    const phrases = new Set();
    for (const e of LIBRARY) {
      [e.title, e.group, e.note].filter(Boolean).forEach((s) => phrases.add(s));
      const t = libraryTest(e, "ru");
      for (const b of t.blocks) { phrases.add(blockTitle(b)); phrases.add(blockInstruction(b)); }
    }
    for (const p of MASK_PRESETS) phrases.add(p.title);
    for (const g of PRESET_GROUPS) phrases.add(g.title);
    for (const s of [...phrases].filter((x) => /[А-Яа-яЁё]/.test(x))) {
      for (const lang of ["sl", "en"]) expect(sheetText(lang, s), `${lang}: ${s}`).not.toBe(s);
    }
  });

  it("a Slovenian sheet prints no Cyrillic", () => {
    for (const e of LIBRARY) {
      const all = texts(libraryTest(e, "sl")).join(" ");
      expect(all, e.id).not.toMatch(/[А-Яа-яЁё]/);
    }
    const t = libraryTest(LIBRARY.find((e) => e.id === "dailyA"), "sl");
    expect(texts(t)).toEqual(expect.arrayContaining(["Vsak dan A", "Ime", "Datum", "Ogrevanje", "Izračunaj"]));
  });

  it("the PDF font has the Slovenian letters", () => {
    for (const ch of "čšžČŠŽ") expect(NUNITO_900.w[ch], ch).toBeGreaterThan(0);
  });

  it("a copy of a ready sheet is named in its language, and switching the language takes known names along", () => {
    const t = testFromLibrary(LIBRARY.find((e) => e.id === "dailyB"), "sl");
    expect(t.title).toBe("Vsak dan B");
    const mine = myVariantTitle(t.basedOn, [{ title: "Vsak dan B — moja različica" }], "sl");
    expect(mine).toBe("Vsak dan B — moja različica 2");
    expect(isAutoTitle(mine)).toBe(true);
    expect(sheetTitle("ru", mine)).toBe("Каждый день Б — мой вариант 2");
    expect(sheetTitle("en", "Новый лист (копия)")).toBe("New worksheet (copy)");
    expect(sheetTitle("sl", "Петя, вторник")).toBe("Петя, вторник");
  });

  it("the adult's own name and instruction of a block are printed as written", () => {
    const b = { type: "expr", title: "Моё", instruction: "Считай вслух", label: "Разминка" };
    expect(blockTitle(b, "sl")).toBe("Моё");
    expect(blockInstruction(b, "sl")).toBe("Считай вслух");
    expect(blockTitle({ ...b, title: "" }, "sl")).toBe("Ogrevanje");
  });
});
