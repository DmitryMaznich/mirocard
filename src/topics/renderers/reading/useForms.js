import { useEffect, useRef, useState } from "react";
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

export function sentenceRecording(textId, line) {
  return new Audio(`/audio/micro-stories/${textId}/${line + 1}.mp3?v=3`);
}

export function useForms({ task, active, muted, record }) {
  const items = exercisesFor(task);
  const [index, setIndex] = useState(0);
  const [trial, setTrial] = useState(fresh);
  const [endings, setEndings] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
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
    if (!active || muted) setPlaying(false);
    return () => {
      const clip = audio.current;
      audio.current = null;
      if (clip) {
        clip.onerror = null;
        clip.pause();
      }
    };
  }, [active, index, muted]);

  function play() {
    setHeard(false);
    audio.current?.pause();
    setUnavailable(false);
    const clip = sentenceRecording(task.textId, item.line);
    audio.current = clip;
    setPlaying(true);
    clip.onpause = () => {
      if (clip === audio.current) setPlaying(false);
    };
    clip.onended = () => {
      if (clip === audio.current) { setPlaying(false); setHeard(true); }
    };
    clip.onerror = () => {
      if (clip === audio.current) { setPlaying(false); setUnavailable(true); }
    };
    clip.play().catch(clip.onerror);
  }

  function answer(option) {
    if (trial.wrong !== null || trial.solved) return;
    const attempts = [...trial.attempts, option];
    const solved = option === 0;
    setTrial({ ...trial, attempts, solved, wrong: solved ? null : option });
    record?.({ textId: task.textId, index, line: item.line, endings, option, hints: trial.hint, correct: solved });
    if (solved && !muted) play();
  }

  function reset(next) {
    audio.current?.pause();
    audio.current = null;
    setHeard(false);
    setPlaying(false);
    setIndex(next);
    setTrial(fresh());
    setUnavailable(false);
  }

  return { items, item, trial, index, answer, endings, unavailable, play, heard, playing,
    last: index === items.length - 1,
    next: () => reset(index + 1),
    restart: () => reset(0),
    toggle: () => { setEndings(!endings); reset(index); },
    help: () => setTrial(t => ({ ...t, hint: Math.min(3, t.hint + 1) })),
  };
}
