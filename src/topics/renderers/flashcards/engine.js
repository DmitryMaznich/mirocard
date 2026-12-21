import { generateProductTasks } from "../products/engine";
import { isProductsMode } from "../products/modes";
import { generateClothesSortTasks } from "../clothes_sort/engine";
import { CLOTHES_SORT } from "../clothes_sort/mode";
import { generateLineOperationTasks, LINE_OPERATIONS_MODE } from "@/features/session/lineOperations/model.js";
import { generateGraphicMatrixTasks, GRAPHIC_MATRIX_MODE } from "@/features/session/graphicMatrix/model.js";
import { shuffle } from "@/shared/utils/shuffle";
import { pickVariation, deriveConcepts } from "@/shared/utils/topicUtils";
import { selectDistractorConceptIds } from "@/shared/utils/distractorEngine";

// groupByConcept (mode flag): every picture of one concept in a row, concepts
// in the session's already-shuffled order - verbs_v2 shows a verb on all its
// performers back to back so the child hears one word on many pictures,
// instead of 80 unrelated cards interleaved at random.
// picturesPerConcept (verbs_v2 «Знакомство»: 2 / 4 / "all"): the boy and mum
// pair first, then randomly chosen other pictures, so one session stays short.
function generateIntroTasks(concepts, { groupByConcept = false, picturesPerConcept = "all" } = {}) {
  const tasks = [];
  for (const concept of concepts) {
    let cards = concept.cards;
    if (typeof picturesPerConcept === "number") {
      const contrast = cards.filter((card) => card.set === "contrast").sort((a, b) => Number(!!b.primary) - Number(!!a.primary));
      cards = [...contrast, ...shuffle(cards.filter((card) => card.set !== "contrast"))].slice(0, picturesPerConcept);
    }
    for (const card of cards) {
      tasks.push({
        type: "intro",
        conceptId: concept.conceptId,
        card,
        label: concept.primary?.label ?? concept.conceptId,
      });
    }
  }
  return groupByConcept ? tasks : shuffle(tasks);
}

// «Покажи, как»: the picture is the model, the spoken command is the
// imperative ("Прыгай!"); the child acts it out and the adult rates it. Only
// concepts whose primary card carries `imperative` take part.
function generateActOutTasks(concepts) {
  return shuffle(concepts
    .filter((concept) => concept.primary?.imperative)
    .map((concept) => ({
      type: "act_out",
      conceptId: concept.conceptId,
      card: pickVariation(concept),
      label: concept.primary.label,
      imperative: concept.primary.imperative,
      imperativeAudio: concept.primary.imperativeAudio ?? null,
    })));
}

// A control task keeps the productive prompt (“name the emotion”) but makes
// the answer observable: by default every concept in the topic is offered
// as a word (the active session may be narrowed to selected targets, while
// its answer bank remains the full topic vocabulary). params.optionCount
// narrows that answer bank instead to the N most confusable concepts (via
// selectDistractorConceptIds at "hard" difficulty) - a smaller, still
// meaningfully-hard set for a child who isn't ready for the full topic
// vocabulary as both a receptive (find the word) and expressive (name it
// first) task at once.
function generateEmotionControlTasks(displayConcepts, allCards, params = {}) {
  const vocabularyCards = allCards
    .filter((card) => card.primary && card.cardType !== "situation" && card.label);
  const vocabularyConcepts = deriveConcepts(vocabularyCards);
  const optionCount = Math.min(params.optionCount ?? vocabularyConcepts.length, vocabularyConcepts.length);

  return generateIntroTasks(displayConcepts).map((task) => {
    const distractorCount = Math.max(0, Math.min(optionCount - 1, vocabularyConcepts.length - 1));
    const distractorIds = selectDistractorConceptIds(task.conceptId, vocabularyConcepts, distractorCount, "hard");
    const targetCard = vocabularyCards.find((card) => card.conceptId === task.conceptId);
    const options = [
      { conceptId: task.conceptId, label: targetCard?.label ?? task.conceptId, isTarget: true },
      ...distractorIds.map((conceptId) => ({
        conceptId,
        label: vocabularyCards.find((card) => card.conceptId === conceptId)?.label ?? conceptId,
        isTarget: false,
      })),
    ];
    return { ...task, type: "emotion_control", options: shuffle(options) };
  });
}

function filterByTaskKind(concepts, kind) {
  return concepts.filter((concept) => concept.cards.some((card) => card.taskKind === kind));
}

