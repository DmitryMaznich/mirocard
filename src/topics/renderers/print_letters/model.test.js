import { describe, it, expect } from "vitest";
import topic from "../../../../tools/print_letters/topic.json";
import {
  blockLayout, lessonRows,
  paperOf, isRuled, rowBesidePlate, rowStartCells, blockHeightCells, blockCells, copiesPerRow, copyPlan, ladderRows, starterRows, rowStyle, withStyle, describeStyle, DEFAULT_STYLE, pageOverflows, rowCells, sheetCells, toggleElement, plateHeightCells,
} from "./model";

const letter = (id) => topic.cards.find((c) => c.id === id);

describe("print_letters model", () => {
  it("fits the block to the printable width of each format, in whole cells", () => {
    // A4: 210 − 2·5mm printer margin = 200mm = 40 cells, minus a cell of page padding each side.
    expect(sheetCells("a4").cols).toBe(38);
    expect(sheetCells("a5").cols).toBe(25);
    expect(blockCells("a4")).toBe(38);
    expect(rowCells("a4")).toBe(32);
    expect(rowCells("a5")).toBe(19);
    // rows below the letter plate use the block from edge to edge
    expect(rowCells("a4", false)).toBe(36);
    expect(rowCells("a5", false)).toBe(23);
  });

  it("places one copy per letter-cell (2 of our cells); wide letters take two thirds of it", () => {
    expect(copiesPerRow(letter("Н"), "a4")).toBe(16);
    expect(copiesPerRow(letter("Ш"), "a4")).toBe(16);
    expect(copiesPerRow(letter("Н"), "a5")).toBe(10);
    expect(copiesPerRow(letter("Ш"), "a5")).toBe(9);
    expect(copiesPerRow(letter("Н"), "a4", false)).toBe(18);
    expect(copiesPerRow(letter("Ш"), "a4", false)).toBe(18);
  });

  it("indents only the rows beside the plate (the first two)", () => {
    expect([0, 1, 2, 3].map(rowBesidePlate)).toEqual([true, true, false, false]);
  });

  it("doubles everything at the large size, still on whole cells", () => {
    // Н 4 cells tall, 2 wide + 1 blank cell
    expect(copiesPerRow(letter("Н"), "a4", true, 4)).toBe(8);
    expect(copiesPerRow(letter("Н"), "a4", false, 4)).toBe(9);
    expect(copiesPerRow(letter("Ш"), "a4", false, 4)).toBe(9);
    // only the first row stands beside the 4-cell plate
    expect([0, 1].map((i) => rowBesidePlate(i, 4))).toEqual([true, false]);
    const rows = Array(6).fill({ elements: [0] }); // 6 rows
    expect(blockHeightCells({ rows })).toBe(19);
    expect(blockHeightCells({ rows, size: 4 })).toBe(31);
    // on линейка the ruling sets the size: a large block is drawn at the normal size
    expect(blockHeightCells({ rows, size: 4 }, "line")).toBe(19);
  });

  it("knows the three papers; old drafts' «line3»/«line2» read as the one ruling", () => {
    expect(paperOf({ paper: "line3" })).toBe("line");
    expect(paperOf({ paper: "line2" })).toBe("line");
    expect(paperOf({ paper: "bigcell" })).toBe("bigcell");
    expect(paperOf({})).toBe("cell");
    expect([isRuled("cell"), isRuled("bigcell"), isRuled("line")]).toEqual([false, false, true]);
  });

  it("on the 1cm big cell every gap is a whole big cell, so all edges fall on 1cm lines", () => {
    // block left edge at 5mm, big lines every 10mm from 5mm: starts must be even numbers of our cells
    expect(rowStartCells(true, "bigcell")).toBe(6);
    expect(rowStartCells(false, "bigcell")).toBe(2);
    expect(rowCells("a4", false, "bigcell")).toBe(34);
    expect(copiesPerRow(letter("Н"), "a4", false, 2, "bigcell")).toBe(17);
    // rows every other big row: 2 blank + 2 letter per row, 2 blank under the block
    const rows = Array(6).fill({ elements: [0] }); // 6 rows
    expect(blockHeightCells({ rows }, "bigcell")).toBe(26);
    expect(blockHeightCells({ rows, size: 4 }, "bigcell")).toBe(26); // one letter = one big cell, always
    expect([0, 1].map((i) => rowBesidePlate(i, 2, "bigcell"))).toEqual([true, false]);
  });;

  it("one straight line = one stroke (owner, 2026-11-03), in Ilyukhina's order", () => {
    const names = (id) => letter(id).strokes.map((s) => s.name);
    expect(names("Г")).toEqual(["палочка", "верхняя черта"]);
    expect(names("П")).toEqual(["левая палочка", "верхняя черта", "правая палочка"]);
    expect(names("Н")).toEqual(["левая палочка", "правая палочка", "перекладина"]);
    expect(names("Ш")).toEqual(["левая палочка", "средняя палочка", "правая палочка", "нижняя черта"]);
    expect(names("Е")).toEqual(["палочка", "верхняя черта", "средняя черта", "нижняя черта"]);
    // no stroke made of straight lines turns a corner: each is a single segment (Ё's dots too);
    // a stroke with an arc (C) is one oval / half-oval element and may join the stick with short lines
    // — except К's «уголок», written in one movement as in the workbook
    const BENT = new Set(["К:уголок"]);
    for (const c of topic.cards) for (const s of c.strokes) if (!s.d.includes("C") && !BENT.has(`${c.id}:${s.name}`)) expect(s.d.match(/L/g), `${c.id}: ${s.name}`).toHaveLength(1);
    expect(names("Ж")).toEqual(["палочка", "наклонная справа налево", "наклонная слева направо"]); // owner: the stick, then the same Х over it (order of the slants — 2026-12-30)
    expect(names("К")).toEqual(["палочка", "уголок"]); // her «К | К»: the stick, then the angle
    expect(names("Ц")).toEqual(["левая палочка", "нижняя черта", "правая палочка", "хвостик"]); // her «Ц | L | Ц»
    expect(topic.cards).toHaveLength(33);
    expect(names("Б")).toEqual(["палочка", "полуовал", "верхняя черта"]); // Ilyukhina: stick, Ь, then the top
    expect(names("Л")).toEqual(["левая наклонная", "правая наклонная"]); // Л as a roof, like А without the bar
    expect([letter("Т").wide, letter("Ш").wide, letter("Н").wide]).toEqual([true, true, undefined]);
  });

  it("a row may have its own size and step; rows of one size stand where they always did", () => {
    for (const paper of ["cell", "bigcell", "line"]) for (const size of [2, 4]) for (const n of [1, 2, 3, 7]) {
      const l = blockLayout(Array(n).fill({}), size, paper);
      expect(l.rows.map((r) => r.beside)).toEqual(l.rows.map((_, i) => rowBesidePlate(i, size, paper)));
      expect(l.plate).toBe(plateHeightCells(n, size, paper));
    }
    const l = blockLayout([{ size: 4 }, {}, {}]);
    expect(l.rows).toEqual([{ size: 4, top: 0, beside: true }, { size: 2, top: 5, beside: false }, { size: 2, top: 8, beside: false }]);
    expect([l.height, l.plate]).toEqual([12, 5]);
    expect(blockLayout([{ size: 4 }], 2, "line").rows[0].size).toBe(2);
    expect(copiesPerRow(letter("Н"), "a4", false, 2, "cell", 2)).toBe(9);
  });

  it("a ready lesson's letter: five rows, the first large; two letters fit an A4 page", () => {
    for (const c of topic.cards) {
      const rows = lessonRows(c);
      expect(rows, c.id).toHaveLength(5);
      expect(rows.map((r) => r.size)).toEqual([4, undefined, undefined, undefined, undefined]);
      const block = { letterId: c.id, size: 2, rows };
      expect(pageOverflows({ paper: "cell", blocks: [block, block] }, "a4")).toBe(false);
    }
  });

  it("builds the ladder: elements add up, then the contours fade, «допиши штрих» twice, the sample only, then blank", () => {
    const rows = ladderRows(letter("Н"));
    expect(rows.map((r) => r.task ?? "write")).toEqual(["write", "write", "write", "write", "miss", "miss", "write", "write"]);
    expect(rows.map((r) => [r.elements.join(""), r.line, r.guide, r.dots])).toEqual([
      ["0", "dash", "full", "all"],
      ["01", "dash", "full", "all"],
      ["012", "dash", "full", "all"],
      ["012", "tone", "fade", "all"],
      ["012", "dash", "full", "all"],
      ["012", "dash", "full", "all"],
      ["012", "tone", "none", "sample"],
      ["", "dash", "full", "all"],
    ]);
  });

  it("keeps toggled elements sorted and allows any number of them", () => {
    expect(toggleElement([2], 0)).toEqual([0, 2]);
    expect(toggleElement([0, 2], 2)).toEqual([0]);
    expect(toggleElement([0, 1], 2)).toEqual([0, 1, 2]);
  });

  it("starts every non-blank row with a sample, then follows the row's line / contours / dots", () => {
    const row = (st) => ({ elements: [0, 1], ...st });
    const v = (st, n) => copyPlan(row(st), n).map((p) => p && `${p.variant}${p.dots ? "+" : ""}`);
    expect(v({ line: "dash", guide: "full", dots: "all" }, 3)).toEqual(["sample+", "dotted+", "dotted+"]);
    expect(v({ line: "tone", guide: "full", dots: "sample" }, 3)).toEqual(["sample+", "trace", "trace"]);
    expect(v({ line: "tone", guide: "none", dots: "none" }, 3)).toEqual(["sample", null, null]);
    const fade = copyPlan(row({ line: "dash", guide: "fade", dots: "all" }), 6).slice(1);
    expect(fade.every((p) => p.variant === "dotted")).toBe(true);
    expect(fade[0].opacity).toBe(1);
    expect(fade[4].opacity).toBeCloseTo(0.15);
    expect(fade.map((p) => p.opacity)).toEqual(fade.map((p) => p.opacity).sort((a, b) => b - a));
    expect(copyPlan({ elements: [], ...DEFAULT_STYLE }, 3)).toEqual([null, null, null]);
  });

  it("reads rows saved with the old single «опора» and rewrites them on the first change", () => {
    expect(rowStyle({ elements: [0], support: "fade" })).toEqual({ line: "tone", guide: "fade", dots: "sample", arrows: true });
    expect(rowStyle({ elements: [0], support: "sample" }).guide).toBe("none");
    expect(rowStyle({ elements: [0] })).toEqual(DEFAULT_STYLE);
    const r = withStyle({ id: "x", elements: [0], support: "dotted" }, { dots: "none" });
    expect(r).toEqual({ id: "x", elements: [0], line: "dash", guide: "full", dots: "none", arrows: true });
    expect(describeStyle({ elements: [0], ...DEFAULT_STYLE, arrows: false })).toContain("без стрелок");
    expect(copyPlan({ elements: [0], ...DEFAULT_STYLE, arrows: false }, 2)[0].arrows).toBe(false);
    expect(describeStyle({ elements: [0, 1], line: "dash", guide: "fade", dots: "all" })).toBe("пунктир · затухают · точки на всех");
  });

  it("detects a page that no longer fits the sheet", () => {
    const block = { rows: ladderRows(letter("Н")) }; // 8 rows → 25 cells tall
    expect(pageOverflows({ blocks: [block, block] }, "a4")).toBe(false);
    expect(pageOverflows({ blocks: [block, block] }, "a5")).toBe(true);
  });;

  it("runs the plate down beside every row next to it (owner's drawing, 2026-11-03)", () => {
    expect(plateHeightCells(7, 2, "cell")).toBe(6);   // 2 rows beside it: 2 × (1 + 2)
    expect(plateHeightCells(1, 2, "cell")).toBe(4);   // never shorter than 4 cells
    expect(plateHeightCells(7, 4, "cell")).toBe(5);   // large letters: 1 row beside it
    expect(plateHeightCells(7, 2, "bigcell")).toBe(4);
    for (const n of [1, 2, 3, 7]) expect(plateHeightCells(n, 2, "cell")).toBeLessThanOrEqual(blockHeightCells({ rows: Array(n).fill({}), size: 2 }, "cell"));
  });

  it("starts a new block short: 3–4 rows of strokes, the whole letter last (owner, 2026-11-10)", () => {
    const els = (id) => starterRows(letter(id)).map((r) => r.elements.join(""));
    expect(els("Г")).toEqual(["0", "1", "01"]);
    expect(els("Н")).toEqual(["0", "01", "012"]);
    expect(els("Ш")).toEqual(["0", "01", "012", "0123"]);
    expect(els("Ё")).toEqual(["0", "01", "012", "012345"]);
    expect(els("О")).toEqual(["0", "0", "0"]);
    for (const c of topic.cards) {
      const rows = starterRows(c);
      expect(rows.length, c.id).toBeGreaterThanOrEqual(3);
      expect(rows.length, c.id).toBeLessThanOrEqual(4);
      expect(rows[rows.length - 1].elements, c.id).toEqual(c.strokes.map((_, i) => i));
      expect(rows.every((r) => !r.task), c.id).toBe(true);
    }
  });
});
