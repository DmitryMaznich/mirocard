import { useEffect, useRef, useState } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { pathData } from "../graphicMatrix/model.js";
import { evaluateLineOperationStroke, isLineOperationDotTap, lineExamplePoints, lineOperationDot, lineTicks } from "./model.js";
import "../graphicMatrix/graphicMatrix.css";
import "./lineOperations.css";

const tapSlop = 6;
// The part of the 100 x 100 drawing space that is shown: the field and a
// margin just wide enough to begin a line at its corner.
const viewStart = 8;
const viewSize = 84;
const viewBox = `${viewStart} ${viewStart} ${viewSize} ${viewSize}`;
const gridStart = lineTicks[0];
const gridEnd = lineTicks.at(-1);
const gridSize = gridEnd - gridStart;
const gridPath = lineTicks.slice(1, -1)
  .map((value) => `M${value} ${gridStart}V${gridEnd}M${gridStart} ${value}H${gridEnd}`)
  .join("");
const [dotPosition] = lineExamplePoints([lineOperationDot]);

function Frame({ showGrid }) {
  return (
    <>
      <rect className="line-operations__frame" x={gridStart} y={gridStart} width={gridSize} height={gridSize} />
      {showGrid && <path className="line-operations__grid" d={gridPath} />}
    </>
  );
}

function Dot({ point = dotPosition, className = "" }) {
  return <circle className={`line-operations__dot ${className}`} cx={point[0]} cy={point[1]} r="3.3" />;
}

function Example({ paths, label, side, showGrid }) {
  return (
    <div className={`line-operations__panel line-operations__example line-operations__example--${side}`}>
      <svg viewBox={viewBox} role="img" aria-label={label}>
        <Frame showGrid={showGrid} />
        {paths.map((path, index) => path.length === 1
          ? <Dot key={index} point={lineExamplePoints(path)[0]} />
          : <path key={index} className="line-operations__ink" d={pathData(lineExamplePoints(path))} />)}
      </svg>
    </div>
  );
}

function addPoint(event, stroke) {
  stroke.moved ||= Math.hypot(event.clientX - stroke.startX, event.clientY - stroke.startY) >= tapSlop;
  const { left, top, width, height } = stroke.rect;
  const point = [viewStart + (event.clientX - left) * viewSize / width, viewStart + (event.clientY - top) * viewSize / height]
    .map((value) => Math.round(Math.max(-15, Math.min(115, value)) * 10) / 10);
  const previous = stroke.points.at(-1);
  if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) >= 1) stroke.points.push(point);
}