function generateMirrorDrawTasks(concepts) {
  return generateIntroTasks(filterByTaskKind(concepts, "mirror")).map((t) => ({ ...t, type: "mirror_draw" }));
}

function generateRepeatDrawTasks(concepts) {
  return generateIntroTasks(filterByTaskKind(concepts, "repeat")).map((t) => ({ ...t, type: "repeat_draw" }));
}

function generateGraphicDictationTasks(concepts, params) {
  const taskKind = params?.dictationCommand === "coordinates" ? "coordinate" : "dictation";
  return generateIntroTasks(filterByTaskKind(concepts, taskKind)).map((t) => ({ ...t, type: "graphic_dictation" }));
}

// Navigator is deliberately a short, repeating reaction drill instead of a
// finite set of picture cards. The one metadata card keeps it compatible with
// the topic/concept picker; every generated task then carries its own direction.
function generateNavigatorTasks(concepts, params) {
  const cards = filterByTaskKind(concepts, "navigator");
  const source = cards.flatMap((concept) => concept.cards.filter((card) => card.taskKind === "navigator"));
  const base = source[0];
  if (!base) return [];
  const directions = params?.navigatorDirections === "all"
    ? ["up", "down", "left", "right", "up_left", "up_right", "down_left", "down_right"]
    : ["up", "down", "left", "right"];
  const sequence = Array.from({ length: 20 }, (_, index) => directions[index % directions.length]);
  return shuffle(sequence).map((direction, index) => ({
    type: "navigator",
    id: `navigator_${index}_${direction}`,
    conceptId: base.conceptId,
    card: base,
    label: base.label,
    direction,
    cells: (index % 3) + 1,
  }));
}

// A short coordinate deck uses a fresh point every time, so the child learns
// to read the labels rather than memorising a familiar picture on the grid.
function generateCoordinateTasks(concepts) {
  const cards = filterByTaskKind(concepts, "coordinates");
  const base = cards.flatMap((concept) => concept.cards).find((card) => card.taskKind === "coordinates");
  if (!base) return [];
  const columns = Math.max(1, Math.min(7, Math.round(Number(base.columns) || 7)));
  const rows = Math.max(1, Math.min(7, Math.round(Number(base.rows) || 7)));
  const points = [];
  for (let col = 0; col <= columns; col += 1) {
    for (let row = 0; row <= rows; row += 1) points.push({ col, row });
  }
  return shuffle(points).slice(0, 20).map((target, index) => ({
    id: `coordinates-${index}-${target.col}-${target.row}`,
    type: "coordinates",
    conceptId: base.conceptId,
    card: base,
    label: base.label,
    target,
  }));
}

function getSituationCards(allCards, use = "all") {
  return allCards.filter((card) => {
    if (card.cardType !== "situation") return false;
    const situationUse = card.situationUse ?? "auto";
    if (use === "intro") return true;
    if (use === "all") return situationUse !== "deferred";
    return situationUse === use;
  });
}

function conceptsForSituations(displayConcepts, situationCards) {
  const conceptIds = new Set(situationCards.map((card) => card.conceptId));
  return displayConcepts.filter((concept) => conceptIds.has(concept.conceptId));
}

function shuffleSituationTasks(tasks, params) {
  const shuffled = shuffle(tasks);
  const taskCount = Number(params?.taskCount);
  return Number.isFinite(taskCount) && taskCount > 0 ? shuffled.slice(0, taskCount) : shuffled;
}

function generateSituationEmotionTasks(displayConcepts, allCards, params) {
  const optionCount = params.optionCount ?? 4;
  const difficulty = params.distractorLevel ?? "medium";
  const situationCards = getSituationCards(allCards, "auto");
  const taskConcepts = conceptsForSituations(displayConcepts, situationCards);
  const tasks = [];
  for (const situationCard of situationCards) {
    const targetConcept = taskConcepts.find((c) => c.conceptId === situationCard.conceptId);
    if (!targetConcept) continue;
    const distractorCount = Math.min(optionCount - 1, taskConcepts.length - 1);
    const distractorIds = selectDistractorConceptIds(situationCard.conceptId, taskConcepts, distractorCount, difficulty);
    const distractorOptions = distractorIds.map((cid) => {
      const dc = taskConcepts.find((c) => c.conceptId === cid);
      return { conceptId: cid, card: pickVariation(dc), isTarget: false };
    });
    const targetOption = { conceptId: situationCard.conceptId, card: pickVariation(targetConcept), isTarget: true };
    tasks.push({
      type: "situation_emotion",
      targetConceptId: situationCard.conceptId,
      targetLabel: situationCard.label,
      sceneImage: situationCard.sceneImage ?? null,
      options: shuffle([targetOption, ...distractorOptions]),
    });
  }
  return shuffleSituationTasks(tasks, params);
}

