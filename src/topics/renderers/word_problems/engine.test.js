import { describe, expect, it } from "vitest";
import { generateTasks, makeProblem, stepOf } from "./engine.js";
import { SCENES, SCENE_IDS, plural, storyLines, ITEMS } from "./scenes.js";

const cards = SCENE_IDS.map(id => ({ id, conceptId: id }));
const mode = n => ({ type: `word_problem_step${n}`, params: { actions: { default: "mixed" } } });

describe("word_problems engine", () => {
  it("reads the step from the mode type", () => {
    expect(stepOf("word_problem_step3")).toBe(3);
    expect(stepOf("before_after")).toBe(1);
  });

  it("keeps every problem within 10 and inside the scene's places", () => {
    for (let n = 1; n <= 5; n++) {
      for (const t of generateTasks(mode(n), cards, 400, {})) {
        const S = SCENES[t.scene];
        expect(t.answer).toBe(t.op === "+" ? t.a + t.b : t.a - t.b);
        expect(t.answer).toBeGreaterThanOrEqual(1);
        expect(Math.max(t.a, t.answer)).toBeLessThanOrEqual(S.slots.length);
        if (S.transfer) expect(t.b).toBeLessThanOrEqual(S.slotsR.length);
        expect([t.a, t.b]).not.toContain(t.x);
        expect(t.step).toBe(n);
      }
    }
  });

  it("follows «Действия» and never repeats a scene in a row", () => {
    const add = generateTasks(mode(2), cards, 50, { actions: "add" });
    expect(add.every(t => t.op === "+")).toBe(true);
    const sub = generateTasks(mode(2), cards, 50, { actions: "subtract" });
    expect(sub.every(t => t.op === "−")).toBe(true);
    const mixed = generateTasks(mode(2), cards, 200, {});
    mixed.forEach((t, i) => { if (i) expect(t.scene).not.toBe(mixed[i - 1].scene); });
    mixed.forEach((t, i) => { if (i > 1) expect(t.op === mixed[i - 1].op && t.op === mixed[i - 2].op).toBe(false); });
  });

  it("gives step 5 mostly answers 1–4, where the word differs from the question's", () => {
    const tasks = Array.from({ length: 600 }, () => makeProblem("basket", Math.random() < 0.5 ? "+" : "−", 5));
    const small = tasks.filter(t => t.answer <= 4).length / tasks.length;
    expect(small).toBeGreaterThan(0.55);
  });
});

describe("word_problems story", () => {
  it("puts the two numbers into the text as tappable parts, plus the extra number from step 3", () => {
    const lines = storyLines({ scene: "basket", op: "−", a: 7, b: 2, x: 6, step: 3 });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContainEqual({ tok: "x", value: 6 });
    expect(lines[1]).toEqual(["В корзине было ", { tok: "a", value: 7 }, " груш."]);
    expect(lines[2]).toEqual(["Маша взяла ", { tok: "b", value: 2 }, " груши."]);
  });

  it("agrees the noun with the number", () => {
    expect(plural(1, ITEMS.duck.unit)).toBe("утка");
    expect(plural(3, ITEMS.duck.unit)).toBe("утки");
    expect(plural(5, ITEMS.duck.unit)).toBe("уток");
    const one = storyLines({ scene: "stickers", op: "+", a: 2, b: 1, x: 7, step: 1 });
    expect(one[1]).toEqual(["Подруга дала ей ещё ", { tok: "b", value: 1 }, " наклейку."]);
  });

  it("has a cut-out sprite outline for every item", () => {
    for (const item of Object.values(ITEMS)) {
      expect(item.aspect).toBeGreaterThan(0.3);
      expect(item.sil).toMatch(/^M-?\d/);
    }
  });
});
