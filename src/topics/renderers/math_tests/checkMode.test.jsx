// @vitest-environment jsdom
// «Проверка сразу / после блока» (owner, 2026-12-03): an answer is checked when the child leaves its box (or a block
// when all its answers are written), a wrong one is red and written again, the score counts first tries.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
import SolveView from "./SolveView.jsx";
import { layoutTest, blanksOf } from "./layout.js";
import { LIBRARY, libraryTest } from "./store.js";
import { loadCheckMode, saveCheckMode } from "./checkMode.js";
import { fullScreenSessionRecord } from "@/features/printLetters/fullScreenSession";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

const press = (key) => act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key })));
const SIGN_KEY = { add: "+", subtract: "-" };
async function write(b, value = b.answer) {
  if (b.kind === "num") {
    const s = String(value);
    for (const d of b.rtl ? [...s].reverse() : s) await press(d); // a column answer is written from the right
    if (s.length < b.w) await press("Enter");
  } else await press(SIGN_KEY[value] ?? String(value));
}
const wrongOf = (b) => (b.kind === "num" ? String((Number(b.answer) + 1) % 10 ** b.w).padStart(String(b.answer).length, "1") : b.answer === "add" ? "subtract" : "add");

async function solve(id, checkMode) {
  const test = libraryTest(LIBRARY.find((e) => e.id === id));
  const graded = blanksOf(layoutTest(test, { screenCols: 12, maxScreenCols: 12 })).filter((b) => !b.aux);
  const onProgress = vi.fn();
  const onResult = vi.fn();
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => root.render(<SolveView test={test} checkMode={checkMode} onBack={() => {}} onProgress={onProgress} onResult={onResult} />));
  const state = () => onProgress.mock.calls.at(-1)[0];
  return { graded, state, onResult, el, root };
}

describe("math_tests: check at once", () => {
  it("«Сразу»: a wrong answer turns red and the child is back on it; the right one is kept; the score counts first tries", async () => {
    const { graded, state, onResult, root } = await solve("dailyA", "now");
    const [b0, b1] = graded;
    await write(b0, wrongOf(b0));
    expect(state().wrong).toEqual([b0.key]);
    expect(state().tries[b0.key]).toBe(1);
    await write(b0); // back on it: written afresh, right
    expect(state().wrong).toEqual([]);
    expect(state().locked).toContain(b0.key);
    // a second wrong answer lets the child go on, the box stays red
    await write(b1, wrongOf(b1));
    await write(b1, wrongOf(b1));
    expect(state().wrong).toEqual([b1.key]);
    expect(state().tries[b1.key]).toBe(2);
    for (const b of graded.slice(2)) await write(b);
    // every box green or red after two tries: the sheet ends by itself
    expect(onResult).toHaveBeenCalledTimes(1);
    const r = onResult.mock.calls[0][0];
    expect(r.check).toBe("now");
    expect(r.total).toBe(graded.length);
    expect(r.right).toBe(graded.length - 2); // b0 put right after a red one is still a mistake
    expect(r.mistakes).toHaveLength(2);
    expect(fullScreenSessionRecord({ result: { ...r, attempt: null, startedAt: r.at }, studentId: "s1", record: { meta: { id: "math_tests", version: "1" } }, mode: { id: "solve" } }).statistics.mathTests.check).toBe("now");
    act(() => root.unmount());
  }, 20000); // 42 boxes typed one key at a time

  it("«После блока»: nothing is checked inside a block until all its answers are written and the child leaves it", async () => {
    const { graded, state, root } = await solve("dailyA", "block");
    const first = graded.filter((b) => b.blockId === graded[0].blockId);
    await write(first[0], wrongOf(first[0]));
    for (const b of first.slice(1, -1)) await write(b);
    expect(state().wrong).toEqual([]);
    expect(state().locked).toEqual([]);
    await write(first.at(-1));
    expect(state().opened).toEqual([graded[0].blockId]);
    expect(state().wrong).toEqual([first[0].key]);
    expect(state().locked).toHaveLength(first.length - 1);
    act(() => root.unmount());
  });

  it("«В конце»: nothing is checked before «Проверить»", async () => {
    const { graded, state, root } = await solve("dailyA", "end");
    await write(graded[0], wrongOf(graded[0]));
    await write(graded[1]);
    expect(state().wrong).toEqual([]);
    expect(state().locked).toEqual([]);
    act(() => root.unmount());
  });

  it("the choice is the student's: kept per student, «Сразу» by default", () => {
    window.localStorage.clear();
    expect(loadCheckMode("s1")).toBe("now");
    saveCheckMode("s1", "end", null);
    expect(loadCheckMode("s1")).toBe("end");
    expect(loadCheckMode("s2")).toBe("now");
  });
});
