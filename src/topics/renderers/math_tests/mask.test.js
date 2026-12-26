import { describe, expect, it } from "vitest";
import {
  MASK_PRESETS, normalizeMask, generate, rowValues, limits, maxPlaces, formWhyNot, eqHolds, num, sign, cAny, cAll, cDig, cOpt, growRows, MAX_PLACES, cLink, linkDigit, relParts, cellName, linkFormula, parseFormula, relAllowed, buildMaskBlock,
} from "./mask.js";
import { normalizeBlock, buildBlock } from "./blocks.js";
import { layoutTest, blanksOf } from "./layout.js";
import { normalizeTest } from "./store.js";

const block = (patch) => normalizeBlock({ type: "expr", id: "e", seed: 7, count: 8, ...patch });
const preset = (id) => MASK_PRESETS.find((p) => p.id === id).mask;
const OPV = { add: 1, subtract: -1 };

describe("math_tests «Пример» mask", () => {
  it("every ready mask gives examples, and every example is right", () => {
    for (const p of MASK_PRESETS) {
      const { items, why } = buildBlock(block({ mask: p.mask }));
      expect(why, p.id).toBe("");
      expect(items.length, p.id).toBe(8);
    }
  });

  it("cells: a 0 only on purpose; «или нет» — one place or two; bounds", () => {
    expect(rowValues(num(cAny()))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(rowValues(num(cAll()))[0]).toBe(0);
    expect(rowValues(num(cDig(3, "le")))).toEqual([1, 2, 3]);
    expect(rowValues(num(cDig(5, "ge"), cDig(0)))).toEqual([50, 60, 70, 80, 90]);
    const v = rowValues(num(cOpt(), cAny()));
    expect(v[0]).toBe(1);
    expect(v.at(-1)).toBe(99);
  });

  it("«досчитывание до 10»: ≤7 + ≤3, the answer never over 10", () => {
    const { items } = buildBlock(block({ mask: preset("count10") }));
    for (const it of items) {
      const [a, , b] = it.tokens.filter((t) => t.t === "num" || t.t === "op");
      expect(a.v).toBeLessThanOrEqual(7);
      expect(b.v).toBeLessThanOrEqual(3);
      expect(it.answers[0]).toBe(a.v + b.v);
      expect(it.answers[0]).toBeLessThanOrEqual(10);
    }
  });

  it("places are limited by the other numbers: 10 = ☐ + ▢ — the first addend is one place", () => {
    const m = normalizeMask(preset("make10"));
    const lim = limits(m);
    expect(maxPlaces(lim, 2)).toBe(1);
  });

  it("«через десяток» per sign: + with, − without", () => {
    const mask = { rows: [num(cAny()), sign("+", "with"), num(cAny()), sign("−", "none"), num(cAny()), sign("="), num(cOpt(), cAny())], seeks: [6] };
    const { items } = generate(normalizeMask(mask), 8, 3);
    expect(items.length).toBe(8);
    for (const ex of items) {
      const a = ex.nums[0], b = ex.nums[2], c = ex.nums[4];
      expect(a % 10 + b % 10).toBeGreaterThanOrEqual(10);
      expect((a + b) % 10).toBeGreaterThanOrEqual(c % 10);
    }
  });

  it("forms: a column only for one action, a chain only for two or more", () => {
    expect(formWhyNot(normalizeMask(preset("two"))).column).toBe("");
    expect(formWhyNot(normalizeMask(preset("two"))).chain).not.toBe("");
    expect(formWhyNot(normalizeMask(preset("chain"))).chain).toBe("");
    expect(formWhyNot(normalizeMask(preset("find"))).column).not.toBe("");
    const col = buildBlock(block({ mask: preset("two"), form: "column" }));
    expect(col.items[0].grid).toBeTruthy(); // the column item of «Реши в столбик»
    const ch = buildBlock(block({ mask: preset("chain"), form: "chain" }));
    expect(ch.items[0].tokens.some((t) => t.t === "arrow")).toBe(true);
    expect(ch.items[0].answers).toHaveLength(2);
  });

  it("the place-value split: 385 = 300 + 80 + 5, one right answer, checked by the equality", () => {
    const { items } = buildBlock(block({ mask: preset("place") }));
    for (const it of items) {
      const total = it.tokens[0].v;
      expect(it.answers.reduce((s, x) => s + x, 0)).toBe(total);
      expect(it.answers[0] % 100).toBe(0);
      expect(it.answers[1] % 10).toBe(0);
      expect(it.eq).toBeTruthy();
      expect(eqHolds(it.eq, it.answers.map(String))).toBe(true);
      expect(eqHolds(it.eq, ["0", String(it.answers[0] + it.answers[1]), String(it.answers[2])])).toBe(false); // not the forms
    }
  });

  it("10 = ☐ + ☐: any right pair is accepted", () => {
    const { items } = buildBlock(block({ mask: { rows: [num(cDig(1), cDig(0)), sign("="), num(cAny()), sign("+"), num(cAny())], seeks: [2, 4] } }));
    expect(eqHolds(items[0].eq, ["3", "7"])).toBe(true);
    expect(eqHolds(items[0].eq, ["6", "4"])).toBe(true);
    expect(eqHolds(items[0].eq, ["6", "5"])).toBe(false);
  });

  it("a comparison: the child puts the sign, about a third equal", () => {
    const { items } = buildBlock(block({ mask: preset("cmp"), count: 9 }));
    const answers = items.map((it) => it.answers[0]);
    expect(answers.filter((a) => a === "=").length).toBeGreaterThanOrEqual(2);
    for (const it of items) {
      const [a, , b, , c] = it.tokens;
      const l = a.v - b.v;
      expect(it.answers[0]).toBe(l > c.v ? ">" : l < c.v ? "<" : "=");
      expect(OPV[it.tokens[1].op]).toBe(-1);
    }
  });

  it("lays out on the sheet and on the screen, every blank graded", () => {
    for (const p of MASK_PRESETS) {
      const t = normalizeTest({ title: "M", blocks: [block({ mask: p.mask })] });
      for (const lay of [layoutTest(t), layoutTest(t, { screenCols: 14 })]) {
        const graded = blanksOf(lay).filter((b) => !b.aux);
        expect(graded.length, p.id).toBeGreaterThanOrEqual(8);
      }
    }
  });
});

describe("math_tests «Пример» as a column («Реши в столбик»)", () => {
  it("the column presets: right answers, перенос / заём as set, новый разряд by the answer's cells", () => {
    for (const id of ["col100", "col100carry", "col1000", "col0"]) {
      const { items, why } = buildBlock(block({ preset: id, count: 8 }));
      expect(why, id).toBe("");
      for (const it of items) {
        expect(it.grid, id).toBeTruthy();
        const { a, b, op } = it.column;
        expect(it.answers[0]).toBe(op === "add" ? a + b : a - b);
      }
    }
    // «с переносом и заёмом», answer two places: every example regroups, no new place
    for (const it of buildBlock(block({ preset: "col100carry", count: 8 })).items) {
      const { a, b, op } = it.column;
      expect(op === "add" ? (a % 10) + (b % 10) >= 10 || Math.floor(a / 10) % 10 + Math.floor(b / 10) % 10 >= 10 : a % 10 < b % 10 || Math.floor(a / 10) % 10 < Math.floor(b / 10) % 10).toBe(true);
      expect(String(it.answers[0]).length).toBeLessThanOrEqual(2);
    }
  });
});

describe("math_tests «Пример»: a given > or <, the child writes a number", () => {
  it("«выбери больше / меньше»: the relation holds, any right number counts", () => {
    for (const id of ["gt", "lt"]) {
      const { items, why } = buildBlock(block({ preset: id, count: 8 }));
      expect(why, id).toBe("");
      for (const it of items) {
        expect(it.tokens.some((t) => t.t === "rel")).toBe(true);
        expect(it.eq.rel).toBe(id === "gt" ? ">" : "<");
        expect(eqHolds(it.eq, [String(it.answers[0])])).toBe(true);
      }
    }
    const it = buildBlock(block({ preset: "gt", count: 8 })).items.find((x) => x.tokens[0].v >= 4);
    const a = it.tokens[0].v;
    expect(eqHolds(it.eq, ["1"])).toBe(true); // 1 < a: also right
    expect(eqHolds(it.eq, [String(a)])).toBe(false);
    expect(eqHolds(it.eq, [String(a + 1)])).toBe(false);
  });

  it("every preset has a group, four groups", async () => {
    const { PRESET_GROUPS } = await import("./mask.js");
    expect(PRESET_GROUPS).toHaveLength(4);
    for (const p of MASK_PRESETS) expect(PRESET_GROUPS.some((g) => g.id === p.group), p.id).toBe(true);
  });
});

import { structureOf, isAutoTitle, myVariantTitle } from "./store.js";
describe("math_tests copies and versions", () => {
  it("«мой вариант», then numbered", () => {
    expect(myVariantTitle("Итоговая до 1000", [])).toBe("Итоговая до 1000 — мой вариант");
    expect(myVariantTitle("Итоговая до 1000", [{ title: "Итоговая до 1000 — мой вариант" }])).toBe("Итоговая до 1000 — мой вариант 2");
    expect(isAutoTitle("Итоговая до 1000 — мой вариант 2")).toBe(true);
    expect(isAutoTitle("Петя, вторник")).toBe(false);
  });
  it("the structure ignores numbers, not settings", () => {
    const t = { format: "a4", blocks: [{ id: "a", seed: 1, type: "one", count: 6 }] };
    expect(structureOf({ ...t, blocks: [{ ...t.blocks[0], seed: 99 }] })).toBe(structureOf(t));
    expect(structureOf({ ...t, blocks: [{ ...t.blocks[0], count: 8 }] })).not.toBe(structureOf(t));
  });
  it("no examples because of «через десяток»: the message names the ↷10 button, not a cell", () => {
    const m = (rg) => ({ rows: [num(cAny(), cAny()), sign("+", rg), num(cAny()), sign("="), num(cOpt(), cDig(0))], seeks: [4] });
    expect(generate(m("any"), 4, 7).items).toHaveLength(4); // 13 + 7 = 20
    const r = generate(m("none"), 4, 7);
    expect(r.items).toHaveLength(0);
    expect(r.why).toMatch(/Без перехода через десяток/);
  });
});

describe("«добавить разряд»: another number grows with it (owner, 2026-12-09)", () => {
  const kinds = (rows) => rows.filter((r) => r.t === "num").map((r) => r.cells.map((c) => c.k).join(","));
  it("a third place of the first addend grows the answer, its new lead «или нет»", () => {
    const m = normalizeMask({ rows: [num(cAny(), cAny()), sign("+"), num(cAny(), cAny()), sign("="), num(cAny(), cAny())], seeks: [4] });
    expect(kinds(growRows(m, 0))).toEqual(["any,any,any", "any,any", "opt,any,any"]);
  });
  it("needs no other change when the number has room", () => {
    const m = normalizeMask({ rows: [num(cAny()), sign("+"), num(cAny()), sign("="), num(cOpt(), cAny())], seeks: [4] });
    expect(kinds(growRows(m, 0))).toEqual(["any,any", "any", "opt,any"]);
  });
  it("every ready mask offers a place at every number", () => {
    for (const p of MASK_PRESETS) {
      const m = normalizeMask(p.mask);
      m.rows.forEach((r, i) => { if (r.t === "num" && r.cells.length < MAX_PLACES) expect(growRows(m, i), `${p.title} #${i}`).not.toBeNull(); });
    }
  });
});

describe("math_tests mask links (a digit depends on a digit of another number)", () => {
  // ☐☐ = ☐0 + ☐☐ where the tens of the second number are one less than the tens of the first: 75 = 60 + 15
  const linked = (rel) => normalizeMask({ rows: [num(cAny(), cAny()), sign("="), num(cLink(0, 1, rel), cDig(0)), sign("+"), num(cAny(), cAny())], seeks: [4] });
  const tens = (v) => Math.floor(v / 10) % 10;

  it("every example keeps the link, for every relation", () => {
    for (const rel of ["m1", "m2", "m5", "to10"]) { // «same», +1, +2 can't hold here: 7☐ = 7☐ + ☐☐ has no examples
      const { items } = generate(linked(rel), 12, 3);
      expect(items.length, rel).toBeGreaterThan(0);
      for (const it of items) {
        const want = linkDigit(rel, tens(it.nums[0]));
        expect(tens(it.nums[2]), `${rel} ${it.nums[0]} ${it.nums[2]}`).toBe(want);
        expect(it.nums[0]).toBe(it.nums[2] + it.nums[4]);
      }
    }
  });

  it("«same» and +1: 75 = 72 + 3, 46 = 56 − 10", () => {
    const same = normalizeMask({ rows: [num(cAny(), cAny()), sign("="), num(cLink(0, 1, "eq"), cAny()), sign("+"), num(cAny())], seeks: [4] });
    for (const it of generate(same, 10, 4).items) expect(tens(it.nums[2])).toBe(tens(it.nums[0]));
    const plus = normalizeMask({ rows: [num(cAny(), cAny()), sign("="), num(cLink(0, 1, "p1"), cAny()), sign("−"), num(cAny(), cAny())], seeks: [4] });
    const { items } = generate(plus, 10, 4);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) expect(tens(it.nums[2])).toBe(tens(it.nums[0]) + 1);
    expect(relParts("p7")).toEqual({ op: "+", n: 7 });
  });

  it("a link to the solved (window) number is kept too", () => {
    const m = normalizeMask({ rows: [num(cAny(), cAny()), sign("+"), num(cLink(0, 0, "to10")), sign("="), num(cAny(), cAny())], seeks: [4] });
    const { items } = generate(m, 10, 9);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) expect((it.nums[0] % 10) + it.nums[2]).toBe(10);
  });

  it("a broken link is read as «any»: own row, a missing place, a link to a link", () => {
    const m = normalizeMask({ rows: [num(cLink(0, 0)), sign("+"), num(cLink(0, 5)), sign("+"), num(cLink(6, 0)), sign("+"), num(cLink(4, 0)), sign("="), num(cAny())], seeks: [] });
    expect(m.rows[0].cells[0].k).toBe("any"); // its own number
    expect(m.rows[2].cells[0].k).toBe("any"); // no such place
    expect(m.rows[4].cells[0].k).toBe("any"); // points at a link (no chains)
    expect(m.rows[6].cells[0]).toEqual(cLink(4, 0)); // of a mutual pair the second stays: it now points at a plain digit
  });

  it("linkDigit gives null outside 0…9", () => {
    expect(linkDigit("m1", 0)).toBeNull();
    expect(linkDigit("p2", 8)).toBeNull();
    expect(linkDigit("to10", 3)).toBe(7);
    expect(linkDigit("m9", 9)).toBe(0);
    expect(linkDigit("p9", 1)).toBeNull();
    expect(relParts("m0")).toBeNull(); // no zero (owner): an unknown relation reads as «any»
    expect(normalizeMask({ rows: [num(cAny()), sign("+"), num(cLink(0, 0, "p10")), sign("="), num(cAny())] }).rows[2].cells[0].k).toBe("any");
  });
});

