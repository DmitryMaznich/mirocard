/* global process */
import { describe, it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import PrintPageView, { snapXFor } from "../../../handwriting/PrintPageView.jsx";
import { layoutWideLinesIntoRows } from "../../../handwriting/wordEngine.js";
import { handForms, handRuns, handWord } from "../../../handwriting/handWords.js";
import { getPathEndpoints, samplePath } from "../../../handwriting/pathGeometry.js";
import { fourLinePaper } from "../../../handwriting/fourLinePapers.js";
import { mmToNativeUnits } from "../../../handwriting/propisRuling.js";
import { buildGlyphMap, buildPageTask } from "./pageTask.js";
import { languageView } from "./languages.js";
import { topicAlphabet } from "./alphabet.js";
import { cardGlyphs } from "./letterCards.js";
import { analyzeRow, deckPapers, kitToLibraryItems, newPage, pageSnap, rowMaxX, rowToLine, rowsPerPage } from "./model.js";
import { buildLatinKits } from "../../../../scripts/lib/propis2-latin-kits.mjs";

// Ukrainian (docs/propis2-uk.md): the hand is data (variant.json, built from the rules in tools/propis2/variants/uk), the app
// only chooses the forms and sets them on the paper.
const json = (p) => JSON.parse(readFileSync(p, "utf-8"));
const variant = json("tools/propis2/variants/uk/variant.json");
const wide = json("tools/handwriting/cyrillic/wide.json").glyphs;
// (the element set as scripts/build-propis2-deck.mjs puts it into the deck)
const elementFile = json("tools/propis2/variants/uk/elements.json");
const elementSet = { ...elementFile, glyphs: elementFile.glyphs.map((g) => ({ kind: "element", noNormalize: true, repeatContinuous: false, ...g })) };
// (and the writing styles: the cursive first, the print letters of the printed samples)
const styles = json("tools/propis2/languages.json").languages.find((l) => l.id === "uk").styles.map(({ glyphsFile, ...st }) => (glyphsFile ? { ...st, glyphs: json(glyphsFile).glyphs } : st));
const deck = { meta: {}, elements: [], wide, languages: [{ id: "ru", title: "Русский", status: "ready" }, { id: "uk", title: "Українська", status: "draft", ...variant.meta, glyphs: variant.glyphs, elementSet, styles }] };
const uk = languageView(deck, "uk");
const map = buildGlyphMap(uk);
const { hand } = variant.meta.script;
const letters = [...variant.meta.alphabet.lower];
const capitals = letters.filter((ch) => ch !== "ь").map((ch) => ch.toUpperCase());

const lay = (line, snap, scale = 1) => layoutWideLinesIntoRows([line], map, snap, false, scale).placed[0].segments[0];

describe("propis2: Ukrainian", () => {
  it("33 letters and 32 capitals (no Ь), each drawn alone; the letter cards have them all", () => {
    expect(letters).toHaveLength(33);
    expect(capitals).toHaveLength(32);
    for (const ch of [...letters, ...capitals]) expect(lay(`${ch}#1`).strokes.length, ch).toBeGreaterThan(0);
    const cards = cardGlyphs(map, [...letters, ...capitals]);
    for (const ch of [...letters, ...capitals]) expect(cards[ch]?.width, ch).toBeGreaterThan(0);
    expect(topicAlphabet(uk, map).lower).toEqual(letters);
    expect([...topicAlphabet(uk, map).noCapital]).toEqual(["ь"]);
  });

  it("every pair of letters, whatever stands around it, has a ready join", () => {
    for (const p of ["", "о", "в", "н", "і"]) for (const a of letters) for (const b of letters) for (const n of ["", "а", "л", "ж"]) {
      const forms = handForms(p + a + b + n, hand);
      forms.slice(1).forEach((f, i) => expect(hand.joins[`${forms[i].form}>${f.form}`], p + a + b + n).toBeDefined());
    }
  });

  it("its own digits, after the ministry's samples: one stroke but for 4 5 7, as wide in the cell as the sample; the print style keeps the upright ones", () => {
    const strokes = [..."0123456789"].map((d) => map.get(`№${d}`).strokes.length);
    expect(strokes).toEqual([1, 1, 1, 1, 2, 2, 1, 2, 1, 1]);
    for (const d of "0123456789") {
      expect(map.get(`№${d}`).cellSpan, d).toBeGreaterThan(0.45);
      expect(map.get(`№${d}`).cellSpan, d).toBeLessThan(0.8);
      expect(buildGlyphMap(languageView(deck, "uk", "book")).get(`№${d}`).cellSpan).toBeUndefined();
    }
  });

  it("a mark stands close to the letter at its own height («хліб.» as «сон.»), never on it; quotes, brackets and … have shapes", () => {
    const gap = (word) => {
      const { strokes } = lay(`${word}.#1`, undefined, 0.5);
      const xs = (st) => samplePath(st.d, 40).filter(([, y]) => y >= 44 && y <= 66).map(([x]) => x);
      return Math.min(...xs(strokes.at(-1))) - Math.max(...strokes.slice(0, -1).flatMap(xs));
    };
    for (const w of ["хліб", "дуб", "сон", "дід"]) { expect(gap(w), w).toBeGreaterThan(1); expect(gap(w), w).toBeLessThan(9); }
    for (const c of "«»()„“”\"…") expect(map.has(c), c).toBe(true);
  });

  it("the Russian hand: a mark after «б» stands under its flag («хлеб.»), after the other letters where it stood", () => {
    const ruMap = buildGlyphMap(languageView(deck, "ru"));
    const ruSnap = snapXFor({ narrowRows: true, simpleGrid: "copybook", margin: "off", format: "a5", narrow17: true });
    const gap = (word) => {
      const strokes = layoutWideLinesIntoRows([`${word}.#1`], ruMap, ruSnap, true, 0.5).placed.flatMap((r) => r.segments.flatMap((g) => g.strokes.filter((q) => !(q.opacity < 0.2))));
      const xs = (st) => samplePath(st.d, 40).filter(([, y]) => y >= 44 && y <= 66).map(([x]) => x);
      return Math.min(...xs(strokes.at(-1))) - Math.max(...strokes.slice(0, -1).flatMap(xs));
    };
    for (const w of ["хлеб", "дуб", "зуб", "сон", "дед"]) { expect(gap(w), w).toBeGreaterThan(1); expect(gap(w), w).toBeLessThan(11); }
  });

  it("a capital joins any small letter from its lowest point, on the baseline; another capital stands apart", () => {
    for (const a of capitals) for (const b of letters) for (const n of ["", "а", "л"]) {
      const [cap, next] = handForms(a + b + n, hand);
      const join = hand.joins[`${cap.form}>${next.form}`];
      expect(join, a + b + n).toBeDefined();
      const { start, end } = getPathEndpoints(join[1]);
      // О, Ю leave the oval a little past its lowest point, Ц, Щ where the loop comes back to the line
      expect(Math.abs(start[1]), a + b).toBeLessThan("ОЮ".includes(a) ? 2.8 : 0.2);
      expect(end[0] - start[0], a + b).toBeGreaterThan(8);
      const ys = samplePath(join[1], 40).map((q) => q[1]);
      expect(Math.max(...ys), a + b).toBeLessThan(0.5);
      ys.slice(1).forEach((y, i) => expect(y, a + b).toBeLessThan(ys[i] + 0.3)); // only up: no wave
    }
    expect(handRuns([..."МАма"], hand)).toEqual(["МАма"]);
  });

  it("capitals in a row stand apart but closer than words, each on its slant", () => {
    for (const a of capitals) for (const b of capitals) {
      const { strokes, anchors } = handWord(a + b, hand);
      const cells = (anchors[1] - anchors[0]) / hand.slantStep;
      expect(Math.abs(cells - Math.round(cells)), a + b).toBeLessThan(0.01);
      const n = handWord(a, hand).strokes.filter((s) => !s.dot).length; // (the dots of Ї and the breve of Й come last)
      const ink = strokes.filter((s) => !s.dot).map((s) => samplePath(s.d, 12));
      if (/[ЙЇ]/.test(a + b)) continue;
      let near = Infinity;
      const next = ink.slice(n).flat();
      for (const p of ink.slice(0, n).flat()) for (const q of next) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1]));
      expect(near, a + b).toBeGreaterThan(2.5);
      expect(near, a + b).toBeLessThan(24);
    }
  });

  it("Ф is written as the copybook numbers it: left oval, right oval, stem with a hook", () => {
    const s = hand.forms["Ф"].s;
    expect(s.length).toBe(3);
    const [left, right, stem] = s.map((d) => samplePath(d, 40));
    expect(left[8][0]).toBeLessThan(left[0][0]);
    expect(right[8][0]).toBeGreaterThan(right[0][0]);
    expect(stem.at(-1)[0]).toBeLessThan(stem[0][0] - 20);
    expect(stem[0][1]).toBeLessThan(-55);
    // both ovals touch the stem (owner, 2026-12-23)
    const along = (pts) => pts.map(([x, y]) => x + y * Math.tan((25 * Math.PI) / 180));
    const line = along(stem)[0];
    expect(Math.abs(Math.max(...along(samplePath(s[0], 400))) - line)).toBeLessThan(0.3);
    expect(Math.abs(Math.min(...along(samplePath(s[1], 400))) - line)).toBeLessThan(0.3);
  });

  it("every letter of a word stands on a slant line, whatever its neighbours and an apostrophe", () => {
    const step = hand.slantStep;
    const off = (word) => { const { anchors } = handWord(word, hand); return anchors.map((x) => Math.abs((x - anchors[0]) - step * Math.round((x - anchors[0]) / step))); };
    for (const p of ["", "о", "в", "н", "і"]) for (const a of letters) for (const b of letters) for (const n of ["", "а", "л", "ж"]) expect(Math.max(...off(p + a + b + n)), p + a + b + n).toBeLessThan(0.1);
    for (const a of capitals) for (const b of letters) expect(Math.max(...off(a + b)), a + b).toBeLessThan(0.1);
    for (const w of ["об’їзд", "п’ять", "Львів", "Їжак", "В’юн"]) expect(Math.max(...off(w)), w).toBeLessThan(0.1);
  });

  it("the page puts those places on the drawn lines, a letter alone too", () => {
    const snap = snapXFor({ narrowRows: true, simpleGrid: "uk", margin: "off", format: "a5", narrow17: true });
    const { guides } = fourLinePaper("uk");
    const step = mmToNativeUnits(guides.stepMm);
    const words = ["Львів", "Їжак", "Жук", "Оля", "Сова", ...letters, ...capitals];
    const { placed } = layoutWideLinesIntoRows(words.map((w) => `${w}#1`), map, snap, false, 0.5);
    const width = (list) => getPathEndpoints(list.filter((q) => !q.dot).at(-1).d).end[0] - getPathEndpoints(list[0].d).start[0];
    const main = (list, n) => list.slice(0, n);
    const n = handWord("мама", hand).strokes.length;
    const mama = layoutWideLinesIntoRows(["мама#1"], map, snap, false, 0.5).placed[0].segments[0].strokes;
    const k = width(main(mama, n)) / width(handWord("мама", hand).strokes);
    expect(k * hand.slantStep / step).toBeCloseTo(1, 2);
    placed.forEach((row, i) => {
      // the word as the rules draw it, laid over the word on the page: the shift of its first point gives the place of the first anchor
      const { strokes, anchors } = handWord(words[i], hand);
      const [x0, y0] = getPathEndpoints(strokes[0].d).start;
      const [px, py] = getPathEndpoints(row.segments[0].strokes[0].d).start;
      const x = px + (anchors[0] - x0 - y0 * guides.tan) * k;
      expect(Math.abs(snap(row.rowIndex, x, py) - x), words[i]).toBeLessThan(0.05 * step);
    });
  });

  it("О and Ю are written to the left, as the copybook's arrow shows", () => {
    for (const [form, i] of [["О", 0], ["О^", 0], ["Ю", 2]]) {
      const pts = samplePath(hand.forms[form].s[i], 40);
      expect(pts[Math.floor(pts.length * 0.35)][0], form).toBeLessThan(pts[0][0] - 10);
    }
  });

  it("writes the words exactly as the rules do (check-words.json)", () => {
    for (const [w, want] of Object.entries(json("tools/propis2/variants/uk/check-words.json"))) {
      const { strokes } = handWord(w, hand);
      const got = strokes.filter((s) => !s.dot).map((s) => { const { start, end } = getPathEndpoints(s.d); return [...start, ...end]; });
      const sorted = (list) => [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      expect(got.length, w).toBe(want.paths.length);
      const [g, r] = [sorted(got), sorted(want.paths)];
      // (the order differs: the breve of й is written after the word)
      for (const q of r) expect(Math.min(...g.map((p) => Math.max(...p.map((v, i) => Math.abs(v - q[i]))))), w).toBeLessThan(0.25);
      const dots = strokes.filter((s) => s.dot);
      expect(dots.length, w).toBe(want.dots.length);
      dots.forEach((s, i) => expect(Math.abs(getPathEndpoints(s.d).start[0] + 0.2 - want.dots[i][0]), w).toBeLessThan(0.25));
    }
  });

  it("a join starts on the letter's ink and ends on the ink of the next one", () => {
    for (const [key, [step, d]] of Object.entries(hand.joins)) {
      const [a, b] = key.split(">").map((k) => hand.forms[k]);
      const { start, end } = getPathEndpoints(d);
      const ink = a.s.flatMap((s) => samplePath(s, 200));
      expect(Math.min(...ink.map((q) => Math.hypot(q[0] - start[0], q[1] - start[1]))), key).toBeLessThan(1.6);
      const next = b.s.flatMap((s) => samplePath(s, 200));
      expect(Math.min(...next.map((q) => Math.hypot(q[0] + step - end[0], q[1] - end[1]))), key).toBeLessThan(1.6);
    }
  });

  it("the apostrophe lifts the pen; the three characters are one sign; dots are written after the word", () => {
    expect(handRuns(["М", "а", "м", ",", "п", "’", "я", "’"], hand)).toEqual(["Мам", ",", "п’я", "’"]);
    const a = lay("об’їзд#1").strokes.map((s) => s.d);
    expect(lay("об'їзд#1").strokes.map((s) => s.d)).toEqual(a);
    const ink = handWord("їжі", hand).strokes;
    expect(ink.slice(-3).every((s) => s.dot)).toBe(true);
    expect(ink.slice(0, -3).some((s) => s.dot)).toBe(false);
  });

  it("on the Ukrainian paper the stems lie on the drawn slants, in every row and on both pages of a sheet", () => {
    const step = mmToNativeUnits(fourLinePaper("uk").guides.stepMm);
    const tan = fourLinePaper("uk").guides.tan;
    for (const margin of ["off", "left"]) {
      const snap = snapXFor({ narrowRows: true, simpleGrid: "uk", margin, format: "a5", narrow17: true });
      const text = ["мама мила малину", "листи мама", "шишка", ...Array(20).fill("тітка малина тин")];
      const { placed } = layoutWideLinesIntoRows(text.map((l) => `${l}#1`), map, snap, false, 0.5);
      for (const row of placed) {
        const off = [];
        for (const s of row.segments[0].strokes) {
          const t = s.d.match(/[MC]|-?\d*\.?\d+(?:e-?\d+)?/g);
          const n = t.filter((v) => !/[MC]/.test(v)).map(Number);
          for (let i = 0; i + 7 < n.length; i += 6) {
            const [x0, y0, , , , , x1, y1] = n.slice(i, i + 8);
            if (Math.abs(y1 - y0) < 8 || Math.abs((x1 - x0) / (y1 - y0) + tan) > 0.03) continue;
            const on = snap(row.rowIndex, x0, y0);
            off.push(Math.abs(on - x0));
          }
        }
        expect(off.length, row.word).toBeGreaterThan(4);
        off.sort((a, b) => a - b);
        expect(off[Math.floor(off.length / 2)], row.word).toBeLessThan(0.06 * step);
      }
    }
  });

  it("copies and wrapping are the engine's: a word is multiplied over the row, the copies are dashed", () => {
    const snap = snapXFor({ narrowRows: true, simpleGrid: "uk", margin: "off", format: "a5", narrow17: true });
    const seg = layoutWideLinesIntoRows(["мама"], map, snap, true, 0.5).placed[0].segments[0];
    expect(seg.startPoints.length).toBeGreaterThan(2);
    expect(seg.strokes.some((s) => s.dashed)).toBe(true);
    expect(seg.strokes[0].dashed).toBeFalsy();
  });

  it("the paper: rows every 12 mm, offered only by the Ukrainian language; the Russian language writes as before", () => {
    expect(deckPapers(uk).map((p) => p.id)).toEqual(["uk", "square", "ruled"]);
    expect(deckPapers(languageView(deck, "ru")).map((p) => p.id)).not.toContain("uk");
    const plain = buildGlyphMap({ wide, meta: {}, elements: [] });
    const ru = buildGlyphMap(languageView(deck, "ru"));
    for (const w of ["мама", "цветок", "объезд"]) {
      expect(layoutWideLinesIntoRows([w], ru, undefined, false, 1).placed).toEqual(layoutWideLinesIntoRows([w], plain, undefined, false, 1).placed);
    }
  });

  it("draws a page", () => {
    const lines = JSON.parse(process.env.UK_LINES ?? '["мама"]');
    const html = renderToStaticMarkup(<PrintPageView task={buildPageTask({ topicRecord: uk, lines, grid: process.env.UK_GRID ?? "uk" })} bare />);
    expect(html).toContain('data-simple-grid="uk"'.replace("uk", process.env.UK_GRID ?? "uk"));
    if (process.env.UK_OUT) writeFileSync(process.env.UK_OUT, html);
  });

  it("after о, ю, в, ь the line flows into a round letter without a corner; a final ь is a closed oval", () => {
    const { hand } = variant.meta.script;
    const heading = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (const [a, b] of "оюв".split("").flatMap((x) => "садоєфжх".split("").map((y) => [x, y])).concat([["ь", "о"], ["ь", "с"], ["ь", "г"]])) {
      const [, l, r] = handForms(`м${a}${b}м`, hand).map((it) => it.form);
      const join = samplePath(hand.joins[`${l}>${r}`][1], 400), into = samplePath(hand.forms[r].s[0], 400);
      const turn = heading(join.at(-3), join.at(-1)) - heading(into[0], into[2]);
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))), a + b).toBeLessThan(0.25);
    }
    const sign = samplePath(hand.forms[hand.set["ь"][2]].s[0], 400), end = sign.at(-1);
    expect(Math.min(...sign.slice(200).map(([, y]) => y))).toBeLessThan(end[1] - 3); // over the top and down again
    expect(Math.abs(end[0] - end[1] * -Math.tan((25 * Math.PI) / 180) - (sign[0][0] - sign[0][1] * -Math.tan((25 * Math.PI) / 180)))).toBeLessThan(1.2); // to the stem
  });

  describe("the ready notebooks", () => {
    const kits = buildLatinKits(json("tools/propis2/uk-kits.json"));
    const kit = kits.find((k) => k.id === "uk-letters");
    const page = newPage("x", kit.page);
    const snap = snapXFor({ narrowRows: true, simpleGrid: "uk", margin: "off", format: "a5", narrow17: true });

    it("a page per letter of the alphabet, the words only of letters already met", () => {
      expect(kit.pages.map((p) => p.title).sort()).toEqual([...letters].sort());
      kit.pages.forEach((p, n) => {
        const met = kit.pages.slice(0, Math.max(5, n + 1)).map((q) => q.title); // (the first pages: syllables of the first five letters)
        const texts = p.rows.filter((r) => r.kind !== "blank").map((r) => r.text);
        for (const t of texts) {
          expect(t.toLowerCase(), `${p.title}: ${t}`).toContain(p.title);
          for (const ch of t.toLowerCase()) expect(met, `${p.title}: ${t}`).toContain(ch);
        }
      });
    });

    it("part 1: every letter once over the two notebooks, syllables only of the letters already met, no words", () => {
      const pages = kits.filter((k) => k.id.startsWith("uk-1")).flatMap((k) => { return k.pages; });
      const order = pages.map((p) => p.title).filter((t) => t.length === 1 && t !== "’");
      expect([...order].sort()).toEqual([...letters].sort());
      const met = new Set();
      for (const p of pages) {
        if (p.title.length === 1) met.add(p.title);
        for (const r of p.rows) for (const part of (r.text ?? "").split(" ")) {
          expect(part.length, part).toBeLessThanOrEqual(3);
          for (const ch of part) expect(met, `${p.title}: ${r.text}`).toContain(ch.toLowerCase());
        }
      }
    });

    it("the elements: every one is in the notebook before the letters, a new one on its own page before it is repeated", () => {
      const seen = new Set();
      for (const p of kits.find((k) => k.id === "uk-0").pages) {
        const used = p.rows.flatMap((r) => (r.text ?? "").split(" ").filter(Boolean));
        for (const id of used) { expect(map.get(id)?.kind, id).toBe("element"); if (/Повторення|Підсумок/.test(p.title)) expect(seen, `${p.title}: ${id}`).toContain(id); }
        used.forEach((id) => seen.add(id));
      }
      expect([...seen].sort()).toEqual(elementFile.glyphs.map((g) => g.label).sort());
      for (const k of kits.filter((q) => /^uk-[01234]/.test(q.id))) expect(k.pages, k.title).toHaveLength(24);
    });

    it("syllables and words: every syllable of a page is in one of its words, no word twice, every letter is met", () => {
      const all = [];
      for (const p of kits.find((k) => k.id === "uk-2").pages) {
        const texts = [...new Set(p.rows.map((r) => r.text))], syllables = texts.slice(0, 4), words = texts.slice(4);
        expect(words, p.title).toHaveLength(6);
        for (const s of syllables) expect(words.some((w) => w.includes(s)), `${p.title}: ${s}`).toBe(true);
        for (const w of words) expect(p.title.split(" ").some((ch) => w.includes(ch)), `${p.title}: ${w}`).toBe(true);
        all.push(...words);
      }
      expect(new Set(all).size).toBe(all.length);
      expect(letters.filter((ch) => !all.join("").includes(ch))).toEqual([]);
    });

    it("sentences: eight on a page, none twice, a question and an exclamation on every page, every sign has a shape", () => {
      const all = [], print = buildGlyphMap(languageView(deck, "uk", "book"));
      const width = (t, m) => Math.max(...layoutWideLinesIntoRows([`${t}#1`], m, snap, false, 0.5).placed[0].segments.flatMap((g) => g.strokes.flatMap((q) => samplePath(q.d, 12).map(([x]) => x))));
      for (const [id, style] of [["uk-3", undefined], ["uk-4", "book"]]) for (const p of kits.find((k) => k.id === id).pages) {
        const rows = p.rows.filter((r) => r.kind !== "blank"), texts = rows.map((r) => r.text);
        expect(rows.every((r) => r.style === style), p.title).toBe(true);
        expect(texts, p.title).toHaveLength(8);
        for (const end of ["?", "!"]) expect(texts.some((t) => t.endsWith(end)), `${p.title} ${end}`).toBe(true);
        for (const t of texts) {
          expect(t, t).toMatch(/^[А-ЯІЇЄҐ].*[.?!]$/);
          expect(t.length, t).toBeLessThanOrEqual(18);
          for (const m of style ? [map, print] : [map]) { // the child writes the printed one in cursive: it has to fit too
            for (const ch of t.replaceAll(" ", "")) expect(m.has(ch), `${t}: ${ch}`).toBe(true);
            expect(width(t, m), t).toBeLessThan(rowMaxX(page) * 0.95);
          }
        }
        all.push(...texts);
      }
      expect(new Set(all).size).toBe(384);
    }, 20000);

    it("the print letters: the whole alphabet, upright, apart, no Russian-only letters", () => {
      const print = languageView(deck, "uk", "book"), m = buildGlyphMap(print);
      for (const ch of [...letters, ...capitals]) expect(m.get(ch)?.upright, ch).toBe(true);
      for (const ch of "ёъыэЁЪЫЭ") expect(m.has(ch), ch).toBe(false);
      const inks = layoutWideLinesIntoRows(["У Дем’яна є пес. Ніч#1"], m, snap, false, 0.5).placed[0].segments.map((g) => g.strokes.flatMap((q) => samplePath(q.d, 40).map(([x]) => x)));
      inks.slice(1).forEach((ink, i) => expect(Math.min(...ink) - Math.max(...inks[i]), `space ${i}`).toBeCloseTo(28, 0)); // the same space everywhere
      expect(languageView(deck, "uk")).toBe(languageView(deck, "uk", "uk_cursive")); // no style: the cursive, as before the styles
    });

    it("the digits: 24 pages on two papers, every digit has its page, the sums are right, every row has shapes and fits", () => {
      const { pages } = kitToLibraryItems(kits.find((k) => k.id === "uk-digits"));
      expect(pages).toHaveLength(24);
      expect(pages.map((p) => p.gridKind)).toEqual([...Array(20).fill("square"), ...Array(4).fill("uk")]);
      expect(pages.slice(0, 10).map((p) => p.rows[0].text)).toEqual([..."1234567890"].map((d) => `№${d}`));
      let sums = 0;
      for (const p of pages) {
        expect(p.rows, p.title).toHaveLength(rowsPerPage(p));
        for (const r of p.rows) {
          if (r.kind === "blank") continue;
          const { unsupported, overflow } = analyzeRow(r, map, "narrow", rowMaxX(p), pageSnap(p));
          expect([r.text, unsupported, overflow]).toEqual([r.text, [], false]);
          const m = /^(\d+)([+-])(\d+)=(\d+)$/.exec(r.text.replace(/№/g, ""));
          if (m) { sums += 1; expect(m[2] === "+" ? Number(m[1]) + Number(m[3]) : m[1] - m[3], r.text).toBe(Number(m[4])); }
        }
      }
      expect(sums).toBe(82);
    });

    it.each(kits.filter((k) => k.id !== "uk-digits").map((k) => [k.title, k]))("%s: every page is full, each row fits, and no leg hangs into the writing of the row below", (_, kit) => {
      const hits = [];
      const pitch = mmToNativeUnits(12);
      for (const p of kit.pages) {
        expect(p.rows, p.title).toHaveLength(rowsPerPage(page));
        const { placed } = layoutWideLinesIntoRows(p.rows.map(rowToLine), map, snap, true, 0.5);
        expect(new Set(placed.map((r) => r.rowIndex)).size, p.title).toBe(p.rows.length);
        const inks = new Map(); // (each row is sampled once)
        const ink = (n) => { if (!inks.has(n)) inks.set(n, sampled(n)); return inks.get(n); };
        const sampled = (n) => placed.filter((r) => r.rowIndex === n).flatMap((r) => r.segments.flatMap((g) => g.strokes.filter((q) => !(q.opacity < 0.2)).flatMap((q) => samplePath(q.d, 40))));
        for (let n = 0; n + 1 < p.rows.length; n += 1) {
          const legs = ink(n).filter(([, y]) => y > 68); // (the baseline is at 64)
          if (!legs.length) continue;
          const low = Math.max(...legs.map(([, y]) => y)) + 2;
          const next = p.rows[n + 1].text ?? "";
          const capitalBelow = next !== next.toLowerCase() || /uk-(tall|cap)/.test(next);
          const below = ink(n + 1).map(([x, y]) => [x, y + pitch]).filter(([, y]) => capitalBelow || y < low);
          let near = Infinity;
          for (const a of legs) for (const b of below) near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1]));
          if (near < (capitalBelow ? 100 : 2)) hits.push(`${p.title}: ${p.rows[n].text} / ${p.rows[n + 1].text} ${near.toFixed(1)}`);
        }
      }
      expect(hits.join("; ")).toBe("");
    }, 30000);
  });
});
