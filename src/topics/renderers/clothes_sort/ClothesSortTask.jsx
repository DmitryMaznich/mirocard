import { useEffect, useRef, useState } from "react";
import { GarmentPhoto, WardrobeCompleted, WardrobeItem } from "./WardrobeBoard";
import { getWardrobeLocation } from "./photos";
import { sortZones } from "./mode";
import "./clothesSort.css";

export default function ClothesSortTask({
  task, topicId, sessionStatus, interactionDisabled, onCorrect, onStreakReset, rewardAttemptBlocked, onFinishWardrobe,
  soundEnabled, playTopicFile,
}) {
  const [hint, setHint] = useState(false);
  const [mistakes, setMistakes] = useState({ count: 0, zone: null });
  const submitted = useRef(false);
  const stage = useRef(null);
  const zones = sortZones[task.rule];
  const correctZone = task.rule === "wardrobe" ? getWardrobeLocation(task.photo) : task.photo[task.rule];
  const completed = task.rule === "wardrobe" && sessionStatus === "deck_exhausted";
  const chosen = sessionStatus === "answer_correct";
  const disabled = interactionDisabled || chosen;
  const showHint = hint || mistakes.count >= 2;

  useEffect(() => {
    stage.current?.focus({ preventScroll: true });
  }, []);

  // Each garment is named aloud when it appears (the deck's recorded word), so the sorting is not silent.
  const say = () => { if (task.audio && soundEnabled !== false) playTopicFile?.(topicId, task.audio); };
  useEffect(() => {
    if (!completed) say();
  }, [task.photo.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(zone) {
    if (disabled || submitted.current) return;
    if (zone !== correctZone) {
      setMistakes(previous => ({ count: previous.count + 1, zone }));
      onStreakReset(null, task.photo.id);
      return;
    }
    submitted.current = true;
    const assisted = showHint && !rewardAttemptBlocked;
    onCorrect(null, task.photo.id, { assisted, autoAdvance: !assisted, autoAdvanceDelayMs: 480 });
  }

  function getMark(zone) {
    if (zone === correctZone && chosen) return "chosen";
    if (zone === correctZone && showHint) return "hint";
    if (zone === mistakes.zone && !chosen) return "retry";
    return undefined;
  }

  const voiceButton = task.audio && soundEnabled !== false ? (
    <button type="button" className="clothes-sort__voice" aria-label="Послушать" onClick={say}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />
      </svg>
    </button>
  ) : null;

  const hintButton = (
    <button
      type="button" className="clothes-sort__hint" disabled={disabled || showHint}
      aria-label="Подсказка" onClick={() => setHint(true)}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18h6m-5 4h4m-5-7a6 6 0 1 1 6 0c-.5.4-1 1-1 2h-4c0-1-.5-1.6-1-2Z" />
      </svg>
    </button>
  );

  return (
    <div className={`session-body clothes-sort${task.rule === "wardrobe" ? " clothes-sort--wardrobe" : ""}`} ref={stage} tabIndex={-1}>
      {completed ? (
        <WardrobeCompleted task={task} topicId={topicId} disabled={interactionDisabled} onFinish={onFinishWardrobe} />
      ) : task.rule === "wardrobe" ? (
        <WardrobeItem task={task} topicId={topicId} disabled={disabled} chosen={chosen} getMark={getMark}
          onChoose={choose} hint={hintButton} voice={voiceButton} />
      ) : (
        <>
          <div className="clothes-sort__image-slot">
            <div className="clothes-sort__photo">
              <GarmentPhoto photo={task.photo} />
            </div>
          </div>
          <div className="clothes-sort__options">
            <div className="clothes-sort__answers">
              {zones.map(zone => (
                <button type="button" className="clothes-sort__answer" key={zone.id}
                  data-mark={getMark(zone.id)} data-tone={task.rule === "tone" ? zone.id : undefined} disabled={disabled} onClick={() => choose(zone.id)}>
                  {zone.label}
                </button>
              ))}
            </div>
            <div className="clothes-sort__controls">{voiceButton}{hintButton}</div>
          </div>
        </>
      )}
      <span className="clothes-sort__status" role="status">
        {chosen ? "Верно" : showHint ? zones.find(zone => zone.id === correctZone)?.label : mistakes.count ? "Попробуй ещё раз" : ""}
      </span>
    </div>
  );
}
