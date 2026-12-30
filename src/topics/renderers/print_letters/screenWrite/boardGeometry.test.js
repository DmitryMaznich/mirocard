import { describe, it, expect } from "vitest";
import topic from "../../../../../tools/print_letters/topic.json";
import { boardBox, glyphWidth, LETTER_MAX_PX, outerPlaces } from "./boardGeometry";
import { screenGlyph } from "./traceEngine";

// board sizes (the app's header taken off): iPad both ways, phone both ways
const right = (card) => Math.max(glyphWidth(card), ...card.strokes.flatMap((s) => s.d.match(/-?\d*\.?\d+/g).filter((_, i) => i % 2 === 0).map(Number)));
const SIZES = [{ w: 1180, h: 765 }, { w: 820, h: 1125 }, { w: 390, h: 789 }, { w: 844, h: 345 }];

describe("print_letters board: the frame covers the whole letter", () => {
  const nums = (d) => d.match(/-?\d*\.?\d+/g).map(Number);
  it("every stroke lies inside the letter's cells or its outer places; only Ё Й Д Ц Щ have those", () => {
    expect(topic.cards.filter((c) => outerPlaces(screenGlyph(c)).length).map((c) => c.id).sort()).toEqual(["Д", "Ё", "Й", "Ц", "Щ"].sort());
    for (const c of topic.cards) {
      const card = screenGlyph(c), rects = [{ x: 0, y: 0, w: glyphWidth(card), h: 100 }, ...outerPlaces(card)];
      for (const st of card.strokes) {
        const n = nums(st.d);
        for (let i = 0; i < n.length; i += 2) {
          expect(rects.some((r) => n[i] >= r.x - 0.1 && n[i] <= r.x + r.w + 0.1 && n[i + 1] >= r.y - 0.1 && n[i + 1] <= r.y + r.h + 0.1), `${c.id} ${st.d}`).toBe(true);
        }
      }
    }
  });
  it("Х starts with the slant from right to left (Ilyukhina №2, lesson 8; owner)", () => {
    expect(topic.cards.find((c) => c.id === "Х").strokes.map((s) => s.d)).toEqual(["M 50,0 L 0,100", "M 0,0 L 50,100"]);
  });
});

describe("print_letters board: the letter fills the free place", () => {
  it("every letter with its track stays on the screen, above the buttons and below the sample on an upright one", () => {
    for (const c of topic.cards) for (const s of SIZES) for (const pad of [18, 34]) {
      const card = screenGlyph(c), b = boardBox(card, s, pad), k = s.w / b.w, tag = `${c.id} ${s.w}×${s.h}`;
      expect(s.h / b.h, tag).toBeCloseTo(k);
      expect((-pad - b.x0) * k, tag).toBeGreaterThanOrEqual(-0.01);
      expect((right(card) + pad - b.x0) * k, tag).toBeLessThanOrEqual(s.w + 0.01);
      expect((-20 - pad - b.y0) * k, tag).toBeGreaterThanOrEqual(s.w < s.h ? 12 + 84 * 1.2 : -0.01);
      expect((118 + pad - b.y0) * k, tag).toBeLessThanOrEqual((s.h <= 500 ? s.h : s.h - 70) + 0.01);
      expect(100 * k).toBeLessThanOrEqual(LETTER_MAX_PX + 0.01);
    }
  });
  it("«Крупно»: whole on the screen with its track, clear of the sample and the buttons; «Средне» is between", () => {
    for (const c of topic.cards) for (const s of SIZES) {
      const card = screenGlyph(c), tag = `${c.id} ${s.w}×${s.h}`;
      const ys = card.strokes.flatMap((st) => st.d.match(/-?\d*\.?\d+/g).filter((_, i) => i % 2 === 1).map(Number));
      const [small, mid, large] = ["small", "mid", "large"].map((z) => s.w / boardBox(card, s, 18, z).w);
      expect(mid, tag).toBeCloseTo((small + large) / 2);
      expect(large, tag).toBeGreaterThanOrEqual(small);
      for (const z of ["mid", "large"]) {
        const b = boardBox(card, s, 18, z), k = s.w / b.w, side = s.w > s.h ? 189 : -0.01;
        expect((-14 - b.x0) * k, tag).toBeGreaterThanOrEqual(side);
        expect((right(card) + 14 - b.x0) * k, tag).toBeLessThanOrEqual(s.w - side);
        expect((Math.min(0, ...ys) - 14 - b.y0) * k, tag).toBeGreaterThanOrEqual(s.w < s.h ? 12 + 84 * 1.2 : -0.01);
        expect((Math.max(100, ...ys) + 14 - b.y0) * k, tag).toBeLessThanOrEqual((s.w < s.h ? s.h - 70 : s.h) + 0.01);
      }
    }
  });
  it("«Крупно» on a tablet on its side: a regular letter with its track is about a third of the width", () => {
    const b = boardBox(topic.cards.find((c) => c.id === "П"), SIZES[0], 18, "large");
    expect((50 + 28) / b.w).toBeGreaterThan(1 / 3);
  });
  it("on a tablet the letter takes about half of the board's height, not a third", () => {
    const b = boardBox(screenGlyph(topic.cards[0]), SIZES[0]);
    expect(100 / b.h).toBeGreaterThan(0.5);
  });
});
