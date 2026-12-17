// @vitest-environment jsdom
// «Закрепить числа» and the attempt (2026-11-30): an open test gets new numbers per attempt, and the
// child can't get other numbers by leaving and coming back, opening another sheet in between, or
// tapping the same ready sheet again — only solving it without a mistake ends the attempt.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
import MathTestsRenderer from "./index.jsx";
import { generateTasks } from "./engine.js";
import { normalizeTest, newTest, variantOf, sheetSignature, LIBRARY, libraryTest } from "./store.js";
import { buildBlock, newSeed } from "./blocks.js";
import { loadDraft, draftSolved } from "./draft.js";
import { interceptBack } from "@/shared/navigation/backInterceptor";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

const numbersOf = (t) => JSON.stringify(t.blocks.map((b) => buildBlock(b).items.map((it) => it.answers)));
const digits = (el) => [...el.querySelectorAll("svg [data-digit]")].map((g) => g.dataset.digit).join("");
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent === text);
const key = (el, label) => [...el.querySelectorAll(".mt-key")].find((b) => b.textContent === label);

describe("math_tests: numbers per attempt", () => {
  it("a test saved before is locked; a new one is open", () => {
    expect(normalizeTest({ title: "старая", blocks: [] }).locked).toBe(true);
    expect(newTest().locked).toBe(false);
    expect(libraryTest(LIBRARY[0]).locked).toBe(false);
  });
  it("a new test is an empty sheet — no block of an old kind", () => {
    expect(newTest().blocks).toEqual([]);
  });

  it("an open test: other numbers per attempt, the same for the same attempt; a locked one as it is", () => {
    const t = libraryTest(LIBRARY[1]);
    const a = newSeed();
    expect(numbersOf(variantOf(t, a))).toBe(numbersOf(variantOf(t, a)));
    expect(numbersOf(variantOf(t, a))).not.toBe(numbersOf(variantOf(t, a + 1)));
    const locked = { ...t, locked: true };
    expect(numbersOf(variantOf(locked, a))).toBe(numbersOf(locked));
  });

  it("the adult's «Новые числа» or an edit makes a draft stale; the name and a result don't", () => {
    const t = { ...libraryTest(LIBRARY[0]), locked: true };
    const sig = sheetSignature(t);
    expect(sheetSignature({ ...t, title: "другое", lastResult: { right: 1, total: 2 } })).toBe(sig);
    expect(sheetSignature({ ...t, blocks: t.blocks.map((b) => ({ ...b, seed: b.seed + 1 })) })).not.toBe(sig);
    expect(sheetSignature({ ...t, blocks: t.blocks.map((b) => ({ ...b, count: b.count + 1 })) })).not.toBe(sig);
    // open: «Новые числа» ends the attempt too — the adult's way to give a new variant
    const open = { ...t, locked: false };
    expect(sheetSignature({ ...open, blocks: open.blocks.map((b) => ({ ...b, seed: b.seed + 1 })) })).not.toBe(sheetSignature(open));
    expect(sheetSignature(open)).not.toBe(sig); // the lock itself
  });

  it("only a sheet solved without a mistake ends the attempt", () => {
    expect(draftSolved({ marks: { a: "right", b: "right" } })).toBe(true);
    expect(draftSolved({ marks: { a: "right", b: "wrong" } })).toBe(false);
    expect(draftSolved({ marks: null })).toBe(false);
  });

  it("the child can't get other numbers: back and the same ready sheet again, another sheet in between", async () => {
    window.localStorage.clear();
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<MathTestsRenderer task={generateTasks()[0]} accountKv={null} onBack={() => {}} onSessionResult={() => {}} />));
    const open = async (title) => {
      const tab = [...el.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith("Готовые"));
      if (tab) await act(async () => tab.click());
      await act(async () => el.querySelector(`[aria-label="Открыть «${title}»"]`).click());
      await act(async () => (button(el, "Продолжить") ?? button(el, "Решать")).click());
    };
    const leave = async () => {
      await act(async () => { interceptBack(); });
      const out = button(el, "Выйти");
      if (out) await act(async () => out.click());
      await act(async () => { interceptBack(); }); // the sheet's screen → the list
    };

    await open("Проверочная до 10");
    const first = digits(el);
    await leave(); // nothing written yet: the numbers are kept all the same
    await open("Проверочная до 10");
    expect(digits(el)).toBe(first);

    await act(async () => key(el, "7").click());
    await leave();
    await open("Разминка до 5"); // another sheet in between
    await leave();
    await open("Проверочная до 10");
    expect(digits(el).replace(/7/g, "")).toBe(first.replace(/7/g, ""));
    expect(Object.values(loadDraft("lib:check10").values)).toContain("7");
    act(() => root.unmount());
  });
});
