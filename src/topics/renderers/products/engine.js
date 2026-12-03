import { shuffle } from "@/shared/utils/shuffle";
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, PRODUCT_WORD, productLanguage, readingGroups } from "./modes";

export const storageZones = {
  storage: ["fridge", "freezer", "cupboard"],
  shelves: ["ready", "raw", "drawer"],
};

const baskets = {
  storage: [
    ["kefir", "fridge", "chilled"], ["peasFrozen", "freezer"],
    ["peasCan", "cupboard", "sealed"], ["cheese", "fridge"],
    ["dumplings", "freezer"], ["rice", "cupboard"], ["eggs", "fridge"],
  ],
  shelves: [
    ["yogurtCup", "ready"], ["beef", "raw", "rawSealed"], ["broccoli", "drawer"],
    ["cheese", "ready"], ["salmon", "raw", "rawSealed"], ["cucumber", "drawer"],
  ],
};

const groupRules = {
  fruitVeg: ["fruit", "vegetable"],
  produce: ["fruit", "vegetable", "berry"],
  greens: ["vegetable", "greens"],
};

const originZones = ["milk", "meat", "fish"];
const packZones = ["fresh", "frozen", "canned"];
const packGroups = { vegetable: "fresh", berry: "fresh", frozen: "frozen", shelfCans: "canned" };

function sortTrials(cards, rule) {
  const ordinaryZones = groupRules[rule];
  const zones = ordinaryZones ?? (rule === "origin" ? originZones : packZones);
  return shuffle(cards.flatMap(product => {
    const correct = ordinaryZones ? product.group : rule === "origin" ? product.origin : packGroups[product.group];
    return zones.includes(correct) ? [{ product, correct, zones }] : [];
  }));
}

const starterIds = ["apple", "banana", "cucumber", "bread", "cheese", "milk", "eggs"];
// These pictures do not establish the exact contents/species/ingredients.
// Transparent bags of rice and other visibly recognizable foods remain usable.
const needsName = new Set(["milk", "kefir", "yogurt", "yogurtCup", "butter", "cream", "curd",
  "flour", "beef", "patty", "sausage", "fishPatty", "tuna", "cutletsFrozen"]);
function vocabularySet(cards, set, reading) {
  if (reading && !Object.hasOwn(readingGroups, set)) set = "starter";
  if (reading) cards = cards.filter(product => !needsName.has(product.id));
  if (set === "starter") return cards.filter(({ id }) => starterIds.includes(id) && (!reading || id !== "milk"));
  if (set === "labels") return cards.filter(({ id }) => ["milk", "kefir", "yogurt"].includes(id));
  if (set === "produce") return cards.filter(({ group }) => ["fruit", "vegetable", "berry", "greens"].includes(group));
  return cards.filter(({ group }) => group === set);
}

function chosenVariant(product) {
  const options = product.variants;
  return { ...product, variant: options[Math.floor(Math.random() * options.length)] };
}

const examples = {
  fruit: "apple", vegetable: "cucumber", berry: "strawberry", greens: "parsley",
  milk: "milk", meat: "beef", fish: "salmon",
  fresh: "tomato", frozen: "peasFrozen", canned: "peasCan",
};

function categoryExamples(cards, zones) {
  return Object.fromEntries(zones.map(zone => {
    const product = cards.find(card => card.id === examples[zone]);
    return [zone, product ? { ...product, variant: product.variants[0] } : null];
  }));
}

function makeProductTasks(type, cards, params = {}) {
  const language = productLanguage(params);
  const base = { type, language, singleResponse: type !== PRODUCT_INTRO };
  if (type === PRODUCT_KITCHEN) {
    const board = params.productBoard === "shelves" ? "shelves" : "storage";
    const byId = new Map(cards.map(product => [product.id, product]));
    const items = shuffle(baskets[board].filter(([id]) => byId.has(id))).map(([id, zone, note]) => ({
      product: { ...byId.get(id), variant: byId.get(id).variants[0] }, zone, note,
    }));
    return items.map(({ product, zone, note }, index) => ({
      ...base, board, product, correct: zone, note, zones: storageZones[board], placed: items.slice(0, index),
    }));
  }
  if (type === PRODUCT_SORT) {
    const rule = Object.hasOwn(groupRules, params.productRule) || ["origin", "pack"].includes(params.productRule) ? params.productRule : "fruitVeg";
    return sortTrials(cards, rule).map(trial => ({
      ...base, ...trial, rule, support: params.productSupport !== "words",
      examples: categoryExamples(cards, trial.zones), product: chosenVariant(trial.product),
    }));
  }
  const pool = vocabularySet(cards, params.productSet ?? "starter", type === PRODUCT_WORD);
  if (type === PRODUCT_INTRO) return pool.flatMap(product => product.variants.map(variant => ({ ...base, product: { ...product, variant } })));
  const count = [2, 3, 4].includes(Number(params.productChoices)) ? Number(params.productChoices) : 2;
  return shuffle(pool.flatMap(product => product.variants.map(variant => {
    const target = { ...product, variant };
    const distractors = shuffle(pool.filter(other => other.id !== product.id)).slice(0, count - 1).map(chosenVariant);
    return { ...base, product: target, correct: product.id, choices: shuffle([target, ...distractors]),
      pictureChoice: type === PRODUCT_FIND,
      labelSupport: type === PRODUCT_FIND && needsName.has(product.id),
      cue: params.productCue === "read" ? "read" : "listen" };
  })));
}

export function generateProductTasks(type, cards, params = {}) {
  return makeProductTasks(type, cards, params).map(task => ({ ...task, conceptId: task.product.id }));
}
