import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isCorrectMove, isCorrectTap, isIdleTouch, snapLineEnd, startReach } from "./gesture_match.mjs";

const grid = { columns: 10, rows: 10, straight: true, cellPx: 60 };
const at = (col, row) => ({ col, row });

test("renderer.js carries the same gesture code", async () => {
  const clean = (text) => text.replace(/^\s*\/\/.*$/gm, "").replace(/\bexport /g, "").replace(/\s+/g, " ");
  const source = clean(await readFile(new URL("./gesture_match.mjs", import.meta.url), "utf8"));
  const renderer = clean(await readFile(new URL("./renderer.js", import.meta.url), "utf8"));
  assert.ok(renderer.includes(source.slice(source.indexOf("function startReach")).trim()));
});

test("a drag from the active point to the target is right, a wrong count or direction is not", () => {
  assert.equal(isCorrectMove([at(2, 2), at(3, 2), at(4, 2)], at(2, 2), at(4, 2), grid), true);
  assert.equal(isCorrectMove([at(2, 2), at(5, 2)], at(2, 2), at(4, 2), grid), false);
  assert.equal(isCorrectMove([at(2, 2), at(2, 4)], at(2, 2), at(4, 2), grid), false);
  assert.equal(isCorrectMove([at(8, 2), at(9, 2)], at(2, 2), at(9, 2), grid), false);
});

test("a drifting finger still draws the straight dictated line", () => {
  assert.equal(isCorrectMove([at(2, 2), at(6.1, 2.7)], at(2, 2), at(6, 2), grid), true);
  assert.equal(isCorrectMove([at(2, 6), at(5.2, 3.6)], at(2, 6), at(5, 3), grid), true);
  // Coordinate cards join any two points: no straightening there.
  assert.deepEqual(snapLineEnd(at(2, 2), at(6.1, 2.7), { ...grid, straight: false }), at(6, 3));
});

test("overshooting and coming back before lifting is right", () => {
  assert.equal(isCorrectMove([at(2, 2), at(7, 2), at(6, 2)], at(2, 2), at(6, 2), grid), true);
});

test("the start reach is a fingertip on small cells and never more than a cell", () => {
  assert.equal(startReach(80), 0.55);
  assert.equal(startReach(32), 0.75);
  assert.equal(startReach(20), 1);
  const move = [at(2.7, 2), at(6, 2)];
  assert.equal(isCorrectMove(move, at(2, 2), at(6, 2), { ...grid, cellPx: 32 }), true);
  assert.equal(isCorrectMove(move, at(2, 2), at(6, 2), grid), false);
});

test("a tap or a resting finger is idle, a one-cell line is not", () => {
  assert.equal(isIdleTouch([at(2, 2), at(2.3, 2.2)]), true);
  assert.equal(isIdleTouch([at(2, 2), at(3, 2)]), false);
});

test("snapped lines stay inside a cropped sheet", () => {
  const cropped = { ...grid, minCol: 3, minRow: 4, columns: 9, rows: 8 };
  for (const [col, row] of [[3, 4], [3.2, 7.9], [9, 4.4], [8.8, 7.6]]) {
    const end = snapLineEnd(at(6, 6), at(col, row), cropped);
    assert.ok(end.col >= 3 && end.col <= 9 && end.row >= 4 && end.row <= 8);
  }
});

test("snapped lines stay on the sheet", () => {
  for (const [col, row] of [[10.4, 9.2], [-0.4, 0.3], [9.8, 6.3]]) {
    const end = snapLineEnd(at(5, 5), at(col, row), grid);
    assert.ok(end.col >= 0 && end.col <= 10 && end.row >= 0 && end.row <= 10);
  }
});

test("isCorrectTap accepts a single tap landing on the target", () => {
  assert.equal(isCorrectTap([{ col: 6.1, row: 4.9 }], { col: 6, row: 5 }), true);
});

test("isCorrectTap accepts a small jittery tap near the target", () => {
  const points = [
    { col: 5.9, row: 5.05 },
    { col: 6.05, row: 4.95 },
  ];
  assert.equal(isCorrectTap(points, { col: 6, row: 5 }), true);
});

test("isCorrectTap rejects a tap far from the target", () => {
  assert.equal(isCorrectTap([{ col: 1, row: 1 }], { col: 6, row: 5 }), false);
});

test("isCorrectTap rejects an empty gesture", () => {
  assert.equal(isCorrectTap([], { col: 6, row: 5 }), false);
});

test("isCorrectTap rejects a real drag that only ends near the target (not a tap)", () => {
  const points = [
    { col: 2, row: 2 },
    { col: 4, row: 3 },
    { col: 6, row: 5 },
  ];
  assert.equal(isCorrectTap(points, { col: 6, row: 5 }), false);
});