function generateSituationIntroTasks(displayConcepts, allCards, params) {
  const situationCards = getSituationCards(allCards, "intro");
  const tasks = [];
  for (const situationCard of situationCards) {
    const targetConcept = displayConcepts.find((c) => c.conceptId === situationCard.conceptId);
    if (!targetConcept) continue;
    // A situation can supply a dedicated portrait of the same child. Keep it
    // local to this two-step flow so the general face-card modes retain their
    // existing variation set.
    const revealCard = situationCard.revealImage
      ? {
        ...targetConcept.primary,
        id: `${situationCard.id}_reveal`,
        image: situationCard.revealImage,
      }
      : situationCard.revealCardId
        ? allCards.find((card) => card.id === situationCard.revealCardId && card.conceptId === situationCard.conceptId)
        : null;
    tasks.push({
      type: "situation_intro",
      conceptId: situationCard.conceptId,
      situationText: situationCard.label,
      sceneImage: situationCard.sceneImage ?? null,
      card: revealCard ?? pickVariation(targetConcept),
      label: targetConcept.primary?.label ?? targetConcept.conceptId,
    });
  }
  return shuffleSituationTasks(tasks, params);
}

function generateEmotionSituationTasks(displayConcepts, allCards, params) {
  const optionCount = params.optionCount ?? 4;
  const difficulty = params.distractorLevel ?? "medium";
  const situationCards = getSituationCards(allCards, "auto");
  const taskConcepts = conceptsForSituations(displayConcepts, situationCards);
  const tasks = [];
  for (const situationCard of situationCards) {
    const targetConcept = taskConcepts.find((c) => c.conceptId === situationCard.conceptId);
    if (!targetConcept) continue;
    const distractorCount = Math.min(optionCount - 1, taskConcepts.length - 1);
    const distractorIds = selectDistractorConceptIds(situationCard.conceptId, taskConcepts, distractorCount, difficulty);
    const distractorOptions = distractorIds
      .map((cid) => {
        const candidates = situationCards.filter((sc) => sc.conceptId === cid);
        if (candidates.length === 0) return null;
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        return {
          id: pick.id,
          label: pick.label,
          sceneImage: pick.sceneImage ?? null,
          conceptId: cid,
          isTarget: false,
        };
      })
      .filter(Boolean);
    const targetOption = {
      id: situationCard.id,
      label: situationCard.label,
      sceneImage: situationCard.sceneImage ?? null,
      conceptId: situationCard.conceptId,
      isTarget: true,
    };
    tasks.push({
      type: "emotion_situation",
      conceptId: situationCard.conceptId,
      card: pickVariation(targetConcept),
      options: shuffle([targetOption, ...distractorOptions]),
    });
  }
  return shuffleSituationTasks(tasks, params);
}

// Most nouns share their nominative and accusative forms, but not all
// (e.g. "скука" -> "скуку"). Cards may set `accusative` to override.
function accusativeLabel(card) {
  return card?.accusative ?? card?.label;
}

// card.confusableWith (deck data, e.g. clothes: шорты ↔ трусы, юбка): the words a child really mixes up.
// params.distractors: "close" — the wrong word is one of those (a plain random word is nearly always an
// obvious «нет»: «Это шапка?» over boots); "far" — never one of those (first step); anything else — random.
// Without confusableWith data every setting falls back to a random word.
export function confusablesOf(concept) {
  return new Set(concept.cards?.flatMap((card) => card.confusableWith ?? []) ?? []);
}

export function pickYesNoDistractor(concept, others, kind) {
  const close = confusablesOf(concept);
  const pool = kind === "close" ? others.filter((c) => close.has(c.conceptId))
    : kind === "far" ? others.filter((c) => !close.has(c.conceptId))
      : others;
  const from = pool.length ? pool : others;
  return from[Math.floor(Math.random() * from.length)];
}

