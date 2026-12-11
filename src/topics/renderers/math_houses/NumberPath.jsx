import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { arePathNeighbors } from "./numberPath.js";
import "./numberPath.css";

// Redesign 2026-12-01 (docs/number-path-review.md), walker 2026-12-11: a figure
// walks from school to home and "asks" for the number it needs,
// walked cells are filled (that is the trail — no links between cells),
// reachable cells stay white with an amber frame, start/finish are icons (no words),
// a wrong cell flashes for about a second, and the path ends on the finish —
// no extra question after it.
const WRONG_FLASH_MS = 1100;
const ADVANCE_AFTER_FINISH_MS = 1600;

function sum([left, right]) {
  return left + right;
}

function expression(pair) {
  return pair.join(" + ");
}

function directionTo(from, to, columns) {
  if (to === from + 1) return "right";
  if (to === from - 1) return "left";
  if (to === from + columns) return "down";
  if (to === from - columns) return "up";
  return undefined;
}

// The walker goes from school to home: pictures a child knows, instead of a
// play icon and a chequered flag (owner, 2026-12-11: the son did not see where
// to go; a yellow dot meant nothing to him, a flag neither).
export const WALKERS = { bunny: "🐰", boy: "👦", girl: "👧", car: "🚗", cat: "🐱" };
const START_PICTURE = "🏫";
const HOME_PICTURE = "🏠";
const HINT_AFTER_MS = 6000;

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
        fill="#fbbf24" stroke="#b45309" strokeWidth="1.2" strokeLinejoin="round"
      />
    </svg>
  );
}

