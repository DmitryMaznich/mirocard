export const CLOTHES_TOPIC_ID = "clothes_basic";
export const CLOTHES_SORT = "clothes_sort";
export const SORT_ICON = "media/icons/clothes_sort.svg";

export const sortVariantLabels = {
  cleanliness: "Грязное / Чистое",
  tone: "Светлое / Тёмное",
  wardrobe: "По местам в шкафу",
};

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
      default: "cleanliness",
    },
  },
  methodology: {
    text: "Взрослый озвучивает правило. Ребёнок выбирает группу или место для вещи.",
    goal: "Ребёнок применяет выбранное правило к разным вещам.",
  },
};

export function getSortVariant(params) {
  const variant = params?.sortVariant;
  return typeof variant === "string" && Object.hasOwn(sortVariantLabels, variant) ? variant : "cleanliness";
}

export function withWardrobeCompletion(mode, params) {
  if (mode?.type !== CLOTHES_SORT || getSortVariant(params) !== "wardrobe") return mode;
  return { ...mode, loop: false, finite: true, rewardOnCompletion: true };
}

export const sortZones = {
  cleanliness: [{ id: "dirty", label: "Грязное" }, { id: "clean", label: "Чистое" }],
  tone: [{ id: "light", label: "Светлое" }, { id: "dark", label: "Тёмное" }],
  wardrobe: [
    { id: "hats", label: "Головные уборы" },
    { id: "shelves", label: "Полки" },
    { id: "rail", label: "Верхняя одежда" },
    { id: "drawer", label: "Ящик для белья" },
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
