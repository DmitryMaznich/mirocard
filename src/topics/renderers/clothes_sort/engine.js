import { shuffle } from "@/shared/utils/shuffle";
import { CLOTHES_SORT, getSortVariant, isWardrobeVariant, wardrobeZoneIds } from "./mode";
import { CLOTHES_PHOTOS, getWardrobeLocation, LAUNDRY_PAIRS, LAUNDRY_PROBE_PAIRS, WARDROBE_GROUPS, WARDROBE_LOCAL_GROUPS } from "./photos";

const GARMENTS_PER_ZONE = 5;

// The deck's recorded word for the garment («шапка», «ботинки»), so the sorting names each thing aloud.
function conceptAudio(cards) {
  const byConcept = new Map();
  for (const card of cards ?? []) {
    const audio = card.audio?.ru;
    if (audio && card.conceptId && (card.primary || !byConcept.has(card.conceptId))) byConcept.set(card.conceptId, audio);
  }
  return photo => (photo.concept && byConcept.get(photo.concept)) || null;
}

export function generateWardrobeTasks(cards, kept = [], variant = "wardrobe") {
  const zones = wardrobeZoneIds(variant);
  const availableImages = new Set(cards.map(card => card.image));
  const keptIds = new Set(kept.map(photo => photo.id));
  const remaining = zones.flatMap(id => {
    const pool = [
      ...(WARDROBE_GROUPS[id] ?? []).filter(photo => photo.bundled || availableImages.has(photo.image)),
      ...WARDROBE_LOCAL_GROUPS[id],
    ];
    const alreadyPresent = kept.filter(photo => getWardrobeLocation(photo) === id).length;
    return shuffle(pool.filter(photo => !keptIds.has(photo.id))).slice(0, Math.max(0, GARMENTS_PER_ZONE - alreadyPresent));
  });
  const photos = [...kept, ...shuffle(remaining)];
  const audioOf = conceptAudio(cards);
  return photos.map((photo, index) => ({
    type: CLOTHES_SORT,
    singleResponse: true,
    rule: "wardrobe",
    zones,
    photo,
    audio: audioOf(photo),
    placed: photos.slice(0, index),
  }));
}

export function generateClothesSortTasks(cards, params) {
  const rule = getSortVariant(params);
  if (isWardrobeVariant(rule)) return generateWardrobeTasks(cards, [], rule);
  const photos = shuffle((rule === "cleanliness" ? [...LAUNDRY_PAIRS, ...LAUNDRY_PROBE_PAIRS] : CLOTHES_PHOTOS).flat());
  const audioOf = conceptAudio(cards);
  return photos.map(photo => ({ type: CLOTHES_SORT, singleResponse: true, rule, photo, audio: audioOf(photo) }));
}