describe("math_tests mask coordinates and link formulas", () => {
  // A: ☐☐  =  B: ☐0  +  C: ☐☐   (places numbered from the units: A2 — the tens of A)
  const rows = () => normalizeMask({ rows: [num(cAny(), cAny()), sign("="), num(cLink(0, 1, "m3"), cDig(0)), sign("+"), num(cAny(), cAny())], seeks: [4] }).rows;

  it("names cells by number letter and place from the units", () => {
    const r = rows();
    expect(cellName(r, 0, 1)).toBe("A2");
    expect(cellName(r, 4, 0)).toBe("C1");
    expect(linkFormula(r, r[2].cells[0])).toBe("A2 − 3");
    expect(linkFormula(r, cLink(0, 0, "to10"))).toBe("10 − A1");
    expect(linkFormula(r, cLink(0, 0, "p1"))).toBe("A1 + 1");
    expect(linkFormula(r, cLink(0, 0))).toBe("A1");
  });

  it("a lead place added to a number renames no cell", () => {
    const r = rows();
    const grown = normalizeMask({ rows: [num(cAny(), ...r[0].cells), ...r.slice(1)], seeks: [4] }).rows;
    expect(linkFormula(grown, grown[2].cells[0])).toBe("A2 − 3");
  });

  it("reads typed formulas, forgiving case, spaces, hyphens and Cyrillic А В С", () => {
    const r = rows();
    expect(parseFormula("a2-3", r, 4).cell).toEqual(cLink(0, 1, "m3"));
    expect(parseFormula(" A 1 + 9 ", r, 4).cell).toEqual(cLink(0, 0, "p9"));
    expect(parseFormula("А1", r, 4).cell).toEqual(cLink(0, 0, "eq"));
    expect(parseFormula("10 – a2", r, 4).cell).toEqual(cLink(0, 1, "to10"));
    expect(parseFormula("A1+0", r, 4).cell).toEqual(cLink(0, 0, "eq"));
  });

  it("says why a typed formula can't be", () => {
    const r = rows();
    expect(parseFormula("A2*3", r, 4).err).toBe("bad");
    expect(parseFormula("A2+12", r, 4).err).toBe("big");
    expect(parseFormula("D1", r, 4)).toEqual({ err: "none", name: "D1" });
    expect(parseFormula("A3", r, 4)).toEqual({ err: "none", name: "A3" });
    expect(parseFormula("C1", r, 4)).toEqual({ err: "own", name: "C1" });
    expect(parseFormula("B2", r, 4)).toEqual({ err: "chain", name: "B2" });
  });
});

