// @vitest-environment jsdom
// One cell of a many-digit answer (owner, 2026-12-09): a tap picks it, a digit goes over it, a double tap empties it —
// a child fixes the tens of a wrong column answer without rewriting the units.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
import SolveView from "./SolveView.jsx";
import { layoutTest, blanksOf } from "./layout.js";
import { LIBRARY, libraryTest } from "./store.js";
import { cellsOf, valueOfCells, nextCell } from "./cells.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
const press = (key) => act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key })));

describe("math_tests: cells of an answer", () => {
  it("keep their places; an empty cell inside is a space, empty ones at the edge are dropped", () => {
    expect(cellsOf("52", 3, true)).toEqual(["", "5", "2"]);
    expect(cellsOf("52", 3, false)).toEqual(["5", "2", ""]);
    expect(valueOfCells(["", "4", "2"], true)).toBe("42");
    expect(valueOfCells(["4", "", "2"], true)).toBe("4 2");
    expect(valueOfCells(["", "", ""], true)).toBe("");
    expect(valueOfCells(["5", "", ""], false)).toBe("5");
    expect(nextCell(2, 3, true)).toBe(1); // a column: from the units to the left
    expect(nextCell(0, 3, true)).toBe(null);
    expect(nextCell(0, 3, false)).toBe(1);
  });
});

describe("math_tests: fixing one digit of a column answer", () => {
  it("a tap on the tens and a digit change only the tens; a double tap empties a cell", async () => {
    const test = libraryTest(LIBRARY.find((e) => e.id === "column100"));
    const b0 = blanksOf(layoutTest(test, { screenCols: 12, maxScreenCols: 12 })).filter((b) => !b.aux)[0];
    const onProgress = vi.fn();
    const state = () => onProgress.mock.calls.at(-1)[0];
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<SolveView test={test} checkMode="end" onBack={() => {}} onProgress={onProgress} onResult={() => {}} />));
    const ans = String(b0.answer).padStart(2, "0");
    const units = ans.at(-1);
    const tens = ans.at(-2);
    const wrongTens = String((Number(tens) + 1) % 10);
    await press(units);
    await press(wrongTens);
    const cells = () => [...el.querySelector(`[data-blank="${b0.key}"]`).parentElement.querySelectorAll("[data-cell]")];
    const w = cells().length;
    expect(w).toBeGreaterThan(1);
    await act(async () => cells()[w - 2].dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await press(tens);
    expect(state().values[b0.key].endsWith(`${tens}${units}`)).toBe(true);
    // a double tap on the units empties them, the tens stay
    await act(async () => cells()[w - 1].dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await act(async () => cells()[w - 1].dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(state().values[b0.key].endsWith(`${tens} `)).toBe(true);
    act(() => root.unmount());
  });
});

describe("math_tests: a double tap on a one-cell box", () => {
  it("empties it (a digit or a sign)", async () => {
    const test = libraryTest(LIBRARY.find((e) => e.id === "dailyA"));
    const graded = blanksOf(layoutTest(test)).filter((b) => !b.aux);
    const one = graded.find((b) => b.w === 1);
    expect(one).toBeTruthy();
    const value = typeof one.answer === "number" ? String(one.answer) : one.answer;
    const onProgress = vi.fn();
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<SolveView test={test} checkMode="end" initial={{ values: { [one.key]: value } }} onBack={() => {}} onProgress={onProgress} onResult={() => {}} />));
    const rect = () => el.querySelector(`[data-blank="${one.key}"]`);
    await act(async () => rect().dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onProgress.mock.calls.at(-1)[0].values[one.key]).toBe(value); // one tap: only picked
    await act(async () => rect().dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onProgress.mock.calls.at(-1)[0].values[one.key]).toBe("");
    act(() => root.unmount());
  });
});
