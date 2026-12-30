import { withLessonLanguage } from "@/topics/lessonLanguage.js";
import { isKitchenMode, isProductsMode } from "@/topics/renderers/products/modes";
import { generateWardrobeTasks } from "@/topics/renderers/clothes_sort/engine";
import { getWardrobeLocation } from "@/topics/renderers/clothes_sort/photos";
import { CLOTHES_SORT, getSortVariant, wardrobePlacementDelay, withWardrobeCompletion } from "@/topics/renderers/clothes_sort/mode";
import { exposureKey } from '@/features/myPeople/peopleLearning';
import { saveLearningDocument } from '@/features/myPeople/peopleLearningStore';
import { PEOPLE_MODE_ID, generateLearningTasks } from '@/features/myPeople/peopleLearning';
import { applyLearningEvent } from '@/features/myPeople/peopleLearningSession';
import { normalizeLessonFlow } from "../../../shared/lesson-flow.mjs";
import { effectiveRewardSettings, rewardPolicy, rewardAttemptComplete } from "../../../shared/reward-policy.mjs";
import { selectedTopicLanguage } from "../../../shared/topic-language-contract.mjs";
import { createContentContext } from "../../../shared/topic-language-contract.mjs";
import { recordUsage } from "@/shared/hooks/useUsageTracking";
import { peopleFor } from "../../../shared/student-people.mjs";
import { useState, useCallback, useEffect, useEffectEvent, useRef } from "react";
import { useAppStore } from "@/core/store";
import { getDb, kv } from "@/core/db";
import { flushQueue } from "@/core/syncApi";
import { deriveConcepts, getConceptCards, modeWithParamEvaluation, readModeParams, readModeSelectedConceptIds } from "@/shared/utils/topicUtils";
import { ENGINE_REGISTRY } from "@/topics/renderers/engineRegistry";
import { FIGURE_GRID_ID } from "@/topics/renderers/drawing/figureGrid.js";
import { aboutMeHistory, insertRetryTrial } from "@/topics/renderers/my_people/engine";
import { generateNumberPath } from "@/topics/renderers/math_houses/numberPath.js";
import { normalizeNumberPathParams } from "@/topics/renderers/math_houses/numberPathConfig.js";
import { createSessionState, markSessionAction, handleAnswer, handleAdvance, handleQualityAnswer, handleInstantCorrect, handleInstantIncorrect, handleInPlaceIncorrect, handleStreakReset, computeSessionRecord, withWork } from "./sessionEngine";
import { persistSessionRecord } from "./sessionPersistence";
import { captureConditions, recordResponse } from "@/features/analytics/sessionMetrics";
import { useActiveSessionTimer } from "./useActiveSessionTimer";
import { isGridDrawingMode } from "./gridDrawingModes";
import { getDefaultModeSettings } from "@/topics/topicLoader";
import { applyParamLimits } from "@/topics/paramLimits";
import { persistStudentTopicLink } from "@/core/linkUtils";
import {
  createActiveSessionSnapshot,
  persistActiveSessionSnapshot,
  restoreActiveSessionState,
} from "./activeSession";

const INCORRECT_FEEDBACK_MS = 1500;
const ignoreCardEvent = () => {};

// Shared between the initial mode lookup and the loopModes auto-advance
// effect below, so both resolve a mode id the exact same way.
function resolveMode(topicRecord, modeId) {
  const modeFromTopic = topicRecord?.modes?.find((m) => m.id === modeId);
  // Override evaluation/rewardThreshold from DEFAULT_MODES — stored records may be stale.
  const defaultModeSettings = topicRecord
    ? getDefaultModeSettings(topicRecord.meta.renderer, modeId)
    : null;
  return modeFromTopic
    ? (defaultModeSettings
        ? { ...modeFromTopic, evaluation: defaultModeSettings.evaluation }
        : modeFromTopic)
    : modeId === "follow_instruction"
      ? { id: "follow_instruction", type: "follow_instruction", evaluation: "none" }
      : undefined;
}

// Shared between the top-level render and the loopModes auto-advance effect,
// so a freshly picked next mode gets the same concept selection a normal
// mode switch (via ModePickerScreen -> params) would have produced.
export function resolveModeSelection(topicRecord, mode, link, isReading, activeTextId) {
  const selectedStudent = useAppStore.getState().students.find(s => s.id === useAppStore.getState().activeStudentId);
  const settings = effectiveRewardSettings(selectedStudent?.rewardSettings);
  // ZIP renderers forward intermediate mistakes; the engine applies strictness.
  let sessionParams = { ...applyParamLimits(mode?.params, readModeParams(link.params, mode)), strictStars: true,
    rewardPolicyVersion: 2, rewardLossMode: settings.lossMode };
  sessionParams = withLessonLanguage(topicRecord, mode, sessionParams, link.params);
  if (mode?.id === "read_stories" && mode.params?.selectedMicroStories) {
    const saved = readModeParams(link.params, mode);
    sessionParams.storyVideo = saved.storyVideo === true;
    sessionParams.storyVideoBar = [70, 80, 90, 100].includes(saved.storyVideoBar) ? saved.storyVideoBar : 80;
    sessionParams.videoAtEnd = false;
  }
  if (isProductsMode(mode?.type)) return { sessionParams, selectedConceptIds: [] };
  if (mode?.type === CLOTHES_SORT) {
    return { sessionParams: { ...sessionParams, sortVariant: getSortVariant(sessionParams) }, selectedConceptIds: [] };
  }
  if (mode?.type === "number_path") {
    sessionParams = normalizeNumberPathParams(sessionParams);
  }
  if (mode?.id === PEOPLE_MODE_ID) {
    const store = useAppStore.getState();
    const saved = store.activeSessionSnapshot?.context;
    const plan = store.myPeopleLaunchPlan?.studentId === store.activeStudentId ? store.myPeopleLaunchPlan
      : saved?.studentId === store.activeStudentId && saved?.modeId === PEOPLE_MODE_ID ? store.activeSessionSnapshot.sessionState.statistics?.conditions?.params : null;
    sessionParams = { ...sessionParams, ...plan };
    return { sessionParams, selectedConceptIds: sessionParams.targetPersonIds ?? [] };
  }
  if (topicRecord?.languageContract) {
    sessionParams.contentLanguage = selectedTopicLanguage(topicRecord, link.params);
  }
  if (topicRecord?.meta.renderer === 'drawing' && mode?.type === 'drawing_steps') {
    const chosen = topicRecord.cards.find(card => card.id !== FIGURE_GRID_ID && card.id === sessionParams.drawingCardId && card.lesson?.steps?.length);
    if (chosen) return { sessionParams, selectedConceptIds: [chosen.conceptId ?? chosen.id] };
  }
  const isFigurePickerMode = topicRecord?.meta?.id === "symmetry_draw"
    && ["mirror_draw", "repeat_draw", "graphic_dictation"].includes(mode?.type);
  const defaultModeConceptIds = getConceptCards(topicRecord, mode, sessionParams)
    // Every figure in the drawing gallery is a distinct exercise. Older
    // imported mirror cards do not all carry `primary: true`, so applying
    // that generic flashcard convention here silently shrinks a chosen set
    // of five figures to the three legacy-primary cards.
    .filter((c) => isFigurePickerMode || c.primary)
    .map((c) => c.conceptId);
  // The visual figure controls are a complete, mode-specific selection. A
  // legacy concept-picker value may still be stored for the same mode, but it
  // must not narrow either a manual set or a difficulty-filtered gallery.
  const hasFigureGalleryFilter = isFigurePickerMode;
  const modeSelectedConceptIds = mode
    ? readModeSelectedConceptIds(topicRecord, mode, link.selectedConceptIds?.length ? link.selectedConceptIds : null, sessionParams)
    : (link.selectedConceptIds?.length ? link.selectedConceptIds : null);
  // A newly added scoped mode can inherit an old saved selection whose ids do
  // not belong to its own card pool. Do not let that stale selection create an
  // empty session: retain valid ids, otherwise start with the mode defaults.
  const validSelectedConceptIds = modeSelectedConceptIds?.filter((id) => defaultModeConceptIds.includes(id)) ?? [];
  const selectedConceptIds = isReading
    ? (activeTextId ? [activeTextId] : [])
    : (hasFigureGalleryFilter
        ? defaultModeConceptIds
        : (validSelectedConceptIds.length ? validSelectedConceptIds : defaultModeConceptIds));
  return { sessionParams, selectedConceptIds };
}

