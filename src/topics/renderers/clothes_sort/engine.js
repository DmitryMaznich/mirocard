import { shuffle } from "@/shared/utils/shuffle";
import { CLOTHES_SORT, getSortVariant, sortZones } from "./mode";
import { CLOTHES_PHOTOS, getWardrobeLocation, LAUNDRY_PAIRS, LAUNDRY_PROBE_PAIRS, WARDROBE_GROUPS, WARDROBE_LOCAL_GROUPS } from "./photos";

const GARMENTS_PER_ZONE = 5;

export function generateWardrobeTasks(cards, kept = []) {
  const availableImages = new Set(cards.map(card => card.image));
  const keptIds = new Set(kept.map(photo => photo.id));
  const remaining = sortZones.wardrobe.flatMap(({ id }) => {
    const pool = [
      ...(WARDROBE_GROUPS[id] ?? []).filter(photo => photo.bundled || availableImages.has(photo.image)),
      ...WARDROBE_LOCAL_GROUPS[id],
    ];
    const alreadyPresent = kept.filter(photo => getWardrobeLocation(photo) === id).length;
    return shuffle(pool.filter(photo => !keptIds.has(photo.id))).slice(0, Math.max(0, GARMENTS_PER_ZONE - alreadyPresent));
  });
  const photos = [...kept, ...shuffle(remaining)];
  return photos.map((photo, index) => ({
    type: CLOTHES_SORT,
    singleResponse: true,
    rule: "wardrobe",
    photo,
    placed: photos.slice(0, index),
  }));
}

export function generateClothesSortTasks(cards, params) {
  const rule = getSortVariant(params);
  if (rule === "wardrobe") return generateWardrobeTasks(cards);
  const photos = shuffle((rule === "cleanliness" ? [...LAUNDRY_PAIRS, ...LAUNDRY_PROBE_PAIRS] : CLOTHES_PHOTOS).flat());
  return photos.map(photo => ({ type: CLOTHES_SORT, singleResponse: true, rule, photo }));
}
