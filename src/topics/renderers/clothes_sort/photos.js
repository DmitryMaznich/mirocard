// Reviewed product images in column order: light top, dark top, light bottom, dark bottom.
const labelsByRow = [
  ["Белая футболка", "Чёрная футболка", "Кремовые шорты", "Чёрные шорты"],
  ["Светло-зелёный свитшот", "Угольный свитшот", "Светло-бежевые джинсы", "Тёмно-синие джинсы"],
  ["Светло-голубая рубашка", "Тёмно-синяя рубашка", "Кремовые спортивные брюки", "Угольные спортивные брюки"],
  ["Кремовая толстовка", "Чёрная толстовка", "Белые шорты", "Тёмно-синие шорты"],
  ["Светло-сиреневый лонгслив", "Тёмно-бордовый лонгслив", "Светло-серые брюки карго", "Чёрные брюки карго"],
  ["Светло-розовое поло", "Тёмно-серое поло", "Светло-голубые шорты", "Тёмные спортивные шорты"],
];

// The word that names the photo: a deck concept, or one of SORT_ONLY_WORDS. A child says «кофта», not «свитшот»,
// «толстовка» or «лонгслив» — shop names are not vocabulary; a polo (collar, buttons) is called «рубашка».
const conceptsByRow = [
  ["tshirt", "tshirt", "shorts", "shorts"],
  ["kofta", "kofta", "pants", "pants"],
  ["shirt", "shirt", "pants", "pants"],
  ["kofta", "kofta", "shorts", "shorts"],
  ["kofta", "kofta", "pants", "pants"],
  ["shirt", "shirt", "shorts", "shorts"],
];

// Words the sorting needs that have no flash cards (yet): recorded in the deck's audio/ folder all the same.
export const SORT_ONLY_WORDS = {
  kofta: { word: "Кофта", audio: "audio/kofta.mp3" },
  cap: { word: "Кепка", audio: "audio/cap.mp3" },
  panama: { word: "Панама", audio: "audio/panama.mp3" },
};

export const CLOTHES_PHOTOS = labelsByRow.map((row, rowIndex) =>
  row.map((label, column) => ({
    id: `${rowIndex + 1}-${column + 1}`,
    label,
    concept: conceptsByRow[rowIndex][column],
    tone: column % 2 === 0 ? "light" : "dark",
  })),
);


const wardrobePhotos = {
  hats: [["hat_1", "Шапка с помпоном", "hat"], ["hat_2", "Вязаная шапка", "hat"], ["hat_3", "Шапка-ушанка", "hat"]],
  // Exactly five, all shown: a scarf, two mittens, two gloves — the box is about the word, not the colour.
  scarves: [
    ["scarf_1", "Полосатый шарф", "scarf"],
    ["mittens_1", "Красные варежки со снежинкой", "mittens"], ["mittens_3", "Жёлтые варежки с узором", "mittens"],
    ["gloves_1", "Серые вязаные перчатки", "gloves"], ["gloves_3", "Коричневые кожаные перчатки", "gloves"],
  ],
  shelves: [["pants_1", "Джинсы", "pants"], ["pants_2", "Спортивные брюки", "pants"], ["sweater_1", "Свитер", "sweater"]],
  rail: [["jacket_1", "Утеплённый жилет", "vest"], ["jacket_2", "Зимняя куртка", "jacket"], ["jacket_3", "Ветровка", "jacket"]],
  shoes: [["boots_1", "Ботинки", "boots"], ["boots_3", "Зимние ботинки", "boots"], ["boots_2", "Коричневые ботинки", "boots"],
    ["sneakers_1", "Белые кеды", "sneakers"]],
};
// Every garment here has a cut-out photo in media/cut/, so none depends on the installed deck's pictures.

export const WARDROBE_GROUPS = Object.fromEntries(Object.entries(wardrobePhotos).map(([wardrobe, entries]) =>
  [wardrobe, entries.map(([id, label, concept]) => ({ id, label, concept, wardrobe, image: `media/${id}.webp`, bundled: true }))],
));

export function getWardrobeLocation(photo) {
  // A resumed session can still have this card assigned to the old shelf.
  return photo.id === "underwear_1" ? "drawer" : photo.wardrobe;
}

function makeLaundryPairs(labels, prefix, concepts) {
  return labels.map((pair, row) => pair.map((label, column) => ({
    id: `${prefix}-${row + 1}-${column + 1}`,
    label,
    concept: concepts[row],
    cleanliness: column === 0 ? "clean" : "dirty",
  })));
}

export const LAUNDRY_PAIRS = makeLaundryPairs([
  ["Светлая футболка без видимых пятен", "Светлая футболка с пятнами"],
  ["Тёмная толстовка без видимых пятен", "Тёмная толстовка с пятнами"],
  ["Светлые брюки без видимых пятен", "Светлые брюки с пятнами"],
  ["Тёмные шорты без видимых пятен", "Тёмные шорты с пятнами"],
], "laundry", ["tshirt", "kofta", "pants", "shorts"]);

export const LAUNDRY_PROBE_PAIRS = makeLaundryPairs([
  ["Светлый лонгслив без видимых пятен", "Светлый лонгслив с пятнами"],
  ["Тёмная рубашка без видимых пятен", "Тёмная рубашка с пятнами"],
  ["Светлые джинсовые шорты без видимых пятен", "Светлые джинсовые шорты с пятнами"],
  ["Тёмные джинсы без видимых пятен", "Тёмные джинсы с пятнами"],
], "laundry-probe", ["kofta", "shirt", "shorts", "pants"]);

const wardrobeProbeGroups = Object.entries({
  hats: [["Бейсболка", "cap"], ["Сиреневая вязаная шапка", "hat"], ["Панама", "panama"]],
  shelves: [["Сложенные джинсы", "pants"], ["Сложенная светло-зелёная футболка", "tshirt"], ["Сложенный синий свитер", "sweater"]],
  rail: [["Чёрная парка", "jacket"], ["Зелёная стёганая куртка", "jacket"], ["Рыжая куртка-дождевик", "jacket"]],
  shoes: [["Коричневые ботинки", "boots"], ["Серые беговые кроссовки", "sneakers"], ["Серые кеды", "sneakers"]],
}).map(([wardrobe, entries], column) =>
  [wardrobe, entries.map(([label, concept, word], row) => ({
    id: `wardrobe-probe-${row + 1}-${column + 1}`, label, concept, wardrobe, ...(word && { word }),
  }))],
);

export const WARDROBE_LOCAL_GROUPS = {
  scarves: [],
  ...Object.fromEntries(wardrobeProbeGroups),
  drawer: [
    { id: "underwear_1", label: "Белые трусы", concept: "underwear", wardrobe: "drawer" },
    { id: "socks_1", label: "Белые носки", concept: "socks", wardrobe: "drawer" },
    { id: "socks_3", label: "Вязаные носки", concept: "socks", wardrobe: "drawer" },
    { id: "underwear_3", label: "Трусы с широкой резинкой", concept: "underwear", wardrobe: "drawer" },
    { id: "socks_2", label: "Носки с узором", concept: "socks", wardrobe: "drawer" },
  ],
};
