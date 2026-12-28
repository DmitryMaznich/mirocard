import { expect, it } from "vitest";
import deck from "../../../../tools/verbs_v2/deck.json";
import lexicon from "../../../../tools/verbs_v2/pilot/lexicon.json";
import { LESSON_LANGUAGES, makeLesson, SETS } from "../../../../tools/verbs_v2/pilot/lessons.js";

it("covers the original contrast cards and commands in both languages", () => {
  const sources = deck.cards.filter((card) => card.set === "contrast" && SETS.includes(card.group));
  const concepts = new Set(sources.map((card) => card.conceptId));
  expect(Object.keys(lexicon).sort()).toEqual([...concepts].sort());
  expect(sources).toHaveLength(26);
  for (const language of LESSON_LANGUAGES) {
    for (const conceptId of concepts) {
      const earlier = sources.find((card) => card.conceptId === conceptId);
      const entry = lexicon[conceptId][language];
      expect(entry.label.trim()).not.toBe("");
      expect(Boolean(entry.command)).toBe(Boolean(earlier.imperative));
    }
  }
});

it.each(LESSON_LANGUAGES)("uses only %s material and one correct option throughout the reading pilot", (language) => {
  for (const set of SETS) {
    const labels = new Set(deck.cards.filter((card) => card.set === "contrast" && card.group === set)
      .map((card) => lexicon[card.conceptId][language].label));
    for (const type of ["word", "picture"]) {
      const { tasks } = makeLesson(language, set, type);
      expect(new Set(tasks.map((task) => task.targetConceptId ?? task.conceptId)).size).toBe(labels.size);
      for (const task of tasks) {
        expect(task.options.filter((option) => option.isTarget)).toHaveLength(1);
        expect(task.promptAudio?.ru).toBeUndefined();
        if (type === "picture") {
          expect(labels.has(task.targetLabel)).toBe(true);
          expect(task.options.every((option) => !option.card.audio)).toBe(true);
        } else {
          expect(task.options.every((option) => labels.has(option.label))).toBe(true);
          expect(task.options.filter((option) => !option.isTarget)
            .some((option) => task.card.alsoShows?.includes(option.conceptId))).toBe(false);
        }
      }
    }
  }
});
