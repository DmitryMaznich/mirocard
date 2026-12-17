import { layoutTest, blanksOf } from "./layout.js";

// Russian plural: 1 пример, 2 примера, 5 примеров
export const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};
// what a draft has: «24 из 42» written, or checked with mistakes
export function draftProgress(draft) {
  if (!draft) return null;
  const blanks = blanksOf(layoutTest(draft.test)).filter((b) => !b.aux);
  const filled = blanks.filter((b) => (draft.values?.[b.key] ?? "") !== "").length;
  const wrong = draft.marks ? Object.values(draft.marks).filter((m) => m !== "right").length : 0;
  return { filled, total: blanks.length, checked: Boolean(draft.marks), wrong };
}

