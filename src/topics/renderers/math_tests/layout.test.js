import { describe, expect, it } from "vitest";
import { layoutTest, blanksOf, pagePrimitives, gridOf, COLORS, fillCount } from "./layout.js";
import { newBlock, normalizeBlock, buildBlock, isAnswerRight, KIND_IDS, EXPR_COUNT_MAX } from "./blocks.js";
import { LIBRARY, testFromLibrary, normalizeTest } from "./store.js";

const testOf = (blocks, patch = {}) => normalizeTest({ title: "Т", blocks: blocks.map((b, i) => normalizeBlock({ ...b, id: `b${i}`, seed: 7 + i })), ...patch });

describe("math_tests layout", () => {
  it("puts every token on whole cells inside the frame", () => {
    for (const type of KIND_IDS) {
      const t = testOf([{ type, count: 12, maxNumber: 20, changeMax: 10 }]);
      const { grid, pages } = layoutTest(t);
      for (const b of pages[0].blocks) {
        for (const it of b.items) {
          expect(it.c0).toBeGreaterThanOrEqual(2);
          expect(it.c0 + it.width).toBeLessThanOrEqual(grid.cols - 2);
          expect(it.r).toBeLessThan(b.r0 + b.h);
          for (const tok of it.tokens) expect(Number.isInteger(tok.c)).toBe(true);
        }
      }
    }
  });

  it("starts a new page instead of cutting a block", () => {
    const blocks = Array.from({ length: 8 }, () => ({ type: "chain", count: 6, steps: 4, cols: 1 }));
    const { grid, pages } = layoutTest(testOf(blocks));
    expect(pages.length).toBeGreaterThan(1);
    for (const p of pages) for (const b of p.blocks) expect(b.r0 + b.h).toBeLessThanOrEqual(grid.rows);
  });

  it("A5 and the big cell give a smaller grid", () => {
    expect(gridOf({ format: "a4", paper: "cell" })).toMatchObject({ cols: 40, rows: 57 });
    expect(gridOf({ format: "a5", paper: "cell" }).cols).toBe(27);
    expect(gridOf({ format: "a4", paper: "bigcell" }).cols).toBe(26);
  });

  it("an answer box is as wide as the biggest number", () => {
    const small = blanksOf(layoutTest(testOf([{ type: "one", maxNumber: 5 }])));
    const big = blanksOf(layoutTest(testOf([{ type: "one", maxNumber: 20 }])));
    expect(small.every((b) => b.w === 1)).toBe(true);
    expect(big.every((b) => b.w === 2)).toBe(true);
    const signs = blanksOf(layoutTest(testOf([{ type: "sign" }])));
    expect(signs.every((b) => b.kind === "sign" && b.w === 1)).toBe(true);
  });

  it("a wrong box gets a red dot left of its example, never the right answer", () => {
    const t = testOf([{ type: "one", count: 2 }]);
    const layout = layoutTest(t);
    const [first] = blanksOf(layout);
    const prims = pagePrimitives(layout, 0, { test: t, values: { [first.key]: "0" }, marks: { [first.key]: "wrong" } });
    expect(prims.some((p) => p.k === "text" && p.fill === "#1f7a4f")).toBe(false);
    expect(prims.filter((p) => p.k === "circle" && p.fill === "#e5121b")).toHaveLength(1);
  });

  it("every ready sheet fits its pages", () => {
    for (const entry of LIBRARY) {
      const { overflow, pages } = layoutTest(testFromLibrary(entry));
      expect(overflow, entry.id).toBe(false);
      // «Итоговая до 1000» and «Каждый день» — two A4 pages
      expect(pages.length, entry.id).toBe(entry.pages ?? 1);
    }
  });
});

describe("math_tests pages re-flow", () => {
  it("a part that grew spills onto the next page and the next part goes on under it, no half-empty page", () => {
    const t = testFromLibrary(LIBRARY.find((e) => e.id === "dailyA"));
    const before = layoutTest(t);
    expect(before.pages.length).toBe(2);
    // page 1 grows: one more block on it (a copy of the crossing-ten one)
    const grown = normalizeTest({ ...t, blocks: [...t.blocks.slice(0, 2), { ...t.blocks[1], id: "extra" }, ...t.blocks.slice(2)] });
    const after = layoutTest(grown);
    const breakAt = grown.blocks.findIndex((b) => b.pageBreak);
    const page2 = after.pages[1];
    expect(page2.spill).toBe(true);
    // the part that had its own page now starts right under the spill, on the same page
    expect(page2.blocks.some((b) => b.block.id === grown.blocks[breakAt].id)).toBe(true);
    // and a real break (nothing spilled) still starts a clean page
    expect(before.pages[1].blocks[0].block.pageBreak).toBe(true);
    expect(after.pages.length).toBe(2);
  });
});

