// Only audited, single-response task types may report first-response accuracy.
// Other exercises retain activity/action counts until their scoring contract is
// explicitly adapted. No tap sequence is persisted here.
export const SINGLE_RESPONSE_TYPES = new Set(["yes_no", "yes_no_choice", "choose_word_pair", "find_n", "choose_word_by_picture", "emotion_control", "emotion_situation", "situation_emotion", "sort_by_attribute", "operation_audio"]);

export function createSessionMetrics() {
  return { schemaVersion: 1, firstCorrect: 0, firstTotal: 0, corrected: 0, assisted: 0, advancedTasks: 0, quality: {}, concepts: {}, current: null };
}

export function recordResponse(state, outcome) {
  if (!state.statistics || state.mode?.evaluation === "none") return state;
  const task = state.tasks[state.taskIndex];
  // `singleResponse`: a task from a mixed check (place_value «Проверка») —
  // one answer each, counted per its own `targetConceptId` (skill and picture).
  if (!SINGLE_RESPONSE_TYPES.has(task?.type) && !task?.singleResponse) return state;
  const stats = state.statistics;
  const current = stats.current;
  if (current?.finished) return state;
  const first = !current;
  const conceptId = task.targetConceptId ?? task.conceptId ?? task.card?.conceptId;
  const concepts = { ...stats.concepts };
  if (first && conceptId) {
    const previous = concepts[conceptId] ?? { total: 0, correct: 0 };
    concepts[conceptId] = { total: previous.total + 1, correct: previous.correct + (outcome === "correct" ? 1 : 0) };
  }
  const choice = first ? choiceAfter(stats.choice, task, outcome === "correct") : stats.choice;
  return { ...state, statistics: { ...stats,
    ...(choice ? { choice } : {}),
    firstTotal: stats.firstTotal + (first ? 1 : 0),
    firstCorrect: stats.firstCorrect + (first && outcome === "correct" ? 1 : 0),
    corrected: stats.corrected + (!first && outcome === "correct" ? 1 : 0),
    assisted: stats.assisted + (outcome === "assisted" ? 1 : 0),
    concepts,
    current: { finished: outcome !== "incorrect" },
  } };
}

// Choice from two (verbs_v2, docs/verbs-choice-modes.md), first answers only. With two
// options the answer is known from right/wrong alone, so nothing new is stored per tap:
// - «Выбери слово» from two: how often the child took the word said LAST
//   (≈ half = he chooses; ≈ all = he repeats), and how he does when the right word came first;
// - «Да / Нет»: right answers to «да» questions and to «нет» questions apart, and how
//   often he said «да» — 5 of 10 right with «да» to everything is no choice at all.
function choiceAfter(previous, task, right) {
  if (task.type === "choose_word_pair") {
    const c = previous ?? { kind: "pair", total: 0, last: 0, targetFirstTotal: 0, targetFirstCorrect: 0 };
    const targetLast = task.targetIndex === task.options.length - 1;
    const tookLast = right === targetLast;
    return { ...c, total: c.total + 1, last: c.last + (tookLast ? 1 : 0),
      targetFirstTotal: c.targetFirstTotal + (targetLast ? 0 : 1),
      targetFirstCorrect: c.targetFirstCorrect + (!targetLast && right ? 1 : 0) };
  }
  if (task.type === "yes_no_choice") {
    const c = previous ?? { kind: "yes_no", total: 0, saidYes: 0, yesTotal: 0, yesCorrect: 0, noTotal: 0, noCorrect: 0 };
    const yesAsked = task.isLabelCorrect;
    const saidYes = right === yesAsked;
    return { ...c, total: c.total + 1, saidYes: c.saidYes + (saidYes ? 1 : 0),
      yesTotal: c.yesTotal + (yesAsked ? 1 : 0), yesCorrect: c.yesCorrect + (yesAsked && right ? 1 : 0),
      noTotal: c.noTotal + (yesAsked ? 0 : 1), noCorrect: c.noCorrect + (!yesAsked && right ? 1 : 0) };
  }
  return previous;
}

// A check's wrong answer as the child gave it — the task, the answer and the
// right one — kept with the statistics for the result screen.
export function recordWrongAnswer(state, answer) {
  if (!state.statistics || !answer) return state;
  return { ...state, statistics: { ...state.statistics, wrongAnswers: [...(state.statistics.wrongAnswers ?? []), answer] } };
}

export function recordAdvance(state) {
  if (!state.statistics) return state;
  return { ...state, statistics: { ...state.statistics, advancedTasks: state.statistics.advancedTasks + 1, current: null } };
}

export function recordQuality(state, quality) {
  if (!state.statistics) return state;
  return { ...state, statistics: { ...state.statistics, quality: { ...state.statistics.quality, [quality]: (state.statistics.quality[quality] ?? 0) + 1 } } };
}

export function summarizeMetrics(state) {
  if (!state.statistics) return undefined;
  const { current: _current, ...summary } = state.statistics;
  return summary;
}

export function captureConditions(topic, mode, params, tasks, conceptIds, textId) {
  const defaults = Object.fromEntries(Object.entries(mode.params ?? {}).filter(([, definition]) => definition.default !== undefined).map(([key, definition]) => [key, definition.default]));
  const effectiveParams = { ...defaults, ...params };
  // This engine explicitly overrides these settings for transfer material.
  if (topic.meta.renderer === "word_formation" && params.materialSet === "transfer") Object.assign(effectiveParams, { introStage: "answer", showImage: false, hintMode: "phrase", activityStage: "check", questionHint: false });
  return { renderer: topic.meta.renderer, evaluation: mode.evaluation, params: effectiveParams, conceptIds: [...new Set(conceptIds ?? [])].sort(), textId: textId ?? null,
    optionCounts: [...new Set(tasks.filter(task => Array.isArray(task.options) || task.type === "people_learning_v2" && Array.isArray(task.choices)).map(task => (task.options ?? task.choices).length))].sort((a, b) => a - b),
    taskTypes: [...new Set(tasks.map(task => task.type))].sort(),
  };
}
