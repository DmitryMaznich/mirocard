import { lessonText } from "./lesson.js";
import { useState, useEffect } from "react";
import CrocSign from "./CrocSign";
import { getVerdict } from "./engine";

function CrocTipText({ ask, task }) {
  const direction = ask === "less" ? "less" : "more";
  return (
    <p className="compare-croc-tip__text">
      {lessonText(task, `croc.tip.${direction}.start`)}<strong>{lessonText(task, `croc.tip.${direction}.end`)}</strong>
    </p>
  );
}

// The tip follows what is asked: the open mouth faces the bigger number, the
// sharp corner points at the smaller one — the same sign seen from each side.
export function CrocTip({ ask, task }) {
  return (
    <div className="compare-croc-tip">
      <div className="compare-croc-tip__icon">
        <CrocSign state="closed" size={52} />
      </div>
      <CrocTipText ask={ask} task={task} />
    </div>
  );
}

function CrocIllustration({ pose, ask, task }) {
  return (
    <div className="compare-croc-stage" data-pose={pose}>
      <div className="compare-croc-stage__art" aria-hidden="true" key={pose}>
        <div className="compare-croc-stage__sprite" />
      </div>
      {pose === "equal"
        ? <p className="compare-croc-tip__text"><strong>{lessonText(task, "equal")}</strong></p>
        : <CrocTipText ask={ask} task={task} />}
    </div>
  );
}

export default function CompareSign({ task, sessionStatus, onCorrect, onIncorrect }) {
  const [answered, setAnswered] = useState(false);
  const [crocState, setCrocState] = useState("closed");
  const [verdict,   setVerdict]  = useState(null);
  const [shake,     setShake]    = useState(null); // "left" | "right" | "equal" | null

  const isAnswered = answered || sessionStatus !== "task_active";

  useEffect(() => {
    if (sessionStatus === "task_active") {
      setAnswered(false);
      setCrocState("closed");
      setVerdict(null);
      setShake(null);
    }
  }, [sessionStatus]);

  const leftBigger  = task.left > task.right;
  const isEqualTask = task.left === task.right;
  // Older tasks (cached before 2.39.0) carry no `ask`; their equal pairs ask "больше".
  const ask = task.ask ?? (task.question === "less" ? "less" : "more");
  const instruction = lessonText(task, `croc.${ask}`);

  function wrong(target) {
    setAnswered(true);
    setShake(target);
    onIncorrect(task.conceptId, null);
  }

  function right(state) {
    setAnswered(true);
    setCrocState(state);
    setVerdict(getVerdict(task));
    onCorrect(task.conceptId, null);
  }

  function handleNumberTap(pickedLeft) {
    if (isAnswered) return;
    const isLeftCorrect = ask === "more" ? leftBigger : !leftBigger;
    if (isEqualTask || isLeftCorrect !== pickedLeft) return wrong(pickedLeft ? "left" : "right");
    right(leftBigger ? "open-left" : "open-right");
  }

  function handleEqualTap() {
    if (isAnswered) return;
    if (!isEqualTask) return wrong("equal");
    right("equal");
  }

  const numberClass = (side) => `compare-side compare-side--number${shake === side ? " compare-side--shake" : ""}`;

  return (
    <div className="compare-body compare-body--croc">
      <CrocIllustration pose={crocState} ask={ask} task={task} />
      <div className="compare-instruction">{instruction}</div>
      {task.showEqual && <div className="compare-instruction-hint">{lessonText(task, "croc.equal")}</div>}
      <div className="compare-sign-row">
        <button className={numberClass("left")} disabled={isAnswered} onClick={() => handleNumberTap(true)}>
          <div className="compare-big-number">{task.left}</div>
        </button>

        {/* With = on, «поровну» is a tap on the crocodile itself — on every
            pair, so a crocodile that only answers on the equal one can't give
            it away. */}
        {task.showEqual ? (
          <button
            className={`compare-croc-area croc-tap-btn${shake === "equal" ? " compare-side--shake" : ""}`}
            disabled={isAnswered}
            onClick={handleEqualTap}
            aria-label={lessonText(task, "equal")}
          >
            <CrocSign state={crocState} />
          </button>
        ) : (
          <div className="compare-croc-area">
            <CrocSign state={crocState} />
          </div>
        )}

        <button className={numberClass("right")} disabled={isAnswered} onClick={() => handleNumberTap(false)}>
          <div className="compare-big-number">{task.right}</div>
        </button>
      </div>
      {verdict && <div className="compare-verdict" role="status">{verdict}</div>}
    </div>
  );
}
