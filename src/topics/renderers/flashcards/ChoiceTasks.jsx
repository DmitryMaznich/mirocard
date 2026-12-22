// Choice from two, for a child who answers by repeating the last word heard
// (verbs_v2, docs/verbs-choice-modes.md):
// - «Выбери слово» from two: «Ест или спит?», buttons in the order the words were said;
// - «Да / Нет»: «Ест?», НЕТ on the left and ДА on the right, both one neutral colour —
//   green would read as «the right button».
// A miss is never red: the wrong button fades, the right one pulses and the
// answer is said, and the child taps it himself (like «Покажи»). The miss is
// still counted. The task plays its own phrases, so the session's chime and
// buzz are off for these types (OWNS_FEEDBACK_TYPES in SessionScreen).
import { useEffect, useRef, useState } from "react";
import { useSpeech } from "@/shared/hooks/useSpeech";
import { useTopicFile } from "@/shared/hooks/useTopicFile";
import "./choiceTasks.css";

const CORRECT_DELAY_MS = 1400;
const ASSISTED_DELAY_MS = 900;

function Picture({ topicId, card }) {
  const url = useTopicFile(topicId, card?.image);
  return (
    <div className="card-area">
      {url
        ? <img className="card-img" src={url} alt="" draggable={false} />
        : <div className="card-img card-img--loading" />}
    </div>
  );
}

// Recorded phrase when the deck has it, else the text spoken by the browser.
// Never both: playTopicFiles also returns false when the next phrase cut this one
// short (a tap during the question) — a fallback then said it again in the
// browser's voice.
function useSay(topicId, soundEnabled, playTopicFiles) {
  const { speak } = useSpeech();
  return (paths, text) => {
    if (!soundEnabled) return;
    if (paths?.length && playTopicFiles) playTopicFiles(topicId, paths);
    else if (text) speak(text);
  };
}

function useChoiceState(task, onCardShown) {
  const [missed, setMissed] = useState(false);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const timer = useRef(null);
  useEffect(() => {
    onCardShown?.(task.card?.id, task.conceptId);
    return () => clearTimeout(timer.current);
  }, [task]); // eslint-disable-line react-hooks/exhaustive-deps
  return { missed, setMissed, done, setDone, feedback, setFeedback, timer };
}

function QuestionLine({ text, onReplay }) {
  return (
    <div className="ch-question">
      <span>{text}</span>
      <button type="button" className="session-audio-icon-button session-audio-icon-button--active ch-replay"
        onClick={(event) => { event.stopPropagation(); onReplay(); }} aria-label="🔊">🔊</button>
    </div>
  );
}

export function ChooseWordPairTask({ task, topicId, soundEnabled, playTopicFiles, onCorrect, onStreakReset, onCardShown, onTap, sessionStatus, interactionDisabled }) {
  const say = useSay(topicId, soundEnabled, playTopicFiles);
  const s = useChoiceState(task, onCardShown);
  const locked = s.done || interactionDisabled || (sessionStatus && sessionStatus !== "task_active");
  const ask = () => say(task.promptAudio, task.question);

  useEffect(() => { ask(); }, [task, soundEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  function handle(option) {
    if (locked) return;
    onTap?.(option.conceptId, option.isTarget);
    if (option.isTarget) {
      s.setDone(true);
      if (s.missed) {
        s.timer.current = setTimeout(() => onCorrect(task.conceptId, task.card.id, { assisted: true }), ASSISTED_DELAY_MS);
        return;
      }
      s.setFeedback({ text: task.yesText, kind: "ok" });
      say(task.yesAudio ? [task.yesAudio] : null, task.yesText);
      s.timer.current = setTimeout(() => onCorrect(task.conceptId, task.card.id), CORRECT_DELAY_MS);
      return;
    }
    if (s.missed) return;
    s.setMissed(true);
    onStreakReset?.(task.conceptId, task.card.id);
    s.setFeedback({ text: task.wordText, kind: "teach" });
    say(task.wordAudio ? [task.wordAudio] : null, task.wordText);
  }

  function state(option) {
    if (s.done && !s.missed) return option.isTarget ? "correct" : "faded";
    if (s.missed) return option.isTarget ? (s.done ? "correct" : "hint") : "faded";
    return "";
  }

  return (
    <div className="session-body ch-body">
      <Picture topicId={topicId} card={task.card} />
      <div className="ch-panel">
        {s.feedback
          ? <div className={`ch-feedback ch-feedback--${s.feedback.kind}`}>{s.feedback.text}</div>
          : <QuestionLine text={task.question} onReplay={ask} />}
        <div className="ch-row">
          {task.options.map((option) => (
            <button key={option.conceptId} type="button" className={`ch-btn${state(option) ? ` ch-btn--${state(option)}` : ""}`}
              disabled={locked || (s.missed && !option.isTarget)} onClick={() => handle(option)}>
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function YesNoChoiceTask({ task, topicId, soundEnabled, playTopicFiles, onCorrect, onStreakReset, onCardShown, onTap, sessionStatus, interactionDisabled }) {
  const say = useSay(topicId, soundEnabled, playTopicFiles);
  const s = useChoiceState(task, onCardShown);
  const locked = s.done || interactionDisabled || (sessionStatus && sessionStatus !== "task_active");
  const ask = () => say(task.promptAudio, task.question);

  useEffect(() => { ask(); }, [task, soundEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  function handle(saidYes) {
    if (locked) return;
    const right = saidYes === task.isLabelCorrect;
    onTap?.(saidYes ? "yes" : "no", right);
    if (right) {
      s.setDone(true);
      if (s.missed) {
        s.timer.current = setTimeout(() => onCorrect(task.conceptId, task.card.id, { assisted: true }), ASSISTED_DELAY_MS);
        return;
      }
      s.setFeedback({ text: task.answerText, kind: "ok" });
      say(task.answerAudio, task.answerText);
      s.timer.current = setTimeout(() => onCorrect(task.conceptId, task.card.id), CORRECT_DELAY_MS);
      return;
    }
    if (s.missed) return;
    s.setMissed(true);
    onStreakReset?.(task.conceptId, task.card.id);
    s.setFeedback({ text: task.answerText, kind: "teach" });
    say(task.answerAudio, task.answerText);
  }

  function state(isYes) {
    const right = isYes === task.isLabelCorrect;
    if (s.done && !s.missed) return right ? "correct" : "faded";
    if (s.missed) return right ? (s.done ? "correct" : "hint") : "faded";
    return "";
  }

  // НЕТ always on the left, ДА on the right: the child finds the answer by its
  // word, never by where it was last time.
  return (
    <div className="session-body ch-body">
      <Picture topicId={topicId} card={task.card} />
      <div className="ch-panel">
        {s.feedback
          ? <div className={`ch-feedback ch-feedback--${s.feedback.kind}`}>{s.feedback.text}</div>
          : <QuestionLine text={task.question} onReplay={ask} />}
        <div className="ch-row">
          {[false, true].map((isYes) => (
            <button key={String(isYes)} type="button" className={`ch-btn ch-btn--yn${state(isYes) ? ` ch-btn--${state(isYes)}` : ""}`}
              disabled={locked || (s.missed && isYes !== task.isLabelCorrect)} onClick={() => handle(isYes)}>
              {isYes ? "ДА" : "НЕТ"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
