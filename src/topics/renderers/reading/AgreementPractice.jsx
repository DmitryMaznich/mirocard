import { useEffect, useRef, useState } from "react";
import { loadTopicFileUrl } from "@/shared/hooks/useTopicFile";
import { hintQuestion, splitForms } from "./agreementPractice";
import { nextOrder } from "./useForms";
import "./agreementPractice.css";

function Cue({ text, marker }) {
  const pos = marker ? text.toLowerCase().lastIndexOf(marker.toLowerCase()) : -1;
  if (pos < 0 || /[а-яё]/i.test(text[pos - 1] ?? "") ||
      /[а-яё]/i.test(text[pos + marker.length] ?? "")) return text;
  const end = pos + marker.length;
  return <>{text.slice(0, pos)}<mark>{text.slice(pos, end)}</mark>{text.slice(end)}</>;
}

export default function AgreementPractice({ task, topicId, sessionParams, onCorrect, onMistake,
  onAdvance, onCardShown, onTap, sessionStatus, interactionDisabled }) {
  const { card, options } = task;
  const completed = sessionStatus === "answer_correct";
  const [solved, setSolved] = useState(completed);
  const [order, setOrder] = useState(() => nextOrder());
  const [wrong, setWrong] = useState(null);
  const [hint, setHint] = useState(0);
  const [playback, setPlayback] = useState(completed ? "heard" : "idle");
  const clip = useRef(null);
  const source = useRef(null);
  const credited = useRef(completed);
  const [left, right] = card.sentence.split("{blank}");
  const marker = hint && !solved ? card.marker || left.trim().split(" ").at(-1) : null;
  const endingsOnly = sessionParams?.formsAnswer === "ending";
  const { stem, endings, tail } = splitForms(options, card);
  const busy = playback === "playing" || interactionDisabled || wrong !== null;

  useEffect(() => {
    onCardShown?.(card.id, card.id);
    // Keep playback inside the tap gesture on mobile browsers.
    let disposed = false;
    loadTopicFileUrl(topicId, card.audio).then(url => {
      if (!url) return;
      if (disposed || source.current) URL.revokeObjectURL(url);
      else source.current = url;
    }).catch(() => { /* The play button retries the lookup. */ });
    return () => {
      disposed = true;
      const current = clip.current;
      clip.current = null;
      current?.pause();
      if (source.current) URL.revokeObjectURL(source.current);
      source.current = null;
    };
  }, [card.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (wrong === null) return;
    const timeout = setTimeout(() => {
      setOrder(previous => nextOrder(previous));
      setWrong(null);
    }, 420);
    return () => clearTimeout(timeout);
  }, [wrong]);

  async function listen(answer) {
    if (clip.current || busy) return;
    const audio = new Audio();
    clip.current = audio;
    setPlayback("playing");
    function finish(ended) {
      if (clip.current !== audio) return;
      clip.current = null;

      setPlayback(ended ? "heard" : "failed");
      // Award the answer only after the phrase, so the video cannot interrupt it.
      if (ended && answer && !credited.current) {
        credited.current = true;
        onCorrect(card.id, card.id);
      }
    }
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.onpause = () => { if (!audio.ended) finish(false); };
    try {
      const url = source.current || await loadTopicFileUrl(topicId, card.audio);
      if (!url) return finish(false);
      if (clip.current !== audio) return URL.revokeObjectURL(url);
      if (source.current && source.current !== url) URL.revokeObjectURL(url);
      source.current ??= url;
      audio.src = source.current;
      await audio.play();
    } catch { finish(false); }
  }

  function choose(word) {
    if (busy || solved || clip.current) return;
    const correct = word === card.answer;
    onTap?.(word, correct);
    if (!correct) {
      setWrong(word);
      onMistake(card.id, card.id);
      return;
    }
    setSolved(true);
    listen(true);
  }

  const retry = playback === "failed";
  const question = hintQuestion(card).replace(/^(на|о|с|в|между|за) /i, "");
  return <div className="session-body agreement-practice">
    <div className="ap-content">
      <h2>{solved ? "Верно!" : endingsOnly ? "Выбери окончание" : "Выбери правильное слово"}</h2>
      {card.context && <p>{card.context}</p>}
      <p><Cue text={left} marker={marker} />
        {hint === 2 && !solved && <span className="ap-question">({question}) </span>}
        <span className={solved ? "ap-gap ap-ok" : "ap-gap"}>
        {solved ? card.answer : endingsOnly ? stem + "＿" + tail : " "}
      </span><Cue text={right} marker={marker} /></p>
      <div className="ap-choices">
        {order.map(index => {
          const word = options[index];
          return <button key={word} disabled={busy || solved} onClick={() => choose(word)}
            className={wrong === word ? "ap-wrong" : solved && card.answer === word ? "ap-ok" : ""}>
            {endingsOnly ? endings[index] : word}
          </button>;
        })}
      </div>
    </div>
    <div className="ap-actions">
      {solved ? <>
        <button disabled={busy} onClick={() => listen(true)}>{retry ? "Повторить звук" : "↻ Послушать"}</button>
        <button className="ap-next" disabled={busy || playback !== "heard" || !completed}
          onClick={onAdvance}>Дальше ›</button>
      </> : <button disabled={busy} onClick={() => hint === 2 ? listen(false) : setHint(hint + 1)}>
        {retry ? "Повторить звук" : ["Подсказка", "Показать вопрос", "Послушать ответ"][hint]}
      </button>}
    </div>
  </div>;
}
