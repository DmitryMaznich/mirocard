import { useRef, useState } from "react";
import { Picture, useSayOnce, useWordVoice, wait } from "./voice";

// «Какую букву пишем?» (mode 7, docs/letters-and-sounds.md §4а; mockup
// docs/mockups/letters-and-sounds/voice-pair-2026-12-23/index.html). The word sounds, its cells
// show every letter but the last paired consonant; two buttons — only the pair (random order by default, «Кнопки: Звонкая слева» — voiced first).
// No hint before the answer (unless «Подсказка: Сразу»). A wrong letter reddens and fades, the
// check word «скажи: много — ГРИБЫ» appears and sounds with the letter marked, the right button
// is lit and the child presses it himself — the last action is always right. Such a task gives
// no star and comes back 3–4 tasks later (onCorrect retryLater). Right at once — the word and
// its check word sound all the same.
export default function VoicePairTask({ task, topicId, playTopicFile, onCorrect, onStreakReset }) {
  const { play, playing } = useWordVoice({ topicId, playTopicFile });
  useSayOnce(play, task.word);
  const [phase, setPhase] = useState("play"); // play | hint | right
  const [showCheck, setShowCheck] = useState(task.hint === "always");
  const [bad, setBad] = useState(null);
  const [shake, setShake] = useState(null);
  const errors = useRef(0);
  const busy = useRef(false);
  const right = task.letter;
  const checkLetters = [...task.check.word.toUpperCase()];

  async function sayCheck() {
    if (task.check.audio && playTopicFile) await playTopicFile(topicId, task.check.audio);
  }

  async function pick(letter) {
    if (busy.current || phase === "right" || letter === bad) return;
    busy.current = true;
    try {
      if (letter !== right) {
        errors.current += 1;
        onStreakReset?.(task.conceptId, task.word.id);
        setBad(letter);
        setShake(letter);
        window.setTimeout(() => setShake(null), 450);
        await wait(500);
        setShowCheck(true);
        setPhase("hint");
        await sayCheck();
        return;
      }
      setPhase("right");
      setShowCheck(true);
      await wait(300);
      await play(task.word);
      await wait(250);
      await sayCheck();
      await wait(900);
      onCorrect?.(task.conceptId, task.word.id, errors.current ? { assisted: true, retryLater: true } : undefined);
    } finally {
      busy.current = false;
    }
  }

  const n = task.letters.length;
  return (
    <div className="session-body pa-stage pa-stage--vp">
      <div className="pa-vp">
      {/* The task said in words, as in the other modes (owner, 2026-12-24: the card waited without a question). */}
      <div className="pa-prompt">Вставь букву</div>
      <div className="pa-hero">
        <Picture className="pa-pic--hero" topicId={topicId} word={task.word} playing={playing === task.word.id} onTap={play} />
      </div>

      <div className="pa-vp-side">
      <div className="pa-scheme-wrap">
        <div className="pa-scheme" style={{ "--n": Math.max(n, checkLetters.length) }}>
          {task.letters.map((L, i) => {
            const slot = i === task.at;
            const cls = ["pa-cell"];
            if (slot) cls.push(phase === "right" ? "pa-cell--ok" : "pa-cell--slot");
            return (
              <div key={i} className={cls.join(" ")}>
                {(!slot || phase === "right") && <span className="pa-cell__letter">{slot ? right : L}</span>}
              </div>
            );
          })}
        </div>
      </div>


      <div className="pa-vp-pair">
        {task.pair.map((L) => {
          const cls = ["pa-tile", "pa-tile--option"];
          if (phase === "right") cls.push(L === right ? "pa-tile--ok" : "pa-tile--faded");
          else if (L === bad) cls.push("pa-tile--bad", "pa-tile--faded");
          else if (phase === "hint" && L === right) cls.push("pa-tile--hint");
          if (shake === L) cls.push("pa-tile--shake");
          return (
            <button key={L} type="button" className={cls.join(" ")} disabled={L === bad || phase === "right"} onClick={(e) => { e.stopPropagation(); pick(L); }}>
              {L}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={`pa-vp-check${showCheck ? "" : " pa-vp-check--hidden"}`}
        onClick={(e) => { e.stopPropagation(); sayCheck(); }}
        aria-hidden={!showCheck}
        tabIndex={showCheck ? 0 : -1}
      >
        <span className="pa-vp-check__label">скажи: много —</span>
        <span className="pa-scheme pa-scheme--small" style={{ "--n": Math.max(n, checkLetters.length) }}>
          {checkLetters.map((L, i) => (
            <span key={i} className={`pa-cell pa-cell--small${i === task.at ? " pa-cell--strong" : ""}`}>
              <span className="pa-cell__letter">{L}</span>
            </span>
          ))}
        </span>
      </button>
      </div>
      </div>
    </div>
  );
}
