// «Набери слово ★» (owner, 2026-11-29; mockup docs/mockups/letters-and-sounds/keyboard-v01.html):
// the word is typed on a full ЙЦУКЕН keyboard, each letter into the next cell of the sound
// scheme, left to right. A wrong key shakes and the cell stays empty (nothing to erase);
// after 2 mistakes on one cell the right key glows (teal — help, not «correct»).
// «Образец: Только звук» — a big speaker in the picture's place: the word is typed by ear.
// Enter (owner, 2026-12-20): a big key as on a real keyboard — the word counts only once the
// child presses it. Shaped like an ISO Enter (owner): an upside-down L over the home row and the
// bottom row, wide on top, narrower below; «Ввод» on top, the arrow below (owner). Pressed too early it shakes (not a mistake); left
// unpressed after the word is full, it starts to pulse.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Picture, useSayOnce, useWordVoice, wait } from "./voice";

// Ё stays on the keyboard (owner, 2026-11-29): on a phone it hides behind a long press on Е —
// a trap for a child. Ъ ends the first row as on a computer.
const ROWS = ["ЙЦУКЕНГШЩЗХЪ", "ФЫВАПРОЛДЖЭ", "ЯЧСМИТЬБЮЁ"];
const HINT_AFTER = 2;
const ENTER_PROMPT_MS = 2000;

function EnterArrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 5v7a2 2 0 0 1-2 2H6" />
      <path d="M10 10l-4 4 4 4" />
    </svg>
  );
}

// The ISO Enter outline: W×H box, the top part is one key row (kh) tall and the full width,
// the bottom part is `wb` wide at the right. Rounded corners like the letter keys.
export function enterPath(W, H, kh, wb, r, inset) {
  const i = inset;
  const L = W - wb; // x of the bottom part's left edge
  return [
    `M${r + i},${i}`, `H${W - r - i}`, `Q${W - i},${i} ${W - i},${r + i}`,
    `V${H - r - i}`, `Q${W - i},${H - i} ${W - r - i},${H - i}`,
    `H${L + r + i}`, `Q${L + i},${H - i} ${L + i},${H - r - i}`,
    `V${kh + r - i}`, `Q${L + i},${kh - i} ${L - r + i},${kh - i}`,
    `H${r + i}`, `Q${i},${kh - i} ${i},${kh - r - i}`,
    `V${r + i}`, `Q${i},${i} ${r + i},${i}`, "Z",
  ].join(" ");
}

// Measures the drawn keyboard so the Enter outline fits it exactly at every size.
function useEnterShape(boardRef) {
  const [shape, setShape] = useState(null);
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return undefined;
    const measure = () => {
      const btn = board.querySelector(".pa-enter");
      const key = board.querySelector(".pa-key");
      if (!btn || !key) return;
      const W = btn.offsetWidth;
      const H = btn.offsetHeight;
      const k = key.offsetWidth;
      const kh = key.offsetHeight;
      const g = W - 2 * k;
      const wb = 1.5 * k + 0.5 * g;
      const r = Math.min(k * 0.2, 14);
      const d = enterPath(W, H, kh, wb, r, 1.5);
      setShape((old) => (old && old.d === d ? old : { w: W, h: H, kh, d }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(board);
    return () => ro.disconnect();
  }, [boardRef]);
  return shape;
}

export function Speaker() {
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
  const boardRef = useRef(null);
  const shape = useEnterShape(boardRef);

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
        <div className="pa-kbd__board" ref={boardRef}>
          {ROWS.map((row, r) => (
            <div key={row} className={`pa-kbd__row pa-kbd__row--${r + 1}`}>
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
          <button
            type="button"
            className={`pa-enter${enterBad ? " pa-enter--bad" : ""}${enterPrompt ? " pa-enter--prompt" : ""}${done ? " pa-enter--done" : ""}`}
            aria-label="Ввод"
            disabled={done}
            onClick={enter}
          >
            {shape && (
              <svg className="pa-enter__shape" viewBox={`0 0 ${shape.w} ${shape.h}`} aria-hidden="true">
                <path d={shape.d} />
              </svg>
            )}
            <span className="pa-enter__word">Ввод</span>
            <span className="pa-enter__arrow"><EnterArrow /></span>
          </button>
        </div>
      </div>
    </div>
  );
}
