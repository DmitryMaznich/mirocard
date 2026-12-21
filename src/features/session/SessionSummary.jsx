import { CLOTHES_SORT, clothesSortMode, getSortVariant, sortVariantLabels } from "@/topics/renderers/clothes_sort/mode";
import PeopleLearningSummary from '@/features/myPeople/PeopleLearningSummary';
import { useState, useEffect } from "react";
import { aboutMeQuestionLabel, mainWord } from "@/topics/renderers/my_people/engine";
import { useAppStore } from "@/core/store";
import { formatDate, getTopicTitle } from "@/shared/utils/format";
import { computeProgressAfterSession } from "./useConceptProgress";
import ConceptDot from "@/shared/components/ConceptDot";
import Button from "@/shared/components/Button";
import { useTimer } from "@/features/timer/TimerContext";
import PlaceValueCheckResult from "./PlaceValueCheckResult.jsx";
import PrintLettersWorks from "./PrintLettersWorks.jsx";
import RewardVideoModal from "@/shared/components/RewardVideoModal";
import { effectiveRewardSettings } from "../../../shared/reward-policy.mjs";
import { letterWorks } from "./printLettersWorks.js";
import { endVideoAvailable } from "./endVideo.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { translateUiMessage } from "@/shared/i18n/uiLanguage.js";

const ASSESSMENT_LABELS = {
  independent: "Сам",
  after_model: "После образца",
  after_text: "После текста",
  none: "Нет ответа",
  prompted: "С подсказкой",
  read: "Прочитал",
  expressive: "Выразительно",
  fail: "Не ответил",
  correct: "Правильно",
  easy: "Легко",
};

const COMPARISON_CONCEPT_LABELS = {
  compare_easy: "summary.comparisonVisual",
  compare_medium: "summary.comparisonSign",
  compare_hard: "summary.comparisonIndependent",
};

function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "ru-RU";
  utter.rate = 0.85;
  utter.pitch = 1.1;
  window.speechSynthesis.speak(utter);
}

// «Выбери слово» from two / «Да / Нет» (verbs_v2): is the child choosing, or
// repeating the last word / giving one answer to everything? First answers only
// (statistics.choice, src/features/analytics/sessionMetrics.js). Shown open, not
// under «Результаты»: it is the point of these two modes.
const CHOICE_MIN_TASKS = 6;
function ChoiceSummary({ statistics, t }) {
  const choice = statistics?.choice;
  if (!choice?.total) return null;
  const right = statistics.firstCorrect ?? 0;
  const enough = choice.total >= CHOICE_MIN_TASKS;
  if (choice.kind === "pair") {
    const share = choice.last / choice.total;
    const verdict = !enough ? null
      : share >= 0.8 ? { text: t("summary.choiceRepeats"), warn: true }
        : share <= 0.65 && right / choice.total >= 0.7 ? { text: t("summary.choiceChooses"), warn: false } : null;
    return (
      <div className="summary-choice">
        <div>{t("summary.choiceRight", { right, total: choice.total })}</div>
        <div className={verdict?.warn ? "summary-choice__warn" : undefined}>{t("summary.choiceTookLast", { last: choice.last, total: choice.total })}</div>
        {choice.targetFirstTotal > 0 && <div>{t("summary.choiceTargetFirst", { right: choice.targetFirstCorrect, total: choice.targetFirstTotal })}</div>}
        {verdict && <div className={verdict.warn ? "summary-choice__warn" : "summary-choice__ok"}>{verdict.text}</div>}
      </div>
    );
  }
  if (choice.kind === "yes_no") {
    const yesShare = choice.saidYes / choice.total;
    const same = enough && (yesShare >= 0.85 || yesShare <= 0.15);
    return (
      <div className="summary-choice">
        <div>{t("summary.yesNoRight", { right: choice.yesCorrect + choice.noCorrect, total: choice.total })}</div>
        <div>{t("summary.yesNoYes", { right: choice.yesCorrect, total: choice.yesTotal })}</div>
        <div>{t("summary.yesNoNo", { right: choice.noCorrect, total: choice.noTotal })}</div>
        {same && <div className="summary-choice__warn">{t("summary.yesNoSame", { answer: t(yesShare >= 0.85 ? "summary.yesWord" : "summary.noWord") })}</div>}
      </div>
    );
  }
  return null;
}

