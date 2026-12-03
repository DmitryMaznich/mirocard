import { shuffle } from "@/shared/utils/shuffle";
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, productLanguage } from "./modes";

export const storageZones = {
  storage: ["fridge", "freezer", "cupboard"],
  shelves: ["ready", "raw", "drawer"],
};

const baskets = {
  storage: [
    ["kefir", "fridge", "chilled"], ["peasFrozen", "freezer"],
    ["peasCan", "cupboard", "sealed"], ["cheese", "fridge"],
    ["dumplings", "freezer"], ["rice", "cupboard"],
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
  const buckets = zones.map(zone => shuffle(cards.filter(product => {
    if (ordinaryZones) return product.group === zone;
    return (rule === "origin" ? product.origin : packGroups[product.group]) === zone;
  })));
  const trials = [];
  while (buckets.some(bucket => bucket.length)) {
    for (const [index, bucket] of buckets.entries()) {
      if (bucket.length) trials.push({ product: bucket.pop(), correct: zones[index], zones });
    }
  }
  return trials;
}

function vocabularySet(cards, set) {
  if (set === "labels") return cards.filter(({ id }) => ["milk", "kefir", "yogurt"].includes(id));
  if (set === "produce") return cards.filter(({ group }) => ["fruit", "vegetable", "berry", "greens"].includes(group));
  return cards.filter(({ group }) => group === set);
}

function chosenVariant(product) {
  const options = product.variants;
  return { ...product, variant: options[Math.floor(Math.random() * options.length)] };
}

export function generateProductTasks(type, cards, params = {}) {
  const language = productLanguage(params);
  const base = { type, language, singleResponse: type !== PRODUCT_INTRO };
  if (type === PRODUCT_KITCHEN) {
    const board = params.productBoard === "shelves" ? "shelves" : "storage";
    const byId = new Map(cards.map(product => [product.id, product]));
    const items = baskets[board].filter(([id]) => byId.has(id)).map(([id, zone, note]) => ({
      product: { ...byId.get(id), variant: byId.get(id).variants[0] }, zone, note,
    }));
    return items.map(({ product, zone, note }, index) => ({
      ...base, board, product, correct: zone, note, zones: storageZones[board], placed: items.slice(0, index),
    }));
  }
  if (type === PRODUCT_SORT) {
    const rule = Object.hasOwn(groupRules, params.productRule) || ["origin", "pack"].includes(params.productRule) ? params.productRule : "fruitVeg";
    return sortTrials(cards, rule).map(trial => ({ ...base, ...trial, product: chosenVariant(trial.product) }));
  }
  const pool = vocabularySet(cards, params.productSet ?? "fruit");
  if (type === PRODUCT_INTRO) return pool.flatMap(product => product.variants.map(variant => ({ ...base, product: { ...product, variant } })));
  return shuffle(pool).flatMap(product => product.variants.map(variant => {
    const target = { ...product, variant };
    const distractors = shuffle(pool.filter(other => other.id !== product.id)).slice(0, 2).map(chosenVariant);
    return { ...base, product: target, correct: product.id, choices: shuffle([target, ...distractors]), pictureChoice: type === PRODUCT_FIND };
  }));
}
