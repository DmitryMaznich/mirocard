export const PRODUCTS_TOPIC = "products_basic";
export const PRODUCT_INTRO = "products_intro";
export const PRODUCT_FIND = "products_find";
export const PRODUCT_WORD = "products_word";
export const PRODUCT_SORT = "products_sort";
export const PRODUCT_KITCHEN = "products_kitchen";

const productModes = new Set([PRODUCT_INTRO, PRODUCT_FIND, PRODUCT_WORD, PRODUCT_SORT, PRODUCT_KITCHEN]);
export const isProductsMode = (mode) => productModes.has(mode);

export const groups = {
  fruit: ["Фрукты", "Sadje", "Fruit"],
  vegetable: ["Овощи", "Zelenjava", "Vegetables"],
  berry: ["Ягоды", "Jagodičevje", "Berries"],
  greens: ["Зелень", "Zelišča", "Herbs"],
  produce: ["Фрукты, овощи, ягоды и зелень", "Sadje, zelenjava, jagodičevje in zelišča", "Fruit, vegetables, berries and herbs"],
  labels: ["Молоко, кефир, йогурт", "Mleko, kefir in jogurt", "Milk, kefir and yogurt"],
  dairy: ["Молочные продукты", "Mlečni izdelki", "Dairy"],
  pantry: ["Бакалея и хлеб", "Osnovna živila in kruh", "Pantry staples and bread"],
  shelfCans: ["Консервы", "Konzerve", "Canned foods"],
  frozen: ["Заморозка и полуфабрикаты", "Zamrznjena in predpripravljena živila", "Frozen and prepared foods"],
  proteins: ["Мясо, рыба и яйца", "Meso, ribe in jajca", "Meat, fish and eggs"],
};

export const sortRules = {
  fruitVeg: ["Фрукты и овощи", "Sadje in zelenjava", "Fruit and vegetables"],
  produce: ["Фрукты, овощи и ягоды", "Sadje, zelenjava in jagodičevje", "Fruit, vegetables and berries"],
  greens: ["Овощи и зелень", "Zelenjava in zelišča", "Vegetables and herbs"],
  origin: ["Из чего сделано", "Iz česa je narejeno", "What it is made from"],
  pack: ["Свежие, замороженные и консервированные", "Sveža, zamrznjena in konzervirana živila", "Fresh, frozen and canned"],
};

export const kitchenBoards = {
  storage: ["Холодильник, морозилка и шкаф", "Hladilnik, zamrzovalnik in omara", "Fridge, freezer and cupboard"],
  shelves: ["Полки холодильника", "Police v hladilniku", "Fridge shelves"],
};

const languages = { ru: 0, sl: 1, en: 2 };
export const productsText = (values, language) => values[languages[language] ?? 0];
export const localize = (values) => Object.fromEntries(Object.keys(languages).map(language => [language, productsText(values, language)]));

export function productLanguage(params) {
  return Object.hasOwn(languages, params?.productLanguage) ? params.productLanguage : "ru";
}

function select(label, options, initial) {
  return {
    type: "enum",
    label: localize(label),
    values: Object.keys(options),
    default: initial,
    labels: Object.fromEntries(Object.keys(languages).map(language => [
      language,
      Object.fromEntries(Object.entries(options).map(([id, name]) => [id, productsText(name, language)])),
    ])),
  };
}

const languageParam = select(["Язык карточек", "Jezik kartic", "Card language"], {
  ru: ["Русский", "Русский", "Русский"], sl: ["Slovenščina", "Slovenščina", "Slovenščina"], en: ["English", "English", "English"],
}, "ru");

const setParam = select(["Набор карточек", "Komplet kartic", "Card set"], groups, "fruit");

function mode(id, title, icon, params, extra = {}) {
  return {
    id, type: id, evaluation: "auto", loop: true, hideConceptPicker: true, paramsScope: "mode",
    ui: { title: localize(title), icon: `media/icons/${icon}.svg` },
    params: { ...params, productLanguage: languageParam },
    ...extra,
  };
}

export const productsModes = [
  mode(PRODUCT_INTRO, ["Знакомство", "Spoznavanje", "Get to know"], "flashcards_intro", { productSet: setParam }, { evaluation: "none" }),
  mode(PRODUCT_FIND, ["Найди картинку", "Poišči sliko", "Find the picture"], "flashcards_find_n", { productSet: setParam }),
  mode(PRODUCT_WORD, ["Найди слово", "Poišči besedo", "Find the word"], "flashcards_choose_word", { productSet: setParam }),
  mode(PRODUCT_SORT, ["Сортировка", "Razvrščanje", "Sorting"], "clothes_sort", {
    productRule: select(["Что сортируем", "Kaj razvrščamo", "Sorting rule"], sortRules, "fruitVeg"),
  }, { reshuffleOnLoop: true }),
  mode(PRODUCT_KITCHEN, ["Разложи покупки", "Pospravi živila", "Put the groceries away"], "products_kitchen", {
    productBoard: select(["Набор покупок", "Komplet živil", "Groceries"], kitchenBoards, "storage"),
  }, { loop: false, finite: true, rewardOnCompletion: true }),
];
