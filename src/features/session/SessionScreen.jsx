import ProductsTask from "@/topics/renderers/products/ProductsTask";
import { isKitchenMode, isProductsMode, PRODUCT_SORT } from "@/topics/renderers/products/modes";
import { CLOTHES_SORT, CLOTHES_TOPIC_ID } from "@/topics/renderers/clothes_sort/mode";
import { effectiveRewardSettings } from "../../../shared/reward-policy.mjs";
import { rewardText } from "@/features/rewards/rewardText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/core/store";
import { RENDERER_REGISTRY } from "@/topics/registry";
import { StoryReviewContext } from "@/features/reading/StoryReviewContext";
import { loadRenderer } from "@/topics/rendererLoader";
import { accountKv } from "@/topics/accountKv";
import { numberPathRewardPerCard } from "@/topics/renderers/math_houses/numberPathConfig.js";
import { useChoiceFeedbackTap } from "./useChoiceFeedbackTap";
import { useSessionEngine } from "./useSessionEngine";
import { useLessonPlan } from "@/features/lessonPlan/LessonPlanContext";
import { useAudio } from "@/shared/hooks/useAudio";
import { loadTopicFileUrl } from "@/shared/hooks/useTopicFile";
import { useAdultVideoBonus } from "@/features/rewards/useAdultVideoBonus";
import RewardVideoModal from "@/shared/components/RewardVideoModal";
import { getTopicTitle } from "@/shared/utils/format";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import SessionHeader from "./SessionHeader";
import SessionExitPrompt from "./SessionExitPrompt";
import GraphicMatrixTask from "./graphicMatrix/GraphicMatrixTask";
import { GRAPHIC_MATRIX_MODE } from "./graphicMatrix/model";
import LineOperationsTask from "./lineOperations/LineOperationsTask";
import { isGridDrawingMode } from "./gridDrawingModes";
import { ADVANCE_GATE_IDLE, ADVANCE_GATE_WAITING, ADVANCE_GATE_READY, resolveTapAdvanceGate } from "./advanceGate";
import { FIGURE_GRID_MODE } from "@/topics/renderers/drawing/figureGrid.js";

const noop = () => {};

