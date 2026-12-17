// @vitest-environment jsdom
// The system Back during solving (Android: right under the keypad on some tablets) must not throw the
// child out of a half-solved sheet, and nothing written may be lost.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
import MathTestsRenderer from "./index.jsx";
import { generateTasks } from "./engine.js";
import { interceptBack } from "@/shared/navigation/backInterceptor";
import { loadDraft } from "./draft.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

const key = (el, label) => [...el.querySelectorAll(".mt-key")].find((b) => b.textContent === label);
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent === text);
// the list → «Готовые» → the sheet's screen → «Решать» / «Продолжить»
async function solveReady(el, title) {
  const tab = [...el.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith("Готовые"));
  if (tab) await act(async () => tab.click());
  await act(async () => el.querySelector(`[aria-label="Открыть «${title}»"]`).click());
  await act(async () => (button(el, "Продолжить") ?? button(el, "Решать")).click());
}

describe("math_tests: the system Back while solving", () => {
  it("asks instead of leaving, keeps the work, and the sheet goes on from where it stopped", async () => {
    window.localStorage.clear();
    const onBack = vi.fn();
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    const mount = () => act(async () => root.render(<MathTestsRenderer task={generateTasks()[0]} accountKv={null} onBack={onBack} onSessionResult={() => {}} />));
    await mount();
    await solveReady(el, "Разминка до 5");
    await act(async () => key(el, "4").click());

    // Back: stays on the sheet, asks
    let handled;
    await act(async () => { handled = interceptBack(); });
    expect(handled).toBe(true);
    expect(el.querySelector('[data-testid="math-tests-solve"]')).not.toBeNull();
    expect(el.textContent).toContain("Выйти из листа?");
    expect(onBack).not.toHaveBeenCalled();

    // Back again = go on solving
    await act(async () => { interceptBack(); });
    expect(el.textContent).not.toContain("Выйти из листа?");
    expect(el.querySelector('[data-testid="math-tests-solve"]')).not.toBeNull();

    // the work is already kept
    const d = loadDraft("lib:warmup5");
    expect(d.test.title).toBe("Разминка до 5");
    expect(Object.values(d.values)).toContain("4");

    // «Выйти» → the sheet's screen shows «Продолжить»; it opens the same sheet with the «4» in place
    await act(async () => { interceptBack(); });
    await act(async () => button(el, "Выйти").click());
    expect(el.querySelector('[data-testid="math-tests-solve"]')).toBeNull();
    expect(el.textContent).toContain("Решение не закончено");
    await act(async () => button(el, "Продолжить").click());
    expect(el.querySelector('[data-testid="math-tests-solve"]')).not.toBeNull();
    const texts = [...el.querySelectorAll("svg [data-digit]")].map((t) => t.dataset.digit); // digits are Primo outlines
    expect(texts).toContain("4");

    // Back: the sheet's screen, then the list; from the list Back leaves the topic (the app handles it)
    await act(async () => { interceptBack(); await Promise.resolve(); });
    await act(async () => button(el, "Выйти")?.click());
    expect(el.querySelector('[data-testid="math-tests-sheet"]')).not.toBeNull();
    await act(async () => { interceptBack(); });
    expect(el.querySelector('[data-testid="math-tests-home"]')).not.toBeNull();
    let fromList;
    await act(async () => { fromList = interceptBack(); });
    expect(fromList).toBe(false);
    act(() => root.unmount());
  });

  it("the exit question has no «Сбросить» (the child); «Начать сначала» drops the solving without asking, and it can be brought back", async () => {
    window.localStorage.clear();
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<MathTestsRenderer task={generateTasks()[0]} accountKv={null} onBack={() => {}} onSessionResult={() => {}} />));
    await solveReady(el, "Разминка до 5");
    await act(async () => key(el, "4").click());
    await act(async () => { interceptBack(); });
    expect(el.textContent).toContain("Выйти из листа?");
    expect([...el.querySelectorAll("button")].some((b) => /Сбросить/.test(b.textContent))).toBe(false);
    await act(async () => button(el, "Выйти").click());
    expect(el.textContent).toContain("Решение не закончено");

    await act(async () => button(el, "Начать сначала").click());
    expect(el.querySelector('[data-testid="math-tests-solve"]')).not.toBeNull();
    expect(Object.values(loadDraft("lib:warmup5").values).filter(Boolean)).toHaveLength(0);
    await act(async () => { interceptBack(); });
    await act(async () => button(el, "Выйти")?.click());
    expect(el.querySelector('[data-testid="math-tests-sheet"]')).not.toBeNull();
    expect(el.textContent).not.toContain("Решение не закончено");
    await act(async () => button(el, "Вернуть прежнее решение").click());
    expect(el.textContent).toContain("Решение не закончено");
    expect(Object.values(loadDraft("lib:warmup5").values)).toContain("4");
    act(() => root.unmount());
  });
});
