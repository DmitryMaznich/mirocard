import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import catalog from "../../../../public/decks/catalog.json";
import app from "../../../../package.json";
import { openDb } from "@/core/db";
import { importTopic } from "@/topics/topicLoader";
import { handleAdvance, handleAnswer, handleStreakReset } from "../sessionEngine";
import { buildGeneratedSessionState, resolveModeSelection } from "../useSessionEngine";
import { evaluateLineOperationStroke, generateLineOperationTasks, isLineOperationDotTap, lineExamplePoints, lineOperationDot, LINE_OPERATIONS_MODE } from "./model";

const topicId = "symmetry_draw";
const card = { id: "line_operations_board", conceptId: "line_operations_board" };

describe("line operations", () => {
  it.each(["plus", "minus", "mixed"])("generates playable cards for %s", (selection) => {
    const tasks = generateLineOperationTasks(selection, card);
    expect(tasks).toHaveLength(selection === "mixed" ? 24 : 16);
    if (selection === "mixed") {
      const [allPlus, allMinus] = ["plus", "minus"].map((operation) => generateLineOperationTasks(operation, card));
      expect(tasks.filter(({ operation }) => operation === "plus")).toEqual(allPlus.slice(0, 12));
      expect(tasks.filter(({ operation }) => operation === "minus")).toEqual(allMinus.slice(0, 12));
      expect(tasks.some((task, index) => task.operation === tasks[index + 1]?.operation)).toBe(true);
    } else {
      expect(tasks.every(({ operation }) => operation === selection)).toBe(true);
    }
    for (const task of tasks) {
      expect(task.target.length).toBeGreaterThan(0);
      for (const path of [...task.first, ...task.second]) {
        expect(lineExamplePoints(path).every((point) => point?.length === 2)).toBe(true);
        if (!path.every((node) => /^\d{2}$/.test(node))) continue;
        for (let i = 1; i < path.length; i += 1) {
          const [x1, y1] = [...path[i - 1]].map(Number);
          const [x2, y2] = [...path[i]].map(Number);
          expect(Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2))).toBe(1);
          if (x1 === x2 || y1 === y2) expect([1, 2]).toContain(x1 === x2 ? x1 : y1);
        }
      }
      const target = new Set(task.target);
      for (const edge of task.target) {
        if (edge === lineOperationDot) {
          expect(isLineOperationDotTap(lineExamplePoints([edge]), target)).toBe(true);
          continue;
        }
        const nodes = edge.split("-");
        expect(evaluateLineOperationStroke(lineExamplePoints(nodes.reverse()), target)).toEqual({ kind: "correct", edges: [edge] });
      }
    }
  });

  it("combines full diagonals at the center and removes the X from the star", () => {
    const plus = generateLineOperationTasks("plus", card);
    const cross = plus.find((task) => task.first[0][0] === "upperLeft" && task.second[0][0] === "lowerLeft");
    const star = plus.find((task) => task.first[0][0] === "upperLeft" && task.second[0][0] === "left");
    expect(star.target).toHaveLength(8);
    const [start, , end] = lineExamplePoints(cross.first[0]);
    expect(evaluateLineOperationStroke([end, start], new Set(cross.target))).toMatchObject({ kind: "correct", edges: ["center-lowerRight", "center-upperLeft"] });
    const minusStar = generateLineOperationTasks("minus", card).find((task) => task.first.length === 4 && task.first[0][0] === "upperLeft");
    expect(new Set(minusStar.target)).toEqual(new Set(["center-left", "center-right", "center-up", "center-down"]));
    expect(evaluateLineOperationStroke([end, start], new Set(minusStar.target)).kind).toBe("incorrect");
  });

  it("leaves a dot after subtracting the triangle and accepts a tap near the center", () => {
    const task = generateLineOperationTasks("minus", card).find(({ target }) => target.includes(lineOperationDot));
    expect(task.second).toEqual([task.first[0]]);
    expect(task.target).toEqual([lineOperationDot]);
    const target = new Set(task.target);
    const triangle = lineExamplePoints(task.second[0]);
    const [top, right, left] = triangle;
    const [dot] = lineExamplePoints(task.first[1]);
    expect(dot).toEqual([(top[0] + right[0] + left[0]) / 3, (top[1] + right[1] + left[1]) / 3]);
    expect(dot).toEqual([50, 50]);
    expect(isLineOperationDotTap([dot], target)).toBe(true);
    expect(lineExamplePoints(["up", "lowerRight", "lowerLeft", "up"])).toEqual(triangle);
    expect(isLineOperationDotTap([[52, 49]], target)).toBe(true);
    expect(isLineOperationDotTap([[39, 39]], target)).toBe(false);
    expect(evaluateLineOperationStroke([[39, 39], [61, 61]], target).kind).toBe("incorrect");
    expect(isLineOperationDotTap([[50, 50]], new Set())).toBe(false);
  });

  it("combines all the segments from the two drawings", () => {
    const [task, , withSharedStroke] = generateLineOperationTasks("plus", card);
    expect(task.target).toHaveLength(9);
    const count = [...withSharedStroke.first, ...withSharedStroke.second]
      .reduce((sum, path) => sum + path.length - 1, 0);
    expect(withSharedStroke.target).toHaveLength(count - 1);
  });

  it("accepts connected and individual lines, preserving the position of the result", () => {
    const [, task] = generateLineOperationTasks("minus", card);
    const target = new Set(task.target);
    expect(evaluateLineOperationStroke(lineExamplePoints(["23", "22", "12", "11", "01"]), target)).toEqual({
      kind: "correct", edges: ["22-23", "12-22", "11-12", "01-11"],
    });
    expect(evaluateLineOperationStroke(lineExamplePoints(["11", "10"]), target).kind).toBe("incorrect");
    expect(evaluateLineOperationStroke(lineExamplePoints(["11", "21"]), target).kind).toBe("incorrect");
    expect(evaluateLineOperationStroke([[17, 17], [19, 18]], target).kind).toBe("idle");
    expect(evaluateLineOperationStroke([[17, 39], [25, 26], [39, 39]], target).kind).toBe("incorrect");
  });

  it("starts from the current deck using saved mode settings and the regular video reward", async () => {
    const entry = catalog.decks.find(({ id }) => id === topicId);
    const bytes = Uint8Array.from(await readFile("public/decks/" + entry.zipUrl));
    const db = await openDb("line-operations-" + crypto.randomUUID());
    await expect(importTopic(db, bytes, "1.1.202")).rejects.toThrow("1.1.203");
    const topicRecord = await importTopic(db, bytes, app.version);
    const mode = topicRecord.modes.find(({ id }) => id === LINE_OPERATIONS_MODE);
    expect(mode).toMatchObject({ hideConceptPicker: true, evaluation: "auto", loop: true });
    expect(Object.keys(mode.params)).toEqual(["lineAction"]);
    const link = { params: { byMode: { [mode.id]: { lineAction: "mixed" } } }, selectedConceptIds: ["yachta"], answersPerStar: 3 };
    const settings = resolveModeSelection(topicRecord, mode, link, false, null);
    let state = buildGeneratedSessionState({
      ...settings, topicRecord, mode, activeTopicId: topicId, activeStudentId: "student", link,
    });
    expect(state.tasks.slice(0, 2).map(({ operation }) => operation)).toEqual(["plus", "minus"]);
    state = handleStreakReset(state, card.conceptId, card.id);
    expect(state.taskIndex).toBe(0);
    state = handleAdvance(handleAnswer(state, true));
    // a finger drawing: the slip costs nothing, the finished example earns its point (2026-12-09)
    expect(state.streakCount).toBe(1);
    for (let i = 1; i <= 14; i += 1) {
      state = handleAdvance(handleAnswer(state, true));
      expect(state.rewardEarnedCount).toBe(i === 14 ? 1 : 0);
    }
  });
});
