import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import MathHousesRenderer from "./index.jsx";
import { generateNumberPath } from "./numberPath.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  const card = { id: "house_5", conceptId: "house_5", params: { number: 5 } };
  const [task] = generateNumberPath([card], { boardSize: 5 });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const handlers = { onCorrect: vi.fn(), onMistake: vi.fn(), onAdvance: vi.fn() };
  function render(sessionStatus, sessionParams = {}, key = "active", interactionDisabled = false) {
    act(() => root.render(
      <MathHousesRenderer
        key={key}
        task={task}
        sessionStatus={sessionStatus}
        sessionParams={sessionParams}
        interactionDisabled={interactionDisabled}
        {...handlers}
      />,
    ));
  }
  const tiles = () => container.querySelectorAll(".number-path__tile");
  function cleanup() {
    act(() => root.unmount());
    container.remove();
  }
  return { task, container, render, tiles, cleanup, ...handlers };
}

it("credits the finished path at once and moves on by itself, with no question after it", () => {
  const { task, container, render, tiles, cleanup, onCorrect, onAdvance } = setup();
  try {
    render("task_active");
    for (const index of task.route.slice(1, -1)) act(() => tiles()[index].click());
    expect(onCorrect).not.toHaveBeenCalled();
    act(() => tiles()[task.route.at(-1)].click());
    expect(onCorrect).toHaveBeenCalledExactlyOnceWith(task.conceptId, task.cardId);
    expect(container.querySelector(".number-path__check")).toBeNull();
    expect(container.querySelector(".number-path__board").hasAttribute("data-done")).toBe(true);
    expect(container.querySelector(".number-path__celebrate")).not.toBeNull();
    expect(onAdvance).not.toHaveBeenCalled();
    act(() => vi.runAllTimers());
    expect(onAdvance).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
  }
});

it("waits for a prize to close before moving on", () => {
  const { task, render, tiles, cleanup, onAdvance } = setup();
  try {
    render("task_active");
    for (const index of task.route.slice(1)) act(() => tiles()[index].click());
    render("answer_correct", {}, "active", true);
    act(() => vi.runAllTimers());
    expect(onAdvance).not.toHaveBeenCalled();
    render("answer_correct", {}, "active", false);
    act(() => vi.runAllTimers());
    expect(onAdvance).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
  }
});

it("shows reachable cells with arrows, flashes a wrong sum and lets it fade", () => {
  const { task, container, render, tiles, cleanup, onMistake } = setup();
  try {
    render("task_active");
    const moves = [...container.querySelectorAll('.number-path__tile[data-state="move"]')];
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((tile) => tile.querySelector(".number-path__arrow"))).toBe(true);
    expect(container.querySelector(".number-path__board").hasAttribute("data-focus")).toBe(true);
    const walker = tiles()[task.route[0]].querySelector(".number-path__walker");
    expect(walker.textContent).toBe(`🐰${task.number}`);
    expect(tiles()[task.route[0]].querySelector('.number-path__place[data-kind="start"]').textContent).toBe("🏫");
    expect(tiles()[task.route.at(-1)].querySelector('.number-path__place[data-kind="finish"]').textContent).toBe("🏠");
    const wrong = moves.find((tile) => [...tiles()].indexOf(tile) !== task.route[1]);
    if (!wrong) return;
    act(() => wrong.click());
    expect(onMistake).toHaveBeenCalledTimes(1);
    expect(wrong.dataset.state).toBe("wrong");
    expect(wrong.querySelector(".number-path__wrong-sum").textContent).toMatch(/^= \d+$/);
    act(() => vi.advanceTimersByTime(1200));
    expect(wrong.dataset.state).toBe("move");
  } finally {
    cleanup();
  }
});

it("turns the hints off from the settings and shows the dots under the number", () => {
  const { task, container, render, cleanup } = setup();
  try {
    render("task_active", { focusMoves: false, moveArrows: false, targetDots: true });
    expect(container.querySelector(".number-path__board").hasAttribute("data-focus")).toBe(false);
    expect(container.querySelector(".number-path__arrow")).toBeNull();
    expect(container.querySelectorAll(".number-path__target-dots i")).toHaveLength(task.number);
  } finally {
    cleanup();
  }
});

it("goes back to the start after a mistake when the setting asks for it", () => {
  const { task, render, tiles, cleanup } = setup();
  try {
    render("task_active", { mistakeBehavior: "restart" });
    act(() => tiles()[task.route[1]].click());
    act(() => tiles()[task.route[2]].click());
    expect(tiles()[task.route[2]].dataset.state).toBe("current");
    const current = task.route[2];
    const wrong = [...tiles()].findIndex((tile, index) => tile.dataset.state === "move" && index !== task.route[3]);
    if (wrong === -1 || wrong === current) return;
    act(() => tiles()[wrong].click());
    expect(tiles()[task.route[0]].dataset.state).toBe("current");
  } finally {
    cleanup();
  }
});

it("walks the chosen figure in from the cell it left", () => {
  const { task, container, render, tiles, cleanup } = setup();
  try {
    render("task_active", { walker: "car", hint: "never" });
    act(() => tiles()[task.route[1]].click());
    const walker = tiles()[task.route[1]].querySelector(".number-path__walker");
    expect(walker.querySelector(".number-path__walker-figure").textContent).toBe("🚗");
    expect(walker.dataset.from).toBeTruthy();
    expect(container.querySelectorAll(".number-path__walker")).toHaveLength(1);
  } finally {
    cleanup();
  }
});

it("points at the next cell after a mistake or a pause, and always when asked", () => {
  const { task, container, render, tiles, cleanup } = setup();
  const hand = () => container.querySelector(".number-path__hand");
  const hinted = () => [...tiles()].findIndex((tile) => tile.hasAttribute("data-hint"));
  try {
    render("task_active", { hint: "onNeed" });
    expect(hand()).toBeNull();
    act(() => vi.advanceTimersByTime(6100));
    expect(hinted()).toBe(task.route[1]);
    act(() => tiles()[task.route[1]].click());
    expect(hand()).toBeNull();
    const wrong = [...tiles()].findIndex((tile, index) => tile.dataset.state === "move" && index !== task.route[2]);
    if (wrong !== -1) {
      act(() => tiles()[wrong].click());
      expect(hinted()).toBe(task.route[2]);
    }
    render("task_active", { hint: "always" }, "always");
    expect(hinted()).toBe(task.route[1]);
    render("task_active", { hint: "never" }, "never");
    act(() => vi.advanceTimersByTime(10000));
    expect(hand()).toBeNull();
  } finally {
    cleanup();
  }
});
