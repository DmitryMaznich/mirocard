import { StoryReviewContext } from "@/features/reading/StoryReviewContext";
import { StoryResult, firstTry } from "./StoryResult";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "@/core/store";
import { useSpeech } from "@/shared/hooks/useSpeech";
import { getTopicTitle } from "@/shared/utils/format";
import { generateTasks } from "./engine";
import { StoryFrame, StoryPictures } from "./StoryPictures";
import { getLineText, storyQuizSearchHint, StoryQuizTargetText, useStoryQuizChoice } from "./storyQuizText";
import { FormExercise } from "./MicroForms";
import { sentenceRecording, useForms } from "./useForms";
import "./microReader.css";

/*
 * The micro-story reader — design «тихая книжка» (owner-approved mockup
 * docs/mockups/reading-micro-2026-11-04/reading-micro-v01.html):
 *   read  — one big frame that follows the text, a marker on the sentence;
 *   ask   — the question in a speech bubble, equal word buttons,
 *           an answer slot; no explanatory text on the child's screen;
 *   done  — both frames and the found answers as a chain for retelling.
 * Attempts, picture help and the talking point's sample answer live in the
 * adult sheet behind the lock button.
 */

const Icon = {
  back: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>,
  next: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>,
  speaker: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></svg>,
  stop: <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" /></svg>,
  lock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  picture: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8" /></svg>,
  book: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 6v14M12 6C9 4 6 3.5 3 4v14c3-.5 6 0 9 2 3-2 6-2.5 9-2V4c-3-.5-6 0-9 2Z" /></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  again: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v5h5" /></svg>,
  close: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>,
};

const strip = (value) => String(value ?? "").replace(/(\p{L})-(?=\p{L})/gu, "$1");
const canSpeak = () => typeof window !== "undefined" && !!window.speechSynthesis;

// Which of the two frames belongs to a sentence: the first half of the story
// goes with the first picture, the rest with the second.
function frameForLine(index, lineCount, frameCount) {
  if (frameCount < 2) return 0;
  return index < Math.ceil(lineCount / 2) ? 0 : 1;
}

function QuestionTrack({ questions, index, answers, finished }) {
  return <div className="msr-track" aria-label={`Вопрос ${Math.min(index + 1, questions.length)} из ${questions.length}`}>
    {questions.map((question, i) => {
      const done = finished || answers.some((answer) => answer.id === question.id);
      return <i key={question.id} className={`msr-track__dot msr-track__dot--${question.kind}${done ? " is-done" : ""}${!finished && i === index ? " is-now" : ""}`} />;
    })}
  </div>;
}

function AdultSheet({ open, onClose, task, questions, answers }) {
  const discuss = questions.find((question) => question.kind === "discuss");
  return <section className="msr-adult" hidden={!open} aria-label="Для взрослого">
    <div className="msr-adult__scrim" onClick={onClose} />
    <div className="msr-adult__sheet">
      <div className="msr-adult__head">
        <div>
          <h2>{getTopicTitle(task.text.title)}</h2>
          <p>Для взрослого · рассказ {task.storyIndex + 1} из {task.storyCount}</p>
        </div>
        <button type="button" className="msr-icon-btn" aria-label="Закрыть" onClick={onClose}>{Icon.close}</button>
      </div>
      {answers.length === 0 && <p className="msr-adult__empty">Ответов пока нет.</p>}
      <ol className="micro-answer-history">{answers.map((answer) => <li key={answer.id} data-assisted={answer.assisted ? "true" : "false"} data-attempts={answer.attempts?.length} data-first-answer={answer.firstAnswer}>
        <span className="msr-adult__q">{answer.kind === "gist" && <em className="msr-tag msr-tag--kind">Понимание</em>}{answer.prompt}</span>
        <strong>{answer.answer}</strong>
        <span className="msr-adult__tags">
          {answer.kind === "discuss" ? <em className="msr-tag">Обсудили</em>
            : answer.attempts?.length === 1 ? <em className="msr-tag msr-tag--first">С первой попытки</em>
              : <em className="msr-tag">Попыток: {answer.attempts?.length ?? 1} · первый ответ «{answer.firstAnswer}»</em>}
          {answer.assisted && <em className="msr-tag msr-tag--help">С помощью</em>}
        </span>
      </li>)}</ol>
      {discuss && <div className="msr-adult__talk">
        <b>Для разговора: «{discuss.prompt}»</b>
        {discuss.expectedAnswer && <span>Пример ответа: {discuss.expectedAnswer}</span>}
        <span>Ответ словом, жестом, показом или карточкой.</span>
      </div>}
      <p className="msr-adult__note">«С помощью» — ребёнок открывал картинку или рассказ во время вопроса, либо после двух ошибок подсвечивалось нужное предложение. Вопросы на понимание включаются и выключаются в настройках режима («Вопросы»).</p>
    </div>
  </section>;
}

