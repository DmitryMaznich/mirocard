import { shuffle } from "@/shared/utils/shuffle";
import { PRODUCT_FETCH, PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_NAME, PRODUCT_SORT, PRODUCT_WORD, productLanguage, readingGroups, sortRules } from "./modes";

// Kitchen ladder (docs/products-review-2026-12-03.md, «Продвинутая раскладка»): every step is its own
// board, places never move. Step 1 — two places, step 2 — plus the freezer, step 3 — inside the fridge.
export const kitchenSteps = {
  1: { scene: "kitchen", zones: ["fridge", "cupboard"], veiled: ["freezer"], perZone: 4 },
  2: { scene: "kitchen", zones: ["fridge", "freezer", "cupboard"], perZone: 3, total: 8 },
  3: { scene: "fridge", zones: ["door", "ready", "raw", "drawer"], perZone: 2 },
  // The whole kitchen: not every food goes into the fridge. The cupboard splits into a shelf for
  // grains and cans and a crate below for potatoes and onions; bread box and fruit bowl stand on the worktop.
  // `sometimes`: places with one or two foods of their own. They are in every second basket only, otherwise
  // bread and potatoes would come up in every single lesson and be learnt by heart.
  4: { scene: "kitchen", zones: ["fridge", "freezer", "cupboard", "dark", "breadbox", "fruitBowl"], sometimes: ["dark", "breadbox"], most: { fruitBowl: 2 }, perZone: 3, total: 10 },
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
  // The drawer on step 3 is labelled «Овощи»: berries and herbs would contradict the label.
  if (step === 3 && storage.shelf === "drawer" && product.group && product.group !== "vegetable") return null;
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
// The kitchen speaks of «апельсины», not of one orange: where that word is recorded, several of them are in the picture.
const forKitchen = (product, language) => {
  const shown = firstVariant(product);
  const { group } = shown.variant;
  return group && product.voice?.[language] ? { ...shown, variant: { ...shown.variant, image: group } } : shown;
};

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
  const required = [];
  for (const [zone, options] of byZone) {
    let mixed = shuffle(options);
    // More than half of the fridge foods are vegetables, berries and herbs, while the cupboard holds only packages.
    // One of them at most — or «loose goes into the fridge, packed into the cupboard» works as well as «cold».
    if (zone === "fridge") {
      const loose = mixed.find(item => isDrawerFood(item.product));
      mixed = mixed.filter(item => item === loose || !isDrawerFood(item.product));
    }
    if (board.sometimes?.includes(zone) && Math.random() < .5) {
      if (mixed.length) seed.push({ product: forKitchen(mixed[0].product, base.language), zone });
      continue;
    }
    required.push(zone);
    // A place with a single food (bread → bread box) keeps it for the basket instead.
    const rest = mixed.length > 1 ? mixed.slice(1) : mixed;
    if (mixed.length > 1) seed.push({ product: forKitchen(mixed[0].product, base.language), zone });
    basket.push(...rest.slice(0, board.most?.[zone] ?? board.perZone).map(item => ({ ...item, zone })));
  }
  const total = board.total ?? basket.length;
  const chosen = shuffle(basket).slice(0, total);
  // A trimmed basket must still visit every place it is meant to.
  for (const zone of required) {
    if (chosen.some(item => item.zone === zone)) continue;
    const missing = basket.find(item => item.zone === zone);
    const crowded = board.zones.map(other => chosen.filter(item => item.zone === other)).sort((a, b) => b.length - a.length)[0];
    if (missing && crowded.length > 1) chosen.splice(chosen.indexOf(crowded[0]), 1, missing);
  }
  const items = shuffle(chosen).map(({ product, zone }) => ({ product: forKitchen(product, base.language), zone }));
  return items.map(({ product, zone }, index) => ({
    ...base, step, scene: board.scene, product, correct: zone,
    zones: board.zones, veiled: board.veiled ?? [], seed, placed: items.slice(0, index).map(({ product: placed, zone: at }) => ({ product: placed, zone: at })),
    // what is still in the bag after this purchase (drawn sticking out of it)
    inBag: items.slice(index + 1).map(item => item.product),
  }));
}