describe("math_tests «Образец» — a worked example over the block", () => {
  const place = (worked) => block({ mask: preset("place"), worked, count: 6 });

  it("is one more example, none of the child's, solved right", () => {
    const b = buildBlock(place(true));
    expect(b.items).toHaveLength(6);
    expect(b.worked).toBeTruthy();
    const key = (it) => it.tokens.map((t) => t.v ?? "").join(",");
    expect(b.items.map(key)).not.toContain(key(b.worked));
    expect(eqHolds(b.worked.eq, b.worked.answers.map(String))).toBe(true);
  });

  it("gives the child the same examples as without it, and adds no answer box", () => {
    const off = buildBlock(place(false));
    const on = buildBlock(place(true));
    expect(on.items.map((it) => it.answers)).toEqual(off.items.map((it) => it.answers));
    const t = (worked) => normalizeTest({ title: "t", blocks: [place(worked)] });
    expect(blanksOf(layoutTest(t(true))).length).toBe(blanksOf(layoutTest(t(false))).length);
    const laid = layoutTest(t(true)).pages[0].blocks[0];
    expect(laid.worked.r).toBeLessThan(Math.min(...laid.items.map((it) => it.r)));
  });

  it("is on in the ready «Разложи» masks, off elsewhere", () => {
    expect(MASK_PRESETS.filter((p) => p.worked).map((p) => p.id).sort()).toEqual(["bridge10", "place", "place0"]);
    expect(normalizeBlock({ type: "expr", worked: "yes" }).worked).toBeUndefined();
  });
});

