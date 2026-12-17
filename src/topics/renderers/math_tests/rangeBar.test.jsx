// @vitest-environment jsdom
// The mask cell's digit as a span «от … до» on a bar with two thumbs (owner, 2026-12-12).
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import RangeBar from "./RangeBar.jsx";
import { rowValues, num, cRange, cOpt, cAny, cDig, cellSpan, cellOfSpan, normalizeMask, sign } from "./mask.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("math_tests: a digit span in the mask", () => {
  it("a one-place number from 0: the 0 is there on purpose; «любая» never gives 0", () => {
    expect(rowValues(num(cRange(0, 3)))).toEqual([0, 1, 2, 3]);
    expect(rowValues(num(cAny()))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("the lead place of a longer number never 0; middle places as set", () => {
    const vals = rowValues(num(cRange(0, 2), cRange(0, 1)));
    expect(vals).toEqual([10, 11, 20, 21]);
    expect(normalizeMask({ rows: [num(cRange(0, 2), cAny())], seeks: [] }).rows[0].cells[0]).toEqual(cRange(1, 2));
  });
  it("«или нет» keeps its span: hundreds 1 or none", () => {
    const vals = rowValues(num(cOpt(1, 1), cAny(), cAny()));
    expect(vals[0]).toBe(1);
    expect(vals[vals.length - 1]).toBe(199);
    expect(normalizeMask({ rows: [num(cOpt(1, 1), cAny()), sign("+"), num(cAny())], seeks: [] }).rows[0].cells[0]).toEqual(cOpt(1, 1));
  });
  it("span ↔ cell: the bar writes «любая» and one digit as before, older «≥ 5» reads as 5…9", () => {
    expect(cellOfSpan(1, 9, true, false)).toEqual(cAny());
    expect(cellOfSpan(0, 9, false, false)).toEqual(cAny());
    expect(cellOfSpan(0, 9, false, true)).toEqual(cRange(0, 9));
    expect(cellOfSpan(4, 4, false, false)).toEqual(cDig(4));
    expect(cellOfSpan(3, 7, false, false)).toEqual(cRange(3, 7));
    expect(cellSpan(cDig(5, "ge"), false, false)).toEqual([5, 9]);
    expect(cellSpan(cDig(3, "le"), false, true)).toEqual([1, 3]);
  });
});

describe("math_tests: RangeBar", () => {
  const mount = async (props) => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<RangeBar {...props} />));
    const bar = el.querySelector(".mx-range");
    bar.getBoundingClientRect = () => ({ left: 0, width: 90, top: 0, height: 74 });
    bar.setPointerCapture = () => {};
    const at = (type, d, target = bar) => act(async () => target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: d * 10, button: 0, pointerId: 1 })));
    return { el, root, bar, at };
  };
  it("a tap moves the nearer thumb; a quick second tap leaves one digit", async () => {
    const onChange = vi.fn();
    const { root, at } = await mount({ lo: 0, hi: 9, onChange });
    await at("pointerdown", 7); await at("pointerup", 7);
    expect(onChange).toHaveBeenLastCalledWith(0, 7);
    act(() => root.unmount());
    const g = vi.fn();
    const m2 = await mount({ lo: 0, hi: 9, onChange: g });
    await m2.at("pointerdown", 4); await m2.at("pointerup", 4);
    await m2.at("pointerdown", 4); await m2.at("pointerup", 4);
    expect(g).toHaveBeenLastCalledWith(4, 4);
    act(() => m2.root.unmount());
  });
  it("a drag stays inside min…max and hands the span up only when the finger lifts", async () => {
    const onChange = vi.fn();
    const { el, root, at } = await mount({ lo: 1, hi: 9, min: 1, max: 9, onChange });
    const lo = el.querySelector("[data-thumb=lo]");
    await at("pointerdown", 1, lo);
    await at("pointermove", 0);
    await at("pointermove", 3);
    expect(onChange).not.toHaveBeenCalled();
    await at("pointerup", 3);
    expect(onChange).toHaveBeenCalledWith(3, 9);
    act(() => root.unmount());
  });
});
