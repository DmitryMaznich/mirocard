// «Набери слово ★» (owner, 2026-11-29; mockup docs/mockups/letters-and-sounds/keyboard-v01.html):
// the word is typed on a full ЙЦУКЕН keyboard, each letter into the next cell of the sound
// scheme, left to right. A wrong key shakes and the cell stays empty (nothing to erase);
// after 2 mistakes on one cell the right key glows (teal — help, not «correct»).
// «Картинка: Нет» — a big speaker in the picture's place: the word is typed by ear.
// Enter (owner, 2026-12-20): a big key at the end of the home row, as on a real keyboard — the
// word counts only once the child presses it. Pressed too early it shakes (not a mistake); left
// unpressed after the word is full, it starts to pulse.
import { useEffect, useRef, useState } from "react";
import { Picture, useSayOnce, useWordVoice, wait } from "./voice";

// Ё stays on the keyboard (owner, 2026-11-29): on a phone it hides behind a long press on Е —
// a trap for a child. Ъ ends the first row as on a computer.
const ROWS = ["ЙЦУКЕНГШЩЗХЪ", "ФЫВАПРОЛДЖЭ", "ЯЧСМИТЬБЮЁ"];
const HINT_AFTER = 2;
const ENTER_ROW = 1; // ФЫВАПРОЛДЖЭ + Enter
const ENTER_PROMPT_MS = 2000;

function EnterArrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 5v7a2 2 0 0 1-2 2H6" />
      <path d="M10 10l-4 4 4 4" />
    </svg>
  );
}

function Speaker() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#fff" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
      <path d="M18 6.5a7.8 7.8 0 0 1 0 11" />
    </svg>
  );
}

export default function TypeWordTask({ task, topicId, playTopicFile, onCorrect, onStreakReset }) {
  const { play, playing } = useWordVoice({ topicId, playTopicFile });
  useSayOnce(play, task.word);
  const n = task.letters.length;
  const [next, setNext] = useState(0); // the cell being typed
  const [done, setDone] = useState(false);
  const [bad, setBad] = useState(null); // the key that just shook
  const [cellMisses, setCellMisses] = useState(0);
  const [enterBad, setEnterBad] = useState(false);
  const [enterPrompt, setEnterPrompt] = useState(false);
  const full = next === n;
  const errors = useRef(0);
  const badTimer = useRef(null);

  useEffect(() => {
    if (!full || done) return undefined;
    const timer = window.setTimeout(() => setEnterPrompt(true), ENTER_PROMPT_MS);
    return () => window.clearTimeout(timer);
  }, [full, done]);

  async function enter() {
    if (done) return;
    if (!full) {
      setEnterBad(false);
      window.requestAnimationFrame(() => setEnterBad(true));
      window.setTimeout(() => setEnterBad(false), 450);
      return;
    }
    setDone(true);
    setEnterPrompt(false);
    await wait(1200);
    onCorrect?.(task.conceptId, task.word.id, errors.current ? { assisted: true } : undefined);
  }

  function press(key) {
    if (done || full) return;
    if (task.letters[next] === key) {
      setNext(next + 1);
      setCellMisses(0);
      return;
    }
    errors.current += 1;
    setCellMisses((m) => m + 1);
    onStreakReset?.(task.conceptId, task.word.id);
    window.clearTimeout(badTimer.current);
    setBad(null);
    // a fresh frame so the shake restarts on a second press of the same key
    window.requestAnimationFrame(() => setBad(key));
    badTimer.current = window.setTimeout(() => setBad(null), 450);
  }

  const hint = !done && !full && cellMisses >= HINT_AFTER ? task.letters[next] : null;

  function cellClass(i) {
    if (i < next) return "pa-cell pa-cell--ok";
    if (i === next) return `pa-cell pa-cell--slot${bad ? " pa-cell--bad" : ""}`;
    return "pa-cell";
  }

  return (
    <div className="session-body pa-stage pa-stage--type">
      <div className="pa-prompt pa-prompt--ask">Набери слово</div>
      <div className="pa-hero">
        {task.picture
          ? <Picture className="pa-pic--hero" topicId={topicId} word={task.word} playing={playing === task.word.id} onTap={play} />
          : (
            <button
              type="button"
              className={`pa-listen${playing === task.word.id ? " pa-listen--playing" : ""}`}
              aria-label="Послушать слово"
              onClick={() => play(task.word)}
            >
              <Speaker />
            </button>
          )}
      </div>

      <div className="pa-scheme-wrap">
        <div className="pa-scheme" style={{ "--n": n }}>
          {task.letters.map((letter, i) => (
            <div key={i} className={cellClass(i)}>
              {i < next && <span className="pa-cell__letter">{letter}</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="pa-kbd">
        {ROWS.map((row, r) => (
          <div key={row} className="pa-kbd__row">
            {[...row].map((key) => (
              <button
                key={key}
                type="button"
                className={`pa-key${key === bad ? " pa-key--bad" : ""}${key === hint ? " pa-key--hint" : ""}`}
                disabled={done}
                onClick={() => press(key)}
              >
                {key}
              </button>
            ))}
            {r === ENTER_ROW && (
              <button
                type="button"
                className={`pa-key pa-key--enter${enterBad ? " pa-key--enter-bad" : ""}${enterPrompt ? " pa-key--enter-prompt" : ""}${done ? " pa-key--enter-done" : ""}`}
                aria-label="Enter"
                disabled={done}
                onClick={enter}
              >
                <EnterArrow />
                <span>Enter</span>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
