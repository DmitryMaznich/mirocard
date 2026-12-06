// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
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

describe("math_tests modes", () => {
  it("the engine opens the mode's screen", () => {
    expect(generateTasks({ type: "solve" })[0].type).toBe("math_tests_solve");
    expect(generateTasks({ type: "constructor" })[0].type).toBe("math_tests_constructor");
  });

  it("«Решить контрольную»: a ready sheet opens straight for solving, «Проверить» reports a lesson", async () => {
    window.localStorage.clear();
    const onSessionResult = vi.fn();
    const el = await mount(generateTasks({ type: "solve" })[0], onSessionResult);
    expect(el.textContent).toContain("Решить контрольную");
    expect(el.textContent).not.toContain("Новая контрольная");
    const open = el.querySelector('[aria-label="Решать «Разминка до 5»"]');
    await act(async () => open.click());
    expect(el.querySelector('[data-testid="math-tests-solve"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="math-tests-editor"]')).toBeNull();
    const five = [...el.querySelectorAll(".mt-key")].find((b) => b.textContent === "5");
    await act(async () => five.click());
    const check = [...el.querySelectorAll("button")].find((b) => b.textContent === "Проверить");
    await act(async () => check.click());
    expect(onSessionResult).toHaveBeenCalledTimes(1);
    const r = onSessionResult.mock.calls[0][0];
    expect(r.total).toBeGreaterThan(0);
    expect(r.testTitle).toBe("Разминка до 5");
    expect(r.startedAt).toBeLessThanOrEqual(r.at);
    // not copied into «Мои контрольные»
    expect(JSON.parse(window.localStorage.getItem("mirocard:math_tests:tests") ?? "[]")).toHaveLength(0);
  });

  it("«Новая контрольная» opened and closed without a change is not saved; the first change saves it", async () => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const el = await mount(generateTasks({ type: "constructor" })[0], vi.fn());
    const tab = (t) => [...el.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith(t));
    const create = () => act(async () => [...el.querySelectorAll("button")].find((b) => b.textContent.includes("Новая контрольная")).click());
    const back = () => act(async () => el.querySelector('[aria-label="К списку контрольных"]').click());
    await create();
    await back();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(tab("Мои контрольные").textContent).toBe("Мои контрольные0");
    await create();
    await act(async () => el.querySelector('[aria-label="Строки «Имя» и «Дата» сверху листа"]').click());
    await act(async () => vi.advanceTimersByTime(1000));
    await back();
    expect(tab("Мои контрольные").textContent).toBe("Мои контрольные1");
    vi.useRealTimers();
  });

  it("the constructor still opens on «Мои контрольные» with «Новая контрольная»", async () => {
    const el = await mount(generateTasks({ type: "constructor" })[0], vi.fn());
    expect(el.textContent).toContain("Новая контрольная");
  });

  it("a ready sheet opened in the constructor is not saved until changed; then as «… — мой вариант»", async () => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const el = await mount(generateTasks({ type: "constructor" })[0], vi.fn());
    const tab = (t) => [...el.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith(t));
    const openDaily = async () => {
      await act(async () => tab("Готовые листы").click());
      await act(async () => el.querySelector('[aria-label="Открыть «Каждый день А»"]').click());
    };
    const back = () => act(async () => el.querySelector('[aria-label="К списку контрольных"]').click());
    await openDaily();
    await back();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(tab("Мои контрольные").textContent).toBe("Мои контрольные0");
    for (let k = 0; k < 2; k++) {
      await openDaily();
      await act(async () => el.querySelector('[aria-label="Строки «Имя» и «Дата» сверху листа"]').click());
      await act(async () => vi.advanceTimersByTime(1000));
      await back();
    }
    await act(async () => tab("Мои контрольные").click());
    // never under the ready sheet's own name
    expect(el.querySelector('[aria-label="Открыть «Каждый день А — мой вариант»"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Открыть «Каждый день А — мой вариант 2»"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Открыть «Каждый день А»"]')).toBeNull();
    expect(el.textContent).toContain("на основе: Каждый день А");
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
