import { describe, expect, it } from "vitest";
import { normalizeBlock, buildBlock, isAnswerRight } from "./blocks.js";
import { layoutTest, blanksOf, pagePrimitives } from "./layout.js";
import { normalizeTest } from "./store.js";
import { sideValue } from "./compare.js";

const relOf = (a, b) => (a < b ? "<" : a > b ? ">" : "=");

describe("math_tests «Сравнение»", () => {
  for (const type of ["cmp_nums", "cmp_expr", "cmp_two"]) {
    for (const maxNumber of [10, 20, 100]) {
      it(`${type} до ${maxNumber}: the answer is the true relation, numbers in range`, () => {
        for (let seed = 1; seed <= 40; seed += 1) {
          const block = normalizeBlock({ type, maxNumber, count: 12, id: "c", seed });
          const { items } = buildBlock(block);
          expect(items.length).toBe(12);
          for (const it of items) {
            const at = it.tokens.findIndex((t) => t.t === "blank");
            expect(it.tokens[at]).toMatchObject({ kind: "cmp", i: 0 });
            const left = sideValue(it.tokens.slice(0, at));
            const right = sideValue(it.tokens.slice(at + 1));
            expect(it.answers).toEqual([relOf(left, right)]);
            for (const t of it.tokens) if (t.t === "num") { expect(t.v).toBeGreaterThanOrEqual(0); expect(t.v).toBeLessThanOrEqual(maxNumber); }
          }
        }
      });
    }
  }

  it("all three signs come up", () => {
    const seen = new Set();
    for (let seed = 1; seed <= 10; seed += 1) for (const it of buildBlock(normalizeBlock({ type: "cmp_expr", count: 12, id: "c", seed })).items) seen.add(it.answers[0]);
    expect([...seen].sort()).toEqual(["<", "=", ">"]);
  });

  it("only + or only − when asked", () => {
    const { items } = buildBlock(normalizeBlock({ type: "cmp_two", ops: "subtract", count: 12, id: "c", seed: 3 }));
    for (const it of items) for (const t of it.tokens) if (t.t === "op") expect(t.op).toBe("subtract");
  });

  it("the box is one cell, a wrong answer is marked, the right sign not shown", () => {
    const t = normalizeTest({ title: "С", blocks: [normalizeBlock({ type: "cmp_expr", id: "c", seed: 2 })] });
    const layout = layoutTest(t);
    const blanks = blanksOf(layout);
    expect(blanks.every((b) => b.kind === "cmp" && b.w === 1)).toBe(true);
    const b = blanks[0];
    const wrong = b.answer === "<" ? ">" : "<";
    const prims = pagePrimitives(layout, 0, { test: t, values: { [b.key]: wrong }, marks: { [b.key]: "wrong" } });
    expect(prims.some((p) => p.k === "path" && p.stroke === "#1f7a4f")).toBe(false);
    expect(prims.some((p) => p.k === "circle" && p.fill === "#e5121b")).toBe(true);
    expect(isAnswerRight(b.answer, b.answer)).toBe(true);
    expect(isAnswerRight(b.answer, wrong)).toBe(false);
  });

  it("in a column the sign boxes stand one under another", () => {
    for (const type of ["cmp_expr", "cmp_two", "cmp_nums"]) {
      const t = normalizeTest({ title: "С", blocks: [normalizeBlock({ type, id: "c", seed: 4, count: 12, maxNumber: 20 })] });
      const [b] = layoutTest(t).pages[0].blocks;
      const cols = new Map();
      for (const it of b.items) {
        const box = it.tokens.find((x) => x.t === "blank");
        const set = cols.get(it.c0) ?? new Set();
        set.add(it.c0 + box.c);
        cols.set(it.c0, set);
      }
      for (const set of cols.values()) expect(set.size, type).toBe(1);
    }
  });
  it("«Сравни числа» до 1000: three-digit numbers, the sign right, the place-value traps there", () => {
    let traps = 0;
    for (let seed = 1; seed <= 8; seed += 1) {
      const { items, maxNumber } = buildBlock(normalizeBlock({ type: "cmp_nums", id: "c", seed, count: 12, maxNumber: 1000 }));
      expect(maxNumber).toBe(999);
      expect(items).toHaveLength(12);
      for (const it of items) {
        const [a, b] = [it.tokens[0].v, it.tokens[2].v];
        expect(a).toBeGreaterThanOrEqual(99);
        expect(b).toBeLessThanOrEqual(999);
        expect(it.answers[0]).toBe(a < b ? "<" : a > b ? ">" : "=");
        if (Math.floor(a / 100) === Math.floor(b / 100) && String(a).split("").sort().join() === String(b).split("").sort().join() && a !== b) traps += 1;
        if (Math.abs(a - b) === 1 && (a % 100 === 0 || b % 100 === 0)) traps += 1;
      }
    }
    expect(traps).toBeGreaterThan(5);
  });
});