export default function SessionSummary() {
  const [id] = useState(() => useAppStore.getState().sessions.at(-1)?.id);
  const session = useAppStore(s => s.sessions.find(item => item.id === id));
  return session?.statistics?.myPeople?.schemaVersion === 2 ? <PeopleLearningSummary session={session} /> : <LegacySessionSummary />;
}

function LegacySessionSummary() {
  const { t, language } = useUiTranslation();
  const setScreen         = useAppStore((s) => s.setScreen);
  const sessions          = useAppStore((s) => s.sessions);
  const topicRecords      = useAppStore((s) => s.topicRecords);
  const students          = useAppStore((s) => s.students);
  const setActiveTopicId  = useAppStore((s) => s.setActiveTopicId);
  const setActiveTextId   = useAppStore((s) => s.setActiveTextId);
  const setActiveModeId   = useAppStore((s) => s.setActiveModeId);
  const { markSessionStart } = useTimer();

  // The summary is for the session that just ended: pinned by id on opening. The sessions list is
  // replaced on every sync with the server (every 20 s); taking «the last one» again each time made
  // the summary switch records and its spoken praise start over (2026-11-04).
  const [sessionId] = useState(() => sessions[sessions.length - 1]?.id ?? null);
  const session = sessions.find((s) => s.id === sessionId) ?? sessions[sessions.length - 1];

  const topicRecord = topicRecords.find((r) => r.meta.id === session?.topicId);
  const sessionText = topicRecord?.texts?.find((text) => text.id === session?.textId);
  const sessionMode = topicRecord?.modes?.find((mode) => mode.id === session?.modeId);
  const isReading   = topicRecord?.meta.renderer === "reading";
  const isMyPeople  = topicRecord?.meta.renderer === "my_people";
  const isEvaluated = session?.percentCorrect !== null && session?.percentCorrect !== undefined;
  const praiseKey = isReading ? "summary.readingPraise" : "summary.praise";
  const comparison = topicRecord?.meta.id === "comparison";

  // A place-value check opens its result for the adult straight away.
  const isPlaceValueCheck = sessionMode?.type === "pv_test";
  const [detailsOpen, setDetailsOpen] = useState(isPlaceValueCheck);

  // A mode run with "Озвучка" off stays silent here too.
  const voiceOff = session?.paramsSnapshot?.voice === false
    || session?.statistics?.conditions?.languageContext?.audio === "none";
  // «Пишу на экране»: the end of the lesson is «Мои буквы» alone — no «Молодец, ты справился» and no
  // spoken praise (owner, 2026-11-04: «он, получается, нам не нужен»)
  const lettersOnly = letterWorks(session).length > 0;
  const hasSession = Boolean(session);

  // «Видео в конце занятия» (ParamsScreen): the session was gone through to the end (not stopped with
  // ✕), the setting was on, video rewards are on and the student has videos → «Смотреть видео».
  const student = students.find((st) => st.id === session?.studentId) ?? null;
  const showEndVideo = endVideoAvailable(session, student);
  const [endVideo, setEndVideo] = useState("offered"); // offered → open → watched

  useEffect(() => {
    if (!hasSession || voiceOff || lettersOnly) return;
    const timer = setTimeout(() => speak(translateUiMessage("ru", praiseKey)), 600);
    return () => {
      clearTimeout(timer);
      window.speechSynthesis?.cancel();
    };
  }, [praiseKey, hasSession, voiceOff, lettersOnly]); // once per opened summary, not on every sync

  if (!session) {
    return (
      <div className="screen">
        <div className="screen-center">{t("session.noData")}</div>
      </div>
    );
  }

  const progressAfter = computeProgressAfterSession(sessions, session);
  const sessionStudent = students.find((student) => student.id === session.studentId) ?? null;

  function conceptLabel(conceptId, card) {
    if (isMyPeople) return myPeopleLabel(conceptId);
    if (comparison && Object.hasOwn(COMPARISON_CONCEPT_LABELS, conceptId)) {
      return t(COMPARISON_CONCEPT_LABELS[conceptId]);
    }
    return card?.label ?? conceptId;
  }

  function myPeopleLabel(conceptId) {
    if (String(conceptId).startsWith("about_q:")) return aboutMeQuestionLabel(conceptId, sessionStudent);
    if (String(conceptId).startsWith("about_me:")) return "Представься";
    if (String(conceptId).startsWith("introduce:")) {
      const turns = { name: "имя", age: "возраст", family_name: "фамилия", city: "город", all: "рассказ о себе" };
      const turn = turns[String(conceptId).slice("introduce:".length)];
      return turn ? `Представься: ${turn}` : "Представься";
    }
    if (String(conceptId).startsWith("point:")) {
      const person = (sessionStudent?.myPeople ?? []).find((item) => item.id === String(conceptId).slice("point:".length));
      return person ? `Покажи: ${person.name?.trim() || mainWord(person)}` : "Покажи";
    }
    if (String(conceptId).startsWith("match:")) {
      const person = (sessionStudent?.myPeople ?? []).find((item) => item.id === String(conceptId).slice("match:".length));
      return person ? `Найди лицо: ${person.name?.trim() || mainWord(person)}` : "Найди лицо";
    }
    if (String(conceptId).startsWith("person_naming:")) {
      const [, personId] = String(conceptId).split(":");
      const person = (sessionStudent?.myPeople ?? []).find((item) => item.id === personId);
      return person ? `Кто это? — ${mainWord(person)}` : "Кто это?";
    }
    if (String(conceptId).startsWith("album:")) {
      return String(conceptId).includes(":relation:") ? "Кто эти люди для меня" : "Имена знакомых людей";
    }
    const personal = {
      family_name: "Моя фамилия",
      family_label: "Наша семья",
      city: "Где я живу",
      address: "Мой адрес",
    };
    if (personal[conceptId]) return personal[conceptId];
    if (conceptId === "self:name") return sessionStudent?.name ?? "Моё имя";
    const [personId, axis] = String(conceptId).split(":");
    const person = (sessionStudent?.myPeople ?? []).find((item) => item.id === personId);
    if (!person) return "Карточка человека";
    return axis === "relation" ? person.relation || person.name : person.name;
  }

  function handleRepeat() {
    setActiveTopicId(session.topicId);
    if (session.textId) setActiveTextId(session.textId);
    setActiveModeId(session.modeId);
    markSessionStart();
    setScreen("session");
  }

  return (
    <div className="screen summary-screen">

      {/* Celebration block */}
      {!lettersOnly && <div className="summary-celebration">
        <div className="summary-topic-label">
          {getTopicTitle(topicRecord?.meta.title, language) || session.topicId}
          {sessionText ? ` · ${getTopicTitle(sessionText.title)}` : ""}
          {session.modeId === CLOTHES_SORT && ` · ${clothesSortMode.ui.title} · ${sortVariantLabels[getSortVariant(session.paramsSnapshot)]}`}
          {session.topicId === "word_formation_soup" && session.paramsSnapshot?.materialSet === "transfer" ? " · Новые сочетания: перенос" : ""}
          {session.topicId === "word_formation_soup" && session.modeId === "season_form_pick"
            ? session.paramsSnapshot?.activityStage === "check" || session.paramsSnapshot?.materialSet === "transfer"
              ? " · Проверка согласования" : " · Обучение согласованию"
            : ""}
        </div>

        <div className="summary-check">✓</div>

        <div className="summary-praise">{t(praiseKey)}</div>
      </div>}

      {/* «Печатные буквы» → «Пишу на экране»: the letters the child wrote, with «Сохранить в PDF» */}
      {letterWorks(session).length > 0 && (
        <PrintLettersWorks session={session} studentName={students.find((st) => st.id === session.studentId)?.name ?? ""} />
      )}

      {showEndVideo && endVideo !== "watched" && (
        <div className="summary-end-video">
          <button type="button" className="reward-modal__btn reward-modal__btn--watch" onClick={() => setEndVideo("open")}>
            🎬 {t("session.watchVideo")}
          </button>
        </div>
      )}
      {endVideo === "open" && student && (
        <RewardVideoModal
          rewardVideos={student.rewardVideos ?? []}
          studentId={student.id}
          settingsOverride={effectiveRewardSettings(student.rewardSettings)}
          onDismiss={() => setEndVideo("watched")}
          title={t("summary.lessonDone")}
          continueLabel={t("common.close")}
        />
      )}

      <ChoiceSummary statistics={session?.statistics} t={t} />

      {/* Actions */}
      <div className="summary-actions">
        <Button variant="secondary" onClick={handleRepeat}>{t("summary.repeat")}</Button>
        <button
          className="summary-finish-btn"
          onClick={() => setScreen("home")}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="summary-finish-btn__label">{t("session.finish")}</span>
        </button>
      </div>

      {/* Collapsible teacher stats */}
      <div className="summary-details">
        <button
          className="summary-details__toggle"
          onClick={() => setDetailsOpen((v) => !v)}
        >
          {detailsOpen ? "▲" : "▼"} {t("summary.results")}
        </button>

        {detailsOpen && (
          <div className="summary-details__body">
            <div className="summary-date">{formatDate(session.completedAt)}</div>

            {isPlaceValueCheck && <PlaceValueCheckResult session={session} modes={topicRecord?.modes} />}

            {isPlaceValueCheck ? null : isEvaluated ? (
              <div className="summary-score-compact">
                {session.percentCorrect}% · ✓ {session.correctCount} · ✗ {session.incorrectCount}
              </div>
            ) : (
              <div className="summary-score-compact">
                {isReading
                  ? getTopicTitle(sessionMode?.ui?.title, language) || session.modeId
                  : t("summary.cards", { count: session.conceptIds?.length ?? 0 })}
              </div>
            )}

            {session.mistakes?.length > 0 && (
              <div className="summary-section">
                <div className="summary-section-title">{t("summary.mistakes")}</div>
                <ul className="summary-mistakes">
                  {session.mistakes.map((m, i) => {
                    const card = topicRecord?.cards.find((c) => c.id === m.cardId);
                    return (
                      <li key={i} className="summary-mistake-item">
                        <ConceptDot level={progressAfter[m.conceptId] ?? 0} />
                        {conceptLabel(m.conceptId, card)}
                        {m.count > 1 ? ` × ${m.count}` : ""}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {session.assessments?.length > 0 && (
              <div className="summary-section">
                <div className="summary-section-title">{t("summary.assessments")}</div>
                <ul className="summary-progress-list">
                  {session.assessments.map((assessment, i) => (
                    <li key={i} className="summary-progress-item">
                      <ConceptDot level={assessment.quality === "none" || assessment.quality === "fail" ? 1 : 2} />
                      {ASSESSMENT_LABELS[assessment.quality] ?? assessment.quality}
                      {assessment.count > 1 ? ` × ${assessment.count}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!isReading && session.conceptIds?.length > 0 && (
              <div className="summary-section">
                <div className="summary-section-title">{t("summary.progress")}</div>
                <ul className="summary-progress-list">
                  {session.conceptIds.map((cid) => {
                    const card = topicRecord?.cards.find((c) => c.conceptId === cid && c.primary);
                    return (
                      <li key={cid} className="summary-progress-item">
                        <ConceptDot level={progressAfter[cid] ?? 0} />
                        {conceptLabel(cid, card)}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
}
