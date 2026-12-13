import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import MathHousesRenderer from "./index.jsx";
import { arePathNeighbors, generateNumberPath } from "./numberPath.js";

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

function wrongNeighbour(task, from) {
  return task.cells.findIndex((_, index) => arePathNeighbors(from, index, task.columns) && !task.route.includes(index));
}

it("marks nothing as reachable, flashes a wrong neighbour and lets it fade", () => {
  const { task, container, render, tiles, cleanup, onMistake } = setup();
  try {
    render("task_active");
    expect(container.querySelector('[data-state="move"], .number-path__arrow, .number-path__hand, [data-hint]')).toBeNull();
    expect(container.querySelector(".number-path__board").hasAttribute("data-focus")).toBe(false);
    // Every cell that is not walked yet can be pressed.
    expect([...tiles()].filter((tile) => !tile.disabled)).toHaveLength(task.cells.length - 1);
    const walker = tiles()[task.route[0]].querySelector(".number-path__walker");
    expect(walker.querySelector(".number-path__car")).not.toBeNull();
    expect(walker.querySelector(".number-path__want").textContent).toBe(String(task.number));
    expect(walker.dataset.heading).toBeTruthy();
    expect(tiles()[task.route[0]].querySelector(".number-path__place")).toBeNull();
    expect(tiles()[task.route.at(-1)].querySelector('.number-path__place[data-kind="finish"]').textContent).toBe("⛽");
    const wrong = wrongNeighbour(task, task.route[0]);
    act(() => tiles()[wrong].click());
    expect(onMistake).toHaveBeenCalledTimes(1);
    expect(tiles()[wrong].dataset.state).toBe("wrong");
    expect(tiles()[wrong].querySelector(".number-path__wrong-sum").textContent).toMatch(/^= \d+$/);
    act(() => vi.advanceTimersByTime(1200));
    expect(tiles()[wrong].dataset.state).toBe("idle");
  } finally {
    cleanup();
  }
});

it("only wobbles the car on a far cell, even a right sum further along the path", () => {
  const { task, container, render, tiles, cleanup, onMistake } = setup();
  try {
    render("task_active");
    act(() => tiles()[task.route[3]].click());
    expect(onMistake).not.toHaveBeenCalled();
    expect(tiles()[task.route[0]].dataset.state).toBe("current");
    expect(container.querySelector(".number-path__walker-figure").hasAttribute("data-nudge")).toBe(true);
    act(() => vi.advanceTimersByTime(700));
    expect(container.querySelector(".number-path__walker-figure").hasAttribute("data-nudge")).toBe(false);
  } finally {
    cleanup();
  }
});

it("stripes a cell found after a mistake and fills one found at once", () => {
  const { task, render, tiles, cleanup } = setup();
  try {
    render("task_active");
    act(() => tiles()[task.route[1]].click());
    act(() => tiles()[wrongNeighbour(task, task.route[1])].click());
    act(() => vi.advanceTimersByTime(1200));
    act(() => tiles()[task.route[2]].click());
    expect(tiles()[task.route[1]].dataset.state).toBe("passed");
    expect(tiles()[task.route[1]].hasAttribute("data-helped")).toBe(false);
    act(() => tiles()[task.route[3]].click());
    expect(tiles()[task.route[2]].dataset.state).toBe("passed");
    expect(tiles()[task.route[2]].hasAttribute("data-helped")).toBe(true);
    act(() => tiles()[task.route[4]].click());
    expect(tiles()[task.route[3]].hasAttribute("data-helped")).toBe(false);
  } finally {
    cleanup();
  }
});

it("shows the dots under the number when asked", () => {
  const { task, container, render, cleanup } = setup();
  try {
    render("task_active", { targetDots: true });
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
    act(() => tiles()[wrongNeighbour(task, task.route[2])].click());
    expect(tiles()[task.route[0]].dataset.state).toBe("current");
  } finally {
    cleanup();
  }
});

it("drives the car in from the cell it left and turns it that way; other figures go home", () => {
  const { task, container, render, tiles, cleanup } = setup();
  try {
    render("task_active");
    act(() => tiles()[task.route[1]].click());
    const walker = tiles()[task.route[1]].querySelector(".number-path__walker");
    expect(walker.dataset.from).toBeTruthy();
    const step = task.route[1] - task.route[0];
    const heading = { [-task.columns]: "up", [task.columns]: "down", [-1]: "left", 1: "right" }[step];
    expect(walker.dataset.heading).toBe(heading);
    expect(container.querySelectorAll(".number-path__walker")).toHaveLength(1);
    render("task_active", { walker: "bunny" }, "bunny");
    expect(container.querySelector(".number-path__walker-figure").textContent).toBe("🐰");
    expect(tiles()[task.route.at(-1)].querySelector(".number-path__place").textContent).toBe("🏠");
  } finally {
    cleanup();
  }
});