export default function NumberPath({ task, sessionParams, sessionStatus, interactionDisabled, onCorrect, onMistake, onAdvance }) {
  const { number, size, columns = size } = task;
  const start = task.route[0];
  const finish = task.route.at(-1);
  const cells = task.cells.map((pair, index) => pair ?? (index === start ? [number, 0] : [0, number]));
  const restartOnMistake = sessionParams?.mistakeBehavior === "restart";
  const focusMoves = sessionParams?.focusMoves !== false;
  const moveArrows = sessionParams?.moveArrows !== false;
  const targetDots = sessionParams?.targetDots === true;
  const walker = WALKERS[sessionParams?.walker] ?? WALKERS.bunny;
  const hintMode = ["always", "onNeed", "never"].includes(sessionParams?.hint) ? sessionParams.hint : "onNeed";
  const titleId = useId();
  const [route, setRoute] = useState(() => sessionStatus === "answer_correct" ? task.route : [start]);
  const [wrongPick, setWrongPick] = useState(null);
  const [lastPick, setLastPick] = useState(null);
  const [needHint, setNeedHint] = useState(false);
  const boardRef = useRef(null);
  const moveFocus = useRef(false);
  const current = route.at(-1);
  const finished = current === finish;
  const step = route.length - 1;
  const previous = route.at(-2);
  const nextCell = task.route[task.route.indexOf(current) + 1];
  const showHint = !finished && nextCell !== undefined && !interactionDisabled
    && (hintMode === "always" || (hintMode === "onNeed" && needHint));
  const advance = useEffectEvent(() => onAdvance());

  useEffect(() => {
    if (wrongPick === null) return undefined;
    const timer = window.setTimeout(() => setWrongPick(null), WRONG_FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [wrongPick]);

  // A pause also earns the hint: a child who does not know where to go often
  // just waits.
  useEffect(() => {
    if (hintMode !== "onNeed" || finished || needHint) return undefined;
    const timer = window.setTimeout(() => setNeedHint(true), HINT_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [hintMode, finished, needHint, step]);

  useEffect(() => {
    if (!finished || interactionDisabled) return undefined;
    const timer = window.setTimeout(() => advance(), ADVANCE_AFTER_FINISH_MS);
    return () => window.clearTimeout(timer);
  }, [finished, interactionDisabled]);

  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    boardRef.current?.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [current]);

  function choose(index, event) {
    const pair = cells[index];
    setLastPick(index);
    if (sum(pair) !== number) {
      setWrongPick(index);
      setNeedHint(true);
      if (restartOnMistake && route.length > 1) {
        moveFocus.current = event.detail === 0;
        setRoute([start]);
      }
      onMistake(task.conceptId, task.cardId);
      return;
    }
    setWrongPick(null);
    setNeedHint(false);
    moveFocus.current = event.detail === 0;
    setRoute([...route, index]);
    if (index === finish) onCorrect(task.conceptId, task.cardId);
  }

  const lastPair = cells[lastPick];
  const status = finished ? "Дорожка пройдена!"
    : lastPair && sum(lastPair) !== number ? `${expression(lastPair)} = ${sum(lastPair)}. Ищем ${number}.`
      : lastPair ? `${expression(lastPair)} = ${number}` : "";

  return (
    <section
      className="number-path"
      data-size={size}
      data-rectangular={columns !== size ? "" : undefined}
      style={{ "--np-columns": columns, "--np-rows": size }}
      aria-labelledby={titleId}
    >
      <header className="number-path__goal">
        <h2 id={titleId} className="number-path__sr">Найди дорожку числа {number}</h2>
        <div className="number-path__target" aria-hidden="true">
          <span className="number-path__target-number">{number}</span>
          {targetDots && (
            <span className="number-path__target-dots">
              {Array.from({ length: number }, (_, index) => <i key={index} />)}
            </span>
          )}
        </div>
      </header>
      <div className="number-path__field">
        <div className="number-path__board-frame">
          <div
            ref={boardRef}
            className="number-path__board"
            role="group"
            aria-label="Поле задания"
            data-focus={focusMoves ? "" : undefined}
            data-done={finished ? "" : undefined}
          >
            {cells.map((pair, index) => {
              const visited = route.includes(index);
              const move = !finished && !visited && arePathNeighbors(current, index, columns);
              const state = index === current ? "current" : visited ? "passed"
                : index === wrongPick ? "wrong" : move ? "move" : "idle";
              const endpoint = index === start ? "start" : index === finish ? "finish" : undefined;
              const description = {
                current: "здесь", passed: "пройдено", wrong: "сумма не подходит", move: "можно ходить",
              }[state];
              return (
                <button
                  key={index}
                  type="button"
                  className="number-path__tile"
                  data-state={state}
                  data-two-digits={pair.some((part) => part >= 10) ? "" : undefined}
                  data-endpoint={endpoint}
                  data-hint={showHint && index === nextCell ? "" : undefined}
                  aria-label={[expression(pair), endpoint && { start: "школа", finish: "дом" }[endpoint], description]
                    .filter(Boolean).join(", ")}
                  disabled={!move || interactionDisabled}
                  onClick={(event) => choose(index, event)}
                >
                  <span className="number-path__sum">
                    {pair[0]}<span className="number-path__plus">+</span>{pair[1]}
                  </span>
                  {endpoint && (
                    <span className="number-path__place" data-kind={endpoint} aria-hidden="true">
                      {endpoint === "start" ? START_PICTURE : HOME_PICTURE}
                    </span>
                  )}
                  {state === "current" && (
                    <span
                      key={step}
                      className="number-path__walker"
                      data-from={previous === undefined ? undefined : directionTo(index, previous, columns)}
                      aria-hidden="true"
                    >
                      <span className="number-path__walker-figure">{walker}</span>
                      {!finished && <span className="number-path__want">{number}</span>}
                    </span>
                  )}
                  {showHint && index === nextCell && <span className="number-path__hand" aria-hidden="true">👆</span>}
                  {state === "move" && moveArrows && (
                    <span className="number-path__arrow" data-dir={directionTo(current, index, columns)} aria-hidden="true" />
                  )}
                  {state === "wrong" && <span className="number-path__wrong-sum" aria-hidden="true">= {sum(pair)}</span>}
                </button>
              );
            })}
          </div>
          {finished && <div className="number-path__celebrate" aria-hidden="true"><StarIcon /></div>}
        </div>
      </div>
      <p className="number-path__sr" role="status" aria-atomic="true">{status}</p>
    </section>
  );
}