// A copy of tasks[index] put 3 tasks later (or at the end), once: a copy is not copied again.
export function insertCopyLater(tasks, index, gap = 3) {
  const task = tasks?.[index];
  if (!task || task.retry) return tasks;
  const copy = { ...task, retry: true, ...(task.taskId ? { taskId: `${task.taskId}_r` } : {}) };
  const at = Math.min(index + 1 + gap, tasks.length);
  return [...tasks.slice(0, at), copy, ...tasks.slice(at)];
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Spatial prepositions use their own `relations` multi-select in Params.
// That choice must be authoritative: a legacy selection from the generic
// concept picker belongs to an older version of the topic and can otherwise
// hide the cards requested by the new control.
export function cardsForRenderer(topicRecord, mode, selectedConceptIds) {
  const allCards = topicRecord?.cards ?? [];
  const selectedIds = new Set(selectedConceptIds ?? []);
  const selectedCards = shuffle(allCards.filter((card) => selectedIds.has(card.conceptId)));
  const modeHasCategoryParam = Boolean(mode?.params?.category);
  const spatialRelationsOwnFilter = topicRecord?.meta?.renderer === "spatial_prepositions"
    && mode?.params?.relations?.type === "enum_multi";

  return {
    selectedCards,
    // `mode.allCards`: the mode walks the whole topic itself (letter_bridge's
    // «Учим алфавит» goes block by block), so the concept picker is not used.
    cards: modeHasCategoryParam || spatialRelationsOwnFilter || mode?.allCards
      ? allCards
      : (selectedCards.length ? selectedCards : allCards),
  };
}

export function buildGeneratedSessionState({
  topicRecord,
  mode,
  activeStudentId,
  activeTopicId,
  activeTextId,
  activeText,
  activeStudent,
  link,
  selectedConceptIds,
  sessionParams,
}) {
  if (!topicRecord || !mode) return null;

  let languageContext = null;
  if (topicRecord.languageContract) {
    // The catalog can insert navigation entries into an installed topic.
    // They lead to settings or another topic and do not deliver lesson material.
    const materialModes = topicRecord.modes.filter(({ type }) => type !== "topic_link");
    try { languageContext = createContentContext({ ...topicRecord, modes: materialModes }, mode, sessionParams); }
    catch { return null; } // Invalid/unavailable material must never start with a fallback.
  }
  const contentArgs = languageContext ? [languageContext, topicRecord.languageResources.content[languageContext.contentLanguage]] : [];
  const renderer = topicRecord.meta.renderer;
  let tasks;
  let isDeckMode = false;

  if (renderer === "reading") {
    const generateTasks = ENGINE_REGISTRY.reading;
    tasks = generateTasks
      ? generateTasks(mode, topicRecord, activeTextId, sessionParams, activeText)
      : [];
    // Persist the order with the task so returning to the text never changes the question.
    if (topicRecord.meta.id === "reading_short_stories" && mode.type === "read_text") {
      tasks = tasks.map(task => {
        if (!task.storyQuestions?.length) return task;
        const search = task.storyQuestions.filter(q => q.kind === "find");
        if (search.length < 2) return task;
        const mixed = shuffle([...search]);
        if (mixed.every((q, i) => q === search[i])) mixed.push(mixed.shift());
        return { ...task, storyQuestions: [...mixed, ...task.storyQuestions.filter(q => q.kind !== "find")] };
      });
    }
  } else if (renderer === "flashcards") {
    const allConcepts = deriveConcepts(topicRecord.cards);
    // These drills do not use parent-selectable picture concepts. Their one
    // metadata card is part of the mode itself, so an old saved selection must
    // never be allowed to filter it away and leave the session with no tasks.
    const isSelfContainedDrill = ["navigator", "coordinates"].includes(mode.type) || isGridDrawingMode(mode.type);
    const selected = isSelfContainedDrill
      ? allConcepts.filter((c) => c.cards.some((card) => card.taskKind === mode.type))
      : allConcepts.filter((c) => selectedConceptIds.includes(c.conceptId));
    const deckPos = link.deckPosition ?? 0;
    const safeStart = selected.length > 0 ? deckPos % selected.length : 0;
    const concepts = shuffle(safeStart === 0 ? selected : [...selected.slice(safeStart), ...selected.slice(0, safeStart)]);
    const generateTasks = ENGINE_REGISTRY.flashcards;
    tasks = generateTasks ? generateTasks(mode.type, concepts, topicRecord.cards, sessionParams, mode) : [];
    isDeckMode = true;
  } else if (renderer === "function_cards") {
    const allConcepts = deriveConcepts(topicRecord.cards);
    const selected = allConcepts.filter((c) => selectedConceptIds.includes(c.conceptId));
    const deckPos = link.deckPosition ?? 0;
    const safeStart = selected.length > 0 ? deckPos % selected.length : 0;
    const concepts = shuffle(safeStart === 0 ? selected : [...selected.slice(safeStart), ...selected.slice(0, safeStart)]);
    const generateTasks = ENGINE_REGISTRY.function_cards;
    tasks = generateTasks ? generateTasks(mode.type, concepts, topicRecord.cards, sessionParams) : [];
    isDeckMode = true;
  } else if (renderer === "sentence_puzzle") {
    const generateTasks = ENGINE_REGISTRY.sentence_puzzle;
    const spSelected = link.selectedConceptIds?.length ? link.selectedConceptIds : null;
    tasks = generateTasks ? generateTasks(mode, topicRecord, sessionParams, activeStudent, spSelected) : [];
  } else if (renderer === "magnetic_alphabet") {
    const generateTasks = ENGINE_REGISTRY.magnetic_alphabet;
    tasks = generateTasks ? generateTasks(mode, topicRecord, sessionParams) : [];
  } else if (renderer === "narrative") {
    const generateTasks = ENGINE_REGISTRY.narrative;
    tasks = generateTasks ? generateTasks(mode, topicRecord, sessionParams, selectedConceptIds) : [];
  } else if (renderer === "print_materials") {
    const generateTasks = ENGINE_REGISTRY.print_materials;
    tasks = generateTasks ? generateTasks(mode, topicRecord) : [];
  } else if (renderer === "propis2") {
    // Own branch (not the generic `else` below) because "Диктант" needs the full word/text
    // banks (topicRecord.words/texts) to draw a random session from, not just topicRecord.cards
    // -- every other propis mode still only reads .cards off this same object, so passing the
    // whole topicRecord through changes nothing for them (propis/engine.js's own
    // `Array.isArray(cards) ? cards : (cards?.cards ?? [])` already tolerates either shape).
    // `propis2` copied «Узнай букву», «Строчная и заглавная», «Диктант» from it (2026-10-10): the same whole-record call
    const generateTasks = ENGINE_REGISTRY[renderer];
    const sessionSize = 500;
    tasks = generateTasks ? generateTasks(mode, topicRecord, sessionSize, sessionParams) : [];
  } else if (renderer === "my_people" && mode.id === PEOPLE_MODE_ID) {
    if (sessionParams.schemaVersion !== 2 || !sessionParams.id || !sessionParams.targetPersonIds?.length) return null;
    tasks = generateLearningTasks(activeStudent, sessionParams, sessionParams.exposures ?? {});
    if (!tasks.length) return null;
  } else if (renderer === "my_people") {
    const generateTasks = ENGINE_REGISTRY.my_people;
    // «Обо мне» picks its questions from what earlier lessons recorded.
    const history = aboutMeHistory(useAppStore.getState().sessions, activeStudent?.id, topicRecord?.meta?.id);
    tasks = generateTasks ? generateTasks(mode, activeStudent, sessionParams, new Map(), {}, 0, history) : [];
  } else {
    const generateTasks = ENGINE_REGISTRY[renderer];
    const sessionSize = 500;
    // Category filters, and spatial prepositions' own relation selector, are
    // authoritative — pass the full topic pool so an older generic concept
    // selection cannot silently hide the requested cards.
    const { selectedCards, cards: cardsForEngine } = cardsForRenderer(topicRecord, mode, selectedConceptIds);
    tasks = generateTasks
      ? generateTasks(mode, cardsForEngine, sessionSize, sessionParams, ...contentArgs)
      : [];
    // If the concept filter excluded cards required for this mode (e.g. only finger cards
    // selected but mode needs arithmetic cards), fall back to all cards so the session starts.
    if (!tasks.length && selectedCards.length && generateTasks) {
      tasks = generateTasks(mode, topicRecord.cards, sessionSize, sessionParams, ...contentArgs);
    }
  }

  const sessionConceptIds = renderer === "my_people" || mode.type === "number_path"
    ? [...new Set(tasks.flatMap((task) => task.progressConceptIds ?? [task.targetConceptId ?? task.conceptId]).filter(Boolean))]
    : selectedConceptIds;

  const baseState = createSessionState(
    tasks,
    mode,
    activeStudentId,
    activeTopicId,
    topicRecord.meta.version,
    sessionConceptIds,
    renderer === "reading" ? activeTextId : null,
    isDeckMode,
    link.answersPerStar ?? 1,
    // «Строгий подсчёт» is set before the lesson on the «Видеоприз» plate (owner, 2026-11-04), kept per
    // topic in link.strictStars, on unless switched off there: on — a mistake burns stars by the
    // student's rule (one / all), off — stars do not burn (shared/reward-policy.mjs applyRewardMistake).
    link.strictStars ?? mode?.rewardDefaults?.strictStars ?? true,
    rewardPolicy(effectiveRewardSettings(activeStudent?.rewardSettings), effectiveRewardSettings(activeStudent?.rewardSettings).lossMode),
  );

  baseState.rewardSettings = effectiveRewardSettings(activeStudent?.rewardSettings);
  baseState.statistics.conditions = captureConditions(topicRecord, mode, { ...sessionParams, strictStars: baseState.strictStars }, tasks, sessionConceptIds, renderer === "reading" ? activeTextId : null);

  if (mode.id === PEOPLE_MODE_ID) {
    baseState.statistics.myPeople = { schemaVersion: 2, trials: [], progress: {} };
    baseState.conceptIds = sessionParams.targetPersonIds ?? [];
  }
  if (languageContext) {
    baseState.languageContext = languageContext;
    baseState.statistics.conditions.languageContext = languageContext;
  }

  if (mode.type === "assemble_text") {
    const totalWords = tasks.reduce((sum, task) => sum + (task.tokenCount ?? 0), 0);
    return { ...baseState, totalWords };
  }

  return baseState;
}

export function useSessionEngine() {
  const activeStudentId   = useAppStore((s) => s.activeStudentId);
  const activeTopicId     = useAppStore((s) => s.activeTopicId);
  const activeTextId      = useAppStore((s) => s.activeTextId);
  const activeText        = useAppStore((s) => s.activeText);
  const activeModeId      = useAppStore((s) => s.activeModeId);
  const topicRecords      = useAppStore((s) => s.topicRecords);
  const students          = useAppStore((s) => s.students);
  const studentTopicLinks = useAppStore((s) => s.studentTopicLinks);
  const appendSession     = useAppStore((s) => s.appendSession);
  const activeSessionSnapshot = useAppStore((s) => s.activeSessionSnapshot);
  const setActiveSessionSnapshot = useAppStore((s) => s.setActiveSessionSnapshot);
  const clearActiveSessionSnapshot = useAppStore((s) => s.clearActiveSessionSnapshot);
  // Legacy confirmation handlers remain dormant; pacing belongs to this student.
  const adultConfirmAdvance = false;
  const flow = normalizeLessonFlow(students.find(s => s.id === activeStudentId)?.lessonFlow);
  const tapToAdvance = activeModeId === "story_forms" || flow.advance === "tap";
  const autoAdvanceDelay = flow.delaySeconds;

  const setActiveModeId = useAppStore((s) => s.setActiveModeId);

  const topicRecord = topicRecords.find((r) => r.meta.id === activeTopicId);
  // Override evaluation/rewardThreshold from DEFAULT_MODES — stored records may be stale.
  const defaultModeSettings = topicRecord
    ? getDefaultModeSettings(topicRecord.meta.renderer, activeModeId)
    : null;
  const baseMode = resolveMode(topicRecord, activeModeId);
  const activeStudent = students.find((s) => s.id === activeStudentId) ?? null;

  const linkKey = `${activeStudentId}_${activeTopicId}`;
  const link = studentTopicLinks[linkKey] ?? {};
  const rewardConfig = {
    // Poems only use the adult PIN menu. Leave shared reading preferences intact.
    videoRewardEnabled: baseMode?.type !== "verses" && (link.videoRewardEnabled ?? true),
    rewardThreshold: link.rewardThreshold ?? defaultModeSettings?.rewardThreshold ?? 90,
    hasRewardVideos: (activeStudent?.rewardVideos?.length ?? 0) > 0,
  };
  const isReading = topicRecord?.meta.renderer === "reading";
  const { sessionParams, selectedConceptIds } = resolveModeSelection(topicRecord, baseMode, link, isReading, activeTextId);
  const mode = withWardrobeCompletion(modeWithParamEvaluation(baseMode, sessionParams), sessionParams);
  const isWardrobe = Boolean(mode?.rewardOnCompletion) && mode.type === CLOTHES_SORT;
  const isPlacementBoard = isWardrobe || isKitchenMode(mode?.type);

  const bookmarkKey = activeStudentId && activeTopicId === "reading_short_stories" && activeModeId === "read_stories"
    ? `microStories:last:${activeStudentId}` : null;
  const [sessionState, setSessionState] = useState(() => {
    const generatedState = buildGeneratedSessionState({
      topicRecord,
      mode,
      activeStudentId,
      activeTopicId,
      activeTextId,
      activeText,
      activeStudent,
      link,
      selectedConceptIds,
      sessionParams,
    });
    if (!generatedState) return null;

    const restored = restoreActiveSessionState(activeSessionSnapshot, {
      studentId: activeStudentId,
      topicId: activeTopicId,
      textId: isReading ? activeTextId : null,
      modeId: activeModeId,
      topicVersion: topicRecord.meta.version,
      compatibleTopicVersions: topicRecord.meta.resumeCompatibleFrom,
      conceptIds: mode.type === "number_path" ? generatedState.conceptIds : selectedConceptIds,
      languageContext: generatedState.languageContext,
      params: generatedState.statistics?.conditions?.params,
      rewardPolicy: generatedState.rewardPolicy,
      rewardSettings: generatedState.rewardSettings,
      strictStars: generatedState.strictStars,
    });
    if (isWardrobe && restored && !restored.mode?.rewardOnCompletion) {
      // Carry over the garments still visible in the old closet and the current card.
      const current = restored.tasks[restored.taskIndex];
      const kept = [...current.placed, current.photo];
      return {
        ...restored, mode, tasks: generateWardrobeTasks(topicRecord.cards, kept),
        taskIndex: kept.length - 1, streakCount: 0, rewardEarnedCount: 0,
      };
    }
    if (!restored && bookmarkKey && generatedState.tasks[0]?.text?.storyStage === "micro") {
      try {
        const last = localStorage.getItem(bookmarkKey);
        const index = generatedState.tasks.findIndex(task => task.text?.id === last);
        if (index > 0) return { ...generatedState, taskIndex: index };
      } catch { /* Storage can be disabled. */ }
    }
    return restored ?? generatedState;
  });
  const openStory = sessionState?.tasks?.[sessionState.taskIndex]?.text;
  useEffect(() => {
    if (bookmarkKey && openStory?.storyStage === "micro") {
      try { localStorage.setItem(bookmarkKey, openStory.id); } catch { /* Optional bookmark. */ }
    }
  }, [bookmarkKey, openStory]);
  const { getActiveDurationMs } = useActiveSessionTimer(
    Boolean(sessionState && sessionState.status !== "completed"),
    sessionState?.id ?? sessionState?.startedAt,
    sessionState?.persistedActiveDurationMs ?? 0,
  );

  // Recovery: if the session was built without adult cards (closeAdults not yet
  // in the store at mount time), rebuild as soon as the store catches up — but
  // only while the user hasn't made any progress yet.
  useEffect(() => {
    if (!sessionState || !mode) return;
    if (sessionState.taskIndex > 0 || sessionState.correctCount > 0) return;
    if (topicRecord?.meta?.renderer !== "sentence_puzzle") return;
    if (!peopleFor(activeStudent, 'sentences').length) return;
    const hasAdultCards = sessionState.tasks.some((t) => t.pool?.some((c) => c.id?.startsWith("adult_")));
    if (hasAdultCards) return;

    const generateTasks = ENGINE_REGISTRY["sentence_puzzle"];
    const spSelected = link.selectedConceptIds?.length ? link.selectedConceptIds : null;
    const tasks = generateTasks ? generateTasks(mode, topicRecord, sessionParams, activeStudent, spSelected) : [];
    if (!tasks.length) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessionState(() => {
      const rebuilt = createSessionState(tasks, mode, activeStudentId, activeTopicId, topicRecord.meta.version, selectedConceptIds, null, false, link.answersPerStar ?? 1,
        link.strictStars ?? mode?.rewardDefaults?.strictStars ?? true,
        rewardPolicy(effectiveRewardSettings(activeStudent?.rewardSettings), effectiveRewardSettings(activeStudent?.rewardSettings).lossMode));
      rebuilt.rewardSettings = effectiveRewardSettings(activeStudent?.rewardSettings);
      rebuilt.statistics.conditions = captureConditions(topicRecord, mode, { ...sessionParams, strictStars: rebuilt.strictStars }, tasks, selectedConceptIds, null);
      return rebuilt;
    });
  }, [activeStudent]); // eslint-disable-line react-hooks/exhaustive-deps

  const [completedRecord, setCompletedRecord] = useState(null);
  const [rewardPending, setRewardPending] = useState(false);
  const rewardPendingRef = useRef(false);
  const deferredAutoAdvanceRef = useRef(null);
  const [deckExhausted, setDeckExhausted] = useState(false);
  const [sessionSaveError, setSessionSaveError] = useState(null);
  const lastRewardEarnedCountRef = useRef(sessionState?.rewardEarnedCount ?? 0);

  // meta.loopModes topics (currently just people_names) never show the
  // "Начать снова / Завершить" deck-exhausted dialog while inside the loop:
  // the deck's own end is treated as a cue to move straight into the next
  // mode in topicRecord.modes (wrapping past the last one), so a single
  // continuous session cycles through the core teaching modes. The adult is
  // the only one who ends the session, via the existing header close button
  // — see SessionHeader/openSessionExitPrompt.
  //
  // A mode flagged mode.excludeFromLoop (people_names: question_answer,
  // generalisation_probe, pictogram_find_n, illustration_find_n) is a
  // diagnostic/probe step whose own methodology text says "only after
  // confident mastery elsewhere" — the opposite of something that should
  // fire unconditionally on a timer-free autoplay loop. It is reachable only
  // by an adult deliberately picking it from the mode picker; once its deck
  // is exhausted, this effect leaves deckExhausted alone so the normal
  // restart/finish dialog shows instead of silently continuing the loop.
  useEffect(() => {
    if (!deckExhausted || !topicRecord?.meta?.loopModes) return;
    if (mode?.excludeFromLoop) return;
    const modes = topicRecord.modes ?? [];
    if (!modes.length) return;
    const startIndex = modes.findIndex((m) => m.id === activeModeId);
    // Some modes (e.g. people_names' generalisation_probe) legitimately have
    // no tasks yet — they need content the deck doesn't have today (held-out
    // photos). A 0-task mode never reaches "deck_exhausted" on its own, so
    // landing on one here would otherwise strand the loop on the "нет
    // подходящих предложений" fallback screen. Try each mode in turn and
    // settle on the first one that actually has cards and isn't itself
    // excluded from the loop.
    for (let step = 1; step <= modes.length; step++) {
      const candidateId = modes[(startIndex + step) % modes.length]?.id;
      const candidateMode = resolveMode(topicRecord, candidateId);
      if (!candidateMode || candidateMode.excludeFromLoop) continue;
      const { sessionParams: candidateParams, selectedConceptIds: candidateSelected } =
        resolveModeSelection(topicRecord, candidateMode, link, isReading, activeTextId);
      const newState = buildGeneratedSessionState({
        topicRecord, mode: candidateMode, activeStudentId, activeTopicId,
        activeTextId, activeText, activeStudent, link,
        selectedConceptIds: candidateSelected, sessionParams: candidateParams,
      });
      if (!newState || newState.tasks.length === 0) continue;
      let cancelled = false;
      // Archive this mode before replacing its counters and card queue.
      finishSession(sessionState, { showSummary: false }).then(() => {
        if (cancelled) return;
        setSessionSaveError(null);
        setDeckExhausted(false);
        setActiveModeId(candidateId);
        setSessionState(newState);
      }).catch(() => {
        if (!cancelled) setSessionSaveError("session.saveError");
      });
      return () => { cancelled = true; };
    }
  }, [deckExhausted, topicRecord, activeModeId, mode?.excludeFromLoop, link, isReading, activeTextId, activeStudentId, activeTopicId, activeText, activeStudent, setActiveModeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const completedUsageIds = useRef(new Set());
  const currentUsageId = useRef(null);
  useEffect(() => {
    const id = sessionState?.id ?? (sessionState?.startedAt ? `session_${sessionState.startedAt}_${activeTopicId}` : null);
    if (!id) return undefined;
    currentUsageId.current = id;
    const owner = useAppStore.getState().account?.id;
    if (!owner) return undefined;
    recordUsage("session_start", {id:`session-start:${id}`,sessionId:id,topicId:activeTopicId,mode:activeModeId,accountId:owner});
    return () => {
      currentUsageId.current = null;
      // StrictMode cleanup is followed by the same effect synchronously.
      queueMicrotask(() => {
        if (currentUsageId.current === id || completedUsageIds.current.has(id)) return;
        recordUsage("session_exit", {id:`session-exit:${id}`,sessionId:id,topicId:activeTopicId,mode:activeModeId,accountId:owner});
      });
    };
  }, [sessionState?.id, activeTopicId, activeModeId]);

  const sessionOwner = useRef(useAppStore.getState().account?.id).current;
  const savedExposures = useRef(new Set());
  useEffect(() => {
    for (const trial of sessionState?.statistics?.myPeople?.trials ?? []) {
      if (trial.outcome !== 'presented' || savedExposures.current.has(trial.trialId)) continue;
      const task = sessionState.tasks.find(t => t.trialId === trial.trialId);
      if (!task) continue;
      savedExposures.current.add(trial.trialId);
      const key = exposureKey(task);
      saveLearningDocument(sessionOwner, activeStudentId, 'exposure', encodeURIComponent(key), { exposureKey: key })
        .then(() => flushQueue()).catch(() => savedExposures.current.delete(trial.trialId));
    }
  }, [sessionState?.statistics?.myPeople?.trials, activeStudentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedRecords = useRef(new Map());
  const pendingRecords = useRef(new Map());

  async function finishSession(state, { showSummary = true } = {}) {
    const id = state.id ?? `session_${state.startedAt}_${activeTopicId}`;
    if (savedRecords.current.has(id)) {
      const record = savedRecords.current.get(id);
      if (showSummary) setCompletedRecord(record);
      return record;
    }
    if (pendingRecords.current.has(id)) {
      const record = await pendingRecords.current.get(id);
      if (showSummary) setCompletedRecord(record);
      return record;
    }
    const saving = persistSession();
    pendingRecords.current.set(id, saving);
    try {
      return await saving;
    } finally {
      pendingRecords.current.delete(id);
    }

    async function persistSession() {
      // Deck position is managed by deck actions. taskIndex counts tasks,
      // not concepts, so using it here would corrupt the next deck's start.

      const record = {
        ...computeSessionRecord(state, activeStudentId, activeTopicId, topicRecord.meta.version, [], {
          activeDurationMs: Math.round(getActiveDurationMs()),
          elapsedDurationMs: Math.max(0, Date.now() - new Date(state.startedAt).getTime()),
          paramsSnapshot: state.statistics?.conditions?.params ?? sessionParams,
          completedAt: state.lastActivityAt,
          entryPoint: "therapist",
        }),
        reward: {
          videoEnabled: Boolean(rewardConfig.videoRewardEnabled),
          videoAvailable: Boolean(rewardConfig.hasRewardVideos && rewardConfig.videoRewardEnabled),
          earned: (state.rewardEarnedCount ?? 0) > 0,
        },
      };
      const db = await getDb();
      await kv.set(db, "lastContext", {
        studentId: activeStudentId,
        topicId:   activeTopicId,
        textId:    activeTextId ?? null,
        modeId:    activeModeId,
      });
      const persisted = await persistSessionRecord(db, record, { clearSnapshot: true });
      if (persisted.recordState === "checkpoint") throw new Error("Результат изменился. Повторите завершение занятия.");
      flushQueue().catch(() => {});
      clearActiveSessionSnapshot();
      completedUsageIds.current.add(id);
      savedRecords.current.set(id, record);
      appendSession(record);
      if (showSummary) setCompletedRecord(record);
      return record;
    }
  }

  async function finishCurrentSession() {
    if (!sessionState) throw new Error("No active session");
    return finishSession(sessionState, { showSummary: false });
  }

  const checkpointRef = useRef(null);
  useEffect(() => {
    if (!sessionState || !topicRecord || !activeModeId) return undefined;
    if (sessionState.status === "completed") return undefined;
    const activeDurationMs = Math.round(getActiveDurationMs());
    const snapshot = createActiveSessionSnapshot(
      {
        studentId: activeStudentId,
        topicId: activeTopicId,
        textId: isReading ? activeTextId : null,
        modeId: activeModeId,
      },
      { ...sessionState, persistedActiveDurationMs: activeDurationMs },
    );

    setActiveSessionSnapshot(snapshot);

    const hasActivity = (sessionState.recordRevision ?? 0) > 0 || sessionState.correctCount > 0 || sessionState.incorrectCount > 0 || sessionState.taskIndex > 0 || sessionState.assessments?.length > 0;
    if (!hasActivity) {
      checkpointRef.current = null;
      getDb().then(db => persistActiveSessionSnapshot(db, snapshot)).catch(() => {});
      return undefined;
    }
    const record = computeSessionRecord(sessionState, activeStudentId, activeTopicId, topicRecord.meta.version, [], {
      activeDurationMs, elapsedDurationMs: Math.max(0, Date.now() - Date.parse(sessionState.startedAt)),
      paramsSnapshot: sessionState.statistics?.conditions?.params ?? sessionParams,
      completionReason: "checkpoint", recordState: "checkpoint", completedAt: sessionState.lastActivityAt,
    });
    const save = () => {
      const duration = Math.round(getActiveDurationMs());
      const updatedRecord = { ...record, activeDurationMs: duration, recordUpdatedAt: new Date().toISOString() };
      const updatedSnapshot = { ...snapshot, updatedAt: updatedRecord.recordUpdatedAt,
        sessionState: { ...snapshot.sessionState, persistedActiveDurationMs: duration } };
      return getDb().then(db => persistSessionRecord(db, updatedRecord, { snapshot: updatedSnapshot })).then(saved => {
        if (!savedRecords.current.has(saved.id)) appendSession(saved);
        setSessionSaveError(null);
      });
    };
    checkpointRef.current = save;
    save().catch(() => setSessionSaveError("session.checkpointError"));
    return undefined;
  // Settings are frozen in the session's conditions; their live object is recreated on render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeModeId,
    activeStudentId,
    activeTextId,
    activeTopicId,
    isReading,
    sessionState,
    setActiveSessionSnapshot,
    topicRecord,
    appendSession,
    getActiveDurationMs,
  ]);

  useEffect(() => {
    const flush = () => {
      const pending = checkpointRef.current?.();
      Promise.resolve(pending).then(() => flushQueue()).catch(() => {});
    };
    const onHidden = () => { if (document.hidden) flush(); };
    const interval = window.setInterval(flush, 10_000);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", flush);
      if (checkpointRef.current) flush();
    };
  }, []);

  useEffect(() => {
    if (!sessionState) return;
    const earned = sessionState.rewardEarnedCount ?? 0;
    if (earned > lastRewardEarnedCountRef.current) {
      lastRewardEarnedCountRef.current = earned;
      if (rewardConfig.hasRewardVideos && rewardConfig.videoRewardEnabled) {
        rewardPendingRef.current = true;
        const timer = window.setTimeout(() => setRewardPending(true), 0);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
  }, [sessionState?.rewardEarnedCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearRewardPending = useCallback(() => {
    rewardPendingRef.current = false;
    setRewardPending(false);
    const advance = deferredAutoAdvanceRef.current;
    deferredAutoAdvanceRef.current = null;
    advance?.();
  }, []);

  const advanceTask = useCallback((state) => {
    if (state.mode?.type === 'drawing_coloring' && state.taskIndex + 1 >= state.tasks.length) {
      const next = handleAdvance(state);
      const tasks = ENGINE_REGISTRY.drawing(state.mode, topicRecord.cards, undefined, sessionParams);
      return tasks.length ? {...next, tasks, taskIndex:0} : next;
    }
    const isMyPeopleRoundEnd = state.mode?.regenerateOnLoop
      && state.taskIndex + 1 >= state.tasks.length;
    const next = handleAdvance(state);
    if (state.mode?.type === "number_path" && state.taskIndex + 1 >= state.tasks.length && next.status === "task_active") {
      const tasks = generateNumberPath(topicRecord.cards, sessionParams, state.tasks);
      return tasks.length ? { ...next, tasks } : next;
    }
    if (!isMyPeopleRoundEnd) return next;

    // A new round must be generated, not merely reordered: this refreshes
    // answer placement and gives people with several photos another image.
    const generateTasks = ENGINE_REGISTRY.my_people;
    const previousImages = new Map(
      state.tasks.flatMap((task) => (task.entries ?? []).map((entry) => [
        `${entry.personId}:${task.axis}`,
        entry.image,
      ])),
    );
    // Introductions are capped per lesson, not per round (engine's
    // MAX_NEW_PER_SESSION): carry who was already introduced forward.
    const sessionIntroduced = {};
    for (const [axis, ids] of Object.entries(state.myPeopleIntroduced ?? {})) sessionIntroduced[axis] = new Set(ids);
    for (const task of state.tasks) {
      // «Покажи» introduces newcomers too (task.introduces), by the axis of
      // the word it asked with.
      if (task.type !== "person_intro" && !(task.type === "person_point" && task.introduces)) continue;
      (sessionIntroduced[task.axis] ??= new Set()).add(task.personId);
    }
    const round = (state.myPeopleRound ?? 0) + 1;
    // Earlier lessons plus this one's answers so far, so the next round of
    // «Обо мне» moves on to questions it hasn't asked yet.
    const history = aboutMeHistory(useAppStore.getState().sessions, activeStudent?.id, state.topicId);
    const now = new Date().toISOString();
    for (const assessment of state.assessments ?? []) {
      if (String(assessment.conceptId ?? "").startsWith("about_q:")) history.set(assessment.conceptId, { askedAt: now, quality: assessment.quality });
    }
    const tasks = generateTasks ? generateTasks(state.mode, activeStudent, sessionParams, previousImages, sessionIntroduced, round, history) : [];
    if (!tasks.length) return next;
    const roundConceptIds = tasks.flatMap((task) => task.progressConceptIds ?? [task.targetConceptId ?? task.conceptId]);
    return {
      ...next,
      tasks,
      taskIndex: 0,
      conceptIds: [...new Set([...(state.conceptIds ?? []), ...roundConceptIds])],
      myPeopleRound: round,
      myPeopleIntroduced: Object.fromEntries(Object.entries(sessionIntroduced).map(([axis, ids]) => [axis, [...ids]])),
    };
  }, [activeStudent, sessionParams, topicRecord]);

  // A grammar answer is a subtask, not a request to advance the story.
  const onStoryForm = useCallback(attempt => {
    setSessionState(previous => {
      if (previous?.status !== "task_active" || previous.tasks[previous.taskIndex]?.textId !== attempt.textId) return previous;
      const state = markSessionAction(previous);
      return { ...state, statistics: { ...state.statistics,
        storyForms: [...(state.statistics?.storyForms ?? []), attempt] } };
    });
  }, []);

  const onStoryReview = useCallback((textId, update) => {
    setSessionState(previous => {
      if (previous?.status !== "task_active" || previous.tasks[previous.taskIndex]?.textId !== textId) return previous;
      const reviews = previous.statistics?.storyReviews ?? {};
      const review = update(reviews[textId] ?? {});
      if (review === reviews[textId]) return previous;
      const state = markSessionAction(previous);
      return { ...state, statistics: { ...state.statistics, storyReviews: { ...reviews, [textId]: review } } };
    });
  }, []);

  const onSelectStory = useCallback((index) => {
    setSessionState(s => {
      if (s?.status !== "task_active" || !Number.isInteger(index) || index === s.taskIndex) return s;
      const task = s.tasks[index];
      if (task?.type !== "read_text" || task.text?.storyStage !== "micro") return s;
      return { ...rewardAttemptComplete(markSessionAction(s)), taskIndex: index,
        ...(s.statistics ? { statistics: { ...s.statistics, current: null } } : {}) };
    });
  }, []);

  const onPrevious = useCallback(() => {
    setSessionState(s => {
      if (s.mode?.id === PEOPLE_MODE_ID) return s;
      if (s.taskIndex <= 0) return s;
      return { ...rewardAttemptComplete(markSessionAction(s)), taskIndex: s.taskIndex - 1, status: "task_active", ...(s.statistics ? { statistics: { ...s.statistics, current: null } } : {}) };
    });
  }, []);

  // holdMs: the board stays until its spoken answer ends (the kitchen, «Рис — в шкаф»).
  const answerHoldRef = useRef(0);
  const onCorrect = useCallback((conceptId, cardId, options = {}) => {
    answerHoldRef.current = Number(options.holdMs) || 0;
    if (options.assisted && !isPlacementBoard) {
      setSessionState((s) => {
        // retryLater: the task answered only with help comes back 3 tasks later, as a copy
        // («Буквы и звуки», mode 7 «Какую букву пишем?»).
        const base = options.retryLater ? { ...s, tasks: insertCopyLater(s.tasks, s.taskIndex) } : s;
        const next = advanceTask(recordResponse(markSessionAction(withWork(base, options.work)), "assisted"));
        if (next.status === "deck_exhausted") { setDeckExhausted(true); return next; }
        if (next.status === "completed") finishSession(next);
        return next;
      });
      return;
    }
    setSessionState((prev) => {
      const s = withWork(prev, options.work);
      if (options.assisted) {
        return { ...recordResponse(markSessionAction(s), "assisted"), status: "answer_correct" };
      }
      if ((s.mode?.type === "number_path" || isGridDrawingMode(s.mode?.type)) && s.status !== "task_active") return s;
      if (s.mode?.evaluation === "instant") {
        const next = handleInstantCorrect(s, conceptId, cardId);
        if (next.status === "completed") finishSession(next);
        return next;
      }
      let next = handleAnswer(s, true, conceptId, cardId, options);
      // «Мои люди»: a trial answered only with help comes back a little later.
      if (options.retryLater) next = { ...next, tasks: insertRetryTrial(next.tasks, next.taskIndex) };
      if (next.status === "deck_exhausted") { setDeckExhausted(true); return next; }
      if (next.status === "completed") finishSession(next);
      return next;
    });

    // Number Path, grid drawing, and the wardrobe manage their own timing.
    const shouldAutoAdvance = !isPlacementBoard && mode?.type !== "number_path" && !isGridDrawingMode(mode?.type)
      && (options.autoAdvance === true || !tapToAdvance);
    if (shouldAutoAdvance && !adultConfirmAdvance) {
      const delayMs = options.autoAdvance === true
        ? Math.max(0, Number(options.autoAdvanceDelayMs) || 0)
        : autoAdvanceDelay * 1000;
      setTimeout(() => {
        const advance = () => setSessionState((s) => {
          if (s.status !== "answer_correct") return s;
          if (s.mode.type === "compare_first_number") return s;
          // «Контрольная работа»: the finished sheet shows its result until a tap.
          if (s.mode.id === "compare_test") return s;
          if (s.mode.type === "sort_letters") return s;
          if (s.mode.type === "story_sequence") return s;
          const advanced = advanceTask(s);
          if (advanced.status === "deck_exhausted") { setDeckExhausted(true); return advanced; }
          if (advanced.status === "completed") finishSession(advanced);
          return advanced;
        });
        // Keep a promised video visible, including on the final card. Resume
        // normal automatic pacing once the standard prize has been dismissed.
        if (rewardPendingRef.current) deferredAutoAdvanceRef.current = advance;
        else advance();
      }, delayMs);
    }
  }, [adultConfirmAdvance, tapToAdvance, autoAdvanceDelay, advanceTask, mode?.type, isPlacementBoard]);

  // `answer`: what the child gave on a check task (place_value «Контрольная работа»).
  const onIncorrect = useCallback((conceptId, cardId, answer) => {
    setSessionState((s) => {
      if (s.mode?.evaluation === "instant") {
        const next = handleInstantIncorrect(s, conceptId, cardId, answer);
        if (next.status === "completed") finishSession(next);
        return next;
      }
      return handleAnswer(s, false, conceptId, cardId);
    });
    setTimeout(() => {
      setSessionState((s) => {
        if (s.status !== "answer_incorrect") return s;
        if (s.tasks[s.taskIndex]?.type === "choose_all") {
          const advanced = handleAdvance(s);
          if (advanced.status === "deck_exhausted") { setDeckExhausted(true); return advanced; }
          if (advanced.status === "completed") finishSession(advanced);
          return advanced;
        }
        return { ...s, status: "task_active", taskRetry: (s.taskRetry ?? 0) + 1 };
      });
    }, INCORRECT_FEEDBACK_MS);
  }, []);

  const onMistake = useCallback((conceptId, cardId) => {
    setSessionState((s) => handleInPlaceIncorrect(s, conceptId, cardId));
  }, []);

  const onStreakReset = useCallback((conceptId, cardId) => {
    setSessionState((s) => handleStreakReset(s, conceptId, cardId));
  }, []);

  const onAdvance = useCallback(() => {
    setSessionState((s) => {
      if ((s.mode?.id === PEOPLE_MODE_ID || s.mode?.type === "number_path" || isGridDrawingMode(s.mode?.type))
          && s.status !== "answer_correct") return s;
      const next = advanceTask(s);
      if (next.status === "deck_exhausted") { setDeckExhausted(true); return next; }
      if (next.status === "completed") finishSession(next);
      return next;
    });
  }, [advanceTask]);

  const onPeopleEvent = useCallback((event) => {
    setSessionState(s => {
      const next = applyLearningEvent(s, event);
      if (next.status === "completed") finishSession(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (mode?.id !== PEOPLE_MODE_ID || sessionState?.status !== 'answer_correct' || tapToAdvance || rewardPending) return;
    const trialId = sessionState.tasks[sessionState.taskIndex]?.trialId;
    const timer = setTimeout(() => setSessionState(s => {
      if (s.status !== 'answer_correct' || s.tasks[s.taskIndex]?.trialId !== trialId) return s;
      const next = advanceTask(s);
      if (next.status === 'completed') finishSession(next);
      return next;
    }), autoAdvanceDelay * 1000);
    return () => clearTimeout(timer);
  }, [mode?.id, sessionState, tapToAdvance, autoAdvanceDelay, rewardPending]); // eslint-disable-line react-hooks/exhaustive-deps

  const advanceCompletedCard = useEffectEvent(() => onAdvance());
  const wardrobeZone = isWardrobe && sessionState?.status === "answer_correct"
    ? getWardrobeLocation(sessionState.tasks[sessionState.taskIndex].photo)
    : null;

  // Schedule from session state so a completed card also advances after reload.
  useEffect(() => {
    if ((!isGridDrawingMode(mode?.type) && !isPlacementBoard) || sessionState?.status !== "answer_correct"
        || rewardPending || rewardPendingRef.current) return;
    const delay = wardrobeZone ? wardrobePlacementDelay(wardrobeZone) : Math.max(isKitchenMode(mode?.type) ? 550 : 650, answerHoldRef.current);
    const timer = setTimeout(() => advanceCompletedCard(), delay);
    return () => clearTimeout(timer);
  }, [mode?.type, sessionState?.status, sessionState?.taskIndex, rewardPending, wardrobeZone, isPlacementBoard]);

  const onQualityAnswer = useCallback((quality, conceptId, cardId) => {
    setSessionState((s) => {
      const next = handleQualityAnswer(s, quality, conceptId, cardId);
      if (next.status === "deck_exhausted") { setDeckExhausted(true); return next; }
      if (next.status === "completed") finishSession(next);
      return next;
    });
  }, []);

  const handleRestartDeck = useCallback(async () => {
    await finishSession(sessionState, { showSummary: false });
    await persistStudentTopicLink(activeStudentId, activeTopicId, { deckPosition: 0 });
    setSessionSaveError(null);
    setDeckExhausted(false);
    const newState = buildGeneratedSessionState({
      topicRecord, mode, activeStudentId, activeTopicId,
      activeTextId, activeText, activeStudent,
      link: { ...link, deckPosition: 0 },
      selectedConceptIds, sessionParams,
    });
    if (newState) setSessionState(newState);
  }, [sessionState, activeStudentId, activeTopicId, topicRecord, mode, activeTextId, activeText, activeStudent, link, selectedConceptIds, sessionParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFinishDeck = useCallback(async () => {
    await persistStudentTopicLink(activeStudentId, activeTopicId, { deckPosition: 0 });
    if (sessionState) await finishSession(sessionState);
    setDeckExhausted(false);
  }, [sessionState, activeStudentId, activeTopicId]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentTask = sessionState?.tasks[sessionState.taskIndex] ?? null;
  const answersPerStar = sessionState?.answersPerStar ?? 1;
  // When the reward modal is visible, keep the bar full (5 stars) — the internal
  // streakCount resets to 0 in the same update that fires the reward, which makes
  // it look like the reward appeared "without any stars". Show the winning state
  // until the user dismisses the modal, then the bar naturally resets to 0.
  const streakCount = rewardPending
    ? answersPerStar * 5
    : (sessionState?.streakCount ?? 0);
  const bestStreak = sessionState?.bestStreak ?? 0;
  const rewardProgress = {
    available: Boolean(rewardConfig.hasRewardVideos && rewardConfig.videoRewardEnabled),
  };

  return {
    sessionState,
    currentTask,
    tapToAdvance,
    mode,
    topicRecord,
    sessionParams: { ...sessionParams, strictStars: sessionState?.rewardPolicy?.version === 2 ? true : sessionState?.strictStars },
    completedRecord,
    rewardProgress,
    streakCount,
    bestStreak,
    answersPerStar,
    rewardPending,
    rewardChangeReason: sessionState?.rewardChangeReason,
    clearRewardPending,
    deckExhausted,
    sessionSaveError,
    handleRestartDeck,
    handleFinishDeck,
    finishCurrentSession,
    onCorrect,
    onPrevious,
    onSelectStory, onStoryForm, onStoryReview,
    onIncorrect,
    onMistake,
    onStreakReset,
    onAdvance,
    onQualityAnswer,
    onPeopleEvent,
    onCardShown: ignoreCardEvent,
    onTap:       ignoreCardEvent,
    onQuality:   ignoreCardEvent,
  };
}