// Keep the full-screen host mounted while the keyed story changes.
export default function MicroStoryReader(props) {
  const host = useRef(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const sync = () => setExpanded(document.fullscreenElement === host.current);
    const escape = (event) => {
      if (event.key === "Escape" && !document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);

  function toggleScreen() {
    if (expanded) {
      if (document.fullscreenElement === host.current) document.exitFullscreen().catch(() => {});
      setExpanded(false);
    } else {
      // The fixed layout also works in embedded browsers without Fullscreen API.
      setExpanded(true);
      host.current.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    }
  }

  const story = <StoryPage key={props.task.textId} {...props} expanded={expanded} toggleScreen={toggleScreen} />;
  return props.sentences ? <div ref={host} className={`msr-host${expanded ? " is-expanded" : ""}`}>{story}</div> : story;
}

function MenuAction({ action, children }) {
  return <button type="button" onClick={event => {
    event.currentTarget.closest("details").open = false;
    action();
  }}>{children}</button>;
}

// Start with the container-based size. Only shrink when wrapped lines
// overflow, keeping scrolling available at the minimum reading size.
function useQuestionFit(view, questionId, textStyle, picturesOpen) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const group = ref.current;
    if (!group || picturesOpen || typeof ResizeObserver === "undefined") return;
    const content = group.firstElementChild;
    function fit() {
      content.style.removeProperty("font-size");
      if (!group.clientHeight || group.scrollHeight <= group.clientHeight) return;
      let low = 19;
      let high = Math.floor(parseFloat(getComputedStyle(content).fontSize));
      while (low < high) {
        const size = Math.ceil((low + high) / 2);
        content.style.fontSize = size + "px";
        if (group.scrollHeight <= group.clientHeight) low = size;
        else high = size - 1;
      }
      content.style.fontSize = low + "px";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(group);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [view, questionId, textStyle, picturesOpen]);
  return ref;
}

function StoryPage({ onStoryForm, soundEnabled, expanded, toggleScreen, sentences, picturesVisible = true, onPicturesChange, task, topicId, textStyle, onAdvance, onPrevious }) {
  const topicRecord = useAppStore((state) => state.topicRecords.find((record) => record.meta.id === topicId));
  const { speak, cancel } = useSpeech();
  const [view, setView] = useState("read"); // read | ask | forms
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [finished, setFinished] = useState(false);
  const [activeLine, setActiveLine] = useState(null);
  const [reading, setReading] = useState(false);
  const [adultOpen, setAdultOpen] = useState(false);
  const [picturesOpen, setPicturesOpen] = useState(false);
  const [misses, setMisses] = useState(0);
  const choice = useStoryQuizChoice();
  const answerGate = useRef(false);
  const assisted = useRef(false);
  const narrator = useRef(null);
  const speechToken = useRef(0);
  const bodyRef = useRef(null);

  const text = task.text;
  const lines = text.lines ?? [];
  const frames = text.images?.length ? text.images : (text.image ? [{ file: text.image }] : []);
  const questions = useMemo(() => task.storyQuestions ?? (topicRecord && text.sentenceLayout ? generateTasks({ type: "story_quiz" }, topicRecord, task.textId, {
    storyStage: "micro", selectedMicroStories: [task.textId],
  }).map(({ question, expectedAnswer }) => ({ ...question, expectedAnswer })) : []), [task.storyQuestions, task.textId, topicRecord, text.sentenceLayout]);
  const review = useContext(StoryReviewContext);
  const record = update => review?.record(task.textId, update);
  const forms = useForms({ task, active: view === "forms", muted: soundEnabled === false, record: attempt => {
    onStoryForm?.(attempt);
    if (finished) record(firstTry("forms", attempt.index, attempt.correct && !attempt.hints));
  } });
  const finalAnswer = Boolean(review && finished && view === "forms" && forms.last && forms.trial.solved);
  useEffect(() => {
    if (finalAnswer && forms.heard) {
      review.record(task.textId, previous => previous.complete ? previous : { ...previous, complete: true });
      setView("result");
    }
  }, [finalAnswer, forms.heard, review, task.textId]);
  const hasForms = Boolean(sentences && forms.items.length);
  const question = questions[questionIndex];
  const questionGroup = useQuestionFit(view, question?.id, textStyle, picturesOpen);
  const answered = answers.some((item) => item.id === question?.id);
  const discussing = question?.kind === "discuss";
  const shownFrame = frameForLine(activeLine ?? 0, lines.length, frames.length);
  const isLastStory = task.storyCount && task.storyIndex === task.storyCount - 1;

  useLayoutEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = 0; }, [view, questionIndex, finished]);
  useLayoutEffect(() => {
    if (reading && sentences) {
      bodyRef.current?.querySelector(".msr-line.is-now")?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    }
  }, [reading, activeLine, sentences]);
  useEffect(() => () => { speechToken.current += 1; narrator.current?.pause(); cancel(); }, [cancel]);

  function stopReading() {
    speechToken.current += 1;
    narrator.current?.pause();
    narrator.current = null;
    setReading(false);
    cancel();
  }
  function readAloud() {
    if (reading) { stopReading(); return; }
    const token = ++speechToken.current;
    setReading(true);
    const sayLine = (index) => {
      if (speechToken.current !== token) return;
      if (index >= lines.length) { setReading(false); if (!sentences) setActiveLine(null); return; }
      setActiveLine(index);
      if (hasForms) {
        const clip = sentenceRecording(task.textId, index);
        narrator.current = clip;
        clip.onended = () => sayLine(index + 1);
        clip.play().catch(() => {
          if (speechToken.current === token) stopReading();
        });
      } else {
        speak(strip(getLineText(lines[index])), { onEnd: () => sayLine(index + 1) });
      }
    };
    sayLine(0);
  }
  function openQuestions() {
    if (finished && hasForms) restartQuestions();
    stopReading();
    setActiveLine(null);
    setView("ask");
  }
  function backToStory() {
    // Looking at the story (its pictures) while a question is open is help.
    if (!answered && !finished) assisted.current = true;
    setView("read");
  }
  function togglePictures() {
    if (!picturesOpen && !answered) assisted.current = true;
    setPicturesOpen(!picturesOpen);
  }
  function answerWord(candidate) {
    choice.select(candidate);
    choice.confirm((result) => {
      if (answerGate.current || answered || finished || !question || discussing) return;
      answerGate.current = true;
      record(firstTry("questions", question.id, !assisted.current && result.attempts.length === 1));
      const answer = result.attempts.at(-1).answer;
      setAnswers((previous) => [...previous, { id: question.id, kind: question.kind, prompt: question.prompt, answer, assisted: assisted.current, ...result }]);
    }, () => {
      record(firstTry("questions", question.id, false));
      setMisses((value) => value + 1);
    }, candidate);
  }
  // After two misses the sentence holding the answer is lit faintly: help,
  // recorded as such.
  const hint = misses >= 2 && !answered;
  useEffect(() => { if (hint) assisted.current = true; }, [hint]);

  function completeQuestions() {
    setFinished(true);
    if (hasForms) { forms.restart(); setView("forms"); }
  }
  function nextQuestion() {
    if (questionIndex === questions.length - 1) { completeQuestions(); return; }
    answerGate.current = false;
    assisted.current = false;
    choice.reset();
    setMisses(0);
    setPicturesOpen(false);
    setQuestionIndex((index) => index + 1);
  }
  function finishDiscussion() {
    if (!answers.some((answer) => answer.id === question.id)) {
      setAnswers((previous) => [...previous, { id: question.id, kind: "discuss", prompt: question.prompt, answer: question.expectedAnswer ?? "Обсудили", assisted: false }]);
    }
    completeQuestions();
  }
  function restartQuestions() {
    answerGate.current = false;
    assisted.current = false;
    choice.reset();
    setMisses(0);
    setAnswers([]);
    setPicturesOpen(false);
    setFinished(false);
    setQuestionIndex(0);
    setView("read");
  }

  useEffect(() => {
    if (!sentences) return;
    const dismiss = event => {
      const menu = bodyRef.current?.querySelector(".msr-options details[open]");
      if (menu && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [sentences]);

  const screenLabel = expanded ? "Выйти из полноэкранного режима" : "На весь экран";
  const screenButton = <button type="button" className="msr-icon-btn" title={screenLabel} aria-label={screenLabel} onClick={toggleScreen}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={expanded ? "M3 8h5V3m8 0v5h5m0 8h-5v5m-8 0v-5H3" : "M8 3H3v5m18 0V3h-5m0 18h5v-5M3 16v5h5"} />
    </svg>
  </button>;
  const tools = <div className="msr-tools">
    {view === "ask" && !finished ? <QuestionTrack questions={questions} index={questionIndex} answers={answers} finished={finished} /> : <span />}
    <div className="msr-tools__right">
      {expanded && !sentences && screenButton}
      {view === "read" && (hasForms || canSpeak()) && <button type="button" className={`msr-icon-btn${reading ? " is-on" : ""}`} aria-label={reading ? "Остановить чтение" : "Прочитать вслух"} onClick={readAloud}>{reading ? Icon.stop : Icon.speaker}</button>}
      {view === "ask" && !finished && <button type="button" className="msr-icon-btn" aria-label="Рассказ" onClick={backToStory}>{Icon.book}</button>}
      <button type="button" className="msr-icon-btn msr-icon-btn--quiet" aria-label="Для взрослого" onClick={() => setAdultOpen(true)}>{Icon.lock}</button>
    </div>
  </div>;

  const storyNav = <footer className="msr-foot">
    <button type="button" className="msr-icon-btn" aria-label="Предыдущий рассказ" onClick={onPrevious} disabled={task.storyIndex === 0}>{Icon.back}</button>
    <div className="msr-foot__dots" aria-label={`Рассказ ${task.storyIndex + 1} из ${task.storyCount ?? 1}`}>
      {Array.from({ length: task.storyCount ?? 1 }, (_, i) => <i key={i} className={i <= task.storyIndex ? "is-on" : ""} />)}
    </div>
    {view === "read" && questions.length > 0 && !finished
      ? <>
        <button type="button" className="msr-icon-btn" aria-label={isLastStory ? "Завершить" : "Следующий рассказ"} onClick={onAdvance}>{Icon.next}</button>
        <button type="button" className="msr-btn" onClick={openQuestions}>Вопросы {Icon.next}</button>
      </>
      : <button type="button" className="msr-btn" onClick={onAdvance}>{isLastStory ? "Завершить" : "Дальше"} {Icon.next}</button>}
  </footer>;

  function switchStage(stage) {
    if (view === "ask" && !answered && !finished) assisted.current = true;
    stopReading();
    setView(stage);
  }


  const finalQuestion = questionIndex === questions.length - 1;
  const questionAction = view === "ask" && !finished && (discussing
    ? <button type="button" className="msr-btn" onClick={finishDiscussion}>{hasForms ? "Окончания" : "Обсудили"} {Icon.next}</button>
    : answered && <button type="button" className="msr-btn" onClick={nextQuestion}>
        {finalQuestion && hasForms ? "Окончания" : "Дальше"} {Icon.next}
      </button>);
  const listening = finalAnswer && forms.playing;
  const bookNav = <footer className={"msr-controls" + (view === "forms" && forms.last && forms.trial.solved ? " msr-complete" : "")}>
    <button type="button" className="msr-icon-btn" aria-label="Предыдущий рассказ" onClick={onPrevious} disabled={task.storyIndex === 0 || listening}>{Icon.back}</button>
    <span className="msr-count">{task.storyIndex + 1} / {task.storyCount ?? 1}</span>
    <button type="button" className="msr-icon-btn" aria-label={isLastStory ? "Завершить" : "Следующий рассказ"} onClick={onAdvance} disabled={listening}>{Icon.next}</button>
    <div className="msr-options">
      <details onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }} onKeyDown={event => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary").focus();
        }
      }}>
        <summary className="msr-icon-btn" aria-label="Настройки чтения"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{[5,12,19].map(x => <circle key={x} cx={x} cy="12" r="2" />)}</svg></summary>
        <div className="msr-menu">
          {view === "ask" && !finished && !discussing && frames.length > 0 &&
            <MenuAction action={togglePictures}>{picturesOpen ? "Скрыть картинки" : "Показать картинки"}</MenuAction>}
          {view !== "read" && <MenuAction action={() => switchStage("read")}>{"Читать рассказ"}</MenuAction>}
          {view === "forms" && questions.length > 0 && <MenuAction action={openQuestions}>{finished && !hasForms ? "Пересказ" : "Вопросы"}</MenuAction>}
          {hasForms && view !== "forms" && !(view === "ask" && finished) && <MenuAction action={() => switchStage("forms")}>{"Тренировка окончаний"}</MenuAction>}
          {view === "forms" && <>
            {!forms.trial.solved && forms.trial.hint < 3 && <MenuAction action={forms.help}>{"Подсказка"}</MenuAction>}
            {forms.trial.solved && soundEnabled !== false && <MenuAction action={forms.play}>{"Послушать ещё раз"}</MenuAction>}
            {<MenuAction action={forms.toggle}>{forms.endings ? "Слово целиком" : "Только окончания"}</MenuAction>}
            {<MenuAction action={forms.restart}>{"Начать заново"}</MenuAction>}
          </>}
          {(view === "read" || view === "forms") &&
            <MenuAction action={() => onPicturesChange(!picturesVisible)}>{Icon.picture}{picturesVisible ? "Без картинок" : "С картинками"}</MenuAction>}
          <button type="button" onClick={e => { e.currentTarget.closest("details").open = false; setAdultOpen(true); }}>{Icon.lock}Для взрослого</button>
        </div>
      </details>
      {view === "read" && (hasForms || canSpeak()) && <button type="button" className={`msr-icon-btn${reading ? " is-on" : ""}`} aria-label={reading ? "Остановить чтение" : "Прочитать вслух"} onClick={readAloud}>{reading ? Icon.stop : Icon.speaker}</button>}
      {screenButton}
    </div>
    {finalAnswer && !listening && <button type="button" className="msr-btn" onClick={forms.play}>
      {forms.unavailable ? "Повторить" : "Послушать"}
    </button>}
    {!finalAnswer && view === "forms" && forms.trial.solved && <button type="button" className="msr-btn" onClick={forms.last ? onAdvance : forms.next}>
      {forms.last ? (isLastStory ? "Завершить" : "Следующий рассказ") : "Дальше"} {Icon.next}
    </button>}
    {view === "read" && questions.length > 0 && <button type="button" className="msr-btn" onClick={openQuestions}>
      {finished && !hasForms ? "Пересказ" : "Вопросы"} {Icon.next}
    </button>}
    {hasForms && ((view === "ask" && finished) || (view === "read" && !questions.length)) &&
      <button type="button" className="msr-btn" onClick={() => switchStage("forms")}>Окончания {Icon.next}</button>}
    {questionAction}
  </footer>;

  if (view === "result") {
    return <StoryResult review={review} title={getTopicTitle(text.title)} topicId={topicId}
      frame={picturesVisible && sentences.at(-1)} textId={task.textId} questions={questions}
      count={forms.items.length} next={isLastStory ? null : onAdvance} />;
  }

  if (view === "forms" && hasForms) {
    return <div ref={bodyRef} className="session-body msr msr--read">
      <FormExercise forms={forms} task={task} topicId={topicId} sentences={sentences} picturesVisible={picturesVisible} />
      {bookNav}
      <AdultSheet open={adultOpen} onClose={() => setAdultOpen(false)} task={task} questions={questions} answers={answers} />
    </div>;
  }


  // ── Read ────────────────────────────────────────────────────────────────
  if (view === "read") {
    return <div ref={bodyRef} className="session-body msr msr--read">
      {!sentences && tools}
      <div className={sentences ? "msr-spread msr-spread--sentences" + (picturesVisible ? "" : " msr-spread--plain") : "msr-spread"}>
        {sentences && picturesVisible && <div className="msr-frame">
          <StoryFrame key={activeLine ?? 0} topicId={topicId} frame={sentences[activeLine ?? 0]} />
        </div>}
        {!sentences && frames.length > 0 && <div className="msr-frame">
          <StoryFrame key={frames[shownFrame].file} topicId={topicId} frame={frames[shownFrame]} />
        </div>}
        <div className="msr-page">
          <h2 className="msr-title">{getTopicTitle(text.title)}</h2>
          <div className="msr-lines">
            {sentences ? lines.map((line, i) => <button key={i} type="button"
              className={`msr-line${(activeLine ?? 0) === i ? " is-now" : ""}`}
              aria-pressed={(activeLine ?? 0) === i}
              onClick={() => { if (reading) stopReading(); setActiveLine(i); }}>
              <span>{getLineText(line, textStyle)}</span>
            </button>) : lines.map((line, i) => <p key={line.id ?? i} className={`msr-line${activeLine === i ? " is-now" : ""}`}
              onClick={() => setActiveLine(activeLine === i ? null : i)}><span>{getLineText(line, textStyle)}</span></p>)}
          </div>
        </div>
      </div>
      {sentences ? bookNav : storyNav}
      <AdultSheet open={adultOpen} onClose={() => setAdultOpen(false)} task={task} questions={questions} answers={answers} />
    </div>;
  }

  // ── Done: the found answers as a chain for retelling ────────────────────
  if (finished) {
    // In the order of the story, so the chain reads as a retelling.
    const storyText = lines.map((line) => strip(getLineText(line)).toLocaleLowerCase("ru-RU")).join("\n");
    const place = (answer) => { const at = storyText.indexOf(strip(answer.answer).toLocaleLowerCase("ru-RU")); return at < 0 ? Infinity : at; };
    const chain = answers.filter((answer) => answer.kind !== "discuss")
      .map((answer, order) => ({ answer, order, at: place(answer) }))
      .sort((a, b) => a.at - b.at || a.order - b.order).map(({ answer }) => answer);
    return <div ref={bodyRef} className="session-body msr msr--done">
      {!hasForms && tools}
      <div className="msr-done">
        <h2 className="msr-title">{getTopicTitle(text.title)}</h2>
        {frames.length > 0 && <StoryPictures topicId={topicId} text={text} />}
        <div className="msr-chain" aria-label="Ответы">
          {chain.map((answer, i) => <span key={answer.id} className="msr-chain__item">
            {i > 0 && <span className="msr-chain__arrow" aria-hidden="true">→</span>}
            <span className={`msr-chip${answer.kind === "gist" ? " msr-chip--gist" : ""}`}>{answer.answer}</span>
          </span>)}
        </div>
        <button type="button" className="msr-btn msr-btn--ghost" onClick={restartQuestions}>{Icon.again} Ещё раз</button>
      </div>
      {hasForms ? bookNav : storyNav}
      <AdultSheet open={adultOpen} onClose={() => setAdultOpen(false)} task={task} questions={questions} answers={answers} />
    </div>;
  }

  // ── Ask ─────────────────────────────────────────────────────────────────
  const kindLabel = question.kind === "gist" ? "Подумай" : discussing ? "Поговорим" : null;
  const status = answered ? "Ответ найден." : !choice.rejected ? "Выбери ответ в тексте." : storyQuizSearchHint(question.prompt, choice.rejected, choice.selected?.near);
  return <div ref={bodyRef} className={`session-body msr msr--ask${discussing ? " msr--talk" : ""}`}>
    {tools}
    {/* No hero name or initial on the child's screens: it is the answer to
        the first question, and the owner finds it superfluous (2026-11-04). */}
    <div ref={questionGroup} key={question.id} className="msr-question-group">
      <div className="msr-question-content">
        <div className="msr-ask">
          <div className="msr-bubble">
            {kindLabel && <span className="msr-bubble__kind">{kindLabel}</span>}
            <h2 id="micro-current-question">{question.prompt}</h2>
          </div>
        </div>
        <div className="msr-textcard">

          {discussing
            ? <div className="msr-plain">{lines.map((line, i) => <p key={line.id ?? i}>{getLineText(line, textStyle)}</p>)}</div>
            : <StoryQuizTargetText key={question.id} lines={lines} textStyle={textStyle} target={question.targets ?? question.target}
              answered={answered} selection={choice.selected} rejected={choice.rejected} onSelect={answerWord} sentenceLayout hintTarget={hint} />}
          {picturesOpen && !discussing && <StoryPictures topicId={topicId} text={text} />}
        </div>
      </div>
    </div>
    <p className="msr-sr" role="status">{discussing ? "" : status}</p>
    {sentences ? bookNav : <footer className="msr-answer">{questionAction}</footer>}
    <AdultSheet open={adultOpen} onClose={() => setAdultOpen(false)} task={task} questions={questions} answers={answers} />
  </div>;
}
