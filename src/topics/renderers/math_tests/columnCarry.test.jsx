// @vitest-environment jsdom
// «Сразу» and a column example (owner, 2026-12-08): going up from the answer to write the carry judges nothing — the
// child is in the middle of the example; leaving the example judges its answer. «Исправить ошибки» only while a box is
// still wrong.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
import SolveView from "./SolveView.jsx";
import { layoutTest, blanksOf } from "./layout.js";
import { LIBRARY, libraryTest } from "./store.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
const press = (key) => act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key })));
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent === text);

async function mount() {
  const test = libraryTest(LIBRARY.find((e) => e.id === "column100"));
  const blanks = blanksOf(layoutTest(test, { screenCols: 12, maxScreenCols: 12 }));
  const graded = blanks.filter((b) => !b.aux);
  const onProgress = vi.fn();
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => root.render(<SolveView test={test} checkMode="now" onBack={() => {}} onProgress={onProgress} onResult={() => {}} />));
  return { graded, blanks, state: () => onProgress.mock.calls.at(-1)[0], el, root };
}
const write = async (b, value) => { for (const d of [...String(value)].reverse()) await press(d); };

describe("math_tests: «Сразу» in a column", () => {
  it("the carry mark in the middle of the answer judges nothing; leaving the example does", async () => {
    const { graded, blanks, state, root } = await mount();
    const b0 = graded[0];
    expect(blanks.some((x) => x.aux && x.item === b0.item)).toBe(true);
    const ans = String(b0.answer);
    await press(ans.at(-1)); // the units
    await press("ArrowUp"); // up to the mark
    expect(state().wrong).toEqual([]);
    expect(state().tries[b0.key]).toBeUndefined();
    await press("1"); // a mark
    await press("Enter"); // back in the answer (a mark returns there), Enter: on to the next example → judged, half-written = wrong
    expect(state().wrong).toContain(b0.key);
    act(() => root.unmount());
  });

  it("«Исправить ошибки» is gone when every box ends right, even after a first wrong try", async () => {
    const { graded, el, root } = await mount();
    const wrongOf = (b) => String((Number(b.answer) + 1) % 100).padStart(String(b.answer).length, "1");
    await write(graded[0], wrongOf(graded[0])); // red, back on it
    for (const b of graded) await write(b, b.answer);
    expect(el.textContent).toContain("Ошибок: 1"); // the first try counts
    expect(button(el, "Исправить ошибки")).toBeUndefined();
    expect(button(el, "Заново") ?? button(el, "Решать заново")).toBeUndefined(); // solving again — the adult, on the list
    act(() => root.unmount());
  }, 20000);
});
