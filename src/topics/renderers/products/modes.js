export const PRODUCTS_TOPIC = "products_basic";
export const PRODUCT_INTRO = "products_intro";
export const PRODUCT_FIND = "products_find";
export const PRODUCT_WORD = "products_word";
export const PRODUCT_SORT = "products_sort";
export const PRODUCT_KITCHEN = "products_kitchen";
export const PRODUCT_FETCH = "products_fetch";
export const PRODUCT_NAME = "products_name";

const productModes = new Set([PRODUCT_INTRO, PRODUCT_FIND, PRODUCT_WORD, PRODUCT_SORT, PRODUCT_KITCHEN, PRODUCT_FETCH, PRODUCT_NAME]);
export const isProductsMode = (mode) => productModes.has(mode);
// Played on the picture of the kitchen: a finite lesson, the reward for all of it, the renderer decides how long an answer stays.
export const isKitchenMode = (mode) => mode === PRODUCT_KITCHEN || mode === PRODUCT_FETCH;

export const groups = {
  starter: ["Знакомые продукты", "Znana živila", "Familiar foods"],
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
  // «Из чего сделано» (origin) is hidden since 1.3.0 (owner, 2026-12-28) until every group has at least four foods —
  // now fish has two. Bring it back: origin: ["Из чего сделано", "Iz česa je narejeno", "What it is made from"],
  pack: ["Свежие, замороженные и консервированные", "Sveža, zamrznjena in konzervirana živila", "Fresh, frozen and canned"],
};

export const kitchenStepNames = {
  1: ["1 · Холодильник и шкаф", "1 · Hladilnik in omara", "1 · Fridge and cupboard"],
  2: ["2 · Холодильник, морозилка и шкаф", "2 · Hladilnik, zamrzovalnik in omara", "2 · Fridge, freezer and cupboard"],
  3: ["3 · Внутри холодильника", "3 · V hladilniku", "3 · Inside the fridge"],
  4: ["4 · Вся кухня", "4 · Vsa kuhinja", "4 · The whole kitchen"],
};