// «Достань»: the foods already stand in their places (cards marked `fetch` by the deck builder), the child finds the one
// asked for. `shelf` foods of a place and, in the fridge, `loose` ones for the crisper; two boards in a lesson, `ask` foods from each.
// Taken foods come back for the next request, so the choice never shrinks to the last one left.
export const fetchSteps = {
  1: { zones: ["fridge", "cupboard"], veiled: ["freezer"], shelf: { fridge: 2, cupboard: 2 }, ask: 4 },
  2: { zones: ["fridge", "freezer", "cupboard"], shelf: { fridge: 2, freezer: 2, cupboard: 2 }, ask: 5 },
  3: { zones: ["fridge", "freezer", "cupboard", "dark", "breadbox", "fruitBowl"], shelf: { fridge: 2, freezer: 2, cupboard: 2, dark: 1, breadbox: 1, fruitBowl: 2 }, ask: 5 },
};
export const fetchStep = (params = {}) => fetchSteps[params.fetchStep] ? Number(params.fetchStep) : 1;

// The request would fit both: the same word («горошек»), or one food is the other as well (ягоды — клубника).
const ambiguousPairs = [["peasCan", "peasFrozen"], ["peasCan", "mix"], ["peasFrozen", "mix"], ["corn", "mix"],
  ["berriesFrozen", "strawberry"], ["berriesFrozen", "raspberry"], ["salmon", "tuna"], ["salmon", "fishPatty"], ["tuna", "fishPatty"]];
const clash = (a, b) => ambiguousPairs.some(pair => pair.includes(a) && pair.includes(b));

function fetchTasks(cards, params, base) {
  const step = fetchStep(params);
  const { zones, veiled = [], shelf, ask } = fetchSteps[step];
  const seen = new Set();
  const asked = new Set();
  const boards = [0, 1].map(() => {
    const items = [];
    const add = (zone, count, fits) => {
      const options = shuffle(cards.filter(card => card.fetch && card.storage.place === zone && fits(card)));
      // foods of the first board come last: a crate or a bread box has nothing else to show
      options.sort((a, b) => seen.has(a.id) - seen.has(b.id));
      for (const product of options) {
        if (!count) break;
        if (items.some(item => clash(item.product.id, product.id))) continue;
        items.push({ product: forKitchen(product, base.language), zone });
        count--;
      }
    };
    for (const zone of zones) {
      add(zone, shelf[zone], card => zone !== "fridge" || !isDrawerFood(card));
      if (zone === "fridge") add(zone, 1, isDrawerFood);
    }
    items.forEach(({ product }) => seen.add(product.id));
    // different places first, then whatever is left
    const fresh = shuffle(items.filter(({ product }) => !asked.has(product.id)));
    const first = shuffle(zones).flatMap(zone => fresh.find(item => item.zone === zone) ?? []);
    const chosen = [...first, ...fresh.filter(item => !first.includes(item))].slice(0, ask);
    chosen.forEach(({ product }) => asked.add(product.id));
    return shuffle(chosen).map(({ product, zone }) => ({ ...base, step, scene: "kitchen", zones, veiled, items, product, zone, correct: product.id }));
  });
  return boards.flat();
}

const groupRules = {
  fruitVeg: ["fruit", "vegetable"],
  produce: ["fruit", "vegetable", "berry"],
  greens: ["vegetable", "greens"],
};

const originZones = ["milk", "meat", "fish"];
const packZones = ["fresh", "frozen", "canned"];
const packGroups = { fruit: "fresh", vegetable: "fresh", berry: "fresh", greens: "fresh", frozen: "frozen", shelfCans: "canned" };

