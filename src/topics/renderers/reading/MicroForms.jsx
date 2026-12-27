import { useEffect, useRef, useState } from "react";
import { StoryFrame } from "./StoryPictures";
import { getLineText } from "./storyQuizText";
import exercises from "./microForms.json";

const places = [0, 1, 2, 3];
const orders = places.flatMap(a => places.filter(b => b !== a).flatMap(b =>
  places.filter(c => c !== a && c !== b).map(c => [a, b, c, 6 - a - b - c])));

export function nextOrder(previous) {
  const valid = previous ? orders.filter(order => order.every((n, i) => previous[i] !== n)) : orders;
  return valid[Math.floor(Math.random() * valid.length)];
}

export function exercisesFor(task) {
  const items = exercises[task.textId];
  return items?.every(({ line, stem, ends }) =>
    task.text.lines[line] && getLineText(task.text.lines[line]).split(/[^а-яё]+/iu).includes(stem + ends[0]))
    ? items : [];
}

function fresh() {
  return { order: nextOrder(), attempts: [], hint: 0, wrong: null, solved: false };
}

export function useForms({ task, active, muted, record }) {
  const items = exercisesFor(task);
  const [index, setIndex] = useState(0);
  const [trial, setTrial] = useState(fresh);
  const [endings, setEndings] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const audio = useRef(null);
  const item = items[index];

  useEffect(() => {
    if (trial.wrong === null) return;
    const timer = setTimeout(() => setTrial(t => ({
      ...t, wrong: null, order: nextOrder(t.order),
    })), 350);
    return () => clearTimeout(timer);
  }, [trial.wrong, index]);

  useEffect(() => {
    if (!active || muted) audio.current?.pause();
    return () => { audio.current?.pause(); };
  }, [active, index, muted]);

  function play() {
    if (muted) return;
    audio.current?.pause();
    const clip = new Audio(`/audio/micro-stories/${task.textId}/${item.line + 1}.mp3`);
    audio.current = clip;
    clip.play().catch(error => {
      if (clip === audio.current && error.name !== "AbortError") setUnavailable(true);
    });
  }

  function answer(option) {
    if (trial.wrong !== null || trial.solved) return;
    const attempts = [...trial.attempts, option];
    const solved = option === 0;
    setTrial({ ...trial, attempts, solved, wrong: solved ? null : option });
    record?.({ textId: task.textId, index, line: item.line, endings, option, hints: trial.hint, correct: solved });
    if (solved) play();
  }

  function reset(next) {
    audio.current?.pause();
    setIndex(next);
    setTrial(fresh());
    setUnavailable(false);
  }

  return { items, item, trial, index, answer, endings, unavailable, play,
    last: index === items.length - 1,
    next: () => reset(index + 1),
    restart: () => reset(0),
    toggle: () => { setEndings(!endings); reset(index); },
    help: () => setTrial(t => ({ ...t, hint: Math.min(3, t.hint + 1) })),
  };
}

export function FormExercise({ forms, task, topicId, sentences, picturesVisible }) {
  const { item, trial, answer, endings, unavailable } = forms;
  const { stem, ends, line, cue, hint } = item;
  const word = stem + ends[0];
  const parts = getLineText(task.text.lines[line]).split(/([а-яё]+)/iu);
  return <div className={"msr-spread msr-spread--sentences msr-practice" + (picturesVisible ? "" : " msr-spread--plain")}>
    {picturesVisible && <div className="msr-frame">
      <StoryFrame key={line} topicId={topicId} frame={sentences[line]} />
    </div>}
    <div className="msr-page">
      <h2 className="msr-title">Как сказать правильно?</h2>
      <p className="msr-phrase" aria-live="polite">
        {parts.map((part, i) => {
          if (part === word) return trial.solved ? <mark key={i}>{word}</mark> :
            <span key={i} style={{ whiteSpace: "nowrap" }}>{endings && stem}<span className="msr-blank" aria-label="пропуск" /></span>;
          if (!trial.solved && trial.hint >= 2 && part === cue) return <mark key={i}>{part}</mark>;
          return part;
        })}
      </p>
      <div className="msr-options-grid">
        {trial.order.map(option =>
          <button type="button" key={option} disabled={trial.wrong !== null || trial.solved}
            className={trial.wrong === option ? "is-miss" : trial.solved && option === 0 ? "is-correct" : ""}
            onClick={() => answer(option)}>
            {!endings && stem}{trial.hint >= 3 && !trial.solved ? <mark>{ends[option]}</mark> : ends[option]}
          </button>)}
      </div>
      <div className="msr-form-hint" role="status">{unavailable ? "Запись недоступна" : trial.hint > 0 && !trial.solved ? hint : ""}</div>
    </div>
  </div>;
}