// a chain of equal parts: several «=» (owner, 2026-12-26: 93 + 8 = 93 + 7 + 1 = 101)
describe("mask chain of equal parts", () => {
  const chain = () => normalizeMask({
    rows: [num(cAny(), cAny()), sign("+"), num(cAny()), sign("="),
      num(cLink(0, 1), cLink(0, 0)), sign("+"), num(cLink(0, 0, "to10")), sign("+"), num(cAny()), sign("="),
      num(cOpt(), cAny(), cAny())],
    seeks: [8, 10],
  });
  it("keeps a second «=» and refuses a second ≶ > <", () => {
    expect(chain().rows.length).toBe(11);
    const mixed = normalizeMask({ rows: [num(cAny()), sign("="), num(cAny()), sign(">"), num(cAny())], seeks: [] });
    expect(mixed.rows.length).toBe(3);
    expect(relAllowed(chain(), "=")).toBe(true);
    expect(relAllowed(chain(), ">")).toBe(false);
    expect(relAllowed(normalizeMask({ rows: [num(cAny()), sign("="), num(cAny())], seeks: [] }), ">", 1)).toBe(true);
  });
  it("makes 93 + 8 = 93 + 7 + 1 = 101 kind of examples", () => {
    const g = generate(chain(), 10, 5);
    expect(g.why).toBe("");
    expect(g.items.length).toBeGreaterThan(5);
    for (const { nums } of g.items) {
      const a = nums[0], b = nums[2];
      expect(nums[4]).toBe(a);
      expect(nums[6]).toBe(10 - (a % 10));
      expect(nums[4] + nums[6] + nums[8]).toBe(a + b);
      expect(nums[10]).toBe(a + b);
    }
  });
  it("checks every equality of the chain", () => {
    const b = buildMaskBlock({ mask: chain(), count: 4, seed: 3, form: "line" });
    const it0 = b.items[0];
    expect(it0.eq.more.length).toBe(1);
    expect(eqHolds(it0.eq, { 0: String(it0.answers[0]), 1: String(it0.answers[1]) })).toBe(true);
    expect(eqHolds(it0.eq, { 0: String(it0.answers[0]), 1: String(it0.answers[1] + 1) })).toBe(false);
    expect(eqHolds(it0.eq, { 0: String(it0.answers[0] + 1), 1: String(it0.answers[1]) })).toBe(false);
  });
  it("limits a chain's numbers part by part", () => {
    const lim = limits(chain());
    expect(lim[10][1]).toBeLessThanOrEqual(99 + 9);
  });
});

