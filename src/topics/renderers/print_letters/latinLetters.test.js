import { afterEach, describe, expect, it } from "vitest";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import topic from "../../../../tools/print_letters/topic.json";
import { generateTasks } from "./engine";
import { ALL_LATIN, LATIN_LETTERS } from "./latinLetters";
import { breakLetter, isSolved, letterParts, letterTargets, looseParts } from "./fixLetter/breakLetter";
import { boardBox, glyphWidth, outerPlaces } from "./screenWrite/boardGeometry";
import { screenGlyph } from "./screenWrite/traceEngine";

const mode = (id) => topic.modes.find((m) => m.id === id);
const letter = (lang, ch) => LATIN_LETTERS[lang].find((c) => c.label === ch);
const ds = (c) => c.strokes.map((s) => s.d);
const nums = (d) => d.match(/-?\d*\.?\d+/g).map(Number);

describe("Latin letters of the screen modes", () => {
  it("are the whole alphabets, with ids of their own", () => {
    const abc = (lang) => LATIN_LETTERS[lang].map((c) => c.label).sort().join("");
    expect(abc("sl")).toBe([..."ABCČDEFGHIJKLMNOPRSŠTUVZŽ"].sort().join(""));
    expect(abc("en")).toBe("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    const ids = [...topic.cards, ...ALL_LATIN].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of ALL_LATIN) for (const s of c.strokes) expect([s.name.length > 0, /^[MLC]+$/.test(s.d.replace(/[\d.,\s-]/g, ""))]).toEqual([true, true]);
  });

  it("a letter that looks like a Cyrillic one is the same drawing", () => {
    for (const [lat, cyr] of ["AА", "BВ", "CС", "EЕ", "HН", "KК", "MМ", "OО", "PР", "TТ", "XХ"]) {
      const same = topic.cards.find((c) => c.id === cyr);
      // each stroke as its points, whichever way it runs
      const key = (c) => ds(c).map((d) => { const n = nums(d), p = []; for (let i = 0; i < n.length; i += 2) p.push(`${n[i]},${n[i + 1]}`); return [p.join(" "), p.reverse().join(" ")].sort()[0]; }).sort();
      for (const lang of ["sl", "en"]) if (letter(lang, lat)) expect(key(letter(lang, lat)), `${lang} ${lat}`).toEqual(key(same));
    }
  });

  it("Slovenian writes A M N from the bottom left up and the caron last; English from the top", () => {
    for (const ch of "AMN") {
      expect(nums(ds(letter("sl", ch))[0]).slice(0, 2)).toEqual([0, 100]);
      expect(nums(ds(letter("en", ch))[0])[1]).toBe(0);
    }
    for (const ch of "ČŠŽ") expect(letter("sl", ch).strokes.at(-1).name).toBe("гачек");
  });

  it("stay on the screen with their marks", () => {
    for (const c of ALL_LATIN.map(screenGlyph)) {
      const rects = [{ x: 0, y: 0, w: glyphWidth(c), h: 100 }, ...outerPlaces(c)];
      for (const { d } of c.strokes) for (let n = nums(d), i = 0; i < n.length; i += 2) {
        expect(rects.some((r) => n[i] >= r.x - 0.1 && n[i] <= r.x + r.w + 0.1 && n[i + 1] >= r.y - 0.1 && n[i + 1] <= r.y + r.h + 0.1), `${c.id} ${d}`).toBe(true);
      }
      for (const size of [{ w: 1180, h: 765 }, { w: 820, h: 1125 }, { w: 390, h: 789 }, { w: 844, h: 345 }]) {
        const b = boardBox(c, size, 18, "large"), top = Math.min(0, ...c.strokes.flatMap((s) => nums(s.d).filter((_, i) => i % 2)));
        expect(b.y0 <= top && b.y0 + b.h >= 100, `${c.id} ${size.w}`).toBe(true);
      }
    }
  });
});

describe("the language of the letters (owner, 2026-12-30: the app's, or the topic's switch)", () => {
  afterEach(() => setUiLanguage("ru"));

  it("it is no setting of a mode; every language has its own list of letters", () => {
    for (const id of ["screen_write", "fix_letter"]) {
      expect(mode(id).params.writingLang).toEqual({ type: "enum", values: ["ru", "sl", "en"], default: "ru", defaultFromUi: true, hidden: true });
    }
    const p = mode("screen_write").params;
    expect(p.letters.showWhen).toEqual({ writingLang: "ru" });
    for (const lang of ["sl", "en"]) {
      expect(p[`letters_${lang}`].values).toEqual(LATIN_LETTERS[lang].map((c) => c.label));
      expect(p[`letters_${lang}`].showWhen).toEqual({ writingLang: lang });
    }
  });

  it("«Пишу на экране» takes the lesson's language, the app's without one, and the letters chosen for it", () => {
    const ids = (lang, params) => {
      setUiLanguage(lang);
      return generateTasks(mode("screen_write"), topic, 500, { copies: 1, letters: ["Г"], ...params }).map((t) => t.conceptId);
    };
    expect(ids("ru", { letters_sl: ["Č"] })).toEqual(["Г"]);
    expect(ids("ru", { writingLang: "sl", letters_sl: ["Č"] })).toEqual(["sl:Č"]);
    expect(ids("en", { writingLang: "ru" })).toEqual(["Г"]);
    expect(ids("sl", { letters_sl: ["Č", "A"] })).toEqual(["sl:A", "sl:Č"]);
    expect(ids("en", { letters_sl: ["Č"], letters_en: ["W"] })).toEqual(["en:W"]);
    // settings saved in Russian, the app then turned to English: the default pair, not the whole alphabet
    expect(ids("en", {})).toEqual(["en:I", "en:L"]);
  });

  it("«Почини букву» plays the language's letters that have parts, and each can be broken and put together", () => {
    for (const lang of ["sl", "en"]) {
      setUiLanguage(lang);
      const tasks = generateTasks(mode("fix_letter"), topic, 500, {});
      expect(tasks.map((t) => t.card.label).sort()).toEqual(LATIN_LETTERS[lang].map((c) => c.label).filter((l) => !"IU".includes(l)).sort());
      for (const { card } of tasks) {
        const g = screenGlyph(card), targets = letterTargets(g);
        expect(targets.length, card.id).toBeGreaterThan(1);
        expect(isSolved(letterParts(g), targets), card.id).toBe(true);
        for (const opts of [{ broken: 1 }, { broken: 2, tilt: true }, { broken: "all", tilt: true, mirror: true }]) for (let k = 0; k < 10; k++) {
          expect(looseParts(breakLetter(g, opts), targets).length, card.id).toBeGreaterThan(0);
        }
      }
    }
  });
});