function generateYesNoTasks(concepts, params) {
  const reps = params.repsPerConcept ?? 1;
  const tasks = [];
  for (const concept of concepts) {
    for (let i = 0; i < reps; i++) {
      // One task per photo variation, not one random pick per rep - see
      // generateFindNTasks for why.
      for (const targetCard of concept.cards) {
        const useCorrect = Math.random() < 0.5;
        let displayLabel;
        if (useCorrect) {
          displayLabel = accusativeLabel(concept.primary) ?? concept.conceptId;
        } else {
          const others = concepts.filter((c) => c.conceptId !== concept.conceptId && !alsoShows(targetCard, c.conceptId));
          const distractor = pickYesNoDistractor(concept, others, params.distractors);
          displayLabel = accusativeLabel(distractor?.primary) ?? accusativeLabel(concept.primary);
        }
        tasks.push({
          type: "yes_no",
          conceptId: concept.conceptId,
          card: targetCard,
          displayLabel,
          correctLabel: accusativeLabel(concept.primary) ?? concept.conceptId,
          isLabelCorrect: useCorrect,
        });
      }
    }
  }
  return shuffle(tasks);
}

// Some topics (e.g. people_names) document that one comparison axis (gender:
// boy/girl, man/woman) must not be confounded with another one already encoded
// by the same cards (age: child/adult). When the target has semantic.age,
// narrow its distractor pool to concepts of the same age - but only when that
// narrowed pool can actually fill the number of options the caller asked for
// (minSize). people_names has exactly two concepts per age tier (child:
// boy/girl, adult: man/woman), so a 2-option task always gets a same-age
// pair; a 4-option task can never be filled from one age tier alone and must
// fall back to the full 4-concept pool instead of silently shrinking to 2 -
// pinning distractorCount to whatever the narrowed pool happens to have was
// the bug (topics/renderers/flashcards/engine.js was ignoring optionCount
// entirely once narrowed.length > 1, so "4 options" only ever showed 2).
// This is a no-op for ordinary flashcard topics (no semantic.age at all) and
// still falls back to the full pool for small selections with no same-age
// alternative.
function sameAgePool(concept, concepts, minSize = 2) {
  const age = concept.primary?.semantic?.age;
  if (!age) return concepts;
  const narrowed = concepts.filter(
    (candidate) => candidate.conceptId === concept.conceptId || candidate.primary?.semantic?.age === age
  );
  return narrowed.length >= minSize ? narrowed : concepts;
}

// card.alsoShows: concepts a picture shows besides its own action - verbs_v2's
// «ест» boy sits on a chair, so in «Покажи: сидит» that card is a second right
// answer. A card never stands in for (is never a distractor of) a concept it
// also shows; a concept left with no such card drops out of the pool. A no-op
// for topics whose cards never set alsoShows.
const alsoShows = (card, conceptId) => card?.alsoShows?.includes(conceptId) ?? false;
function withoutCardsShowing(concepts, targetConceptId) {
  return concepts.map((c) => {
    if (c.conceptId === targetConceptId || !c.cards.some((card) => alsoShows(card, targetConceptId))) return c;
    const cards = c.cards.filter((card) => !alsoShows(card, targetConceptId));
    return { ...c, cards, primary: cards.find((card) => card.primary) ?? cards[0] ?? c.primary };
  }).filter((c) => c.cards.length > 0);
}

function generateFindNTasks(concepts, params) {
  const reps        = params.repsPerConcept ?? 1;
  const optionCount = params.optionCount    ?? 4;
  const difficulty  = params.distractorLevel ?? "medium";
  const tasks = [];

  for (const concept of concepts) {
    for (let i = 0; i < reps; i++) {
      // One task per photo variation, not one random pick per rep - a concept
      // with 3 images must produce 3 find_n tasks (x reps), otherwise most of
      // its variations never appear in a session at all.
      for (const targetCard of concept.cards) {
        const pool = sameAgePool(concept, withoutCardsShowing(concepts, concept.conceptId), optionCount);
        const distractorCount = Math.min(optionCount - 1, pool.length - 1);
        const distractorIds   = selectDistractorConceptIds(
          concept.conceptId, pool, distractorCount, difficulty
        );
        const distractorOptions = distractorIds.map((cid) => {
          const dc = pool.find((c) => c.conceptId === cid);
          return { conceptId: cid, card: pickVariation(dc), isTarget: false };
        });
        const targetOption = {
          conceptId: concept.conceptId,
          card: targetCard,
          isTarget: true,
        };
        tasks.push({
          type: "find_n",
          targetConceptId: concept.conceptId,
          targetLabel: concept.primary?.label ?? concept.conceptId,
          promptSpeech: targetCard.promptSpeech ?? null,
          promptAudio: targetCard.promptAudio ?? null,
          options: shuffle([targetOption, ...distractorOptions]),
        });
      }
    }
  }
  return shuffle(tasks);
}

