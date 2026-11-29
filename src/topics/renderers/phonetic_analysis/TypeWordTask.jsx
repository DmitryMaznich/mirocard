// «Набери слово ★» (owner, 2026-11-29; mockup docs/mockups/letters-and-sounds/keyboard-v01.html):
// the word is typed on a full ЙЦУКЕН keyboard, each letter into the next cell of the sound
// scheme, left to right. A wrong key shakes and the cell stays empty (nothing to erase);
// after 2 mistakes on one cell the right key glows (teal — help, not «correct»).
// «Картинка: Нет» — a big speaker in the picture's place: the word is typed by ear.
import { useRef, useState } from "react";
import { Picture, useSayOnce, useWordVoice, wait } from "./voice";

// Ё stays on the keyboard (owner, 2026-11-29): on a phone it hides behind a long press on Е —
// a trap for a child. Ъ ends the first row as on a computer.
const ROWS = ["ЙЦУКЕНГШЩЗХЪ", "ФЫВАПРОЛДЖЭ", "ЯЧСМИТЬБЮЁ"];
const HINT_AFTER = 2;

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
  const errors = useRef(0);
  const badTimer = useRef(null);

  async function press(key) {
    if (done) return;
    if (task.letters[next] === key) {
      const filled = next + 1;
      setNext(filled);
      setCellMisses(0);
      if (filled === n) {
        setDone(true);
        await wait(1700);
        onCorrect?.(task.conceptId, task.word.id, errors.current ? { assisted: true } : undefined);
      }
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

  const hint = !done && cellMisses >= HINT_AFTER ? task.letters[next] : null;

  function cellClass(i) {
    if (i < next) return "pa-cell pa-cell--ok";
    if (i === next && !done) return `pa-cell pa-cell--slot${bad ? " pa-cell--bad" : ""}`;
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
        {ROWS.map((row) => (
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
          </div>
        ))}
      </div>
    </div>
  );
}
