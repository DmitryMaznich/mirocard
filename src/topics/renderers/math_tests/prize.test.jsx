// @vitest-environment jsdom
// The video at the end (owner, 2026-12-07): «Смотреть видео» after «Проверить» whenever the student has videos —
// however much was written, no per-test switch — and it opens only after the adult's PIN.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => <div data-testid="video" /> }));
vi.mock("@/shared/components/PinGateModal", () => ({ default: ({ onSuccess }) => <button type="button" data-testid="pin" onClick={onSuccess}>PIN</button> }));
import SolveView from "./SolveView.jsx";
import { LIBRARY, libraryTest } from "./store.js";
import { useAppStore } from "@/core/store";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent.includes(text));

describe("math_tests: the video at the end", () => {
  it("is offered after «Проверить» on a half-written sheet, behind the PIN", async () => {
    useAppStore.setState({ students: [{ id: "s1", rewardVideos: [{ id: "v" }] }], activeStudentId: "s1" });
    const test = { ...libraryTest(LIBRARY.find((e) => e.id === "dailyA")), videoPrize: false }; // the old switch is ignored
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<SolveView test={test} checkMode="end" onBack={() => {}} onProgress={() => {}} onResult={() => {}} />));
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" })));
    await act(async () => button(el, "Проверить").click());
    await act(async () => button(el, "Смотреть видео").click());
    expect(el.querySelector("[data-testid=video]")).toBeNull();
    await act(async () => el.querySelector("[data-testid=pin]").click());
    expect(el.querySelector("[data-testid=video]")).not.toBeNull();
    act(() => root.unmount());
  });
});