// A probe task must use a photo the child has never drilled on in any
// teaching mode - the whole point is testing whether the word transferred
// to a new person, not whether the child memorised a specific photo. Reuses
// generateFindNTasks's task shape exactly; the only difference is the card
// pool, which is restricted to cards the author explicitly reserved via
// card.probeOnly instead of the pool every other mode draws from.
function generateProbeTasks(concepts, params) {
  const probeConcepts = concepts
    .map((c) => ({ ...c, cards: c.cards.filter((card) => card.probeOnly) }))
    .filter((c) => c.cards.length > 0);
  return generateFindNTasks(probeConcepts, params);
}

// Tests transfer to a representation of the same category word other than a
// photo (a restroom-sign-style pictogram, a drawn illustration, or a
// classical statue) rather than to a new photo of a new person - same
// generateFindNTasks task shape, pool restricted to cards whose cardType is
// one of cardTypes. All non-photo styles are deliberately pooled together
// (not separate modes per style): a target and its distractors can land in
// any style within the same task, which tests that the word applies to the
// category regardless of how it's drawn - a stronger check than style-pure
// modes, and one mode instead of several on the mode list.
function generateCardTypeFindNTasks(concepts, params, cardTypes) {
  const types = new Set(cardTypes);
  const typedConcepts = concepts
    .map((c) => ({ ...c, cards: c.cards.filter((card) => types.has(card.cardType)) }))
    .filter((c) => c.cards.length > 0);
  return generateFindNTasks(typedConcepts, params);
}

function generateChooseWordTasks(concepts, params) {
  const reps = params.repsPerConcept ?? 1;
  const tasks = [];

  for (const concept of concepts) {
    for (let i = 0; i < reps; i++) {
      // One task per photo variation, not one random pick per rep - see
      // generateFindNTasks for why.
      for (const targetCard of concept.cards) {
        // The picture's other actions are right answers too, so never offer
        // them as wrong words.
        const pool = sameAgePool(concept, concepts.filter((c) => !alsoShows(targetCard, c.conceptId)), 4);
        const distractorCount = Math.min(3, pool.length - 1);
        const distractorIds   = selectDistractorConceptIds(
          concept.conceptId, pool, distractorCount, "medium"
        );
        const distractorOptions = distractorIds.map((cid) => {
          const dc = pool.find((c) => c.conceptId === cid);
          return { label: dc.primary?.label ?? cid, conceptId: cid, isTarget: false };
        });
        const targetOption = {
          label: concept.primary?.label ?? concept.conceptId,
          conceptId: concept.conceptId,
          isTarget: true,
        };
        tasks.push({
          type: "choose_word_by_picture",
          conceptId: concept.conceptId,
          card: targetCard,
          options: shuffle([targetOption, ...distractorOptions]),
        });
      }
    }
  }
  return shuffle(tasks);
}

// About half true, never more than `maxRun` of the same in a row: four «да»
// in a row, or the right word said last four times running, would let a child
// who answers by habit look as if he chose.
export function balancedFlags(n, maxRun = 3, random = Math.random) {
  const yes = Math.floor(n / 2) + (n % 2 && random() < 0.5 ? 1 : 0);
  const longestRun = (flags) => flags.reduce((acc, flag, i) => {
    const run = i > 0 && flag === flags[i - 1] ? acc.run + 1 : 1;
    return { run, max: Math.max(acc.max, run) };
  }, { run: 0, max: 0 }).max;
  let flags = [];
  // Half and half, shuffled until no run is longer than maxRun (a few tries at most).
  for (let attempt = 0; attempt < 200; attempt++) {
    flags = Array.from({ length: n }, (_, i) => i < yes);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [flags[i], flags[j]] = [flags[j], flags[i]];
    }
    if (longestRun(flags) <= maxRun) return flags;
  }
  // Unreachable for n ≥ 2 in practice; break long runs, balance gives way.
  return flags.map((flag, i, all) => (i >= maxRun && all.slice(i - maxRun, i).every((f) => f === flag) ? !flag : flag));
}

