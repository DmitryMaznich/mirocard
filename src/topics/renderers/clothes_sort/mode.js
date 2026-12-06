export const CLOTHES_TOPIC_ID = "clothes_basic";
export const CLOTHES_SORT = "clothes_sort";
export const SORT_ICON = "media/icons/clothes_sort.svg";

// Wardrobe ladder (docs/clothes-review-2026-12-03.md): two very different places first, then the rail,
// then the whole closet. "wardrobe" stays the id of the whole closet — saved plans and sessions use it.
export const sortVariantLabels = {
  wardrobe_2: "Шкаф: шапки и обувь",
  wardrobe_3: "Шкаф: + верхняя одежда",
  wardrobe: "Шкаф целиком",
  wardrobe_scarves: "Шкаф: + шарфы и варежки",
  cleanliness: "Грязное / Чистое",
  tone: "Светлое / Тёмное",
};

export const WARDROBE_STAGE_ZONES = {
  wardrobe_2: ["hats", "shoes"],
  wardrobe_3: ["hats", "rail", "shoes"],
  wardrobe: ["hats", "shelves", "rail", "drawer", "shoes"],
  // The box «Шарфы и варежки» on the top left shelf comes last: a scarf is easy to mix up with a hat, so
  // telling them apart is a step of its own. Named by what is inside, not «Зимние вещи» — a winter hat,
  // coat and boots are winter things too, and a literal reader would be right to put them there
  // (docs/clothes-review-2026-12-03.md).
  wardrobe_scarves: ["hats", "scarves", "shelves", "rail", "drawer", "shoes"],
};

export function isWardrobeVariant(variant) {
  return Object.hasOwn(WARDROBE_STAGE_ZONES, variant);
}

export function wardrobeZoneIds(variant) {
  return WARDROBE_STAGE_ZONES[variant] ?? WARDROBE_STAGE_ZONES.wardrobe;
}

export const clothesSortMode = {
  id: CLOTHES_SORT,
  type: CLOTHES_SORT,
  evaluation: "auto",
  hideConceptPicker: true,
  paramsScope: "mode",
  loop: true,
  ui: { title: "Сортировка", icon: SORT_ICON },
  params: {
    sortVariant: {
      type: "enum",
      label: { ru: "Что сортируем" },
      values: Object.keys(sortVariantLabels),
      labels: { ru: sortVariantLabels },
      default: "wardrobe_2",
    },
  },
  methodology: {
    text: "Вещь называется голосом. Шкаф идёт ступенями: шапки и обувь → + верхняя одежда → шкаф целиком → + ящик «Шарфы и варежки». Закрытые отделения не нажимаются. После ответа взрослый просит назвать полку обобщающим словом: «Что тут лежит?» — «Обувь».",
    goal: "Ребёнок раскладывает вещи по местам и называет группу обобщающим словом.",
  },
};

export function getSortVariant(params) {
  const variant = params?.sortVariant;
  return typeof variant === "string" && Object.hasOwn(sortVariantLabels, variant) ? variant : "wardrobe_2";
}

export function withWardrobeCompletion(mode, params) {
  if (mode?.type !== CLOTHES_SORT || !isWardrobeVariant(getSortVariant(params))) return mode;
  return { ...mode, loop: false, finite: true, rewardOnCompletion: true };
}

export const sortZones = {
  cleanliness: [{ id: "dirty", label: "Грязное" }, { id: "clean", label: "Чистое" }],
  tone: [{ id: "light", label: "Светлое" }, { id: "dark", label: "Тёмное" }],
  wardrobe: [
    { id: "hats", label: "Головные уборы" },
    { id: "scarves", label: "Шарфы и варежки" },
    { id: "shelves", label: "Одежда" },
    { id: "rail", label: "Верхняя одежда" },
    { id: "drawer", label: "Бельё" },
    { id: "shoes", label: "Обувь" },
  ],
};

export function prefersReducedMotion() {
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function wardrobePlacementDelay(zone) {
  if (prefersReducedMotion()) return 220;
  return zone === "drawer" ? 1080 : zone === "rail" ? 820 : 640;
}
