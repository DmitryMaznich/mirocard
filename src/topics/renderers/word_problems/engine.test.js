import { describe, expect, it } from "vitest";
import { generateTasks, makeProblem, settingsOf, stepOf } from "./engine.js";
import { SCENES, SCENE_IDS, plural, storyLines, ITEMS } from "./scenes.js";

const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const cards = SCENE_IDS.map(id => ({ id, conceptId: id }));
const mode = n => ({ type: `word_problem_step${n}`, params: { actions: { default: "mixed" } } });
const change = { type: "word_problem_change", params: { support: { default: "s1" }, actions: { default: "mixed" }, numbers: { default: "10" }, extra: { default: "off" }, answer: { default: "number" } } };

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
        expect(t.step).toBe(Math.min(n, 4));
        expect(t.word).toBe(n === 5);
      }
    }
  });

  it("one mode: difficulty comes from the settings", () => {
    expect(settingsOf(change, {})).toEqual({ step: 1, word: false, extra: false, max: 10 });
    expect(settingsOf(change, { support: "s4", answer: "word", extra: "on", numbers: "5" })).toEqual({ step: 4, word: true, extra: true, max: 5 });
    const five = generateTasks(change, cards, 400, { numbers: "5", support: "s3", extra: "on" });
    five.forEach(t => { expect(Math.max(t.a, t.answer)).toBeLessThanOrEqual(5); expect(t.answer).toBeGreaterThanOrEqual(1); expect(t.step).toBe(3); expect(t.extra).toBe(true); expect([t.a, t.b]).not.toContain(t.x); });
    expect(storyLines(five[0]).length).toBe(3);
    expect(storyLines(generateTasks(change, cards, 1, { support: "s4" })[0]).length).toBe(2);
  });

  it("reads the «Сложность» table (deck 0.4.0)", async () => {
    const topic = (await import("../../../../tools/word_problems/topic.json", { with: { type: "json" } })).default;
    const m = topic.modes[0];
    expect(settingsOf(m, {})).toEqual({ step: 1, word: false, extra: false, max: 5 });
    expect(settingsOf(m, { difficulty: { level: 3 } })).toEqual({ step: 2, word: false, extra: false, max: 10 });
    expect(settingsOf(m, { difficulty: { level: 5 } })).toEqual({ step: 4, word: true, extra: true, max: 10 });
    expect(settingsOf(m, { difficulty: { level: 2, on: ["ten", "word"] } })).toEqual({ step: 1, word: true, extra: false, max: 10 });
    generateTasks(m, cards, 200, { difficulty: { level: 1 } }).forEach(t => expect(Math.max(t.a, t.answer)).toBeLessThanOrEqual(5));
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
    expect(one[1]).toEqual(["Дима дал Ире ещё ", { tok: "b", value: 1 }, " наклейку."]);
  });

  it("has a cut-out sprite outline for every item", () => {
    for (const item of Object.values(ITEMS)) {
      expect(item.aspect).toBeGreaterThan(0.3);
      expect(item.sil).toMatch(/^M-?\d/);
    }
  });

  it("stickers: the two children never have equal piles (owner 2026-12-14)", () => {
    for (let i = 0; i < 400; i++) {
      const rand = mulberry(i + 1);
      for (const max of [5, 10]) {
        const p = makeProblem("stickers", "+", { max }, rand);
        expect(p.a).not.toBe(p.b);
        const m = makeProblem("stickers", "−", { max }, rand);
        expect(m.b).not.toBe(m.a - m.b);
      }
    }
  });
});