// mode.choicePhrases (verbs_v2): every verb has recorded phrases —
// q_<id> «Ест?», yes_<id> «Да, ест!», no_<id> «Нет, не ест.», and the halves of an
// either-or question, orh_<id> «Ест или…» + ort_<id> «…спит?»
// (tools/verbs_v2/choice-phrases.mjs). Without them the renderer speaks the text.
const phrase = (kind, conceptId) => `audio/${kind}_${conceptId}.mp3`;
const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
// The wrong verb is always a clearly different action: a «похожий» setting was
// removed (owner, 2026-12-21) — its picks were rarely similar and it read as a
// switch between the two modes. A value still saved in an account is ignored.
const CHOICE_DISTRACTOR_LEVEL = "easy";

// One random picture per verb per lesson (owner, 2026-12-21): the pictures change
// from lesson to lesson, so the child meets them all over a few lessons — all of
// them at once made a 286-task lesson. With repsPerConcept > 1, different pictures.
function choicePictures(concept, reps) {
  const cards = shuffle(concept.cards);
  return Array.from({ length: reps }, (_, i) => cards[i % cards.length]).filter(Boolean);
}

// «Выбери слово» from two (verbs_v2): the question names both words — «Ест или
// спит?» — and the buttons stand in the order the words were said. The right
// word is said first in about half the tasks, so repeating the last word heard
// is not a way through; the session counts how often the child took the last one.
function generateChooseWordPairTasks(concepts, params, mode) {
  const reps = params.repsPerConcept ?? 1;
  const tasks = [];
  for (const concept of concepts) {
    for (const targetCard of choicePictures(concept, reps)) {
      const pool = concepts.filter((c) => !alsoShows(targetCard, c.conceptId));
      const [otherId] = selectDistractorConceptIds(concept.conceptId, pool, 1, CHOICE_DISTRACTOR_LEVEL);
      const other = pool.find((c) => c.conceptId === otherId);
      if (!other) continue;
      tasks.push({ concept, other, card: targetCard });
    }
  }
  const order = shuffle(tasks);
  const targetFirst = balancedFlags(order.length);
  return order.map(({ concept, other, card }, index) => {
    const target = { label: concept.primary?.label ?? concept.conceptId, conceptId: concept.conceptId, isTarget: true };
    const wrong = { label: other.primary?.label ?? other.conceptId, conceptId: other.conceptId, isTarget: false };
    const options = targetFirst[index] ? [target, wrong] : [wrong, target];
    const [first, second] = options;
    return {
      type: "choose_word_pair",
      conceptId: concept.conceptId,
      card,
      options,
      targetIndex: targetFirst[index] ? 0 : 1,
      question: `${capitalize(first.label)} или ${second.label}?`,
      promptAudio: mode?.choicePhrases ? [phrase("orh", first.conceptId), phrase("ort", second.conceptId)] : null,
      yesText: `Да, ${target.label}!`,
      yesAudio: mode?.choicePhrases ? phrase("yes", concept.conceptId) : null,
      wordText: `${capitalize(target.label)}.`,
      wordAudio: concept.primary?.audio?.ru ?? null,
    };
  });
}

// «Да / Нет» (verbs_v2): «Ест?» about a picture. «Да» and «нет» about half each,
// never more than three alike in a row; a «нет» question names another action,
// clearly different. Feedback names the right action:
// «Да, ест!» / «Нет, не ест. Пьёт.»
function generateYesNoChoiceTasks(concepts, params, mode) {
  const reps = params.repsPerConcept ?? 1;
  const items = [];
  for (const concept of concepts) {
    for (const card of choicePictures(concept, reps)) items.push({ concept, card });
  }
  const order = shuffle(items);
  const yes = balancedFlags(order.length);
  return order.map(({ concept, card }, index) => {
    const label = concept.primary?.label ?? concept.conceptId;
    let asked = concept;
    if (!yes[index]) {
      const pool = concepts.filter((c) => !alsoShows(card, c.conceptId));
      const [otherId] = selectDistractorConceptIds(concept.conceptId, pool, 1, CHOICE_DISTRACTOR_LEVEL);
      asked = pool.find((c) => c.conceptId === otherId) ?? concept;
    }
    const isLabelCorrect = asked === concept;
    const askedLabel = asked.primary?.label ?? asked.conceptId;
    const audio = mode?.choicePhrases;
    return {
      type: "yes_no_choice",
      conceptId: concept.conceptId,
      card,
      isLabelCorrect,
      question: `${capitalize(askedLabel)}?`,
      promptAudio: audio ? [phrase("q", asked.conceptId)] : null,
      // Shown and said after the answer, right or wrong: what the picture shows.
      answerText: isLabelCorrect ? `Да, ${label}!` : `Нет, не ${askedLabel}. ${capitalize(label)}.`,
      answerAudio: audio
        ? (isLabelCorrect ? [phrase("yes", concept.conceptId)] : [phrase("no", asked.conceptId), concept.primary?.audio?.ru].filter(Boolean))
        : null,
    };
  });
}

