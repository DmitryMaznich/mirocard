import { deriveConcepts } from "../../../src/shared/utils/topicUtils.js";
import { generateTasks } from "../../../src/topics/renderers/flashcards/engine.js";
import deck from "../deck.json";
import lexicon from "./lexicon.json";

export const LESSON_LANGUAGES = ["sl", "en"];
export const SETS = ["set1", "set2"];

export const MODES = {
  word: { id: "verbs_choose_word", type: "choose_word_by_picture" },
  picture: { id: "verbs_read_and_find_picture", type: "find_n", errorless: true },
};

const instructions = {
  sl: { word: "Katera beseda ali besedna zveza ustreza sliki?", picture: "Preberi in poišči sliko" },
  en: { word: "Which word or phrase matches the picture?", picture: "Read and find the picture" },
};

const photos = import.meta.glob([
  "../media/s3_c_eats_*.webp", "../media/s3_c_drinks_*.webp", "../media/s3_c_sleeps_*.webp",
  "../media/s3_c_runs_*.webp", "../media/s3_c_jumps_*.webp", "../media/s3_c_draws_*.webp",
  "../media/s3_c_walks_*.webp", "../media/s3_c_brushes_teeth_*.webp", "../media/s3_c_plays_*.webp",
  "../media/s3_c_reads_*.webp", "../media/s3_c_rides_*.webp", "../media/s3_c_cries_*.webp",
  "../media/s3_c_laughs_*.webp",
], { eager: true, import: "default", query: "?inline" });

export function makeLesson(language, set, exercise) {
  if (!LESSON_LANGUAGES.includes(language) || !SETS.includes(set) || !Object.hasOwn(MODES, exercise)) {
    throw new Error("Unsupported verbs pilot selection");
  }
  const cards = deck.cards
    .filter((card) => card.set === "contrast" && card.group === set && !card.probeOnly)
    .map(({ id, conceptId, image, primary, alsoShows, wave, semantic, group }) => {
      const label = lexicon[conceptId]?.[language]?.label;
      const photo = photos[`../${image}`];
      if (!label || !photo) throw new Error(`Incomplete verbs pilot card: ${language}/${id}`);
      return { id, conceptId, label, image: photo, primary, alsoShows, wave, semantic, group };
    });
  const mode = {
    ...MODES[exercise],
    ui: { promptTemplate: `${instructions[language].picture}: {label}` },
  };
  const concepts = deriveConcepts(cards);
  const tasks = generateTasks(mode.type, concepts, cards, { optionCount: 2, distractorLevel: "easy" }, mode);
  if (!tasks.length || tasks.some((task) => task.options.length < 2)) {
    throw new Error(`Not enough unambiguous options: ${language}/${set}/${exercise}`);
  }
  return { mode, tasks, instruction: instructions[language][exercise] };
}
