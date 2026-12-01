import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { arePathNeighbors } from "./numberPath.js";
import "./numberPath.css";

// Redesign 2026-12-01 (docs/number-path-review.md): the child moves a token,
// reachable cells are the only bright ones, start/finish are icons (no words),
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

function StartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
    </svg>
  );
}

function FinishIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 3v18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M7 4h12v9H7z" fill="#fff" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 4h3v3H7zM13 4h3v3h-3zM10 7h3v3h-3zM16 7h3v3h-3zM7 10h3v3H7zM13 10h3v3h-3z" fill="currentColor" />
    </svg>
  );
}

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
  const titleId = useId();
  const [route, setRoute] = useState(() => sessionStatus === "answer_correct" ? task.route : [start]);
  const [wrongPick, setWrongPick] = useState(null);
  const [lastPick, setLastPick] = useState(null);
  const boardRef = useRef(null);
  const moveFocus = useRef(false);
  const current = route.at(-1);
  const finished = current === finish;
  const nextByCell = new Map(route.slice(0, -1).map((cell, step) => [cell, route[step + 1]]));
  const advance = useEffectEvent(() => onAdvance());

  useEffect(() => {
    if (wrongPick === null) return undefined;
    const timer = window.setTimeout(() => setWrongPick(null), WRONG_FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [wrongPick]);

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
      if (restartOnMistake && route.length > 1) {
        moveFocus.current = event.detail === 0;
        setRoute([start]);
      }
      onMistake(task.conceptId, task.cardId);
      return;
    }
    setWrongPick(null);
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
                  data-link={directionTo(index, nextByCell.get(index), columns)}
                  aria-label={[expression(pair), endpoint && { start: "старт", finish: "финиш" }[endpoint], description]
                    .filter(Boolean).join(", ")}
                  disabled={!move || interactionDisabled}
                  onClick={(event) => choose(index, event)}
                >
                  <span className="number-path__sum">
                    {pair[0]}<span className="number-path__plus">+</span>{pair[1]}
                  </span>
                  {endpoint && (
                    <span className="number-path__badge" data-kind={endpoint} aria-hidden="true">
                      {endpoint === "start" ? <StartIcon /> : <FinishIcon />}
                    </span>
                  )}
                  {state === "current" && !finished && <span className="number-path__token" aria-hidden="true" />}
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