function generateChooseAllTasks(concepts, params) {
  const gridSize   = params.optionCount ?? 6;
  const maxTargets = Math.max(1, Math.floor(gridSize / 2));
  const tasks = [];

  for (const concept of concepts) {
    // One round per chunk of variations, not just the first maxTargets -
    // a concept with more variations than fit in one grid otherwise never
    // shows its later variations at all, in any session.
    for (let start = 0; start < concept.cards.length; start += maxTargets) {
      const targetCards    = concept.cards.slice(start, start + maxTargets);
      const distractorCount = gridSize - targetCards.length;
      const pool = withoutCardsShowing(concepts, concept.conceptId);
      const distractorIds  = selectDistractorConceptIds(concept.conceptId, pool, distractorCount, "medium");
      const distractorCards = distractorIds.map((cid) => {
        const dc = pool.find((c) => c.conceptId === cid);
        return pickVariation(dc);
      });

      tasks.push({
        type:         "choose_all",
        conceptId:    concept.conceptId,
        targetLabel:  concept.primary?.label ?? concept.conceptId,
        promptAudio:  concept.primary?.promptAudio ?? null,
        targetCardIds: targetCards.map((c) => c.id),
        allCards:     shuffle([...targetCards, ...distractorCards]),
      });
    }
  }

  return shuffle(tasks);
}

// Tests whether the child classifies a NAME as male or female by its own
// sound/spelling - a generalizable linguistic pattern in Russian names -
// rather than memorizing a specific photo-to-name binding. Replaces the
// former person_intro/find_person_by_name/choose_name modes, which bound one
// of 8 invented photos to one of 8 invented names: even repeated real-world
// contact with an actual person can take a long time to fix their name for
// this population, so expecting a brief flashcard drill to bind a
// never-met photo to a name was unrealistic. Reuses find_n's task shape and
// FindNTask's rendering unchanged - the only two options are a boy photo and
// a girl photo (freshly picked each task via pickVariation, for variety),
// and the "prompt" is a name instead of a category word. allCards (not
// displayConcepts) is used to reach the name_word cards directly, since
// those have no image and would otherwise need concept/card plumbing they
// don't need for anything else.
function generateNameGenderTasks(displayConcepts, allCards) {
  const nameCards = allCards.filter((card) => card.cardType === "name_word");
  const boyConcept = displayConcepts.find((c) => c.conceptId === "boy");
  const girlConcept = displayConcepts.find((c) => c.conceptId === "girl");
  if (!boyConcept || !girlConcept || !nameCards.length) return [];
  return shuffle(nameCards.map((nameCard) => {
    const isBoyName = nameCard.conceptId === "boy";
    const options = shuffle([
      { conceptId: "boy", card: pickVariation(boyConcept), isTarget: isBoyName },
      { conceptId: "girl", card: pickVariation(girlConcept), isTarget: !isBoyName },
    ]);
    return {
      type: "find_n",
      targetConceptId: nameCard.conceptId,
      targetLabel: nameCard.label,
      promptSpeech: nameCard.promptSpeech ?? `${nameCard.label}.`,
      promptAudio: nameCard.promptAudio ?? null,
      options,
    };
  }));
}

const SORT_GROUPS = {
  age: [
    { value: "child", label: "Ребёнок" },
    { value: "adult", label: "Взрослый" },
  ],
};

// people_names is the only user of this mode type; it used to also offer
// sortBy:"category" (мальчик/девочка/мужчина/женщина), cut as redundant with
// find_n, which already drills that exact discrimination - age is the one
// grouping this mode actually adds that nothing else tests.
function generateSortByAttributeTasks(concepts) {
  const sortBy = "age";
  const groups = SORT_GROUPS[sortBy];
  const cards = concepts.flatMap((concept) => concept.cards)
    .filter((card) => groups.some((group) => group.value === card?.semantic?.[sortBy]));
  return shuffle(cards.map((card) => ({
    type: "sort_by_attribute",
    conceptId: card.conceptId,
    card,
    sortBy,
    groups,
    targetValue: card.semantic[sortBy],
  })));
}

