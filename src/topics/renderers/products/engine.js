import { shuffle } from "@/shared/utils/shuffle";
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, PRODUCT_WORD, productLanguage, readingGroups } from "./modes";

// Kitchen ladder (docs/products-review-2026-12-03.md, «Продвинутая раскладка»): every step is its own
// board, places never move. Step 1 — two places, step 2 — plus the freezer, step 3 — inside the fridge.
export const kitchenSteps = {
// Basket sizes doubled on the owner's request (2026-12-04): 16 purchases (step 3 — 14, few door and raw foods).
  1: { scene: "kitchen", zones: ["fridge", "cupboard"], veiled: ["freezer"], perZone: 8 },
  2: { scene: "kitchen", zones: ["fridge", "freezer", "cupboard"], perZone: 6, total: 16 },
  3: { scene: "fridge", zones: ["door", "ready", "raw", "drawer"], perZone: 6 },
  // The whole kitchen: not every food goes into the fridge. The cupboard splits into a shelf for
  // grains and cans and a crate below for potatoes and onions; bread box and fruit bowl stand on the worktop.
  4: { scene: "kitchen", zones: ["fridge", "freezer", "cupboard", "dark", "breadbox", "fruitBowl"], perZone: 5, total: 20 },
};
export const storageZones = Object.fromEntries(Object.entries(kitchenSteps).map(([step, { zones }]) => [step, zones]));

export function kitchenStep(params = {}) {
  const step = Number(params.kitchenStep);
  if (kitchenSteps[step]) return step;
  // Deck ≤ 1.1.x stored the board instead of the step.
  return params.productBoard === "shelves" ? 3 : params.productBoard === "storage" ? 2 : 1;
}

// Where a card belongs on a board, read from `card.storage` (topic.json): `place`, and inside the fridge
// `shelf`. Ambiguous foods (tomatoes, grapes, basil), a fridge food with no shelf of its own (eggs: door
// or shelf depends on the fridge) and places a board does not have never get into its basket.
function zoneOn(product, step) {
  const storage = product.storage;
  if (!storage || storage.ambiguous) return null;
  const zone = step === 3 ? storage.place === "fridge" && storage.shelf : storage.place;
  return kitchenSteps[step].zones.includes(zone) ? zone : null;
}

// In the whole fridge vegetables and berries go into the crisper drawers (Kitchen.jsx).
export const isDrawerFood = product => product.storage?.shelf === "drawer";

// Decks before 1.2.0 have no `storage`: the fixed baskets of 1.1.x.
const legacyStorage = {
  kefir: { place: "fridge", shelf: "door" }, cheese: { place: "fridge", shelf: "ready" }, eggs: { place: "fridge" },
  yogurtCup: { place: "fridge", shelf: "ready" }, beef: { place: "fridge", shelf: "raw" }, salmon: { place: "fridge", shelf: "raw" },
  broccoli: { place: "fridge", shelf: "drawer" }, cucumber: { place: "fridge", shelf: "drawer" }, milk: { place: "fridge", shelf: "door" },
  peasFrozen: { place: "freezer" }, dumplings: { place: "freezer" }, peasCan: { place: "cupboard" }, rice: { place: "cupboard" },
};
const withStorage = cards => cards.some(card => card.storage) ? cards
  : cards.map(card => legacyStorage[card.id] ? { ...card, storage: legacyStorage[card.id] } : card);

const firstVariant = product => ({ ...product, variant: product.variants[0] });

function kitchenTasks(cards, params, base) {
  const step = kitchenStep(params);
  const board = kitchenSteps[step];
  const byZone = new Map(board.zones.map(zone => [zone, []]));
  for (const product of withStorage(cards)) {
    const zone = zoneOn(product, step);
    if (zone) byZone.get(zone).push({ product });
  }
  // One food already stands in (almost) every place: the board is a kitchen, not empty boxes, and
  // the first hint («look what is already there») has something to show.
  const seed = [];
  const basket = [];
  for (const [zone, options] of byZone) {
    // A place with a single food (bread → bread box) keeps it for the basket instead.
    const mixed = shuffle(options);
    const rest = mixed.length > 1 ? mixed.slice(1) : mixed;
    if (mixed.length > 1) seed.push({ product: firstVariant(mixed[0].product), zone });
    basket.push(...rest.slice(0, board.perZone).map(item => ({ ...item, zone })));
  }
  const total = board.total ?? basket.length;
  const chosen = shuffle(basket).slice(0, total);
  // A trimmed basket must still visit every place at least once.
  for (const zone of board.zones) {
    if (chosen.some(item => item.zone === zone)) continue;
    const missing = basket.find(item => item.zone === zone);
    const crowded = board.zones.map(other => chosen.filter(item => item.zone === other)).sort((a, b) => b.length - a.length)[0];
    if (missing && crowded.length > 1) chosen.splice(chosen.indexOf(crowded[0]), 1, missing);
  }
  const items = shuffle(chosen).map(({ product, zone }) => ({ product: firstVariant(product), zone }));
  return items.map(({ product, zone }, index) => ({
    ...base, step, scene: board.scene, product, correct: zone,
    zones: board.zones, veiled: board.veiled ?? [], seed, placed: items.slice(0, index).map(({ product: placed, zone: at }) => ({ product: placed, zone: at })),
    // what is still in the bag after this purchase (drawn sticking out of it)
    inBag: items.slice(index + 1).map(item => item.product),
  }));
}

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
  if (type === PRODUCT_KITCHEN) return kitchenTasks(cards, params, base);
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