export const fetchStepNames = {
  1: ["1 · Холодильник и шкаф", "1 · Hladilnik in omara", "1 · Fridge and cupboard"],
  2: ["2 · Холодильник, морозилка и шкаф", "2 · Hladilnik, zamrzovalnik in omara", "2 · Fridge, freezer and cupboard"],
  3: ["3 · Вся кухня", "3 · Vsa kuhinja", "3 · The whole kitchen"],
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

const setParam = select(["Набор карточек", "Komplet kartic", "Card set"], groups, "starter");
// Opaque, unlabelled packaging cannot establish what is inside it. Reading
// comprehension uses recognizable objects; label reading is a separate skill.
export const readingGroups = Object.fromEntries(Object.entries(groups).filter(([id]) =>
  !["labels", "dairy"].includes(id)));
const choicesParam = select(["Вариантов ответа", "Število odgovorov", "Answer choices"], {
  2: ["2", "2", "2"], 3: ["3", "3", "3"], 4: ["4", "4", "4"],
}, "2");

const instructions = {
  [PRODUCT_FIND]: ["Послушай название или прочитай слово и покажи продукт.", "Poslušaj ime ali preberi besedo in pokaži živilo.", "Listen to the name or read the word and find the food."],
  [PRODUCT_WORD]: ["Рассмотри продукт и выбери его название.", "Oglej si živilo in izberi njegovo ime.", "Look at the food and choose its name."],
  [PRODUCT_SORT]: ["Рассмотри продукт. Выбери подходящую группу.", "Oglej si živilo. Izberi ustrezno skupino.", "Look at the food. Choose its group."],
  [PRODUCT_FETCH]: ["Послушай, какой продукт нужен. Найди его на кухне и нажми на него.", "Poslušaj, katero živilo potrebujemo. Poišči ga v kuhinji in ga tapni.", "Listen for the food. Find it in the kitchen and tap it."],
  [PRODUCT_NAME]: ["Взрослый спрашивает: «Что это?» Ребёнок называет продукт словом, жестом или на своём устройстве общения.", "Odrasli vpraša: »Kaj je to?« Otrok živilo poimenuje z besedo, kretnjo ali komunikacijskim pripomočkom.", "The adult asks: “What is it?” The child names the food with a word, a gesture or a communication device."],
  [PRODUCT_KITCHEN]: ["Покупка стоит на столе. Отнеси её на место: нажми на место или перетащи карточку.", "Živilo stoji na mizi. Pospravi ga: tapni mesto ali povleci kartico.", "The food is on the table. Put it away: tap its place or drag the card."],
};

function mode(id, title, icon, params, extra = {}) {
  return {
    id, type: id, evaluation: "auto", loop: true, hideConceptPicker: true, paramsScope: "mode",
    ui: { title: localize(title), icon: `media/icons/${icon}.svg`, ...(instructions[id] ? { instruction: localize(instructions[id]) } : {}) },
    params: { ...params, productLanguage: languageParam },
    ...extra,
  };
}

export const productsModes = [
  mode(PRODUCT_INTRO, ["Знакомство", "Spoznavanje", "Get to know"], "flashcards_intro", { productSet: setParam }, {
    evaluation: "none", learning: true,
    ui: { title: localize(["Знакомство", "Spoznavanje", "Get to know"]), icon: "media/icons/flashcards_intro.svg",
      instruction: localize(["Рассмотрите продукт и послушайте название. Можно ответить словом, жестом или на своём устройстве общения.", "Oglejta si živilo in poslušajta ime. Otrok lahko odgovori z besedo, kretnjo ali komunikacijskim pripomočkom.", "Look at the food and listen to its name. Respond with a word, a gesture or your communication device."]) },
    methodology: {
      goal: localize(["Связать название со знакомым продуктом.", "Povezati ime z znanim živilom.", "Connect a name with a familiar food."]),
      text: localize(["Начните со знакомых ребёнку продуктов. Назовите продукт один раз и дайте время ответить. Не требуйте повторения. После занятия найдите настоящий продукт или другую упаковку.", "Začnite z znanimi živili. Živilo poimenujte enkrat in počakajte na odziv. Ponavljanje ni obvezno. Nato poiščite pravo živilo ali drugo embalažo.", "Start with familiar foods. Name each once and allow time to respond without requiring repetition. Afterwards, find the real food or a different package."]),
    },
  }),
  mode(PRODUCT_FIND, ["Найди картинку", "Poišči sliko", "Find the picture"], "flashcards_find_n", {
    productSet: setParam, productChoices: choicesParam,
    productCue: select(["Условие", "Navodilo", "Prompt"], {
      listen: ["Слушаем название", "Poslušaj ime", "Listen to the name"],
      read: ["Читаем слово", "Preberi besedo", "Read the word"],
    }, "listen"),
  }, { reshuffleOnLoop: true, methodology: {
    goal: localize(["Выбрать продукт по услышанному названию или прочитанному слову.", "Izbrati živilo po slišanem ali prebranem imenu.", "Choose a food from its spoken or written name."]),
    text: localize(["«Слушаем» проверяет понимание названия без написанного слова. «Читаем» — понимание слова; звук открывается как помощь. Начните с двух картинок. На непрозрачных упаковках этикетки служат опорой, и ответ учитывается как выполненный с помощью. Так же учитываются подсказка и замена недоступного звука текстом.", "Pri poslušanju ime ni napisano. Pri branju je zvok pomoč. Začnite z dvema slikama. Pri neprosojni embalaži so etikete opora in odgovor šteje kot opravljen s pomočjo. Enako velja za namig in nadomestilo zvoka z besedilom.", "Listening hides the written name. Reading offers audio as help. Start with two pictures. Opaque packages use labels as support and count as assisted responses, as do hints and text replacing unavailable audio."]),
  } }),
  mode(PRODUCT_WORD, ["Найди слово", "Poišči besedo", "Find the word"], "flashcards_choose_word", {
    productSet: select(["Набор карточек", "Komplet kartic", "Card set"], readingGroups, "starter"), productChoices: choicesParam,
  }, { reshuffleOnLoop: true, methodology: {
    goal: localize(["Соотнести прочитанное слово с изображением продукта.", "Povezati prebrano besedo s sliko živila.", "Match a written word with a food picture."]),
    text: localize(["Для ребёнка, который уже читает. Здесь только узнаваемые продукты: содержимое непрозрачной упаковки нельзя угадать по фотографии. Самостоятельное называние и произношение этим выбором не оцениваются.", "Za otroka, ki že bere. Uporabljene so le prepoznavne slike: vsebine neprosojne embalaže ni mogoče uganiti. Izbira ne ocenjuje samostojnega poimenovanja ali izgovarjave.", "For a child who already reads. Only recognizable foods are used: an opaque package cannot reveal its contents. This choice does not assess independent naming or pronunciation."]),
  } }),
  mode(PRODUCT_SORT, ["Сортировка", "Razvrščanje", "Sorting"], "clothes_sort", {
    productRule: select(["Что сортируем", "Kaj razvrščamo", "Sorting rule"], sortRules, "fruitVeg"),
    productSupport: select(["Опоры категорий", "Opore za skupine", "Category supports"], {
      pictures: ["Картинки и названия", "Slike in imena", "Pictures and names"],
      words: ["Только названия", "Samo imena", "Names only"],
    }, "pictures"),
  }, { reshuffleOnLoop: true, learning: true, methodology: {
    goal: localize(["Объединять продукты по одному заданному признаку.", "Razvrščati živila po enem izbranem pravilu.", "Group foods using one stated rule."]),
    text: localize(["Сначала покажите примеры и объясните правило. Картинки у категорий — опоры для обучения; их можно убрать. Фрукты, овощи и ягоды разделены по бытовому употреблению, не по ботанике. Продуктов из каждой группы поровну.", "Najprej pokažite primere in razložite pravilo. Slikovne opore lahko odstranite. Sadje, zelenjava in jagodičevje so vsakdanje skupine, ne botanične. Iz vsake skupine je enako živil.", "Model the rule with examples first. Picture supports can be removed. Fruit, vegetables and berries use everyday, not botanical, categories. Every group has the same number of foods."]),
  } }),
  mode(PRODUCT_KITCHEN, ["Разложи покупки", "Pospravi živila", "Put the groceries away"], "products_kitchen", {
    kitchenStep: select(["Ступень", "Stopnja", "Step"], kitchenStepNames, "1"),
  }, { loop: false, finite: true, learning: true, rewardOnCompletion: true, methodology: {
    goal: localize(["Разложить покупки по местам хранения: от двух мест к полкам холодильника и всей кухне.", "Pospraviti živila na mesta shranjevanja: od dveh mest do polic v hladilniku.", "Put groceries in their storage places: from two places to the fridge shelves."]),
    text: localize(["Лучше на горизонтальном планшете. Ступени: 1 — холодильник и шкаф, 2 — плюс морозилка, 3 — полки холодильника (дверца, готовое, сырое, овощи), 4 — вся кухня: хлебница, ваза для фруктов, ящик для картофеля и лука. Покупки каждый раз новые, неоднозначные продукты (помидоры, виноград) не попадаются. Почти в каждом месте уже стоит один продукт. После ошибки продукт возвращается на стол и название звучит снова, после второй приподнимается то, что уже стоит в верном месте, после третьей место подсвечивается. Подсказка 💡: первое нажатие — приподнимается то, что уже стоит в верном месте, второе — место подсвечивается. Ответ с подсказкой учитывается как выполненный с помощью. Молоко и кефир — охлаждённые, банки закрыты, мясо и рыба — сырые в закрытом лотке. Дома сверяйтесь с этикеткой и своим холодильником, а после экрана разложите настоящие покупки вместе.", "Najbolje na vodoravni tablici. Stopnje: 1 — hladilnik in omara, 2 — še zamrzovalnik, 3 — police v hladilniku (vrata, pripravljeno, surovo, zelenjava), 4 — vsa kuhinja: krušnik, skleda za sadje, zaboj za krompir in čebulo. Živila so vsakič nova, dvoumnih živil (paradižnik, grozdje) ni. Skoraj na vsakem mestu že stoji eno živilo. Po napaki se živilo vrne na mizo in ime se ponovi, po drugi se dvigne živilo, ki že stoji na pravem mestu, po tretji se mesto osvetli. Namig 💡: prvi dotik dvigne živilo, ki že stoji na pravem mestu, drugi osvetli mesto. Odgovor z namigom šteje kot opravljen s pomočjo. Mleko in kefir sta ohlajena, konzerve zaprte, meso in ribe surovi v zaprti posodi. Doma upoštevajte etiketo in svoj hladilnik, nato skupaj pospravite prava živila.", "Best on a tablet held sideways. Steps: 1 — fridge and cupboard, 2 — plus the freezer, 3 — fridge shelves (door, ready-to-eat, raw, vegetables), 4 — the whole kitchen: bread box, fruit bowl, crate for potatoes and onions. The groceries change every time; ambiguous foods (tomatoes, grapes) never appear. One food already stands in almost every place. After a mistake the food goes back to the table and its name is repeated; after the second, the food already in the right place lifts up; after the third, the place is highlighted. Hint 💡: the first tap lifts the food already in the right place, the second highlights the place. An answer after a hint counts as assisted. Milk and kefir are chilled, cans unopened, meat and fish raw in sealed trays. At home, follow the label and your own fridge, then put real groceries away together."]),
  } }),
  mode(PRODUCT_FETCH, ["Достань продукт", "Poišči živilo", "Fetch the food"], "products_fetch", {
    fetchStep: select(["Ступень", "Stopnja", "Step"], fetchStepNames, "1"),
  }, { loop: false, finite: true, learning: true, rewardOnCompletion: true, methodology: {
    goal: localize(["Понять просьбу «Достань молоко», найти продукт на его месте и услышать, где он стоит.", "Razumeti prošnjo, poiskati živilo na njegovem mestu in slišati, kje stoji.", "Understand a request, find the food in its place and hear where it stands."]),
    text: localize(["Обратное задание к «Разложи покупки»: там ребёнок отвечает на вопрос «Куда?», здесь — «Где?». Поэтому режимы лучше давать на разных занятиях. Продукты уже стоят на местах. После верного ответа звучит «Молоко — в холодильнике», затем продукт переезжает на стол. После первой ошибки тема называет то, на что нажал ребёнок, и повторяет просьбу, после второй говорит, где стоит нужный продукт, и подсвечивает место, после третьей продукт приподнимается. Кнопка 💡 даёт те же две подсказки; ответ с ней учитывается как выполненный с помощью. После экрана попросите достать один-два настоящих продукта.", "Obratna naloga od »Pospravi živila«: tam otrok odgovarja na vprašanje »Kam?«, tukaj »Kje?«. Vaji zato raje izvajajte v ločenih urah. Živila že stojijo na svojih mestih. Po napaki se ime ponovi, po drugi se osvetli mesto, po tretji se živilo dvigne. Gumb 💡 ponudi isti dve pomoči; odgovor z njim šteje kot opravljen s pomočjo. Nato otroka prosite, naj prinese eno ali dve pravi živili.", "The reverse of “Put the groceries away”: there the child answers “Where to?”, here “Where?”, so use them in separate lessons. The foods already stand in their places. After a mistake the name is repeated, after the second the place is highlighted, after the third the food lifts up. The 💡 button offers the same two steps of help; an answer after it counts as assisted. Afterwards, ask the child to fetch one or two real foods."]),
  } }),
  mode(PRODUCT_NAME, ["Назови продукт", "Poimenuj živilo", "Name the food"], "products_name", {
    productSet: select(["Набор карточек", "Komplet kartic", "Card set"], readingGroups, "starter"),
  }, { evaluation: "adult", reshuffleOnLoop: true, methodology: {
    goal: localize(["Самостоятельно назвать продукт: словом, жестом или на устройстве общения.", "Samostojno poimenovati živilo: z besedo, kretnjo ali komunikacijskim pripomočkom.", "Name a food independently: with a word, a gesture or a communication device."]),
    text: localize(["Работаете вместе с ребёнком. Спросите «Что это?» и подождите около пяти секунд, не подсказывая. Любой понятный ответ засчитывается: часть слова, жест, слово на устройстве общения. Не получается — нажмите «Подсказать»: слово прозвучит и появится на экране; такой ответ отмечается «С помощью». Затем отметьте, как ответил ребёнок. Здесь только продукты, которые видно без надписи: содержимое непрозрачной упаковки назвать нельзя.", "Delajte skupaj z otrokom. Vprašajte »Kaj je to?« in počakajte približno pet sekund brez namigovanja. Šteje vsak razumljiv odgovor: del besede, kretnja ali beseda na komunikacijskem pripomočku. Če ne gre, pritisnite »Namigni«: beseda se sliši in pokaže; tak odgovor označite »S pomočjo«. Nato označite, kako je otrok odgovoril. Uporabljena so le živila, ki jih je mogoče prepoznati brez napisa.", "Work together with the child. Ask “What is it?” and wait about five seconds without prompting. Any clear response counts: part of the word, a gesture, a word on a communication device. If it does not come, tap “Prompt”: the word is spoken and shown, and the answer is marked “With help”. Then mark how the child responded. Only foods recognizable without a label are used."]),
  } }),
];