export function generateTasks(modeType, concepts, allCards, rawParams = {}, mode = null) {
  if (isProductsMode(modeType)) return generateProductTasks(modeType, allCards, rawParams);
  if (modeType === CLOTHES_SORT) return generateClothesSortTasks(allCards, rawParams);
  // mode.stepPresets: one "Ступень" setting stands for several engine params at
  // once (verbs_v2 «Покажи»: step 2 = 4 options, medium-similar distractors),
  // so the adult picks a ladder step instead of option counts and similarity.
  const params = { ...rawParams, ...(mode?.stepPresets?.[rawParams?.step] ?? {}) };
  // Cards tagged with a cardType (e.g. "situation") aren't an ordinary
  // picture/word variation and must never surface as one - strip them from
  // every mode's card pool except the mode built specifically to consume
  // them. A card that never sets cardType passes through unchanged, so this
  // is a no-op for every flashcards topic other than emotions_v2.
  // A mode (or its "Картинки" setting) may draw from one picture set only:
  // verbs_v2 keeps a "contrast" set (the same boy and mum, only the action
  // changes) for the early steps and a "variation" set (other people, objects,
  // places, styles) for generalisation. Cards with no `set` belong to every set,
  // so topics that never use it are unaffected.
  // A saved "Картинки" value only counts while the mode still offers that
  // setting (verbs_v2 dropped it in 2.1.0; old saved values must not narrow).
  const cardSet = (mode?.params?.cardSet ? params?.cardSet : null) ?? mode?.cardSet ?? "all";
  // mode.excludeAnimals: animals only on the later steps of a topic (verbs_v2:
  // not in «Знакомство») — the animal is brighter than the action.
  const inSet = (card) => (cardSet === "all" || !card.set || card.set === cardSet)
    && !(mode?.excludeAnimals && card.agent === "animal");
  const displayConcepts = concepts.map((c) => {
    const displayCards = c.cards.filter((card) => !card.cardType && !card.probeOnly && inSet(card));
    if (displayCards.length === c.cards.length) return c;
    return { ...c, cards: displayCards, primary: displayCards.find((card) => card.primary) ?? displayCards[0] ?? c.primary };
  }).filter((c) => (cardSet === "all" && !mode?.excludeAnimals) || c.cards.length > 0);
  switch (modeType) {
    case "intro":                  return generateIntroTasks(displayConcepts, { groupByConcept: mode?.groupByConcept === true, picturesPerConcept: params.picturesPerConcept });
    case "act_out":                return generateActOutTasks(displayConcepts);
    case GRAPHIC_MATRIX_MODE: return generateGraphicMatrixTasks(params.boardSize, displayConcepts[0]?.primary);
    case LINE_OPERATIONS_MODE: return generateLineOperationTasks(params.lineAction, displayConcepts[0]?.primary);
    case "mirror_draw":            return generateMirrorDrawTasks(displayConcepts);
    case "repeat_draw":            return generateRepeatDrawTasks(displayConcepts);
    case "graphic_dictation":      return generateGraphicDictationTasks(displayConcepts, params);
    case "navigator":              return generateNavigatorTasks(displayConcepts, params);
    case "coordinates":            return generateCoordinateTasks(displayConcepts);
    case "situation_emotion":      return generateSituationEmotionTasks(displayConcepts, allCards, params);
    case "situation_intro":        return generateSituationIntroTasks(displayConcepts, allCards, params);
    case "emotion_situation":      return generateEmotionSituationTasks(displayConcepts, allCards, params);
    case "emotion_control":        return generateEmotionControlTasks(displayConcepts, allCards, params);
    case "question_answer":        return generateIntroTasks(displayConcepts).map((t) => ({ ...t, type: "question_answer" }));
    case "yes_no":                 return mode?.choicePhrases ? generateYesNoChoiceTasks(displayConcepts, params, mode) : generateYesNoTasks(displayConcepts, params);
    case "find_n":                 return generateFindNTasks(displayConcepts, params);
    case "generalisation_probe":   return generateProbeTasks(concepts, params);
    case "offphoto_find_n":        return generateCardTypeFindNTasks(concepts, params, ["pictogram", "illustration", "sculpture"]);
    case "choose_word_by_picture": return Number(params.optionCount) === 2
      ? generateChooseWordPairTasks(displayConcepts, params, mode)
      : generateChooseWordTasks(displayConcepts, params);
    case "choose_all":             return generateChooseAllTasks(displayConcepts, params);
    case "name_gender":            return generateNameGenderTasks(displayConcepts, allCards);
    case "sort_by_attribute":      return generateSortByAttributeTasks(displayConcepts);
    default:                       return [];
  }
}