export default function LineOperationsTask({ task, sessionStatus, interactionDisabled, onCorrect, onStreakReset }) {
  const { t } = useUiTranslation();
  const isMinus = task.operation === "minus";
  const showGrid = task.showGrid !== false;
  const target = new Set(task.target);
  const [drawing, setDrawing] = useState(() => ({ paths: [], accepted: new Set() }));
  const [trace, setTrace] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const work = useRef(drawing);
  const active = useRef(null);
  const timer = useRef(null);
  const resolved = useRef(false);
  const complete = sessionStatus === "answer_correct" || drawing.accepted.size === target.size;

  useEffect(() => () => clearTimeout(timer.current), []);

  function keep(next) {
    work.current = next;
    setDrawing(next);
  }

  function dismissFeedback() {
    clearTimeout(timer.current);
    setFeedback(null);
  }

  function cancelStroke() {
    const stroke = active.current;
    if (!stroke) return;
    active.current = null;
    if (stroke.element.hasPointerCapture(stroke.id)) stroke.element.releasePointerCapture(stroke.id);
    setTrace(null);
  }

  function startStroke(event) {
    if (interactionDisabled || complete || resolved.current || active.current ||
        event.button !== 0 || !["touch", "pen"].includes(event.pointerType)) return;
    const element = event.currentTarget;
    const rect = element.querySelector("svg").getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    active.current = {
      id: event.pointerId, element, rect, points: [], moved: false,
      startX: event.clientX, startY: event.clientY,
    };
    addPoint(event, active.current);
  }

  function moveStroke(event) {
    const stroke = active.current;
    if (stroke?.id !== event.pointerId) return;
    if (interactionDisabled) {
      cancelStroke();
      return;
    }
    const wasMoving = stroke.moved;
    for (const sample of event.nativeEvent.getCoalescedEvents?.() ?? []) addPoint(sample, stroke);
    addPoint(event, stroke);
    if (!stroke.moved) return;
    if (!wasMoving) dismissFeedback();
    setTrace(pathData(stroke.points));
  }

  function flagMistake(mark) {
    setFeedback(mark);
    timer.current = setTimeout(() => setFeedback({}), 750);
    onStreakReset(task.conceptId, task.card.id);
  }

  function accept(marks, path) {
    const previous = work.current;
    if (marks.every((mark) => previous.accepted.has(mark))) return;
    const next = {
      paths: path ? [...previous.paths, path] : previous.paths,
      accepted: new Set([...previous.accepted, ...marks]),
    };
    keep(next);
    if (next.accepted.size === target.size) {
      resolved.current = true;
      onCorrect(task.conceptId, task.card.id);
    }
  }

  function endStroke(event) {
    const stroke = active.current;
    if (stroke?.id !== event.pointerId) return;
    addPoint(event, stroke);
    cancelStroke();
    if (interactionDisabled || resolved.current) return;
    dismissFeedback();
    if (!stroke.moved) {
      if (isLineOperationDotTap(stroke.points, target)) accept([lineOperationDot]);
      // Only right lines are kept, so a stray tap has nothing to erase.
      else if (target.has(lineOperationDot)) flagMistake({ point: stroke.points.at(-1) });
      return;
    }
    const evaluation = evaluateLineOperationStroke(stroke.points, target);
    if (evaluation.kind === "idle") return;
    const path = pathData(stroke.points);
    if (evaluation.kind === "incorrect") flagMistake({ path });
    else accept(evaluation.edges, path);
  }

  function cancelPointer(event) {
    if (active.current?.id === event.pointerId) cancelStroke();
  }

  return (
    <div className="line-operations">
      <h1 className="line-operations__title">{t(isMinus ? "lineOperations.minusPrompt" : "lineOperations.plusPrompt")}</h1>
      <div className="line-operations__stage">
      <div className="line-operations__equation">
        <Example paths={task.first} label={t("lineOperations.first")} side="first" showGrid={showGrid} />
        <span className="line-operations__symbol" role="img" aria-label={t(isMinus ? "lineOperations.minus" : "lineOperations.plus")}>
          {isMinus ? "−" : "+"}
        </span>
        <Example paths={task.second} label={t("lineOperations.second")} side="second" showGrid={showGrid} />
        <span className="line-operations__symbol line-operations__equals" role="img" aria-label={t("lineOperations.equals")}>=</span>
        <div
          className={`line-operations__panel line-operations__result${complete ? " line-operations__result--done" : ""}${feedback ? " line-operations__result--retry" : ""}`}
          onPointerDown={startStroke}
          onPointerMove={moveStroke}
          onPointerUp={endStroke}
          onPointerCancel={cancelPointer}
          onLostPointerCapture={cancelPointer}
        >
          <svg viewBox={viewBox} role="img" aria-label={t("lineOperations.answer")}>
            <Frame showGrid={showGrid} />
            {drawing.paths.map((path, index) => <path key={index} className="line-operations__ink line-operations__response" d={path} />)}
            {drawing.accepted.has(lineOperationDot) && <Dot className="line-operations__response" />}
            {trace && <path className="line-operations__ink line-operations__response" d={trace} />}
            {feedback?.path && <path className="line-operations__ink line-operations__invalid" d={feedback.path} />}
            {feedback?.point && <Dot point={feedback.point} className="line-operations__invalid" />}
          </svg>
        </div>
      </div>
      </div>
      <p className={`line-operations__feedback${complete ? " line-operations__feedback--done" : ""}`} role="status">
        {complete ? t("lineOperations.ready") : feedback ? t("lineOperations.retry") : null}
      </p>
    </div>
  );
}