describe("the extra number (owner 2026-12-16: things in the same place, several per scene)", () => {
  it("is a believable fact of the scene, never a, b or the answer, first or second line", () => {
    const seen = new Set(), pos = new Set();
    for (let i = 0; i < 600; i++) {
      const scene = SCENE_IDS[i % SCENE_IDS.length];
      const t = makeProblem(scene, i % 2 ? "+" : "−", { step: 3, extra: true }, mulberry(i + 7));
      const [, lo, hi] = SCENES[scene].extras[t.xi];
      expect(t.x).toBeGreaterThanOrEqual(lo); expect(t.x).toBeLessThanOrEqual(hi);
      expect([t.a, t.b, t.answer]).not.toContain(t.x);
      const lines = storyLines(t).map(l => l.map(p => typeof p === "string" ? p : p.value).join(""));
      expect(lines.findIndex(l => l.includes(String(t.x)) && !l.includes("{"))).toBeGreaterThanOrEqual(0);
      seen.add(`${scene}:${t.xi}`); pos.add(t.xpos);
    }
    expect(seen.size).toBe(SCENE_IDS.reduce((n, s) => n + SCENES[s].extras.length, 0));
    expect([...pos].sort()).toEqual([0, 1]);
  });
});

describe("«Как изменилось?» and «Сколько всего?» (owner 2026-12-16)", () => {
  const delta = { type: "word_problem_delta", params: { actions: { default: "mixed" } } };
  const total = { type: "word_problem_total", params: {} };
  const words = l => l.map(p => typeof p === "string" ? p : `[${p.tok}:${p.value}]`).join("");

  it("delta: the change is unknown (x), «стало» is in the text and never 1", () => {
    const tasks = generateTasks(delta, cards, 600, {}, null, null, mulberry(7));
    for (const t of tasks) {
      const c = t.op === "+" ? t.a + t.b : t.a - t.b;
      expect(t.kind).toBe("delta");
      expect(t.answer).toBe(t.b);
      expect(c).toBeGreaterThanOrEqual(2);
      const text = storyLines(t).map(words).join(" ");
      // the equation was ± x = стало: «было» → a, «стало» → c, the change is not in the text
      expect(text).toContain(`[a:${t.a}]`);
      expect(text).toContain(`[c:${c}]`);
      expect(text.toLowerCase()).toContain("несколько");
      expect(text).not.toContain("[b:");
      expect(text).not.toContain("[ans:");
    }
    expect(new Set(tasks.map(t => t.scene)).size).toBe(SCENE_IDS.length);
    expect(new Set(tasks.map(t => t.op))).toEqual(new Set(["+", "−"]));
  });

  it("start: «было» is unknown (x), the change and «стало» are in the text", () => {
    const start = { type: "word_problem_start", params: { actions: { default: "mixed" } } };
    const tasks = generateTasks(start, cards, 400, {}, null, null, mulberry(5));
    for (const t of tasks) {
      const c = t.op === "+" ? t.a + t.b : t.a - t.b;
      expect(t.kind).toBe("start");
      expect(t.answer).toBe(t.a);
      expect(c).toBeGreaterThanOrEqual(2);
      const text = storyLines(t).map(words).join(" ");
      expect(text).toContain(`[b:${t.b}]`);
      expect(text).toContain(`[c:${c}]`);
      expect(text).not.toContain("[a:");
      expect(text.toLowerCase()).toContain("несколько");
    }
  });

  it("total: two groups that fit their places, only scenes with two places, only «+»", () => {
    const tasks = generateTasks(total, cards, 600, {}, null, null, mulberry(11));
    for (const t of tasks) {
      const S = SCENES[t.scene];
      expect(S.total).toBeTruthy();
      expect(t.op).toBe("+");
      expect(t.answer).toBe(t.a + t.b);
      expect(t.answer).toBeLessThanOrEqual(10);
      expect(t.a).toBeLessThanOrEqual(S.total.caps[0]);
      expect(t.b).toBeLessThanOrEqual(S.total.caps[1]);
      const text = storyLines(t).map(words).join(" ");
      expect(text).toContain(`[a:${t.a}]`);
      expect(text).toContain(`[b:${t.b}]`);
    }
    expect(new Set(tasks.map(t => t.scene))).toEqual(new Set(["branch", "pond", "stickers"]));
  });
});
