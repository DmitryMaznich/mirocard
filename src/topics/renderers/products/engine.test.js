import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionState, handleAdvance, handleAnswer, handleInPlaceIncorrect } from "@/features/session/sessionEngine";
import { generateProductTasks } from "./engine";
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, PRODUCT_WORD, productsModes } from "./modes";

let cards;

beforeAll(async () => {
  const zip = await JSZip.loadAsync(await readFile("public/decks/products_basic_v1.0.0.zip"));
  const deck = JSON.parse(await zip.file("deck.json").async("string"));
  cards = deck.cards;
  for (const card of cards) {
    for (const image of card.variants) expect(zip.file(image.image)).toBeTruthy();
    for (const audio of Object.values(card.audio)) expect(zip.file(audio)).toBeTruthy();
  }
});

describe("products deck", () => {
  it("uses the same image and label geometry across all three lesson languages", () => {
    const make = productLanguage => generateProductTasks(PRODUCT_INTRO, cards, { productSet: "labels", productLanguage });
    const english = make("en");
    const russian = make("ru");
    expect(english).toHaveLength(6);
    expect(english.map(task => task.product.variant)).toEqual(russian.map(task => task.product.variant));
    expect(english.map(task => task.language)).toEqual(Array(6).fill("en"));
    expect(english.every(task => task.product.variant.label && task.product.audio.en !== task.product.audio.ru)).toBe(true);
  });

  it("uses different photograph variants without offering the same word twice", () => {
    for (const type of [PRODUCT_FIND, PRODUCT_WORD]) {
      const tasks = generateProductTasks(type, cards, { productSet: "labels" });
      expect(tasks).toHaveLength(6);
      for (const task of tasks) {
        expect(new Set(task.choices.map(card => card.id)).size).toBe(3);
        expect(task.choices.filter(card => card.id === task.correct)).toEqual([task.product]);
      }
    }
  });

  it.each(["fruitVeg", "produce", "greens", "origin", "pack"])("produces usable sorting trials for %s", productRule => {
    const tasks = generateProductTasks(PRODUCT_SORT, cards, { productRule });
    expect(tasks.length).toBeGreaterThan(5);
    expect(new Set(tasks.map(task => task.correct))).toEqual(new Set(tasks[0].zones));
    expect(tasks.every(task => task.zones.includes(task.correct))).toBe(true);
  });

  it.each(["storage", "shelves"])("only rewards a completed basket on the %s board", productBoard => {
    const mode = productsModes.find(candidate => candidate.type === PRODUCT_KITCHEN);
    const tasks = generateProductTasks(PRODUCT_KITCHEN, cards, { productBoard });
    let state = createSessionState(tasks, mode, "test-student", "products_basic", "1.0.0", [], null, true);
    expect(tasks).toHaveLength(6);
    state = handleInPlaceIncorrect(state, tasks[0].product.id, tasks[0].product.id);
    expect(handleAdvance(state).taskIndex).toBe(0);
    for (const [index, task] of tasks.entries()) {
      expect(task.placed).toHaveLength(index);
      state = handleAnswer(state, true, task.product.id, task.product.id);
      expect(state.rewardEarnedCount).toBe(0);
      state = handleAdvance(state);
    }
    expect(state.status).toBe("deck_exhausted");
    expect(state.rewardEarnedCount).toBe(1);
    expect(state.correctCount).toBe(6);
  });
});
