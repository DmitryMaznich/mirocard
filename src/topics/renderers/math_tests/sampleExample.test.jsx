// @vitest-environment jsdom
// «Вид примера» under the mask (owner, 2026-12-09): a few examples of the block, and «Другой пример» rolls other
// numbers for them only — the sheet itself is not changed.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import Editor from "./Editor.jsx";
import { newTest } from "./store.js";
import { newBlock } from "./blocks.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

const digits = (el) => [...el.querySelectorAll(".mx-sample [data-digit]")].map((p) => p.getAttribute("data-digit")).join("");

describe("math_tests: the look of the example under the mask", () => {
  it("shows the block's examples and rolls other ones without touching the sheet", async () => {
    const test = { ...newTest(), blocks: [newBlock("expr")] };
    const onChange = vi.fn();
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<Editor test={test} onChange={onChange} onBack={() => {}} onSolve={() => {}} />));
    expect(el.textContent).toContain("Вид примера");
    const first = digits(el);
    expect(first).not.toBe("");
    let changed = false;
    for (let i = 0; i < 5 && !changed; i += 1) {
      await act(async () => [...el.querySelectorAll("button")].find((b) => b.textContent.includes("Другой пример")).click());
      changed = digits(el) !== first;
    }
    expect(changed).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
