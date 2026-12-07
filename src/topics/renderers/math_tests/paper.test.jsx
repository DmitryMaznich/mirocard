// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => <div data-testid="video" /> }));
vi.mock("@/shared/components/PinGateModal", () => ({ default: ({ onSuccess }) => <button type="button" data-testid="pin" onClick={onSuccess}>PIN</button> }));
import PaperDialog from "./PaperDialog.jsx";
import MathTestsRenderer from "./index.jsx";
import { generateTasks } from "./engine.js";
import { useAppStore } from "@/core/store";
import { fullScreenSessionRecord } from "@/features/printLetters/fullScreenSession";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function mount(props) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => createRoot(el).render(<PaperDialog test={{ videoPrize: true }} total={30} onClose={() => {}} {...props} />));
  return el;
}
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent === text || b.getAttribute("aria-label") === text);

describe("«Сделано на бумаге»", () => {
  it("mistakes are optional; with videos the prize plays after the adult PIN", async () => {
    useAppStore.setState({ students: [{ id: "s1", rewardVideos: [{ id: "v" }] }], activeStudentId: "s1" });
    const onRecord = vi.fn();
    const el = await mount({ onRecord });
    await act(async () => button(el, "Смотреть видео").click());
    expect(onRecord).toHaveBeenCalledWith(null);
    expect(el.querySelector("[data-testid=video]")).toBeNull();
    await act(async () => el.querySelector("[data-testid=pin]").click());
    expect(el.querySelector("[data-testid=video]")).not.toBeNull();
  });

  it("counts mistakes; no videos — just records", async () => {
    useAppStore.setState({ students: [{ id: "s1", rewardVideos: [] }], activeStudentId: "s1" });
    const onRecord = vi.fn();
    const onClose = vi.fn();
    const el = await mount({ onRecord, onClose });
    await act(async () => { button(el, "Больше").click(); });
    await act(async () => { button(el, "Больше").click(); });
    await act(async () => button(el, "Записать").click());
    expect(onRecord).toHaveBeenCalledWith(2);
    expect(onClose).toHaveBeenCalled();
  });

  it("the lesson record keeps «на бумаге»", () => {
    const rec = fullScreenSessionRecord({ result: { paper: true, right: 0, total: 0, at: 1, startedAt: 1, attempt: null, mistakes: [] }, studentId: "s1", record: { meta: { id: "math_tests", version: "1" } }, mode: { id: "constructor" } });
    expect(rec.statistics.mathTests.paper).toBe(true);
    const withSheet = fullScreenSessionRecord({ result: { right: 1, total: 1, at: 1, attempt: 3, mistakes: [], sheet: { format: "a4", blocks: [{ type: "one" }] } }, studentId: "s1", record: { meta: { id: "math_tests", version: "1" } }, mode: { id: "solve" } });
    expect(withSheet.statistics.mathTests.sheet.blocks).toHaveLength(1);
    expect(rec.correctCount).toBeNull();
  });

  it("is in «Решить контрольную» (⋯ on a sheet), not in the constructor", async () => {
    window.localStorage.clear();
    useAppStore.setState({ students: [{ id: "s1", rewardVideos: [] }], activeStudentId: "s1" });
    globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
    const onSessionResult = vi.fn();
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<MathTestsRenderer task={generateTasks({ type: "solve" })[0]} accountKv={null} onBack={() => {}} onSessionResult={onSessionResult} />));
    await act(async () => el.querySelector(".mt-card-more").click());
    await act(async () => button(el, "Решён на бумаге").click());
    await act(async () => button(el, "Записать").click());
    expect(onSessionResult).toHaveBeenCalledTimes(1);
    expect(onSessionResult.mock.calls[0][0].paper).toBe(true);
    act(() => root.unmount());
    // the constructor's toolbar has no «На бумаге» any more
    const el2 = document.createElement("div");
    document.body.appendChild(el2);
    const root2 = createRoot(el2);
    await act(async () => root2.render(<MathTestsRenderer task={generateTasks({ type: "constructor" })[0]} accountKv={null} onBack={() => {}} onSessionResult={() => {}} />));
    await act(async () => [...el2.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith("Готовые")).click());
    await act(async () => el2.querySelector('[aria-label="Открыть «Каждый день А»"]').click());
    expect(el2.textContent).not.toContain("На бумаге");
    act(() => root2.unmount());
  });
});