function sortTrials(cards, rule) {
  const ordinaryZones = groupRules[rule];
  const zones = ordinaryZones ?? (rule === "origin" ? originZones : packZones);
  const trials = shuffle(cards.flatMap(product => {
    const correct = ordinaryZones ? product.group : rule === "origin" ? product.origin : packGroups[product.group];
    return zones.includes(correct) ? [{ product, correct, zones }] : [];
  }));
  // The same number from every group: with 16 fresh foods out of 26 «fresh» was the right answer by default.
  const count = Math.min(...zones.map(zone => trials.filter(trial => trial.correct === zone).length));
  return shuffle(zones.flatMap(zone => trials.filter(trial => trial.correct === zone).slice(0, count)));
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

// Pictures too alike to be told apart at a glance: never offered against each other.
const lookalikes = [["orange", "mandarin"], ["cucumber", "zucchini"]];
const alike = (a, b) => lookalikes.some(pair => pair.includes(a) && pair.includes(b));

function chosenVariant(product) {
  const options = product.variants;
  return { ...product, variant: options[Math.floor(Math.random() * options.length)] };
}

const examples = {
  fruit: "apple", vegetable: "cucumber", berry: "strawberry", greens: "parsley",
  milk: "milk", meat: "beef", fish: "salmon",
  fresh: "tomato", frozen: "peasFrozen", canned: "peasCan",
};

// The sample on a group's button is never the food being sorted — that would be matching two equal pictures.
function categoryExamples(cards, { zones, correct, product: target }, trials) {
  return Object.fromEntries(zones.map(zone => {
    const product = zone === correct && target.id === examples[zone]
      ? trials.find(trial => trial.correct === zone && trial.product.id !== target.id)?.product
      : cards.find(card => card.id === examples[zone]);
    return [zone, product ? { ...product, variant: product.variants[0] } : null];
  }));
}

function makeProductTasks(type, cards, params = {}) {
  const language = productLanguage(params);
  const base = { type, language, singleResponse: type !== PRODUCT_INTRO };
  if (type === PRODUCT_KITCHEN) return kitchenTasks(cards, params, base);
  if (type === PRODUCT_FETCH) return fetchTasks(cards, params, base);
  if (type === PRODUCT_SORT) {
    // A hidden rule («Из чего сделано») may still stand in saved settings.
    const rule = Object.hasOwn(sortRules, params.productRule) ? params.productRule : "fruitVeg";
    return sortTrials(cards, rule).map((trial, _index, trials) => ({
      ...base, ...trial, rule, support: params.productSupport !== "words",
      examples: categoryExamples(cards, trial, trials), product: chosenVariant(trial.product),
    }));
  }
  const pool = vocabularySet(cards, params.productSet ?? "starter", type === PRODUCT_WORD || type === PRODUCT_NAME);
  if (type === PRODUCT_INTRO) return pool.flatMap(product => product.variants.map(variant => ({ ...base, product: { ...product, variant } })));
  if (type === PRODUCT_NAME) return shuffle(pool.flatMap(product => product.variants.map(variant => ({ ...base, product: { ...product, variant } }))));
  const count = [2, 3, 4].includes(Number(params.productChoices)) ? Number(params.productChoices) : 2;
  return shuffle(pool.flatMap(product => product.variants.map(variant => {
    const target = { ...product, variant };
    const distractors = shuffle(pool.filter(other => other.id !== product.id && !alike(other.id, product.id))).slice(0, count - 1).map(chosenVariant);
    return { ...base, product: target, correct: product.id, choices: shuffle([target, ...distractors]),
      pictureChoice: type === PRODUCT_FIND,
      labelSupport: type === PRODUCT_FIND && needsName.has(product.id),
      cue: params.productCue === "read" ? "read" : "listen" };
  })));
}

export function generateProductTasks(type, cards, params = {}) {
  return makeProductTasks(type, cards, params).map(task => ({ ...task, conceptId: task.product.id }));
}
