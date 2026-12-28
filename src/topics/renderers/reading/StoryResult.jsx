import { createPortal } from "react-dom";
import { useState } from "react";
import { useAdultVideoBonus } from "@/features/rewards/useAdultVideoBonus";
import RewardVideoModal from "@/shared/components/RewardVideoModal";
import { translateUi } from "@/shared/i18n/uiLanguage.js";
import { StoryFrame } from "./StoryPictures";

export function firstTry(group, id, correct) {
  return previous => previous[group]?.[id] !== undefined ? previous :
    { ...previous, [group]: { ...previous[group], [id]: correct } };
}

export function reviewScore(progress, questions, count, bar) {
  const scored = questions.filter(q => q.kind !== "discuss");
  const total = scored.length + count;
  const correct = scored.filter(q => progress.questions?.[q.id]).length +
    Array.from({ length: count }, (_, i) => progress.forms?.[i]).filter(Boolean).length;
  return { total, correct, needed: Math.ceil(total * bar / 100) };
}

export function StoryResult({ review, title, frame, topicId, questions, count, textId, next }) {
  const { student, approved, bar, progress = {}, record, finish } = review;
  const { total, correct, needed } = reviewScore(progress, questions, count, bar);
  const enabled = Boolean(bar && student?.rewardVideos?.length);
  const adult = useAdultVideoBonus({ student, enabled });
  const [target, setTarget] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [retry, setRetry] = useState(0);
  const available = enabled && !progress.used;
  const earned = available && approved && correct >= needed;
  const video = {
    title: "Рассказ разобран!", showSeriesStars: false,
    onPlaybackStart: () => record(textId, previous => ({ ...previous, used: true })),
  };
  return <>
    <div className="session-body msr msr--read">
      <main className="msr-result">
        <article>
          {frame && <div className="msr-frame"><StoryFrame topicId={topicId} frame={frame} /></div>}
          <h2 className="msr-title">Рассказ разобран!</h2>
          <div>{title}</div>
          <p>С первой попытки <strong>{correct} из {total}</strong></p>
          <div ref={setTarget} />
          {available && !earned && <>
            {correct < needed && <small>Для видео нужно {needed} из {total}</small>}
            <button className="msr-pin" onClick={() => adult.request(video)}>Включить видео по PIN</button>
          </>}
        </article>
      </main>
      <footer className="msr-controls msr-result-nav">
        <button className={next || earned ? "msr-link" : "msr-btn"} onClick={finish}>Завершить</button>
        {next && <button className={earned ? "msr-link" : "msr-btn"} onClick={next}>Следующий рассказ</button>}
      </footer>
    </div>
    {target && (earned || playing) && <RewardVideoModal key={retry} {...video}
      studentId={student.id} rewardVideos={student.rewardVideos}
      renderWatch={(start, ready, error) => createPortal(
        <button className="msr-btn" disabled={!ready && !error}
          onClick={() => {
            if (error) setRetry(n => n + 1);
            else { setPlaying(true); start(); }
          }}>{translateUi(error ? "session.videoRetry" : ready ? "session.watchVideo" : "session.videoLoading")}</button>, target)}
      onDismiss={() => { setPlaying(false); setRetry(n => n + 1); }} />}
    {adult.modal}
  </>;
}
