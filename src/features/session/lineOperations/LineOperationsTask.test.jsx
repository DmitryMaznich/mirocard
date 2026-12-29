import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import LineOperationsTask from "./LineOperationsTask";
import { generateLineOperationTasks, lineExamplePoints } from "./model";

let container;
let root;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

function renderTask(selection, position) {
  const onCorrect = vi.fn();
  const onStreakReset = vi.fn();
  const task = generateLineOperationTasks(selection, { id: "board", conceptId: "lines" })[position];
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<LineOperationsTask task={task} onCorrect={onCorrect} onStreakReset={onStreakReset} />));
  const panel = container.querySelector(".line-operations__result");
  const svg = panel.querySelector("svg");
  const [left, top, size] = svg.getAttribute("viewBox").split(" ").map(Number);
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 840, height: 840 });
  panel.setPointerCapture = () => {};
  panel.hasPointerCapture = () => false;
  // Points are given in drawing units, as the child sees them on the field.
  const gesture = (points) => act(() => {
    const send = (type, [x, y]) => panel.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: "touch",
      clientX: (x - left) * 840 / size, clientY: (y - top) * 840 / size,
    }));
    send("pointerdown", points[0]);
    for (const point of points.slice(1)) send("pointermove", point);
    send("pointerup", points.at(-1));
  });
  return { task, gesture, onCorrect, onStreakReset };
}

const drawn = () => container.querySelectorAll(".line-operations__result .line-operations__ink");

describe("line arithmetic drawing screen", () => {
  it("accepts lines drawn over the shown field and keeps them after a stray tap", () => {
    const { task, gesture, onCorrect, onStreakReset } = renderTask("plus", 0);
    const paths = [...task.first, ...task.second].map(lineExamplePoints);
    gesture(paths[0]);
    gesture([[30, 75]]);
    expect(drawn()).toHaveLength(1);
    paths.slice(1).forEach(gesture);
    expect(onCorrect).toHaveBeenCalledTimes(1);
    expect(onStreakReset).not.toHaveBeenCalled();
  });

  it("still counts a tap in the wrong place when the answer is a dot", () => {
    const { gesture, onCorrect, onStreakReset } = renderTask("minus", 4);
    gesture([[25, 75]]);
    expect(onStreakReset).toHaveBeenCalledTimes(1);
    gesture([[51, 49]]);
    expect(onCorrect).toHaveBeenCalledTimes(1);
  });
});
