// @vitest-environment jsdom
// The video at the end (owner, 2026-12-07): «Смотреть видео» after «Проверить», opened only after the adult's PIN.
// Since 2026-12-09 only for a sheet right enough at the first try (Home «Видео — если верно с первого раза», 90 % by
// default): trying answers until they are right — also through «Исправить ошибки» in «В конце» — earns nothing.
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
vi.mock("@/shared/components/RewardVideoModal", () => ({ default: () => <div data-testid="video" /> }));
vi.mock("@/shared/components/PinGateModal", () => ({ default: ({ onSuccess }) => <button type="button" data-testid="pin" onClick={onSuccess}>PIN</button> }));
import SolveView from "./SolveView.jsx";
import { LIBRARY, libraryTest } from "./store.js";
import { layoutTest, blanksOf } from "./layout.js";
import { useAppStore } from "@/core/store";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent.includes(text));

async function mount(props, values) {
  useAppStore.setState({ students: [{ id: "s1", rewardVideos: [{ id: "v" }] }], activeStudentId: "s1" });
  const test = libraryTest(LIBRARY.find((e) => e.id === "dailyA"));
  const graded = blanksOf(layoutTest(test)).filter((b) => !b.aux);
  const right = Object.fromEntries(graded.map((b) => [b.key, typeof b.answer === "number" ? String(b.answer) : b.answer]));
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  const init = typeof values === "function" ? { values: values(right, graded) } : values;
  await act(async () => root.render(<SolveView test={test} checkMode="end" initial={init} onBack={() => {}} onProgress={() => {}} onResult={() => {}} {...props} />));
  return { el, root, graded, right };
}

describe("math_tests: the video at the end", () => {
  it("a sheet all right: offered, behind the PIN", async () => {
    const { el, root } = await mount({}, (right) => right);
    await act(async () => button(el, "Проверить").click());
    await act(async () => button(el, "Смотреть видео").click());
    expect(el.querySelector("[data-testid=video]")).toBeNull();
    await act(async () => el.querySelector("[data-testid=pin]").click());
    expect(el.querySelector("[data-testid=video]")).not.toBeNull();
    act(() => root.unmount());
  });

  it("a half-written sheet: no video, the bar is said instead", async () => {
    const { el, root } = await mount({}, null);
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" })));
    await act(async () => button(el, "Проверить").click());
    expect(button(el, "Смотреть видео")).toBeUndefined();
    expect(el.textContent).toContain("Видео — когда верно с первого раза");
    // the adult may still give it, behind the PIN (a slip of the finger isn't a wrong answer)
    await act(async () => button(el, "включить видео по PIN").click());
    expect(el.querySelector("[data-testid=video]")).toBeNull();
    await act(async () => el.querySelector("[data-testid=pin]").click());
    expect(el.querySelector("[data-testid=video]")).not.toBeNull();
    act(() => root.unmount());
  });

  it("«В конце»: a mistake put right through «Исправить ошибки» still counts — no video at «всё»", async () => {
    let wrongKey = null;
    const { el, root, right } = await mount({ videoBar: 100 }, (r, graded) => {
      const b = graded.find((x) => typeof x.answer === "number");
      wrongKey = b.key;
      return { ...r, [b.key]: String(b.answer + 1) };
    });
    await act(async () => button(el, "Проверить").click());
    expect(button(el, "Смотреть видео")).toBeUndefined();
    await act(async () => button(el, "Исправить ошибки").click());
    for (const d of right[wrongKey]) await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: d })));
    await act(async () => button(el, "Проверить").click());
    expect(el.textContent).toContain("Ошибок: 1");
    expect(button(el, "Смотреть видео")).toBeUndefined();
    act(() => root.unmount());
  });

  it("the progress bar: room for a mistake → ok, one more loses the video → edge, lost → lost", async () => {
    const zoneWith = async (videoBar, misses) => {
      const { root, graded } = await mount({ videoBar }, null);
      act(() => root.unmount());
      const first = Object.fromEntries(graded.slice(0, misses).map((b) => [b.key, "0"]));
      const m = await mount({ videoBar, checkMode: "now" }, { values: {}, first, wrong: [] });
      const zone = m.el.querySelector(".mt-progress-bar").dataset.zone;
      act(() => m.root.unmount());
      return { zone, total: graded.length };
    };
    const { total } = await zoneWith(90, 0);
    const spare = total - Math.ceil(0.9 * total); // mistakes allowed at 90 %
    expect((await zoneWith(90, 0)).zone).toBe(spare > 0 ? "ok" : "edge");
    expect((await zoneWith(90, spare)).zone).toBe("edge");
    expect((await zoneWith(90, spare + 1)).zone).toBe("lost");
    expect((await zoneWith(100, 0)).zone).toBe("edge");
  });
});
