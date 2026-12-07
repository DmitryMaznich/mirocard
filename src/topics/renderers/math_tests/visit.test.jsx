// @vitest-environment jsdom
// Opening the topic puts it on «Продолжить» even with nothing solved (owner, 2026-12-07).
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => null }));
import MathTestsRenderer from "./index.jsx";
import { generateTasks } from "./engine.js";
import { useAppStore } from "@/core/store";
import { readTopicVisit } from "@/features/topics/topicUiPreviewModel";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

describe("math_tests: the latest topic", () => {
  it("is remembered as the student's visit when opened", async () => {
    window.localStorage.clear();
    useAppStore.setState({ activeStudentId: "s1" });
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<MathTestsRenderer task={generateTasks({ type: "solve" })[0]} accountKv={null} onBack={() => {}} onSessionResult={() => {}} />));
    expect(readTopicVisit("s1")).toMatchObject({ topicId: "math_tests", modeId: "solve" });
    act(() => root.unmount());
  });
});
