// Reviewed product images in column order: light top, dark top, light bottom, dark bottom.
const labelsByRow = [
  ["Белая футболка", "Чёрная футболка", "Кремовые шорты", "Чёрные шорты"],
  ["Светло-зелёный свитшот", "Угольный свитшот", "Светло-бежевые джинсы", "Тёмно-синие джинсы"],
  ["Светло-голубая рубашка", "Тёмно-синяя рубашка", "Кремовые спортивные брюки", "Угольные спортивные брюки"],
  ["Кремовая толстовка", "Чёрная толстовка", "Белые шорты", "Тёмно-синие шорты"],
  ["Светло-сиреневый лонгслив", "Тёмно-бордовый лонгслив", "Светло-серые брюки карго", "Чёрные брюки карго"],
  ["Светло-розовое поло", "Тёмно-серое поло", "Светло-голубые шорты", "Тёмные спортивные шорты"],
];

export const CLOTHES_PHOTOS = labelsByRow.map((row, rowIndex) =>
  row.map((label, column) => ({
    id: `${rowIndex + 1}-${column + 1}`,
    label,
    tone: column % 2 === 0 ? "light" : "dark",
  })),
);


const wardrobePhotos = {
  hats: [["hat_1", "Шапка с помпоном"], ["hat_2", "Вязаная шапка"], ["hat_3", "Шапка-ушанка"]],
  shelves: [["pants_1", "Джинсы"], ["pants_2", "Спортивные брюки"], ["sweater_1", "Свитер"]],
  rail: [["jacket_1", "Утеплённый жилет"], ["jacket_2", "Зимняя куртка"], ["jacket_3", "Ветровка"]],
  shoes: [["boots_1", "Ботинки"], ["sneakers_1", "Белые кроссовки"], ["sneakers_2", "Тёмные кроссовки"]],
};

export const WARDROBE_GROUPS = Object.fromEntries(Object.entries(wardrobePhotos).map(([wardrobe, entries]) =>
  [wardrobe, entries.map(([id, label], index) => ({ id, label, wardrobe, image: `media/${id}.webp`, bundled: index < 2 }))],
));

export function getWardrobeLocation(photo) {
  // A resumed session can still have this card assigned to the old shelf.
  return photo.id === "underwear_1" ? "drawer" : photo.wardrobe;
}

function makeLaundryPairs(labels, prefix) {
  return labels.map((pair, row) => pair.map((label, column) => ({
    id: `${prefix}-${row + 1}-${column + 1}`,
    label,
    cleanliness: column === 0 ? "clean" : "dirty",
  })));
}

export const LAUNDRY_PAIRS = makeLaundryPairs([
  ["Светлая футболка без видимых пятен", "Светлая футболка с пятнами"],
  ["Тёмная толстовка без видимых пятен", "Тёмная толстовка с пятнами"],
  ["Светлые брюки без видимых пятен", "Светлые брюки с пятнами"],
  ["Тёмные шорты без видимых пятен", "Тёмные шорты с пятнами"],
], "laundry");

export const LAUNDRY_PROBE_PAIRS = makeLaundryPairs([
  ["Светлый лонгслив без видимых пятен", "Светлый лонгслив с пятнами"],
  ["Тёмная рубашка без видимых пятен", "Тёмная рубашка с пятнами"],
  ["Светлые джинсовые шорты без видимых пятен", "Светлые джинсовые шорты с пятнами"],
  ["Тёмные джинсы без видимых пятен", "Тёмные джинсы с пятнами"],
], "laundry-probe");

const wardrobeProbeGroups = Object.entries({
  hats: ["Бейсболка", "Сиреневая вязаная шапка", "Панама"],
  shelves: ["Сложенные джинсы", "Сложенная светло-зелёная футболка", "Сложенный синий свитер"],
  rail: ["Чёрная парка", "Зелёная стёганая куртка", "Рыжая куртка-дождевик"],
  shoes: ["Коричневые ботинки", "Серые беговые кроссовки", "Серые кеды"],
}).map(([wardrobe, labels], column) =>
  [wardrobe, labels.map((label, row) => ({ id: `wardrobe-probe-${row + 1}-${column + 1}`, label, wardrobe }))],
);

export const WARDROBE_LOCAL_GROUPS = {
  ...Object.fromEntries(wardrobeProbeGroups),
  drawer: [
    { id: "underwear_1", label: "Белые трусы", wardrobe: "drawer" },
    { id: "socks_1", label: "Белые носки", wardrobe: "drawer" },
    { id: "socks_3", label: "Вязаные носки", wardrobe: "drawer" },
    { id: "underwear_3", label: "Трусы с широкой резинкой", wardrobe: "drawer" },
    { id: "socks_2", label: "Носки с узором", wardrobe: "drawer" },
  ],
};
