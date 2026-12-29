import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionState, handleAdvance, handleAnswer, handleInPlaceIncorrect } from "@/features/session/sessionEngine";
import { generateProductTasks } from "./engine";
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, PRODUCT_WORD, groups, readingGroups, productsModes } from "./modes";

let cards;

beforeAll(async () => {
  const { meta } = JSON.parse(await readFile("tools/products_basic/topic.json", "utf8"));
  const zip = await JSZip.loadAsync(await readFile(`public/decks/products_basic_v${meta.version}.zip`));
  const deck = JSON.parse(await zip.file("deck.json").async("string"));
  cards = deck.cards;
  for (const card of cards) {
    for (const image of card.variants) expect(zip.file(image.image)).toBeTruthy();
    for (const audio of Object.values(card.audio)) expect(zip.file(audio)).toBeTruthy();
  }
  for (const scene of ["kitchen-room", "freezer-closed", "bag-front"]) expect(zip.file(`media/scenes/${scene}.webp`)).toBeTruthy();
  expect(deck.modes).toEqual(productsModes);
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
      const tasks = generateProductTasks(type, cards, { productSet: "fruit", productChoices: "3" });
      expect(tasks).toHaveLength(10);
      for (const task of tasks) {
        expect(new Set(task.choices.map(card => card.id)).size).toBe(3);
        expect(task.choices.filter(card => card.id === task.correct)).toEqual([task.product]);
      }
    }
  });

  it("starts with a small familiar set and two choices", () => {
    const starter = new Set(generateProductTasks(PRODUCT_INTRO, cards).map(task => task.product.id));
    expect(starter.size).toBe(7);
    expect(starter.has("eggs")).toBe(true);
    const tasks = generateProductTasks(PRODUCT_FIND, cards);
    expect(tasks.every(task => task.choices.length === 2 && task.cue === "listen")).toBe(true);
  });

  it("separates reading from listening and records the product concept", () => {
    const tasks = generateProductTasks(PRODUCT_FIND, cards, { productCue: "read" });
    expect(tasks.every(task => task.cue === "read" && task.conceptId === task.product.id)).toBe(true);
  });

  it("does not ask readers to infer the contents of opaque packaging, including old saved sets", () => {
    for (const productSet of Object.keys(groups)) {
      const tasks = generateProductTasks(PRODUCT_WORD, cards, { productSet });
      expect(tasks.length).toBeGreaterThan(1);
      expect(tasks.every(task => task.choices.every(card => !["milk", "kefir", "yogurt", "yogurtCup", "beef", "patty", "fishPatty", "tuna"].includes(card.id)))).toBe(true);
      if (!Object.hasOwn(readingGroups, productSet)) {
        expect(new Set(tasks.map(task => task.product.id))).toEqual(new Set(["apple", "banana", "cucumber", "bread", "cheese", "eggs"]));
      }
    }
    expect(generateProductTasks(PRODUCT_WORD, cards, { productSet: "pantry" }).some(task => task.product.id === "rice")).toBe(true);
  });

  it("never duplicates an answer at any offered choice count or language", () => {
    for (const productChoices of ["2", "3", "4"]) for (const productLanguage of ["ru", "sl", "en"]) {
      const tasks = generateProductTasks(PRODUCT_FIND, cards, { productChoices, productLanguage });
      for (const task of tasks) {
        expect(task.choices).toHaveLength(Number(productChoices));
        expect(new Set(task.choices.map(card => card.id)).size).toBe(Number(productChoices));
        expect(task.choices.some(card => card.id === task.correct)).toBe(true);
      }
    }
  });

  it.each(["fruitVeg", "produce", "greens", "pack"])("produces usable sorting trials for %s", productRule => {
    const tasks = generateProductTasks(PRODUCT_SORT, cards, { productRule });
    expect(tasks.length).toBeGreaterThan(5);
    expect(new Set(tasks.map(task => task.correct))).toEqual(new Set(tasks[0].zones));
    expect(tasks.every(task => task.zones.includes(task.correct))).toBe(true);
    expect(tasks.every(task => task.zones.every(zone => task.examples[zone]))).toBe(true);
    // equal groups; the sample is never the food being sorted
    expect(new Set(tasks[0].zones.map(zone => tasks.filter(task => task.correct === zone).length)).size).toBe(1);
    expect(tasks.every(task => task.examples[task.correct].id !== task.product.id)).toBe(true);
  });

  it("hides «Из чего сделано», also in saved settings", () => {
    const rule = productsModes.find(mode => mode.id === PRODUCT_SORT).params.productRule;
    expect(rule.values).not.toContain("origin");
    expect(generateProductTasks(PRODUCT_SORT, cards, { productRule: "origin" })[0].rule).toBe("fruitVeg");
  });

  it("never offers an orange against a mandarin or a cucumber against a zucchini", () => {
    for (const [productSet, pair] of [["fruit", ["orange", "mandarin"]], ["vegetable", ["cucumber", "zucchini"]]]) {
      for (let round = 0; round < 20; round++) for (const task of generateProductTasks(PRODUCT_FIND, cards, { productSet, productChoices: "4" })) {
        if (pair.includes(task.correct)) expect(task.choices.filter(card => pair.includes(card.id))).toHaveLength(1);
      }
    }
  });

  it("no food comes up in every basket, loose fridge foods do not outweigh the packed ones", () => {
    for (const kitchenStep of ["1", "2", "3", "4"]) {
      const baskets = Array.from({ length: 60 }, () => generateProductTasks(PRODUCT_KITCHEN, cards, { kitchenStep }));
      for (const card of cards) expect(baskets.every(tasks => tasks.some(task => task.product.id === card.id)), card.id).toBe(false);
      for (const tasks of baskets) {
        const all = [...tasks[0].seed.map(item => item.product), ...tasks.map(task => task.product)];
        const loose = all.filter(product => product.storage.shelf === "drawer");
        if (kitchenStep === "3") expect(loose.every(product => product.group === "vegetable")).toBe(true);
        else expect(loose.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("does not teach an alternating category pattern instead of sorting", () => {
    const rounds = Array.from({ length: 10 }, () => generateProductTasks(PRODUCT_SORT, cards));
    expect(rounds.some(tasks => tasks.some((task, index) => index > 0 && task.correct === tasks[index - 1].correct))).toBe(true);
    const faded = generateProductTasks(PRODUCT_SORT, cards, { productSupport: "words" });
    expect(faded.every(task => !task.support)).toBe(true);
  });

  it("has a recorded phrase for every answer of every basket", async () => {
    const { meta } = JSON.parse(await readFile("tools/products_basic/topic.json", "utf8"));
    const zip = await JSZip.loadAsync(await readFile(`public/decks/products_basic_v${meta.version}.zip`));
    for (const card of JSON.parse(await zip.file("deck.json").async("string")).cards) {
      const places = ["fridge", "freezer", "cupboard", "dark", "breadbox", "fruitBowl"];
      const { place, shelf, ambiguous } = card.storage;
      if (ambiguous || !places.includes(place)) { expect(card.voice, card.id).toBeUndefined(); continue; }
      const { name, questions, places: spoken } = card.voice.ru;
      const zones = [place, ...(shelf && (shelf !== "drawer" || card.group === "vegetable") ? [shelf] : [])];
      expect(Object.keys(spoken).sort(), card.id).toEqual(zones.sort());
      for (const { answer, rule, seconds } of Object.values(spoken)) {
        expect(seconds).toBeGreaterThan(.8);
        for (const file of [name, ...questions, answer, rule]) expect(zip.file(file), file).toBeTruthy();
      }
    }
  });
  it("shows several pieces in the kitchen where the word is plural, and one piece where the word itself is learnt", async () => {
    const { meta } = JSON.parse(await readFile("tools/products_basic/topic.json", "utf8"));
    const zip = await JSZip.loadAsync(await readFile(`public/decks/products_basic_v${meta.version}.zip`));
    const { cards: built } = JSON.parse(await zip.file("deck.json").async("string"));
    const orange = built.find(card => card.id === "orange");
    expect(orange.voice.ru.word).toBe("Апельсины");
    for (const card of built) if (card.variants[0].group) expect(zip.file(card.variants[0].group), card.id).toBeTruthy();
    const pictures = (type, params, id = "orange") => new Set(Array.from({ length: 40 }, () => generateProductTasks(type, built, params)).flat()
      .flatMap(task => [task.product, ...(task.seed ?? []).map(item => item.product)]).filter(product => product.id === id).map(product => product.variant.image));
    expect([...pictures(PRODUCT_KITCHEN, { kitchenStep: "4", productLanguage: "ru" })]).toEqual(["media/groups/orange.webp"]);
    expect([...pictures(PRODUCT_KITCHEN, { kitchenStep: "4", productLanguage: "sl" })]).toEqual(["media/orange.webp"]);
    expect([...pictures(PRODUCT_INTRO, { productLanguage: "ru" }, "apple")]).toEqual(["media/apple.webp"]);
  });
  it("knows where every food is kept", () => {
    for (const card of cards) expect(card.storage, card.id).toBeTruthy();
    const ambiguous = cards.filter(card => card.storage.ambiguous).map(card => card.id);
    expect(ambiguous.sort()).toEqual(["basil", "grape", "tomato"]);
  });

  it.each([
    [1, ["fridge", "cupboard"], 8],
    [2, ["fridge", "freezer", "cupboard"], 8],
    [3, ["door", "ready", "raw", "drawer"], 7],
    [4, ["fridge", "freezer", "cupboard", "dark", "breadbox", "fruitBowl"], 10],
  ])("step %i: a fresh basket for every place, every food in its own place", (kitchenStep, zones, count) => {
    const byId = new Map(cards.map(card => [card.id, card]));
    const baskets = Array.from({ length: 6 }, () => generateProductTasks(PRODUCT_KITCHEN, cards, { kitchenStep: String(kitchenStep) }));
    for (const tasks of baskets) {
      expect(tasks).toHaveLength(count);
      expect(new Set(tasks.map(task => task.product.id)).size).toBe(count);
      const always = zones.filter(zone => !["dark", "breadbox"].includes(zone));
      expect([...new Set(tasks.map(task => task.correct))]).toEqual(expect.arrayContaining(always));
      for (const task of tasks) {
        const { storage } = byId.get(task.product.id);
        expect(storage.ambiguous).toBeFalsy();
        expect(kitchenStep === 3 ? storage.shelf : storage.place).toBe(task.correct);
        expect(task.zones).toEqual(zones);
      }
      // One food stands in every place from the start (bread — unless it is in the basket); it is never also in the basket.
      const seed = tasks[0].seed;
      expect(seed.map(item => item.zone).filter(zone => zone !== "breadbox")).toEqual(zones.filter(zone => zone !== "breadbox"));
      expect(seed.some(item => tasks.some(task => task.product.id === item.product.id))).toBe(false);
    }
    expect(new Set(baskets.map(tasks => tasks.map(task => task.product.id).sort().join())).size).toBeGreaterThan(1);
    if (kitchenStep === 1) expect(baskets[0][0].veiled).toEqual(["freezer"]);
  });

  it("reads the board of a deck ≤ 1.1.x link and works without storage data", () => {
    expect(generateProductTasks(PRODUCT_KITCHEN, cards, { productBoard: "shelves" })[0].step).toBe(3);
    expect(generateProductTasks(PRODUCT_KITCHEN, cards, { productBoard: "storage" })[0].step).toBe(2);
    expect(generateProductTasks(PRODUCT_KITCHEN, cards, {})[0].step).toBe(1);
    const old = cards.map(({ storage: _storage, ...card }) => card);
    const tasks = generateProductTasks(PRODUCT_KITCHEN, old, { kitchenStep: "2" });
    expect(tasks.length).toBeGreaterThan(3);
    expect(new Set(tasks.map(task => task.correct))).toEqual(new Set(["fridge", "freezer", "cupboard"]));
  });

  it("only rewards a completed basket", () => {
    const mode = productsModes.find(candidate => candidate.type === PRODUCT_KITCHEN);
    const tasks = generateProductTasks(PRODUCT_KITCHEN, cards, { kitchenStep: "2" });
    let state = createSessionState(tasks, mode, "test-student", "products_basic", "1.0.0", [], null, true);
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
    expect(state.correctCount).toBe(tasks.length);
    expect(state.statistics.concepts[tasks[0].product.id].total).toBe(1);
  });
});
