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
import { deckPapers } from "./model.js";

// Ukrainian (docs/propis2-uk.md): the lowercase hand is data (variant.json, built from the rules in tools/propis2/variants/uk), the app
// only chooses the forms and sets them on the paper.
const json = (p) => JSON.parse(readFileSync(p, "utf-8"));
const variant = json("tools/propis2/variants/uk/variant.json");
const wide = json("tools/handwriting/cyrillic/wide.json").glyphs;
const deck = { meta: {}, elements: [], wide, languages: [{ id: "ru", title: "Русский", status: "ready" }, { id: "uk", title: "Українська", status: "draft", ...variant.meta, glyphs: variant.glyphs }] };
const uk = languageView(deck, "uk");
const map = buildGlyphMap(uk);
const { hand } = variant.meta.script;
const letters = [...variant.meta.alphabet.lower];

const lay = (line, snap, scale = 1) => layoutWideLinesIntoRows([line], map, snap, false, scale).placed[0].segments[0];

describe("propis2: Ukrainian lowercase", () => {
  it("33 letters, each drawn alone; the letter cards have them all", () => {
    expect(letters).toHaveLength(33);
    for (const ch of letters) expect(lay(`${ch}#1`).strokes.length, ch).toBeGreaterThan(0);
    const cards = cardGlyphs(map, letters);
    for (const ch of letters) expect(cards[ch]?.width, ch).toBeGreaterThan(0);
    expect(topicAlphabet(uk, map).lower).toEqual(letters);
  });

  it("every pair of letters, whatever stands around it, has a ready join", () => {
    for (const p of ["", "о", "в", "н", "і"]) for (const a of letters) for (const b of letters) for (const n of ["", "а", "л", "ж"]) {
      const forms = handForms(p + a + b + n, hand);
      forms.slice(1).forEach((f, i) => expect(hand.joins[`${forms[i].form}>${f.form}`], p + a + b + n).toBeDefined());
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
    expect(handRuns(["М", "а", "м", ",", "п", "’", "я", "’"], hand)).toEqual(["М", "ам", ",", "п’я", "’"]);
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
});