describe("math_tests: a whole sheet of one kind", () => {
  const sheet = (count, preset = "two") => normalizeTest({ title: "t", blocks: [newBlock("expr", { preset, count })] });
  it("a block takes up to 60 examples (not the old worksheet's 12)", () => {
    expect(EXPR_COUNT_MAX).toBe(60);
    expect(normalizeBlock({ type: "expr", preset: "two", count: 60 }).count).toBe(60);
    expect(normalizeBlock({ type: "expr", preset: "two", count: 99 }).count).toBe(60);
  });
  it("a block longer than a page goes on on the next one; every example once, keys unchanged", () => {
    const t = sheet(60, "col100carry");
    const L = layoutTest(t);
    expect(L.pages.length).toBeGreaterThan(1);
    expect(L.overflow).toBe(false);
    const parts = L.pages.flatMap((p) => p.blocks);
    expect(parts[0].cont).toBe(false);
    expect(parts.slice(1).every((b) => b.cont)).toBe(true);
    const idx = parts.flatMap((b) => b.items.map((it) => it.index));
    expect(idx).toEqual(Array.from({ length: 60 }, (_, k) => k));
    // the continuation: the name with «(продолжение)», no instruction
    const prims = pagePrimitives(L, 1, { test: t });
    expect(prims.some((p) => p.k === "text" && /\(продолжение\)/.test(p.text))).toBe(true);
  });
  it("«До конца страницы»: the most examples that keep the block on its page", () => {
    // line examples: a whole A4 page of 60 two-digit ones fits (3 columns × 20 rows)
    expect(fillCount(sheet(4), 0, 2, EXPR_COUNT_MAX)).toBe(60);
    // column examples: as many as fill page 1, one more starts page 2
    const t = sheet(4, "col100carry");
    const n = fillCount(t, 0, 2, EXPR_COUNT_MAX);
    expect(n).toBeGreaterThan(12);
    expect(n).toBeLessThan(60);
    const filled = layoutTest({ ...t, blocks: [{ ...t.blocks[0], count: n }] });
    expect(filled.pages.length).toBe(1);
    expect(layoutTest({ ...t, blocks: [{ ...t.blocks[0], count: n + 1 }] }).pages.length).toBe(2);
  });
});

describe("math_tests blocks", () => {
  it("the same seed gives the same examples, another seed others", () => {
    const a = normalizeBlock({ type: "one", id: "x", seed: 5 });
    expect(buildBlock(a).items).toEqual(buildBlock({ ...a }).items);
    expect(buildBlock({ ...a, seed: 6 }).items).not.toEqual(buildBlock(a).items);
  });
  it("checks numbers and signs", () => {
    expect(isAnswerRight(9, "9")).toBe(true);
    expect(isAnswerRight(9, "09")).toBe(true);
    expect(isAnswerRight(9, "")).toBe(false);
    expect(isAnswerRight("add", "add")).toBe(true);
    expect(isAnswerRight("add", "subtract")).toBe(false);
  });
  it("new blocks get their own id and seed", () => {
    const a = newBlock("multi");
    const b = newBlock("multi");
    expect(a.id).not.toBe(b.id);
    expect(a.steps).toBe(2);
  });
  it("column marks: small, one size, centred in their cell — «12» over a crossed digit, a lone «1»", () => {
    const t = testOf([{ type: "column", count: 2, ops: "subtract", size: "3+3", regroup: "with" }]);
    const layout = layoutTest(t);
    const it0 = layout.pages[0].blocks[0].items[0];
    const k = `${t.blocks[0].id}:${it0.index}`;
    const values = { [`${k}:m1`]: "12", [`${k}:x1`]: "x", [`${k}:m0`]: "1" };
    const prims = pagePrimitives(layout, 0, { test: t, values });
    const marks = prims.filter((p) => p.k === "glyph" && p.fill === COLORS.child);
    const two = marks.find((p) => p.ch === "2");
    const ones = marks.filter((p) => p.ch === "1");
    expect(ones).toHaveLength(2);
    expect(ones.every((p) => p.ink[3] === two.ink[3])).toBe(true); // one size, as in a notebook
    expect(two.ink[3]).toBeLessThan(layout.grid.cell * 0.6); // small: about half a cell
    // every mark centred in its cell: the pair «12» over the tens, the lone «1» over the units
    const { cell, ox } = layout.grid;
    const mid = (ps) => (Math.min(...ps.map((p) => p.ink[0])) + Math.max(...ps.map((p) => p.ink[0] + p.ink[2]))) / 2;
    const cellOf = (x) => Math.floor((x - ox) / cell);
    const tensOne = ones.find((p) => cellOf(p.ink[0]) === cellOf(two.ink[0]));
    const pairMid = mid([tensOne, two]);
    expect((pairMid - ox) / cell % 1).toBeCloseTo(0.5, 6);
    const lone = ones.find((p) => p !== tensOne);
    expect((mid([lone]) - ox) / cell % 1).toBeCloseTo(0.5, 6);
    expect(tensOne).toBeTruthy();
  });
});
