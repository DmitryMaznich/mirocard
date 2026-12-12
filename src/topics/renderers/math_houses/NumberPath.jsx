import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { arePathNeighbors } from "./numberPath.js";
import "./numberPath.css";

// Redesign 2026-12-01 (docs/number-path-review.md), reworked 2026-12-11: a car
// (or another figure) drives along the path and "asks" for the number it needs.
// Nothing marks where it can go — the child finds the sum among the cells next
// to it (owner: no move highlight, no "where next" hints; this exercise assumes
// the child understands the task). Walked cells are filled: blue when found on
// the first try, striped after a mistake. A far cell only makes the car wobble
// (that is about the mechanics, not a mistake); a wrong neighbour flashes red.
// The path ends on the finish — no extra question after it.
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

const NUDGE_MS = 600;

// The start needs no picture: the car stands there. The finish is a petrol
// station for the car and home for the others — never a chequered flag.
export const WALKERS = { car: null, bunny: "🐰", boy: "👦", girl: "👧", cat: "🐱" };
const FINISH_PICTURE = { car: "⛽", other: "🏠" };
const HEADING_DEGREES = { up: 0, right: 90, down: 180, left: 270 };

// Seen from above, so it can turn to where it is driving (an emoji car only
// drives sideways).
function CarIcon() {
  return (
    <svg className="number-path__car" viewBox="0 0 40 64" aria-hidden="true" focusable="false">
      <rect x="1" y="9" width="6" height="12" rx="2" fill="#1f2937" />
      <rect x="33" y="9" width="6" height="12" rx="2" fill="#1f2937" />
      <rect x="1" y="43" width="6" height="12" rx="2" fill="#1f2937" />
      <rect x="33" y="43" width="6" height="12" rx="2" fill="#1f2937" />
      <rect x="4" y="2" width="32" height="60" rx="12" fill="#ef4444" stroke="#991b1b" strokeWidth="2" />
      <path d="M9 16 Q20 10 31 16 L29 25 Q20 22 11 25 Z" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="1.2" />
      <rect x="11" y="41" width="18" height="9" rx="3" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="1.2" />
      <circle cx="10" cy="5" r="2.4" fill="#fde047" />
      <circle cx="30" cy="5" r="2.4" fill="#fde047" />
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
  const targetDots = sessionParams?.targetDots === true;
  const walkerKind = Object.hasOwn(WALKERS, sessionParams?.walker ?? "") ? sessionParams.walker : "car";
  const finishPicture = walkerKind === "car" ? FINISH_PICTURE.car : FINISH_PICTURE.other;
  const titleId = useId();
  const [route, setRoute] = useState(() => sessionStatus === "answer_correct" ? task.route : [start]);
  const [wrongPick, setWrongPick] = useState(null);
  const [lastPick, setLastPick] = useState(null);
  const [helped, setHelped] = useState(() => new Set());
  const [missedStep, setMissedStep] = useState(false);
  const [nudge, setNudge] = useState(0);
  const boardRef = useRef(null);
  const moveFocus = useRef(false);
  const current = route.at(-1);
  const finished = current === finish;
  const step = route.length - 1;
  const previous = route.at(-2);
  // The car faces where it came from; at the start it faces into the field.
  // On a move it first turns from its old heading to the new one (the short
  // way round), then drives over — it only ever turns toward the cell the child
  // has already chosen, never toward the next right one.
  const heading = previous === undefined
    ? directionTo(start, task.route[1], columns)
    : directionTo(previous, current, columns);
  const oldHeading = route.length > 2 ? directionTo(route.at(-3), previous, columns) : directionTo(start, task.route[1], columns);
  const toDegrees = HEADING_DEGREES[heading] ?? 0;
  const turn = ((toDegrees - (HEADING_DEGREES[oldHeading] ?? toDegrees) + 540) % 360) - 180;
  const advance = useEffectEvent(() => onAdvance());

  useEffect(() => {
    if (wrongPick === null) return undefined;
    const timer = window.setTimeout(() => setWrongPick(null), WRONG_FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [wrongPick]);

  useEffect(() => {
    if (!nudge) return undefined;
    const timer = window.setTimeout(() => setNudge(0), NUDGE_MS);
    return () => window.clearTimeout(timer);
  }, [nudge]);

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
    // Only a cell next to the car can be reached. A far cell — even one with the
    // right sum further along the path — is not a mistake: the car just wobbles.
    if (!arePathNeighbors(current, index, columns)) {
      setNudge((value) => value + 1);
      return;
    }
    const pair = cells[index];
    setLastPick(index);
    if (sum(pair) !== number) {
      setWrongPick(index);
      setMissedStep(true);
      if (restartOnMistake && route.length > 1) {
        moveFocus.current = event.detail === 0;
        setRoute([start]);
        setHelped(new Set());
      }
      onMistake(task.conceptId, task.cardId);
      return;
    }
    setWrongPick(null);
    if (missedStep) setHelped(new Set(helped).add(index));
    setMissedStep(false);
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
            data-done={finished ? "" : undefined}
          >
            {cells.map((pair, index) => {
              const visited = route.includes(index);
              const state = index === current ? "current" : visited ? "passed"
                : index === wrongPick ? "wrong" : "idle";
              const endpoint = index === start ? "start" : index === finish ? "finish" : undefined;
              const description = { current: "здесь", passed: "пройдено", wrong: "сумма не подходит" }[state];
              return (
                <button
                  key={index}
                  type="button"
                  className="number-path__tile"
                  data-state={state}
                  data-two-digits={pair.some((part) => part >= 10) ? "" : undefined}
                  data-endpoint={endpoint}
                  data-helped={state === "passed" && helped.has(index) ? "" : undefined}
                  aria-label={[expression(pair), endpoint === "finish" && "финиш", description]
                    .filter(Boolean).join(", ")}
                  disabled={finished || visited || interactionDisabled}
                  onClick={(event) => choose(index, event)}
                >
                  <span className="number-path__sum">
                    {pair[0]}<span className="number-path__plus">+</span>{pair[1]}
                  </span>
                  {endpoint === "finish" && (
                    <span className="number-path__place" data-kind="finish" aria-hidden="true">{finishPicture}</span>
                  )}
                  {state === "current" && (
                    <span
                      key={step}
                      className="number-path__walker"
                      data-from={previous === undefined ? undefined : directionTo(index, previous, columns)}
                      data-heading={heading}
                      data-kind={walkerKind}
                      style={{ "--np-car-from": `${toDegrees - turn}deg`, "--np-car-to": `${toDegrees}deg` }}
                      aria-hidden="true"
                    >
                      <span key={nudge} className="number-path__walker-figure" data-kind={walkerKind} data-nudge={nudge ? "" : undefined}>
                        {walkerKind === "car" ? <CarIcon /> : WALKERS[walkerKind]}
                      </span>
                      {!finished && <span className="number-path__want">{number}</span>}
                    </span>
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
