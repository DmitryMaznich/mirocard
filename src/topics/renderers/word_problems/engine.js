import { shuffle } from "@/shared/utils/shuffle.js";

export function generateTasks(mode, cards, _size, params) {
  const actions = params.actions ?? mode.params.actions.default;
  const pool = cards.filter(({ operator }) =>
    actions === "mixed" || (actions === "add" ? operator === "+" : operator === "−"));
  return shuffle(pool).map(card => ({ ...card, type: mode.type, cardId: card.id }));
}