describe("preset «Через десяток по частям»", () => {
  const p = MASK_PRESETS.find((x) => x.id === "bridge10");
  it("makes 47 + 5 = 47 + 3 + 2 = 50 + 2 = 52 and checks the method, not only the sums", () => {
    const b = buildMaskBlock({ mask: normalizeMask(p.mask), count: 8, seed: 11, form: "line", worked: true });
    expect(b.why).toBe("");
    expect(b.items.length).toBe(8);
    expect(b.worked).toBeTruthy();
    for (const it of b.items) {
      const nums = it.tokens.filter((t) => t.t === "num").map((t) => t.v);
      const [a, bb] = nums;
      const [d, e, x, y, ans] = it.answers;
      expect(d).toBe(10 - (a % 10));
      expect(a + d).toBe(x);
      expect(e).toBe(y);
      expect(ans).toBe(a + bb);
      const vals = Object.fromEntries(it.answers.map((v, i) => [i, String(v)]));
      expect(eqHolds(it.eq, vals)).toBe(true);
      // another split of the same sum is refused: the complement must be «10 − units»
      if (d > 1) expect(eqHolds(it.eq, { ...vals, 0: String(d - 1), 1: String(e + 1), 3: String(y + 1), 2: String(x - 1) })).toBe(false);
    }
  });
});
