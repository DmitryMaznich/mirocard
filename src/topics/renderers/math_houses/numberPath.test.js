import { describe, expect, it, vi } from "vitest";
import { readModeParams, writeModeParams } from "@/shared/utils/topicUtils.js";
import { createSessionState, handleAdvance, handleAnswer, handleInPlaceIncorrect } from "@/features/session/sessionEngine.js";
import { generateTasks } from "./engine.js";
import { arePathNeighbors, generateNumberPath } from "./numberPath.js";
import { MATH_HOUSE_MODES, normalizeNumberPathParams, NUMBER_PATH_MODE, NUMBER_PATH_NUMBERS } from "./numberPathConfig.js";

const cards = NUMBER_PATH_NUMBERS.map((number) => ({
  id: `house_${number}`, conceptId: `house_${number}`, params: { number },
}));
const defaultPathNumbers = NUMBER_PATH_NUMBERS.filter((number) => number >= 3);

describe("number composition routes", () => {
  it.each([[5, 5], [10, 10], [10, 14]])("builds routes on %i × %i boards that start and end on the edge and wind inside", (columns, size) => {
    const random = vi.spyOn(Math, "random");
    const rowOf = (cell) => Math.floor(cell / columns);
    const colOf = (cell) => cell % columns;
    const sideOf = (cell) => [rowOf(cell) === 0 && "top", rowOf(cell) === size - 1 && "bottom",
      colOf(cell) === 0 && "left", colOf(cell) === columns - 1 && "right"].filter(Boolean);
    try {
      const ends = new Set();
      for (const seed of [0, 0.13, 0.29, 0.51, 0.72, 0.99]) {
        random.mockReturnValue(seed);
        const minNumber = size === 5 ? 3 : 6;
        const tasks = generateTasks(NUMBER_PATH_MODE, [...cards].reverse(), 500, { boardSize: size, minNumber, maxNumber: 10 });
        expect(tasks.map(({ number }) => number)).toEqual(defaultPathNumbers.filter((number) => number >= minNumber));
        tasks.forEach(({ cells, route, number, cardId }) => {
          expect(cardId).toBe(`house_${number}`);
          expect(cells).toHaveLength(columns * size);
          const [start, finish] = [route[0], route.at(-1)];
          ends.add(`${start}:${finish}`);
          expect(cells[start]).toEqual([number, 0]);
          expect(cells[finish]).toEqual([0, number]);
          // Start and finish on one side each (never a corner), on different sides.
          expect(sideOf(start)).toHaveLength(1);
          expect(sideOf(finish)).toHaveLength(1);
          expect(sideOf(start)).not.toEqual(sideOf(finish));
          // Everything between is inside the field.
          for (const cell of route.slice(1, -1)) expect(sideOf(cell)).toHaveLength(0);
          const passable = cells.flatMap(([a, b], i) => a + b === number ? [i] : []);
          expect([...route].sort((a, b) => a - b)).toEqual(passable);
          // From every cell: three free neighbours, exactly one of them right.
          const walked = new Set([start]);
          for (let step = 1; step < route.length; step += 1) {
            const free = cells.flatMap((_, i) => arePathNeighbors(i, route[step - 1], columns) && !walked.has(i) ? [i] : []);
            expect(free).toHaveLength(3);
            expect(free.filter((i) => passable.includes(i))).toEqual([route[step]]);
            walked.add(route[step]);
          }
          const [shortest, longest] = { 5: [8, 9], 10: [14, 20], 14: [20, 28] }[size];
          expect(route.length).toBeGreaterThanOrEqual(shortest);
          expect(route.length).toBeLessThanOrEqual(longest);
        });
      }
      expect(ends.size).toBeGreaterThan(4);
    } finally {
      random.mockRestore();
    }
  });

  it.each([5, 10, 14])("makes wrong cells that need adding: no zero, no part as big as the number (%i)", (boardSize) => {
    for (const distractors of ["near", "far"]) {
      for (const { cells, route, number, columns } of generateNumberPath(cards, { boardSize, minNumber: 6, maxNumber: 10, distractors })) {
        cells.forEach(([a, b], index) => {
          if (route.includes(index)) return;
          expect(Math.min(a, b)).toBeGreaterThan(0);
          expect(Math.max(a, b)).toBeLessThan(number);
        });
        // The two wrong neighbours of a step almost always have different sums
        // (a cell shared with an earlier step may already be fixed).
        let steps = 0;
        let mixed = 0;
        for (let step = 0; step < route.length - 1; step += 1) {
          const wrong = cells.flatMap((pair, i) => arePathNeighbors(i, route[step], columns) && !route.includes(i) ? [pair[0] + pair[1]] : []);
          steps += 1;
          if (new Set(wrong).size > 1) mixed += 1;
        }
        expect(mixed / steps).toBeGreaterThan(.75);
      }
    }
  });

  it.each([10, 14])("starts on the selected large board and keeps it on a new lap (%i)", (boardSize) => {
    const params = { minNumber: 4, maxNumber: 7, boardSize };
    const first = generateNumberPath(cards, params);
    const second = generateNumberPath(cards, params, first);
    expect(generateNumberPath(cards, params, first)).toEqual(second);
    expect(first.map(({ number, size }) => [number, size])).toEqual([[6, boardSize], [7, boardSize]]);
    expect(second.map(({ number, size }) => [number, size])).toEqual([[6, boardSize], [7, boardSize]]);
    expect(second.every((task, index) => task.layoutIndex !== first[index].layoutIndex)).toBe(true);
  });

  it("defaults to 10 and loops a legacy single-number setting above the new limit", () => {
    expect(generateTasks(NUMBER_PATH_MODE, cards).map((task) => task.number)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    const tasks = generateTasks(NUMBER_PATH_MODE, cards, { minNumber: 11, maxNumber: 19 });
    expect(tasks.map((task) => task.number)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19]);
    const params = { minNumber: 20, maxNumber: 20, boardSize: 14 };
    const [first] = generateNumberPath(cards, params);
    const [second] = generateNumberPath(cards, params, [first]);
    expect(second).toMatchObject({ number: 19, cardId: "number_path_19", columns: 10, size: 14 });
    expect(second.route).not.toEqual(first.route);
    for (const [index, [a, b]] of second.cells.entries()) {
      expect(a + b <= 19).toBe(true);
      expect(a + b === 19).toBe(second.route.includes(index));
    }
  });

  it("normalizes invalid or inverted saved limits and caps the small range", () => {
    expect(normalizeNumberPathParams({ minNumber: -1, maxNumber: 40 })).toEqual({ minNumber: 3, maxNumber: 19, boardSize: 5 });
    expect(normalizeNumberPathParams({ minNumber: "9", maxNumber: "5", boardSize: 15 })).toEqual({ minNumber: 5, maxNumber: 5, boardSize: 5 });
  });

  it.each([[5, 0], [10, 1], [14, 1]])("credits %i boards with the correct prize count after one clean route", (boardSize, expected) => {
    const tasks = generateNumberPath(cards, { boardSize });
    const [first, second] = tasks;
    const state = createSessionState(tasks, NUMBER_PATH_MODE, "kid", "math_houses", "1", [], null, false, 3, true, { version: 2, lossMode: "one" });
    expect(handleAnswer(handleInPlaceIncorrect(state), true).rewardEarnedCount).toBe(0);
    const finished = handleAnswer(state, true, first.conceptId, first.cardId);
    expect(finished).toMatchObject({ correctCount: 1, rewardEarnedCount: expected, status: "answer_correct" });
    expect(handleAnswer(finished, true).rewardEarnedCount).toBe(expected);
    if (expected) expect(handleAnswer({ ...state, streakCount: 4 }, true).rewardEarnedCount).toBe(1);
    const next = handleAdvance(finished);
    expect(next.rewardEarnedCount).toBe(expected);
    expect(handleAnswer(next, true, second.conceptId, second.cardId).rewardEarnedCount).toBe(2 * expected);
  });

  it.each([5, 10, 14])("mixes the pairs so the next cell is not predictable by order (%i)", (boardSize) => {
    for (let lap = 0; lap < 6; lap += 1) {
      for (const { cells, route, number } of generateNumberPath(cards, { boardSize, minNumber: 3, maxNumber: 10 })) {
        const firsts = route.slice(0, -1).map((index) => cells[index][0]);
        for (let step = 1; step < firsts.length; step += 1) {
          const jump = Math.abs(firsts[step] - firsts[step - 1]);
          // 3 and 4 have too few pairs to always jump by more than one.
          if (number > 4) expect(jump).toBeGreaterThan(1);
          else expect(jump).toBeGreaterThan(0);
        }
      }
    }
  });

  it.each([5, 10, 14])("in order, walks n + 0 … 0 + n once on a short path (%i)", (boardSize) => {
    for (const { cells, route, number } of generateNumberPath(cards, { boardSize, minNumber: 3, maxNumber: 8, pairOrder: "ordered" })) {
      expect(route).toHaveLength(number + 1);
      expect(route.map((index) => cells[index])).toEqual(Array.from({ length: number + 1 }, (_, step) => [number - step, step]));
      const passable = cells.flatMap(([a, b], index) => a + b === number ? [index] : []);
      expect([...route].sort((a, b) => a - b)).toEqual(passable);
    }
  });

  it.each([5, 10, 14])("far distractors differ from the number by two or three (%i)", (boardSize) => {
    for (const { cells, route, number } of generateNumberPath(cards, { boardSize, minNumber: 3, maxNumber: 19, distractors: "far" })) {
      cells.forEach(([a, b], index) => {
        if (route.includes(index)) return;
        expect([2, 3]).toContain(Math.abs(a + b - number));
        expect(Math.min(a, b)).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it("starts with 3 on a small board when mode settings are missing", () => {
    const [task] = generateTasks(NUMBER_PATH_MODE, cards);
    expect(task).toMatchObject({ number: 3, size: 5, cardId: "house_3" });
  });

  it.each([3, 4])("opens a 5 × 5 board for the old saved %i setting", (boardSize) => {
    const [task] = generateTasks(NUMBER_PATH_MODE, cards, 500, { boardSize });
    expect(task.size).toBe(5);
  });

  it("opens a rectangular board for the old saved 15 × 15 setting", () => {
    const [task] = generateTasks(NUMBER_PATH_MODE, cards, 500, { boardSize: 15 });
    expect(task).toMatchObject({ number: 6, columns: 10, size: 14 });
    expect(task.cells).toHaveLength(140);
  });

  it("keeps the path settings when a number house is used", () => {
    const [house] = MATH_HOUSE_MODES;
    const pathParams = { minNumber: 5, maxNumber: 12, boardSize: 14, mistakeBehavior: "restart" };
    const saved = writeModeParams({ subtype: "read" }, NUMBER_PATH_MODE, pathParams);
    const updated = writeModeParams(saved, house, { subtype: "recall" });
    expect(readModeParams(updated, NUMBER_PATH_MODE)).toMatchObject(pathParams);
    expect(readModeParams(updated, house).subtype).toBe("recall");
  });
});
