// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
vi.mock("@/shared/components/PinGateModal", () => ({ default: ({ onSuccess }) => <button type="button" data-testid="pin" onClick={onSuccess}>PIN</button> }));
import MathTestsRenderer from "./index.jsx";
import { generateTasks } from "./engine.js";
import { fullScreenSessionRecord } from "@/features/printLetters/fullScreenSession";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

async function mount(task, onSessionResult) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => createRoot(el).render(<MathTestsRenderer task={task} accountKv={null} onBack={() => {}} onSessionResult={onSessionResult} />));
  return el;
}

describe("math_tests: one entry (deck 0.3.0)", () => {
  const task = () => generateTasks()[0];
  const btn = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent === text);
  const tab = (el, t) => [...el.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith(t));
  const pin = (el) => act(async () => el.querySelector("[data-testid=pin]").click());

  it("the engine opens the one screen, also for the old mode «solve»", () => {
    expect(generateTasks({ type: "solve" })[0].type).toBe("math_tests_constructor");
    expect(generateTasks({ type: "constructor" })[0].type).toBe("math_tests_constructor");
  });

  it("a ready sheet opens its screen; «Решать» solves it, «Проверить» reports a lesson, Back returns to the sheet", async () => {
    window.localStorage.clear();
    const onSessionResult = vi.fn();
    const el = await mount(task(), onSessionResult);
    expect(el.textContent).toContain("Новый лист");
    await act(async () => tab(el, "Готовые").click());
    await act(async () => el.querySelector('[aria-label="Открыть «Разминка до 5»"]').click());
    expect(el.querySelector('[data-testid="math-tests-sheet"]')).not.toBeNull();
    expect(el.textContent).toContain("Готовый лист");
    expect(el.textContent).toContain("Пример листа — при решении числа будут другие");
    expect(btn(el, "Начать сначала")).toBeUndefined();
    await act(async () => btn(el, "Решать").click());
    expect(el.querySelector('[data-testid="math-tests-solve"]')).not.toBeNull();
    const five = [...el.querySelectorAll(".mt-key")].find((b) => b.textContent === "5");
    await act(async () => five.click());
    await act(async () => btn(el, "Проверить").click());
    expect(onSessionResult).toHaveBeenCalledTimes(1);
    const r = onSessionResult.mock.calls[0][0];
    expect(r.total).toBeGreaterThan(0);
    expect(r.testTitle).toBe("Разминка до 5");
    // not copied into «Мои листы»
    expect(JSON.parse(window.localStorage.getItem("mirocard:math_tests:tests") ?? "[]")).toHaveLength(0);
  });

  it("«Изменить» asks the adult PIN and opens the editor", async () => {
    window.localStorage.clear();
    const el = await mount(task(), vi.fn());
    await act(async () => tab(el, "Готовые").click());
    await act(async () => el.querySelector('[aria-label="Открыть «Разминка до 5»"]').click());
    await act(async () => [...el.querySelectorAll(".mt-sh-tool")].find((b) => b.textContent.startsWith("Изменить")).click());
    expect(el.querySelector('[data-testid="math-tests-editor"]')).toBeNull();
    await pin(el);
    expect(el.querySelector('[data-testid="math-tests-editor"]')).not.toBeNull();
  });

  it("«Новый лист» opened and closed without a change is not saved; the first change saves it and Back shows its screen", async () => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const el = await mount(task(), vi.fn());
    const create = () => act(async () => btn(el, "Новый лист").click());
    const back = () => act(async () => el.querySelector('[aria-label="К списку листов"]').click());
    await create();
    await back();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(tab(el, "Мои листы").textContent).toBe("Мои листы0");
    await create();
    await act(async () => el.querySelector('[aria-label="Строки «Имя» и «Дата» сверху листа"]').click());
    await act(async () => vi.advanceTimersByTime(1000));
    await back();
    expect(el.querySelector('[data-testid="math-tests-sheet"]')).not.toBeNull();
    await back();
    expect(tab(el, "Мои листы").textContent).toBe("Мои листы1");
    vi.useRealTimers();
  });

  it("a ready sheet edited is saved only when changed, as «… — мой вариант»", async () => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const el = await mount(task(), vi.fn());
    const back = () => act(async () => el.querySelector('[aria-label="К списку листов"]').click());
    const editDaily = async () => {
      await act(async () => tab(el, "Готовые").click());
      await act(async () => el.querySelector('[aria-label="Открыть «Каждый день А»"]').click());
      await act(async () => [...el.querySelectorAll(".mt-sh-tool")].find((b) => b.textContent.startsWith("Изменить")).click());
      await pin(el);
    };
    await editDaily();
    await back(); // unchanged: back to the ready sheet's screen
    expect(el.textContent).toContain("Готовый лист");
    await back();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(tab(el, "Мои листы").textContent).toBe("Мои листы0");
    for (let k = 0; k < 2; k++) {
      await editDaily();
      await act(async () => el.querySelector('[aria-label="Строки «Имя» и «Дата» сверху листа"]').click());
      await act(async () => vi.advanceTimersByTime(1000));
      await back();
      await back();
    }
    await act(async () => tab(el, "Мои листы").click());
    // never under the ready sheet's own name
    expect(el.querySelector('[aria-label="Открыть «Каждый день А — мой вариант»"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Открыть «Каждый день А — мой вариант 2»"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Открыть «Каждый день А»"]')).toBeNull();
    vi.useRealTimers();
  });

  it("«Удалить» is behind the PIN", async () => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const el = await mount(task(), vi.fn());
    await act(async () => btn(el, "Новый лист").click());
    await act(async () => el.querySelector('[aria-label="Строки «Имя» и «Дата» сверху листа"]').click());
    await act(async () => vi.advanceTimersByTime(1000));
    await act(async () => el.querySelector('[aria-label="К списку листов"]').click());
    await act(async () => el.querySelector('[aria-label="Ещё"]').click());
    await act(async () => [...el.querySelectorAll(".mt-sh-menu button")].find((b) => b.textContent.startsWith("Удалить")).click());
    expect(el.querySelector('[data-testid="math-tests-sheet"]')).not.toBeNull();
    await pin(el);
    expect(el.querySelector('[data-testid="math-tests-home"]')).not.toBeNull();
    expect(tab(el, "Мои листы").textContent).toBe("Мои листы0");
    vi.useRealTimers();
  });

  it("a check becomes a compact session record", () => {
    const rec = fullScreenSessionRecord({
      result: { right: 7, total: 10, at: Date.parse("2026-11-12T10:10:00Z"), startedAt: Date.parse("2026-11-12T10:00:00Z"), testTitle: "Т" },
      studentId: "s1",
      record: { meta: { id: "math_tests", version: "0.2.0" } },
      mode: { id: "solve" },
    });
    expect(rec).toMatchObject({ studentId: "s1", topicId: "math_tests", topicVersion: "0.2.0", modeId: "solve", correctCount: 7, incorrectCount: 3, percentCorrect: 70, recordState: "final", elapsedDurationMs: 600000 });
    expect(rec.paramsSnapshot.testTitle).toBe("Т");
  });
});