function isEditableTarget(target) {
  return target instanceof HTMLElement && (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

export function shouldShowSessionStreak({ mode, isNavigatorFlashCards, renderer, rewardAvailable }) {
  if (mode?.type === "daily_sentences" || mode?.type === FIGURE_GRID_MODE || isNavigatorFlashCards) return false;
  // Spatial-prepositions sessions normally keep the header minimal.  An
  // evaluated spatial mode with video rewards is the exception: without the
  // bar, the child cannot see the progress that unlocks the reward.
  if (renderer === "spatial_prepositions") {
    return mode?.evaluation !== "none" && rewardAvailable;
  }
  return true;
}

// These app-owned modes use the current component even when IndexedDB still
// holds an older topic renderer.
export function shouldPreferBundledRenderer(renderer, modeType, topicId) {
  return (topicId === "reading_short_stories" && (modeType === "read_text" || modeType === "verses")) || modeType === CLOTHES_SORT || isProductsMode(modeType) || renderer === "spatial_prepositions" || renderer === "my_people" ||
    (topicId === "comparison" && renderer === "comparison" && modeType === "compare_sign") ||
    (renderer === "drawing" && (modeType === "drawing_steps" || modeType === FIGURE_GRID_MODE));
}

export default function SessionScreen() {
  const { language: uiLanguage, t } = useUiTranslation();
  const setScreen             = useAppStore((s) => s.setScreen);
  const sessionReturnScreen    = useAppStore((s) => s.sessionReturnScreen);
  const setSessionReturnScreen = useAppStore((s) => s.setSessionReturnScreen);
  const activeLessonPlanItemId    = useAppStore((s) => s.activeLessonPlanItemId);
  const setActiveLessonPlanItemId = useAppStore((s) => s.setActiveLessonPlanItemId);
  const lessonPlan = useLessonPlan();
  const openSessionExitPrompt = useAppStore((s) => s.openSessionExitPrompt);
  const sessionExitPromptOpen = useAppStore((s) => s.sessionExitPromptOpen);
  const closeSessionExitPrompt = useAppStore((s) => s.closeSessionExitPrompt);
  const students              = useAppStore((s) => s.students);
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const adultConfirmAdvance = false; // Legacy gate retained, hidden confirmation retired.
  const activeStudent   = students.find((s) => s.id === activeStudentId) ?? null;

  const {
    sessionState, currentTask, tapToAdvance, mode, topicRecord, sessionParams,
    completedRecord, rewardProgress, streakCount, bestStreak, answersPerStar,
    rewardPending, clearRewardPending, rewardChangeReason,
    deckExhausted, sessionSaveError, handleRestartDeck, handleFinishDeck, finishCurrentSession,
    onCorrect, onPrevious, onSelectStory, onStoryForm, onStoryReview, onIncorrect, onMistake, onStreakReset, onAdvance, onQualityAnswer,
    onCardShown, onTap, onQuality, onPeopleEvent,
  } = useSessionEngine();

  const [approval] = useState(() => useAppStore.getState().storyVideoApproval);
  useEffect(() => {
    if (approval) useAppStore.setState({ storyVideoApproval: null });
  }, [approval]);
  const adultVideoBonus = useAdultVideoBonus({ student: activeStudent, enabled: mode?.adultVideoReward === true });

  const sessionRewardSettings = sessionState?.rewardSettings ?? effectiveRewardSettings(null);

  const { soundEnabled, stopTopicAudio, playFeedback, playTopicFile, playTopicFiles, isAudioPlaying, isTopicAudioPlaying } = useAudio();
  const pendingAudioAdvanceRef = useRef(null);
  const [storyStyle, setStoryStyle] = useState(null);
  const [manualAdvanceGate, setManualAdvanceGate] = useState({ key: null, state: null });
  const [pillFlash, setPillFlash] = useState(null);

  useEffect(() => {
    if (!pillFlash) return undefined;
    const timer = setTimeout(() => setPillFlash(null), 900);
    return () => clearTimeout(timer);
  }, [pillFlash]);

  function handleOpenModeSettings() {
    if (mode?.type === "people_learning_v2") { setScreen("modes"); return; }
    setSessionReturnScreen("session");
    setScreen("params");
  }

  async function handleFinishSession() {
    const record = await finishCurrentSession();
    if (activeLessonPlanItemId) {
      await lessonPlan?.markItemDone(activeLessonPlanItemId, true);
      setActiveLessonPlanItemId(null);
    }
    closeSessionExitPrompt();
    // A looping mode that collects the child's work (mode.summaryOnFinish — «Пишу на экране») ends on
    // the summary with that work («Мои буквы»), not straight on the home screen.
    if ((mode?.summaryOnFinish && record?.works?.length)
        || (mode?.type === CLOTHES_SORT && record?.statistics?.firstTotal > 0)) {
      setSessionReturnScreen(null);
      setScreen("summary");
      return;
    }
    setScreen(sessionReturnScreen ?? (mode?.type === "number_path" ? "params" : "home"));
    setSessionReturnScreen(null);
  }

  useEffect(() => {
    if (!completedRecord) return;
    if (activeLessonPlanItemId) {
      lessonPlan?.markItemDone(activeLessonPlanItemId, true);
      setActiveLessonPlanItemId(null);
    }
    // read_text/daily_sentences are unscored (evaluation: "none"), so a stars
    // summary has nothing to show — but landing on the mode picker afterward
    // (rather than just going home, like closing mid-session already does)
    // turned out to be an unwanted extra stop, not a useful "pick the next
    // mode for this text" nudge. Go straight home instead.
    const skipSummary = topicRecord?.meta.renderer === "reading" && (mode?.type === "read_text" || mode?.type === "verses" || mode?.type === "daily_sentences");
    const isInstruction = mode?.type === "follow_instruction" || mode?.type === "shopping_list" || mode?.type === "safe_code";
    if (isInstruction && sessionReturnScreen) {
      setScreen(sessionReturnScreen);
      setSessionReturnScreen(null);
      return;
    }
    setScreen(isInstruction ? "texts" : skipSummary ? "home" : "summary");
  }, [completedRecord, activeLessonPlanItemId, lessonPlan, setActiveLessonPlanItemId, mode?.type, setScreen, topicRecord?.meta.renderer, sessionReturnScreen, setSessionReturnScreen]);

  // word_agreement plays its own recorded word audio in place of the
  // generic correct/incorrect chime (see FillBlankTask's playCorrectAudio) —
  // without this, playFeedback's stop() raced playTopicFile's in-flight
  // getDb()/getFile() and cancelled it via the shared genRef token before it
  // ever reached Audio.play(), so the recorded word silently never played.
  const OWNS_FEEDBACK_TYPES = new Set([
    "choose_action", "scene_function",
    "case_agreement", "verb_number", "verb_gender",
    "numeral_agreement", "adjective_agreement", "possessive_agreement", "story_forms",
    "preposition_recognize", "preposition_place", "preposition_phrase",
    "operation_observe",
    // «Учим словенский»: a wrong tap only fades that option and shows the
    // right one — no buzz (docs/learn-slovene.md); a word plays its own recording.
    "lb_pair", "lb_find", "lb_trap", "lb_syll", "lb_word", "lb_build", "lb_listen", "lb_block_end",
    // «Печатные буквы» → «Пишу на экране»: its own quiet tone per stroke, no chime and no error sound
    // (a burnt stroke just fades, docs/print-letters-screen-writing.md)
    "pl_screen_write",
    // «Почини букву»: its own soft click when a part snaps in, no error sound (docs/print-letters-fix-letter.md)
    "pl_fix_letter",
    // «Покажи на пальцах»: «Цифра → пальцы» rings on «Готово», but the answer is counted on
    // the next tap («Дальше») — the renderer plays both sounds itself; «Обучение» is silent.
    "fingers_show",
    // «Считаем на пальцах»: the same «Готово» → «Дальше» flow, its own sounds.
    "fingers_count",
    // «Глаголы»: «Выбери слово» from two and «Да / Нет» say «Да, ест!» / «Ест.» themselves;
    // a miss only fades the wrong button (src/topics/renderers/flashcards/ChoiceTasks.jsx).
    "choose_word_pair", "yes_no_choice",
  ]);
  // Products use a quiet retry and play success only for an unassisted answer.
  const ownsFeedback = OWNS_FEEDBACK_TYPES.has(currentTask?.type) || isProductsMode(currentTask?.type);

  // useCallback here isn't a perf nicety: some renderers (e.g. HouseGrow) key a
  // completion useEffect's setTimeout on this callback's identity via a `[done,
  // onCorrect, ...]` dependency array. A fresh function every render made that
  // effect tear down and refire on every SessionScreen re-render triggered by
  // its own onCorrect() call — a self-sustaining loop that ran correctCount
  // into the hundreds while the task never advanced (2026-07-27).
  const handleCorrect = useCallback((conceptId, cardId, options) => {
    if (!ownsFeedback) playFeedback("correct");
    if (mode?.evaluation === "instant") setPillFlash("correct");
    onCorrect(conceptId, cardId, options);
  }, [ownsFeedback, mode?.evaluation, playFeedback, onCorrect]);

  const handleIncorrect = useCallback((conceptId, cardId, answer) => {
    if (!ownsFeedback) playFeedback("incorrect");
    onIncorrect(conceptId, cardId, answer);
  }, [ownsFeedback, playFeedback, onIncorrect]);

  const handleMistake = useCallback((conceptId, cardId) => {
    // A wrong turn gets an inline explanation. Only finishing the path plays a chime.
    if (!ownsFeedback && currentTask?.type !== "number_path") playFeedback("incorrect");
    onMistake(conceptId, cardId);
  }, [ownsFeedback, currentTask?.type, playFeedback, onMistake]);

  const handleStreakReset = useCallback((conceptId, cardId) => {
    if (!ownsFeedback) playFeedback("incorrect");
    onStreakReset(conceptId, cardId);
  }, [ownsFeedback, playFeedback, onStreakReset]);

  const handleFlashIncorrect = useCallback(() => {
    setPillFlash("incorrect");
  }, []);

  const handleQualityAnswer = useCallback((quality, conceptId, cardId) => {
    onQualityAnswer(quality, conceptId, cardId);
  }, [onQualityAnswer]);

  const { status, taskIndex, tasks, correctCount, incorrectCount } = sessionState ?? {};
  const isCorrectFeedback   = status === "answer_correct";
  const advanceGateKey = `${taskIndex ?? "none"}:${status ?? "none"}`;
  const defaultAdvanceGate = adultConfirmAdvance && isCorrectFeedback
    ? ADVANCE_GATE_WAITING
    : ADVANCE_GATE_IDLE;
  const advanceGate = adultConfirmAdvance && manualAdvanceGate.key === advanceGateKey
    ? manualAdvanceGate.state
    : defaultAdvanceGate;

  useEffect(() => {
    if (sessionExitPromptOpen || !adultConfirmAdvance || advanceGate !== ADVANCE_GATE_WAITING) return undefined;
    let didAdvance = false;

    function handleKeyDown(event) {
      if (event.repeat) return;
      if (event.key !== " " && event.key !== "Spacebar" && event.key !== "Enter") return;
      if (isEditableTarget(event.target)) return;
      if (didAdvance) return;
      didAdvance = true;
      event.preventDefault();
      setManualAdvanceGate({ key: null, state: null });
      onAdvance();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sessionExitPromptOpen, adultConfirmAdvance, advanceGate, onAdvance]);

  const requestAdvance = useCallback((event) => {
    event?.stopPropagation?.();

    const { gate, shouldAdvance } = resolveTapAdvanceGate(advanceGate, {
      adultConfirmAdvance,
      modeType: mode?.type,
    });
    setManualAdvanceGate(gate ? { key: advanceGateKey, state: gate } : { key: null, state: null });
    if (!shouldAdvance) return;

    // For renderers that play their own recorded audio in place of the
    // generic chime (word_agreement's card word, see ownsFeedback above),
    // a tap right after a correct answer used to cut that audio off and
    // jump straight to the next card. Queue the advance instead — it fires
    // the moment playback ends rather than mid-word.
    if (ownsFeedback && isAudioPlaying()) {
      if (pendingAudioAdvanceRef.current) return; // already queued from an earlier tap
      pendingAudioAdvanceRef.current = setInterval(() => {
        if (isAudioPlaying()) return;
        clearInterval(pendingAudioAdvanceRef.current);
        pendingAudioAdvanceRef.current = null;
        onAdvance();
      }, 100);
      return;
    }
    onAdvance();
  }, [adultConfirmAdvance, advanceGate, advanceGateKey, mode?.type, onAdvance, ownsFeedback, isAudioPlaying]);

  const isChoiceTask = currentTask?.type === "find_n" || currentTask?.type === "choose_word_by_picture";
  const advanceChoiceOnTap = isChoiceTask && isCorrectFeedback;
  const choiceFeedbackHandlers = useChoiceFeedbackTap({
    cardKey: `${sessionState?.id}:${taskIndex}:${sessionState?.taskRetry ?? 0}`,
    feedback: advanceChoiceOnTap,
    blocked: rewardPending || sessionExitPromptOpen,
    advance: requestAdvance,
  });

  useEffect(() => () => {
    if (pendingAudioAdvanceRef.current) clearInterval(pendingAudioAdvanceRef.current);
  }, []);

  // Dynamic renderer: use a topic-supplied renderer.js when appropriate,
  // otherwise fall back to the renderer bundled with the app.
  const [TopicRenderer, setRenderer]           = useState(() =>
    topicRecord ? (RENDERER_REGISTRY[topicRecord.meta.renderer] ?? null) : null
  );
  const [rendererReady, setRendererReady] = useState(
    () => !!(topicRecord && RENDERER_REGISTRY[topicRecord.meta.renderer])
  );
  useEffect(() => {
    if (!topicRecord) return;
    const { id: topicId, renderer: rendererId } = topicRecord.meta;

    if (shouldPreferBundledRenderer(rendererId, mode?.type, topicId)) {
      setRenderer(() => RENDERER_REGISTRY[rendererId] ?? null);
      setRendererReady(true);
      return undefined;
    }

    let active = true;
    loadRenderer(topicId)
      .then((DynamicRenderer) => {
        if (active) setRenderer(() => DynamicRenderer ?? RENDERER_REGISTRY[rendererId] ?? null);
      })
      .catch(() => {
        if (active) setRenderer(() => RENDERER_REGISTRY[rendererId] ?? null);
      })
      .finally(() => { if (active) setRendererReady(true); });
    return () => { active = false; };
  }, [topicRecord?.meta.id, topicRecord?.meta.renderer, mode?.type]);

  if (!sessionState || !topicRecord || !mode) {
    return (
      <div className="session-screen">
        <div className="screen-center" style={{ gap: 16, padding: 24, textAlign: "center" }}>
          <div>{t(topicRecord?.languageContract ? "setup.contentLanguageRequired" : "session.noData")}</div>
          <button className="btn btn--secondary" onClick={() => setScreen(topicRecord?.languageContract ? "params" : "home")}><BackArrowIcon size={16} /> {t(topicRecord?.languageContract ? "nav.settings" : "session.goHome")}</button>
        </div>
      </div>
    );
  }

  const total = tasks.length;
  const isAdvanceGateActive = adultConfirmAdvance && advanceGate !== ADVANCE_GATE_IDLE;
  const isAdvanceReady = adultConfirmAdvance && advanceGate === ADVANCE_GATE_READY;
  const showStandaloneGate = isAdvanceGateActive && !isCorrectFeedback;
  const tongueAnswerStatus = pillFlash
    ? (pillFlash === "correct" ? "answer_correct" : "answer_incorrect")
    : status;

  // «Задачи» show «right» inside the screen (the solution card turns green, «Ответ: …»): the header's growing
  // answer badge would only repeat it, and its 58–86px reservation under the header is dead space on a phone.
  const ownAnswerFeedback = mode?.type?.startsWith("word_problem_");
  const topicTitle = getTopicTitle(topicRecord.meta.title, topicRecord.languageContract ? uiLanguage : "ru") || topicRecord.meta.id;
  const gridDrawing = isGridDrawingMode(mode.type);
  const isClothesSort = mode.type === CLOTHES_SORT;
  const isProducts = isProductsMode(mode.type);
  const isKitchen = isKitchenMode(mode.type);
  const Renderer = isProducts ? ProductsTask : gridDrawing
    ? (mode.type === GRAPHIC_MATRIX_MODE ? GraphicMatrixTask : LineOperationsTask)
    : TopicRenderer;
  const modeTitle = gridDrawing
    ? null
    : getTopicTitle(mode.ui?.title, topicRecord.languageContract ? uiLanguage : "ru") || mode.id;

  const isNavigatorFlashCards = topicRecord.meta.id === "symmetry_draw"
    && mode.id === "navigator_learning"
    && sessionParams.learningExercise === "cards";
  // A graphic dictation consists of several dependent strokes. An error on
  // the current stroke is recorded in the session (including strict-stars),
  // but must not remount the renderer: the already completed figure remains
  // the child's visual and motor reference for the retry.
  const keepsDictationCanvasOnMistake = topicRecord.meta.id === "symmetry_draw"
    && ["graphic_dictation", "coordinate_dictation"].includes(currentTask?.type);
  // The first operations mode replays the exact same visual scene after an
  // error. Remounting it would discard its gentle "Посмотри ещё раз" feedback
  // before the replay begins.
  const keepsObserveSceneOnMistake = currentTask?.type === "operation_observe";
  // «Сравнение»: a mistake inside a multi-part task (a row of the test, one
  // tile of «Расставь по порядку») must not wipe the rows and tiles already done.
  const keepsComparisonProgressOnMistake = topicRecord.meta.renderer === "comparison"
    && (Array.isArray(currentTask?.items) || currentTask?.taskType === "order");
  // Keep the opened picture or the revealed word in place after a mistake.
  const keepsReadingProgressOnMistake = ["story_quiz", "story_forms"].includes(currentTask?.type);
  const isNumberPath = currentTask?.type === "number_path";
  const rewardPerPath = isNumberPath && numberPathRewardPerCard(currentTask.size);
  const isWardrobe = isClothesSort && currentTask?.rule === "wardrobe";
  const tapToAdvanceOnBoard = currentTask?.type !== "story_forms" && !isNumberPath && !gridDrawing && !isWardrobe && !isProducts && (isCorrectFeedback || isAdvanceGateActive);
  const readingStories = currentTask?.text?.storyStage === "micro" && currentTask?.type === "read_text";
  const readingStyle = storyStyle ?? sessionParams?.textStyle ?? "normal";
  const rendererTaskKey = readingStories || isKitchen ? sessionState.id : isProducts ? `${sessionState.id}:${taskIndex}`
    : isNumberPath ? `${taskIndex}:${currentTask.layoutIndex}`
    : keepsDictationCanvasOnMistake || keepsObserveSceneOnMistake || keepsComparisonProgressOnMistake || keepsReadingProgressOnMistake
      ? String(taskIndex)
      : `${taskIndex}_${sessionState.taskRetry ?? 0}`;
  const showStreak = !isWardrobe && !isKitchen && !rewardPerPath && shouldShowSessionStreak({
    mode,
    isNavigatorFlashCards,
    renderer: topicRecord.meta.renderer,
    rewardAvailable: rewardProgress?.available ?? false,
  });
  const showProgress = !(
    gridDrawing || mode.type === PRODUCT_SORT || (isClothesSort && !isWardrobe) || mode.type === "drawing_coloring" || mode.type === FIGURE_GRID_MODE
    || (topicRecord.meta.renderer === "reading" && (currentTask?.text?.kind === "story" || currentTask?.text?.kind === "poem"))
    || topicRecord.meta.renderer === "print_materials"
    || topicRecord.meta.renderer === "spatial_prepositions"
    // Same "single browse task, no real progress to count" shape as the standalone
    // print_materials topic above -- keyed on mode.type rather than topicRecord.meta.renderer
    // so it also covers propis's own "print_materials" mode (2026-09-15), which reuses the
    // "browse" task type but runs under the "propis" renderer, not "print_materials".
    || mode?.type === "browse"
    || mode?.type?.startsWith("word_problem_")
  );
  // This topic is intended to remain open as a wall display. Its renderer
  // contains the complete navigation itself, so the standard session chrome
  // would only shrink the visual support and compete with the time carousel.
  const isDailyOrientation = topicRecord.meta.renderer === "daily_orientation";

  return (
    <div className={`session-screen${topicRecord.meta.id === CLOTHES_TOPIC_ID ? " session-screen--clothes" : ""}${isDailyOrientation ? " session-screen--daily-orientation" : ""}${currentTask?.type === "verses" || currentTask?.text?.storyStage === "micro" ? " session-screen--micro-reading" : ""}${isNumberPath ? " session-screen--number-path" : ""}${gridDrawing ? " session-screen--graphic-matrix" : ""}`}>
      {sessionExitPromptOpen && (
        <SessionExitPrompt onContinue={closeSessionExitPrompt} onFinish={handleFinishSession} />
      )}
      {sessionSaveError && !deckExhausted && <div role="alert" style={{ padding: "12px 16px" }}>{t(sessionSaveError)}</div>}
      {readingStories ? (
        <header className="msr-picker">
          <button type="button" onClick={handleOpenModeSettings} aria-label={t("session.settingsAria")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 7h4m6 0h8M3 17h8m6 0h4"/><circle cx="10" cy="7" r="3"/><circle cx="14" cy="17" r="3"/>
            </svg>
          </button>
          <select aria-label={t("session.storyPicker")} value={taskIndex} onChange={event => onSelectStory(Number(event.target.value))}>
            {tasks.map(({ text }, index) => <option key={text.id} value={index}>{index + 1}. {getTopicTitle(text.title)}</option>)}
          </select>
          <button type="button" className="msr-style" onClick={() => setStoryStyle(readingStyle === "syllables" ? "normal" : "syllables")}>
            {readingStyle === "syllables" ? t("session.readByWords") : t("session.readBySyllables")}
          </button>
          <button type="button" onClick={openSessionExitPrompt} aria-label={t("session.finish")}>✕</button>
        </header>
      ) : !isDailyOrientation && <div className={`session-header-wrap${(mode.evaluation === "none" || isClothesSort || ownAnswerFeedback) ? " session-header-wrap--compact" : ""}`}>
        <SessionHeader
          topicTitle={topicTitle}
          modeTitle={modeTitle}
          showProgress={showProgress}
          showStreak={showStreak}
          streakCount={streakCount}
          rewardChangeReason={rewardChangeReason}
          rewardSettings={sessionRewardSettings}
          rewardAvailable={rewardProgress?.available ?? false}
          answersPerStar={answersPerStar}
          taskIndex={taskIndex}
          total={total}
          correctCount={correctCount}
          incorrectCount={incorrectCount}
          answerStatus={isClothesSort || ownAnswerFeedback ? undefined : tongueAnswerStatus}
          evaluation={mode.evaluation}
          finite={Boolean(mode.finite)}
          onClose={openSessionExitPrompt}
          onOpenModeSettings={mode.type === FIGURE_GRID_MODE ? undefined : handleOpenModeSettings}
        />
      </div>}

      {Renderer && currentTask ? (
        <div
          className={`session-renderer-wrap${tapToAdvanceOnBoard && (!adultConfirmAdvance || isAdvanceReady) ? " session-renderer-wrap--tappable" : ""}${advanceChoiceOnTap ? " session-renderer-wrap--choice-advance" : ""}`}
          {...(isChoiceTask ? choiceFeedbackHandlers : {})}
          onClick={tapToAdvanceOnBoard && !advanceChoiceOnTap ? requestAdvance : undefined}
        >
          <StoryReviewContext.Provider value={readingStories ? {
            student: activeStudent, approved: Boolean(approval && approval === activeStudentId),
            bar: sessionParams.storyVideo ? sessionParams.storyVideoBar : 0,
            progress: sessionState.statistics?.storyReviews?.[currentTask.textId],
            record: onStoryReview, finish: handleFinishSession,
          } : null}>
          <Renderer
            key={rendererTaskKey}
            task={currentTask}
            taskRetry={sessionState.taskRetry ?? 0}
            mode={mode}
            sessionStatus={status}
            tapToAdvance={tapToAdvance}
            adultConfirmAdvance={adultConfirmAdvance}
            sessionId={sessionState.id}
            rewardAttemptBlocked={Boolean(sessionState.rewardAttemptBlocked)}
            interactionDisabled={rewardPending || sessionExitPromptOpen || (deckExhausted && !isWardrobe && !isKitchen)}
            topicId={topicRecord.meta.id}
            topicRecord={topicRecord}
            accountKv={accountKv}
            sessionParams={readingStories ? { ...sessionParams, textStyle: readingStyle } : sessionParams}
            uiLanguage={uiLanguage}
            languageContext={sessionState.languageContext}
            student={activeStudent}
            soundEnabled={soundEnabled}
            playFeedback={playFeedback}
            stopTopicAudio={stopTopicAudio}
            playTopicFile={playTopicFile}
            playTopicFiles={playTopicFiles}
            loadTopicFileUrl={loadTopicFileUrl}
            isTopicAudioPlaying={isTopicAudioPlaying}
            onCorrect={isAdvanceGateActive ? noop : handleCorrect}
            onPrevious={onPrevious}
            onStoryForm={onStoryForm}
            onIncorrect={isAdvanceGateActive ? noop : handleIncorrect}
            onMistake={isAdvanceGateActive ? noop : handleMistake}
            onStreakReset={isAdvanceGateActive ? noop : handleStreakReset}
            onFlashIncorrect={isAdvanceGateActive ? noop : handleFlashIncorrect}
            onAdvance={isNumberPath || mode?.type === FIGURE_GRID_MODE ? onAdvance : requestAdvance}
            onRequestDrawingSelection={mode?.type === "drawing_steps" ? () => { setSessionReturnScreen(null); setScreen("params"); } : undefined}
            onRequestVideoBonus={mode?.adultVideoReward === true ? adultVideoBonus.request : undefined}
            onQualityAnswer={isAdvanceGateActive ? noop : handleQualityAnswer}
            onClose={openSessionExitPrompt}
            onFinishWardrobe={isWardrobe || isKitchen ? () => handleFinishDeck().catch(openSessionExitPrompt) : undefined}
            onCardShown={onCardShown}
            onTap={onTap}
            onQuality={onQuality}
            onPeopleEvent={onPeopleEvent}
            peopleProgress={sessionState.statistics?.myPeople?.progress?.[currentTask.trialId]}
            streakCount={streakCount}
          rewardChangeReason={rewardChangeReason}
          rewardSettings={sessionRewardSettings}
            bestStreak={bestStreak}
            answersPerStar={answersPerStar}
          />
          </StoryReviewContext.Provider>
        </div>
      ) : !rendererReady ? (
        <div className="screen-center">{t("common.loading")}</div>
      ) : !Renderer ? (
        <div className="screen-center">
          {t("session.updateTopic", { title: topicTitle })}
        </div>
      ) : sessionState?.tasks.length === 0 ? (
        <div className="screen-center" style={{ gap: 16, padding: 24, textAlign: "center" }}>
          <div>{t(topicRecord.meta.id === "word_formation_soup" && sessionParams.materialSet === "transfer"
            ? "session.noTransferTasks" : "session.noMatchingSentences")}</div>
          <div>{t(topicRecord.meta.id === "word_formation_soup"
            ? "session.chooseDifferentCategory" : "session.chooseDifferentConcepts")}</div>
          <button className="btn btn--secondary" style={{ marginTop: 8 }} onClick={() => setScreen(topicRecord.meta.id === "word_formation_soup" ? "params" : "concepts")}>
            <BackArrowIcon size={16} /> {t(topicRecord.meta.id === "word_formation_soup" ? "session.backToSettings" : "session.backToConcepts")}
          </button>
        </div>
      ) : (
        <div className="screen-center">{t("session.unknownRenderer", { renderer: topicRecord.meta.renderer })}</div>
      )}

      {showStandaloneGate && (
        <div
          className={`session-fb-overlay session-fb-overlay--gate${isAdvanceReady ? " session-fb-overlay--ready" : ""}`}
          onClick={isAdvanceReady ? requestAdvance : undefined}
        >
          {t(isAdvanceReady ? "session.readyToContinue" : "session.waitingForConfirmation")}
          {isAdvanceReady && <span className="session-fb-overlay__hint">{t("session.tapToContinue")}</span>}
        </div>
      )}

      {adultVideoBonus.modal}

      {rewardPending && activeStudent && (
        <RewardVideoModal
          rewardVideos={activeStudent.rewardVideos ?? []}
          settingsOverride={sessionRewardSettings}
          studentId={activeStudent.id}
          onDismiss={clearRewardPending}
          showSeriesStars={!isWardrobe && !isKitchen}
          continueLabel={isWardrobe ? t("common.close") : undefined}
          title={isWardrobe || isKitchen ? t("session.wardrobeDone") : rewardPerPath ? t("session.pathDone") : mode?.rewardPerBlock ? t("session.blockDone") : sessionState.rewardPolicy?.version === 2 ? rewardText("rewardTitle") : t("session.streak", { count: 5 * answersPerStar })}
        />
      )}

      {deckExhausted && !isWardrobe && !isKitchen && (!topicRecord?.meta?.loopModes || mode?.excludeFromLoop || sessionSaveError) && (
        <div className="deck-exhausted-overlay">
          <div className="deck-exhausted-dialog">
            <div className="deck-exhausted-dialog__icon">🎉</div>
            <div className="deck-exhausted-dialog__title">{t("session.deckDone")}</div>
            {sessionSaveError && <div role="alert">{t(sessionSaveError)}</div>}
            <div className="deck-exhausted-dialog__actions">
              <button className="deck-exhausted-dialog__btn" onClick={() => handleRestartDeck().catch(openSessionExitPrompt)}>
                {t("session.restart")}
              </button>
              <button className="deck-exhausted-dialog__btn deck-exhausted-dialog__btn--finish" onClick={() => handleFinishDeck().catch(openSessionExitPrompt)}>
                {t("session.finish")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
