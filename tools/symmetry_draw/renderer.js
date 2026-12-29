(() => {
  const React = window.__Mirocard?.React;
  if (!React) throw new Error("Mirocard React runtime is unavailable");

  const { createElement: h, useCallback, useEffect, useMemo, useRef, useState } = React;

  // How close (in grid cells) a drawn point must land to an ideal target point
  // to "cover" it. Tuned against a simulated hand trace (smooth wobble + jitter):
  // at 0.7 a realistic non-45deg line is recognized ~80% of the time, while a
  // deliberately different line is never mistaken for it.
  const COVERAGE_TOLERANCE = 0.7;

  // How many grid cells the whole drawn figure may sit left/right of the
  // exact target and still count as correct, as long as its shape is
  // otherwise accurate - a child who draws a perfect figure but starts it a
  // cell or two off from the axis shouldn't be marked wrong for that alone.
  // Vertical position is NOT forgiven this way; only horizontal.
  const HORIZONTAL_SHIFT_TOLERANCE = 2;
  const EMPTY_PATHS = [];
  const EMPTY_DOTS = [];
  const EMPTY_CIRCLES = [];

  function mirrorPaths(paths, axisCol) {
    return (paths ?? []).map((path) => path.map((point) => ({ col: 2 * axisCol - point.col, row: point.row })));
  }

  function translatePaths(paths, axisCol) {
    return (paths ?? []).map((path) => path.map((point) => ({ col: point.col + axisCol, row: point.row })));
  }

  function mirrorDots(dots, axisCol) {
    return (dots ?? []).map((point) => ({ col: 2 * axisCol - point.col, row: point.row }));
  }

  function translateDots(dots, axisCol) {
    return (dots ?? []).map((point) => ({ col: point.col + axisCol, row: point.row }));
  }

  function mirrorCircles(circles, axisCol) {
    return (circles ?? []).map((circle) => ({ ...circle, col: 2 * axisCol - circle.col }));
  }

  // An element that is already on the mirror axis is its own reflection. It
  // is visible in the given half of the drawing, so requiring a child to
  // trace it again is both redundant and hard to infer. Keep a segment that
  // merely begins at the axis (its other end still needs reflecting), but
  // remove whole axis-aligned segments from the expected answer and hint.
  function isOnMirrorAxis(point, axisCol) {
    return Math.abs(point.col - axisCol) < 0.0001;
  }

  function omitSelfMirroredSegments(paths, axisCol) {
    const answerPaths = [];
    for (const path of paths ?? []) {
      let answerPath = [];
      const flush = () => {
        if (answerPath.length > 1) answerPaths.push(answerPath);
        answerPath = [];
      };
      for (let index = 1; index < path.length; index += 1) {
        const start = path[index - 1];
        const end = path[index];
        if (isOnMirrorAxis(start, axisCol) && isOnMirrorAxis(end, axisCol)) {
          flush();
          continue;
        }
        if (!answerPath.length) answerPath.push(start);
        answerPath.push(end);
      }
      flush();
    }
    return answerPaths;
  }

  function translateCircles(circles, axisCol) {
    return (circles ?? []).map((circle) => ({ ...circle, col: circle.col + axisCol }));
  }

  function pathsToSegments(paths) {
    const segments = [];
    for (const path of paths ?? []) {
      for (let index = 1; index < path.length; index += 1) {
        const a = path[index - 1];
        const b = path[index];
        if (a.col === b.col && a.row === b.row) continue;
        segments.push({ a, b });
      }
    }
    return segments;
  }

  function distance(p, q) {
    return Math.hypot(p.col - q.col, p.row - q.row);
  }

  // Any angle works: coverage is judged by how close the drawn stroke passes to
  // the ideal segment, not by matching an exact set of grid-aligned edges.
  function isSegmentCovered(drawnPoints, { a, b }, tolerance) {
    const length = distance(a, b);
    const samples = Math.max(2, Math.ceil(length * 3));
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const ideal = { col: a.col + (b.col - a.col) * t, row: a.row + (b.row - a.row) * t };
      const covered = drawnPoints.some((p) => distance(p, ideal) <= tolerance);
      if (!covered) return false;
    }
    return true;
  }

  function isDotCovered(drawnPoints, target, tolerance) {
    return drawnPoints.some((point) => distance(point, target) <= tolerance);
  }

  function isCircleCovered(drawnPoints, circle, tolerance) {
    const radius = circle.diameter / 2;
    const samples = Math.max(8, Math.ceil(Math.PI * circle.diameter * 2));
    return Array.from({ length: samples }, (_, index) => {
      const angle = (Math.PI * 2 * index) / samples;
      return { col: circle.col + Math.cos(angle) * radius, row: circle.row + Math.sin(angle) * radius };
    }).every((sample) => drawnPoints.some((point) => distance(point, sample) <= tolerance));
  }

  // Straight-line samples bridging a pen lift between two strokes - lets a child
  // who taps point-to-point (e.g. following the numbered hint dots) instead of
  // dragging one continuous line still have that gap read as "connect A to B".
  function connectingSamples(a, b) {
    const length = distance(a, b);
    if (length === 0) return [a];
    const samples = Math.max(2, Math.ceil(length * 3));
    const points = [];
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      points.push({ col: a.col + (b.col - a.col) * t, row: a.row + (b.row - a.row) * t });
    }
    return points;
  }

  function evaluateCoverage(drawnPaths, targetSegments, targetDots, targetCircles, tolerance, maxHorizontalShift) {
    const drawnPoints = drawnPaths.flat();
    for (let i = 1; i < drawnPaths.length; i += 1) {
      const prevEnd = drawnPaths[i - 1]?.at(-1);
      const curStart = drawnPaths[i]?.[0];
      if (prevEnd && curStart) drawnPoints.push(...connectingSamples(prevEnd, curStart));
    }
    const total = targetSegments.length + targetDots.length + targetCircles.length;
    // A card may consist only of self-symmetric elements on the axis. There
    // is then intentionally nothing to add; the child's confirmation should
    // finish the task instead of producing a misleading 0% result.
    if (!total) return { covered: 0, total, complete: true, coveredIndexes: [], coveredDotIndexes: [], coveredCircleIndexes: [] };
    let best = { covered: 0, total, complete: false, coveredIndexes: [], coveredDotIndexes: [], coveredCircleIndexes: [] };
    // Try every whole-figure horizontal shift in range and keep whichever
    // position covers the most segments - a systematic left/right offset in
    // the child's stroke shouldn't hide how accurate the shape itself is.
    for (let dx = -maxHorizontalShift; dx <= maxHorizontalShift; dx += 1) {
      const shiftedPoints = dx === 0 ? drawnPoints : drawnPoints.map((p) => ({ col: p.col - dx, row: p.row }));
      const coveredIndexes = targetSegments
        .map((segment, index) => isSegmentCovered(shiftedPoints, segment, tolerance) ? index : -1)
        .filter((index) => index >= 0);
      const coveredDotIndexes = targetDots
        .map((dot, index) => isDotCovered(shiftedPoints, dot, tolerance) ? index : -1)
        .filter((index) => index >= 0);
      const coveredCircleIndexes = targetCircles
        .map((circle, index) => isCircleCovered(shiftedPoints, circle, tolerance) ? index : -1)
        .filter((index) => index >= 0);
      const covered = coveredIndexes.length + coveredDotIndexes.length + coveredCircleIndexes.length;
      if (covered > best.covered) best = { covered, total, complete: total > 0 && covered === total, coveredIndexes, coveredDotIndexes, coveredCircleIndexes };
      if (best.complete) break;
    }
    return best;
  }

  // Every fifth grid line is drawn a shade darker (like a drawing exercise
  // book) so a child can count "one five and two more" instead of cell by
  // cell. Border lines are left alone; they already frame the field.
  function isMajorLine(offset, max) {
    return offset > 0 && offset < max && offset % 5 === 0;
  }

  // Minor lines first, emphasised ones last so no crossing minor line paints
  // over them.
  function orderGridLines(lines) {
    return [...lines.filter((line) => !line.props.className.endsWith("--major")), ...lines.filter((line) => line.props.className.endsWith("--major"))];
  }

  function pathToD(points) {
    return points.map((point, index) => `${index ? "L" : "M"} ${point.col} ${point.row}`).join(" ");
  }

  const DIRECTION = {
    up: { col: 0, row: -1, label: "вверх", arrow: "↑" },
    down: { col: 0, row: 1, label: "вниз", arrow: "↓" },
    right: { col: 1, row: 0, label: "вправо", arrow: "→" },
    left: { col: -1, row: 0, label: "влево", arrow: "←" },
    up_right: { col: 1, row: -1, label: "вправо-вверх", arrow: "↗" },
    down_right: { col: 1, row: 1, label: "вправо-вниз", arrow: "↘" },
    up_left: { col: -1, row: -1, label: "влево-вверх", arrow: "↖" },
    down_left: { col: -1, row: 1, label: "влево-вниз", arrow: "↙" },
  };

  const NAVIGATOR_LABEL = {
    up: "Вверх",
    down: "Вниз",
    right: "Вправо",
    left: "Влево",
    up_right: "Вверх и вправо",
    down_right: "Вниз и вправо",
    up_left: "Вверх и влево",
    down_left: "Вниз и влево",
  };

  // This is the learning order, not just a list of available answers: start
  // at the top and turn clockwise, then place each diagonal between its two
  // neighbouring cardinal directions.
  const BASIC_NAVIGATOR_DIRECTIONS = ["up", "right", "down", "left"];
  const ALL_NAVIGATOR_DIRECTIONS = ["up", "up_right", "right", "down_right", "down", "down_left", "left", "up_left"];

  function navigatorDirections(params) {
    return params?.navigatorDirections === "all" ? ALL_NAVIGATOR_DIRECTIONS : BASIC_NAVIGATOR_DIRECTIONS;
  }

  function commandEnd(start, command) {
    const direction = DIRECTION[command.direction];
    return { col: start.col + direction.col * command.cells, row: start.row + direction.row * command.cells };
  }

  function commandText(command) {
    const word = command.cells === 1 ? "клетка" : command.cells < 5 ? "клетки" : "клеток";
    return `${command.cells} ${word} ${DIRECTION[command.direction].label}`;
  }

  // These paths deliberately mirror dictation-audio.mjs. This renderer is
  // shipped as a raw script inside the topic ZIP, so importing the Node helper
  // here would make the downloaded deck fail to load.
  function directionAudioPaths(command) {
    return [
      `audio/dictation/cells/${command.cells}.mp3`,
      `audio/dictation/directions/${command.direction}.mp3`,
    ];
  }

  function coordinateAudioPaths(point) {
    return [
      `audio/dictation/coordinate_letters/${point.col}.mp3`,
      `audio/dictation/coordinate_numbers/${point.row + 1}.mp3`,
    ];
  }

  function navigatorRouteText(direction, cells) {
    const count = Math.max(1, Number(cells) || 1);
    const word = count === 1 ? "клетку" : count < 5 ? "клетки" : "клеток";
    const label = NAVIGATOR_LABEL[direction] ?? "Вверх";
    return `${label} на ${count} ${word}`;
  }

  // Gesture matching: a copy of gesture_match.mjs, which explains why.
  // How far from the active point a line may begin, in cells. On a big figure a
  // cell is smaller than a fingertip, so the reach is a fingertip (24 px), not
  // a share of the cell; never more than one whole cell.
  function startReach(cellPx) {
    return Math.min(1, Math.max(0.55, 24 / (cellPx || 44)));
  }

  // A touch that never left its own spot: a tap, a resting palm, a jitter.
  // Not an attempt to draw, so it is neither right nor wrong.
  function isIdleTouch(points) {
    return points.every((point) => distance(point, points[0]) < 0.5);
  }

  // The grid point a line from `start` ends on when the finger is at `point`.
  // Dictated lines run only along the 8 directions, so with `straight` a finger
  // that drifts sideways still draws the straight line it is following. The
  // preview shows exactly this point - what the child sees is what is judged.
  function snapLineEnd(start, point, { minCol = 0, minRow = 0, columns, rows, straight }) {
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const node = { col: clamp(Math.round(point.col), minCol, columns), row: clamp(Math.round(point.row), minRow, rows) };
    const dCol = node.col - start.col;
    const dRow = node.row - start.row;
    if (!straight || !dCol || !dRow || Math.abs(dCol) === Math.abs(dRow)) return node;
    const col = point.col - start.col;
    const row = point.row - start.row;
    const angle = Math.round(Math.atan2(row, col) / (Math.PI / 4)) * (Math.PI / 4);
    const stepCol = Math.round(Math.cos(angle));
    const stepRow = Math.round(Math.sin(angle));
    const cells = Math.round((col * stepCol + row * stepRow) / (stepCol && stepRow ? 2 : 1));
    const end = { col: start.col + stepCol * cells, row: start.row + stepRow * cells };
    return end.col < minCol || end.col > columns || end.row < minRow || end.row > rows ? node : end;
  }

  // A line is right when it begins at the active point and ends on the target.
  // The way between them is free: overshooting and coming back before lifting
  // the finger is the child correcting the count, not a mistake.
  function isCorrectMove(points, start, end, options) {
    if (points.length < 2 || distance(points[0], start) > startReach(options.cellPx)) return false;
    const snapped = snapLineEnd(start, points.at(-1), options);
    return snapped.col === end.col && snapped.row === end.row;
  }

  // A tap (or short jitter) landing on the target, regardless of where it
  // started - lets a child pick the next point directly instead of dragging a
  // line all the way to it. Every recorded point must stay near `end`, which
  // is what tells a genuine tap apart from a drag that merely passes near the
  // target on its way through.
  function isCorrectTap(points, end, tolerance = 0.55) {
    if (!points.length) return false;
    return points.every((point) => distance(point, end) <= tolerance);
  }

  function InstructionGraphic({ command }) {
    const { col, row } = DIRECTION[command.direction];
    return h("svg", { className: "dictation__arrow", viewBox: "0 0 64 64", "aria-hidden": "true" },
      h("path", { d: "M5 25h30V11l24 21-24 21V39H5z", transform: `rotate(${Math.atan2(row, col) * 180 / Math.PI} 32 32)` }),
    );
  }

  // Shared speaker glyph for both the small replay button and the large
  // "voice-only" listening icon, so a single visual language ("sound coming
  // from a speaker", breathing gently) represents speech in both places
  // instead of the small button's old bare emoji + abstract ping rings.
  function SpeakerGlyph({ speaking }) {
    return h("svg", { className: `dictation__speaker-icon${speaking ? " dictation__speaker-icon--speaking" : ""}`, viewBox: "0 0 24 24", "aria-hidden": "true" },
      h("path", { className: "dictation__speaker-body", d: "M4 9v6h4l5 4V5L8 9H4Z" }),
      h("path", { className: "dictation__speaker-arc dictation__speaker-arc--1", d: "M15.2 9.6a3.4 3.4 0 0 1 0 4.8" }),
      h("path", { className: "dictation__speaker-arc dictation__speaker-arc--2", d: "M17.4 7.4a6.6 6.6 0 0 1 0 9.2" }),
      h("path", { className: "dictation__speaker-arc dictation__speaker-arc--3", d: "M19.6 5.2a9.8 9.8 0 0 1 0 13.6" }),
    );
  }

  // Battleship-style column letters used only when shape.taskKind === "coordinate".
  // Skips Ё, Й and З (pronunciation/visual ambiguity). Duplicated from
  // tools/symmetry_draw/column_label.mjs — this file ships as a raw browser
  // script inside the topic ZIP (no bundler pass, no imports), same reason
  // DIRECTION/commandsToPath are duplicated between verify_trace.mjs and here.
  const COORDINATE_COLUMN_LETTERS = [
    "А", "Б", "В", "Г", "Д", "Е", "Ж", "И", "К", "Л", "М", "Н",
    "О", "П", "Р", "С", "Т", "У", "Ф", "Х",
  ];

  function columnLabel(col) {
    return COORDINATE_COLUMN_LETTERS[col] ?? `?${col}`;
  }

  function coordinateText(point) {
    return `Найди точку ${columnLabel(point.col)}${point.row + 1}`;
  }

  function coordinateSpeech(point) {
    return `Точка ${columnLabel(point.col)}, ${point.row + 1}`;
  }

  // Reduces either a dictation card's `commands` (relative direction+cells,
  // walked cumulatively from `start`) or a coordinate card's `points`
  // (already-absolute targets) to the same step shape, so the rest of
  // DictationTask doesn't need to know which taskKind produced it.
  function buildSteps(shape) {
    if (shape.taskKind === "coordinate") {
      return (shape.points ?? []).map((point) => ({
        end: point,
        text: coordinateText(point),
        speech: coordinateSpeech(point),
        audioPaths: coordinateAudioPaths(point),
        coordinate: { letter: columnLabel(point.col), number: point.row + 1 },
      }));
    }
    let current = shape.start;
    return (shape.commands ?? []).map((command) => {
      const end = commandEnd(current, command);
      current = end;
      return {
        end,
        text: commandText(command),
        speech: commandText(command),
        direction: command.direction,
        cells: command.cells,
        audioPaths: directionAudioPaths(command),
      };
    });
  }

  // The part of the sheet a big figure really uses, plus one cell around it.
  // Its cells are smaller than a fingertip, so every empty column costs. Small
  // figures keep their margins, coordinate cards their labelled axes.
  function dictationFrame(shape, steps, columns, rows) {
    if (shape.taskKind === "coordinate" || columns <= 14) return { minCol: 0, minRow: 0, maxCol: columns, maxRow: rows };
    const points = [shape.start, ...steps.map((step) => step.end), ...(shape.decorations ?? []).flatMap((item) => item.points
      ?? [item, { col: item.col + (item.width ?? 0), row: item.row + (item.height ?? 0) }])];
    const cols = points.map((point) => point.col);
    const rowsUsed = points.map((point) => point.row);
    return {
      minCol: Math.max(0, Math.floor(Math.min(...cols)) - 1),
      minRow: Math.max(0, Math.floor(Math.min(...rowsUsed)) - 1),
      maxCol: Math.min(columns, Math.ceil(Math.max(...cols)) + 1),
      maxRow: Math.min(rows, Math.ceil(Math.max(...rowsUsed)) + 1),
    };
  }

  function DictationTask({ task, onCorrect, onMistake, sessionParams, topicId, soundEnabled, playTopicFiles, isTopicAudioPlaying = false }) {
    const svgRef = useRef(null);
    const drawingRef = useRef(false);
    const pointerIdRef = useRef(null);
    const gestureRef = useRef([]);
    const [activePoint, setActivePoint] = useState(task.card.start);
    const [stepIndex, setStepIndex] = useState(0);
    const [completed, setCompleted] = useState([]);
    const [preview, setPreview] = useState(null);
    const [showTargetHint, setShowTargetHint] = useState(false);
    const [notice, setNotice] = useState("");
    const [finished, setFinished] = useState(false);
    // Bumped on every mistake so the error text/canvas shake can replay even
    // when two consecutive mistakes produce the identical message - remount
    // via `key` is what actually restarts a CSS animation, not just the class.
    const [mistakeSeq, setMistakeSeq] = useState(0);
    // Raw (unsnapped) point of the current/last touch - drives the "you
    // touched here" marker and the live coordinate readout in coordinate
    // mode. Distinct from `activePoint` (the fixed FROM point) and `preview`
    // (only set while actively dragging, not for a simple tap).
    const [tapPoint, setTapPoint] = useState(null);
    const shape = task.card;
    const steps = useMemo(() => buildSteps(shape), [shape]);
    const isCoordinate = shape.taskKind === "coordinate";
    // Each way of receiving a command is an independent adult setting.  This
    // makes gradual fading possible: for example, keep the voice while hiding
    // the text, or leave text on but remove the direction icon.
    const showCommandText = sessionParams?.showCommandText ?? true;
    const showArrow = !isCoordinate && (sessionParams?.showArrow ?? true);
    const playCommandVoice = sessionParams?.playCommandVoice ?? true;
    const isVoiceOnly = !showCommandText && !showArrow && playCommandVoice;
    const step = steps[stepIndex];
    const commandAudioPaths = step?.audioPaths ?? [];
    const canPlayRecordedInstruction = Boolean(playCommandVoice && soundEnabled && topicId && playTopicFiles && commandAudioPaths.length);
    const columns = Number(shape.columns ?? 10);
    const rows = Number(shape.rows ?? 10);
    const { minCol, minRow, maxCol, maxRow } = useMemo(() => dictationFrame(shape, steps, columns, rows), [shape, steps, columns, rows]);
    const snapOptions = { minCol, minRow, columns: maxCol, rows: maxRow, straight: !isCoordinate };
    const target = step ? step.end : null;
    const nearestCol = tapPoint ? Math.max(0, Math.min(columns, Math.round(tapPoint.col))) : null;
    const nearestRow = tapPoint ? Math.max(0, Math.min(rows, Math.round(tapPoint.row))) : null;
    const tapCoordText = isCoordinate && tapPoint ? `${columnLabel(nearestCol)}${nearestRow + 1}` : null;

    // Browser speech synthesis deliberately is not a fallback here: Russian
    // stress and intonation vary across devices. Every command comes from the
    // deck's prerecorded neural-TTS bank instead, including offline use.
    const playInstruction = useCallback(() => {
      if (canPlayRecordedInstruction) playTopicFiles(topicId, commandAudioPaths);
    }, [canPlayRecordedInstruction, playTopicFiles, topicId, commandAudioPaths]);

    useEffect(() => {
      if (!finished && canPlayRecordedInstruction) playInstruction();
    }, [stepIndex, finished, canPlayRecordedInstruction, playInstruction]);

    function localPoint(event) {
      const svg = svgRef.current;
      if (!svg) return null;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const local = point.matrixTransform(ctm.inverse());
      if (local.x < minCol - 0.45 || local.x > maxCol + 0.45 || local.y < minRow - 0.45 || local.y > maxRow + 0.45) return null;
      return { col: Math.max(minCol, Math.min(maxCol, local.x)), row: Math.max(minRow, Math.min(maxRow, local.y)) };
    }

    function startGesture(event) {
      if (finished || !step) return;
      event.preventDefault();
      const point = localPoint(event);
      if (!point) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      drawingRef.current = true;
      pointerIdRef.current = event.pointerId;
      gestureRef.current = [point];
      setPreview([point]);
      setTapPoint(point);
      setNotice("");
    }

    function moveGesture(event) {
      if (!drawingRef.current || event.pointerId !== pointerIdRef.current) return;
      event.preventDefault();
      const point = localPoint(event);
      if (!point) return;
      setTapPoint(point);
      const last = gestureRef.current.at(-1);
      if (last && distance(last, point) < 0.03) return;
      gestureRef.current = [...gestureRef.current, point];
      setPreview(gestureRef.current);
    }

    // The system took the touch away (a notification, a palm, a system
    // gesture): the child did not finish the line, so it is not a mistake.
    function cancelGesture(event) {
      if (!drawingRef.current || event.pointerId !== pointerIdRef.current) return;
      drawingRef.current = false;
      gestureRef.current = [];
      setPreview(null);
      setTapPoint(null);
    }

    function finishGesture(event) {
      if (!drawingRef.current || !step || event.pointerId !== pointerIdRef.current) return;
      drawingRef.current = false;
      if (event.currentTarget?.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      // A quick flick can lift the finger well past the last pointermove.
      const lifted = localPoint(event);
      const points = lifted ? [...gestureRef.current, lifted] : gestureRef.current;
      // Resting a finger, or tapping the blue point before drawing, is not an
      // attempt. In coordinate mode a tap is an answer - except on the point
      // the child already stands on.
      if (isIdleTouch(points) && (!isCoordinate || distance(points[0], activePoint) <= 0.55) && !(isCoordinate && isCorrectTap(points, step.end))) {
        setPreview(null);
        setTapPoint(null);
        return;
      }
      // Coordinate cards also accept a plain tap on the target point - the
      // task is "find point X", not "draw a line to it", and the jumps
      // between points are often too long for a comfortable single drag.
      const correct = isCorrectMove(points, activePoint, step.end, { ...snapOptions, cellPx: svgRef.current?.getScreenCTM()?.a }) || (isCoordinate && isCorrectTap(points, step.end));
      if (!correct) {
        onMistake?.(task.conceptId, shape.id);
        setPreview(null);
        setNotice(isCoordinate ? "Попробуй ещё раз. Нажми на точку или веди линию от синей." : "Попробуй ещё раз. Начни с синей точки.");
        setMistakeSeq((n) => n + 1);
        return;
      }
      setCompleted((lines) => [...lines, { start: activePoint, end: step.end }]);
      setActivePoint(step.end);
      setPreview(null);
      setTapPoint(null);
      setShowTargetHint(false);
      setNotice("");
      if (stepIndex + 1 >= steps.length) {
        setFinished(true);
        // The name of the figure is the surprise at the end: give it time to
        // be read before the session moves on.
        setTimeout(() => onCorrect?.(task.conceptId, shape.id), 1400);
      } else {
        setStepIndex((index) => index + 1);
      }
    }

    function useHint() {
      setShowTargetHint(true);
    }

    // Plain squared paper. Axis labels and point marks belong to coordinate
    // cards only: they name lines, while a dictation counts cells.
    const grid = [];
    const dots = [];
    const coordinates = [];
    for (let col = minCol; col <= maxCol; col += 1) {
      grid.push(h("line", { key: `v-${col}`, className: "dictation__grid-line", x1: col, y1: minRow, x2: col, y2: maxRow }));
      if (!isCoordinate) continue;
      coordinates.push(h("text", { key: `col-${col}`, className: `dictation__coordinate${col === nearestCol ? " dictation__coordinate--active" : ""}`, x: col, y: "-0.31", textAnchor: "middle" }, columnLabel(col)));
      for (let row = 0; row <= rows; row += 1) dots.push(h("circle", { key: `p-${col}-${row}`, className: "dictation__grid-dot", cx: col, cy: row, r: "0.05" }));
    }
    for (let row = minRow; row <= maxRow; row += 1) {
      grid.push(h("line", { key: `h-${row}`, className: "dictation__grid-line", x1: minCol, y1: row, x2: maxCol, y2: row }));
      if (isCoordinate) coordinates.push(h("text", { key: `row-${row}`, className: `dictation__coordinate${row === nearestRow ? " dictation__coordinate--active" : ""}`, x: "-0.33", y: row + 0.08, textAnchor: "middle" }, row + 1));
    }

    const decorations = (shape.decorations ?? []).map((decoration, index) => {
      if (decoration.type === "rect") {
        return h("rect", { key: `deco-${index}`, className: "dictation__decoration-rect", x: decoration.col, y: decoration.row, width: decoration.width ?? 1, height: decoration.height ?? 1 });
      }
      if (decoration.type === "polygon") {
        return h("path", { key: `deco-${index}`, className: "dictation__decoration-rect", d: `${pathToD(decoration.points)} Z` });
      }
      return h("circle", { key: `deco-${index}`, className: "dictation__decoration-dot", cx: decoration.col, cy: decoration.row, r: "0.12" });
    }
    );

    const previewEnd = preview?.length ? snapLineEnd(activePoint, preview.at(-1), snapOptions) : null;
    const previewPath = preview?.length > 1 ? `M ${activePoint.col} ${activePoint.row} L ${previewEnd.col} ${previewEnd.row}` : null;

    const tapBadgeWidth = tapCoordText ? 0.3 + tapCoordText.length * 0.26 : 0;

    const view = isCoordinate
      ? { x: -0.55, y: -0.78, width: columns + 1.1, height: rows + 1.58 }
      : { x: minCol - 0.4, y: minRow - 0.4, width: maxCol - minCol + 0.8, height: maxRow - minRow + 0.8 };
    // A point must stay easy to see and to put a finger on when the cells of
    // a big figure are small.
    const pointRadius = Math.max(0.18, columns / 65);

    return h("div", { className: "dictation-card", style: { "--sd-aspect": view.width / view.height } },
      h("section", { className: `dictation${isCoordinate ? " dictation--coordinate" : ""}${isVoiceOnly ? " dictation--voice-only" : ""}`, "aria-label": isCoordinate ? "Точки по координатам" : "Графический диктант" },
      h("div", { className: `dictation__command${isVoiceOnly ? " dictation__command--voice-only" : ""}` },
        !finished && step?.direction && showArrow ? h("div", { className: "dictation__arrow-wrap" }, h(InstructionGraphic, { command: { direction: step.direction } })) : null,
        (finished || showCommandText || playCommandVoice) ? h("div", { className: "dictation__command-copy" },
          h("div", { className: `dictation__text${!showCommandText && playCommandVoice && !finished ? " dictation__text--listen" : ""}` },
            finished
              ? `Получился рисунок: ${shape.label}`
              : !showCommandText && playCommandVoice
                ? [
                    // The only voice control when the text is hidden - the small
                    // .dictation__repeat button below is skipped in this case
                    // (see its own condition) so there is one speaker control,
                    // not two identical-looking ones side by side.
                    h("button", {
                      key: "speaker", type: "button",
                      className: `dictation__listen-icon${isTopicAudioPlaying ? " dictation__listen-icon--speaking" : ""}`,
                      onClick: playInstruction,
                      disabled: !canPlayRecordedInstruction,
                      "aria-label": "Повторить голосовую команду",
                      title: canPlayRecordedInstruction ? "Повторить голосовую команду" : "Включите звук, чтобы прослушать команду",
                    },
                      h("span", { className: "dictation__repeat-glow", "aria-hidden": "true" }),
                      h(SpeakerGlyph, { speaking: isTopicAudioPlaying }),
                    ),
                    soundEnabled
                      ? h("span", { key: "prompt", className: `dictation__listen-caption${isTopicAudioPlaying ? " dictation__listen-caption--speaking" : ""}` }, "Слушай", h("span", { className: "dictation__dot" }), h("span", { className: "dictation__dot" }), h("span", { className: "dictation__dot" }))
                      : h("span", { key: "prompt" }, "Включите звук"),
                  ]
              : isCoordinate && step?.coordinate
                ? [
                    h("span", { key: "prompt", className: "dictation__coordinate-prompt" }, "Найди точку"),
                    h("span", { key: "letter", className: "dictation__coordinate-token dictation__coordinate-token--letter", "aria-label": `Буква ${step.coordinate.letter}` }, step.coordinate.letter),
                    h("span", { key: "number", className: "dictation__coordinate-token dictation__coordinate-token--number", "aria-label": `Цифра ${step.coordinate.number}` }, step.coordinate.number),
                  ]
                : step?.text ?? "",
          ),
        ) : null,
        !finished && playCommandVoice && showCommandText ? h("button", {
          type: "button",
          className: `dictation__repeat${isTopicAudioPlaying ? " dictation__repeat--speaking" : ""}`,
          onClick: playInstruction,
          disabled: !canPlayRecordedInstruction,
          "aria-label": "Повторить голосовую команду",
          title: canPlayRecordedInstruction ? "Повторить голосовую команду" : "Включите звук, чтобы прослушать команду",
        }, [
          h("span", { key: "glow", className: "dictation__repeat-glow", "aria-hidden": "true" }),
          h(SpeakerGlyph, { key: "icon", speaking: isTopicAudioPlaying }),
        ]) : null,
      ),
      // The stage is the box the grid has to fit into (its height is whatever
      // the session screen has left after the header/command). The canvas is
      // sized from it in CSS via container units + --sd-aspect, so the whole
      // sheet always fits on screen instead of being capped by a vh guess.
      h("div", { className: "dictation__stage" },
      h("div", { key: `canvas-${mistakeSeq}`, className: `dictation__canvas${notice ? " dictation__canvas--wrong" : ""}` },
        // No onPointerLeave here (nor on the mirror/repeat grid): iPad Safari
        // sends pointerout without relatedTarget when a finger crosses from one
        // child of the svg to another, React reads that as "left the svg", and
        // the line ended - as a mistake - on the first movement. Pointer
        // capture already delivers a pointerup that happens outside the grid.
        h("svg", { ref: svgRef, className: "dictation__grid", viewBox: `${view.x} ${view.y} ${view.width} ${view.height}`, onPointerDown: startGesture, onPointerMove: moveGesture, onPointerUp: finishGesture, onPointerCancel: cancelGesture },
          h("rect", { className: "dictation__paper", x: view.x, y: view.y, width: view.width, height: view.height }),
          grid,
          coordinates,
          dots,
          decorations,
          completed.map((line, index) => h("line", { key: `fixed-${index}`, className: "dictation__fixed", x1: line.start.col, y1: line.start.row, x2: line.end.col, y2: line.end.row })),
          previewPath ? h("path", { className: "dictation__preview", d: previewPath }) : null,
          showTargetHint && target ? h("circle", { className: "dictation__target", cx: target.col, cy: target.row, r: "0.18" },
            h("animate", { attributeName: "r", values: "0.18;0.27;0.18", dur: "1s", repeatCount: "indefinite" }),
            h("animate", { attributeName: "opacity", values: "1;0.6;1", dur: "1s", repeatCount: "indefinite" }),
          ) : null,
          !finished ? h("circle", { className: "dictation__active", cx: activePoint.col, cy: activePoint.row, r: pointRadius },
            h("animate", { attributeName: "r", values: `${pointRadius};${pointRadius + 0.08};${pointRadius}`, dur: "1.2s", repeatCount: "indefinite" }),
          ) : null,
          // "You touched here" feedback: a ring right at the raw touch point,
          // plus a floating coordinate readout above it that updates live as
          // the finger moves - lets a child see which point a touch will
          // register as before committing to it. Coordinate mode only: the
          // classic direction dictation doesn't need a "which point is this"
          // readout since it never asks the child to locate one.
          isCoordinate && tapPoint ? h("circle", { className: "dictation__tap-mark", cx: tapPoint.col, cy: tapPoint.row, r: "0.24" }) : null,
          isCoordinate && tapPoint ? h("g", { className: "dictation__tap-badge", transform: `translate(${tapPoint.col}, ${Math.max(tapPoint.row - 0.58, -0.5)})` },
            h("rect", { x: -tapBadgeWidth / 2, y: -0.26, width: tapBadgeWidth, height: 0.44, rx: 0.1 }),
            h("text", { x: 0, y: 0.08, textAnchor: "middle" }, tapCoordText),
          ) : null,
        ),
      ),
      ),
      // One reserved row for the messages and the hint button: the grid is
      // sized to the space left over, so text appearing here must not resize
      // it mid-figure - and nothing floats over the grid itself.
      h("div", { className: "dictation__feedback" },
        h("div", { className: "dictation__messages" },
          !finished && showTargetHint ? h("p", { className: "dictation__hint-text" }, "Жёлтая точка — конец линии.") : null,
          notice ? h("p", { key: `notice-${mistakeSeq}`, className: "dictation__notice dictation__notice--error", "aria-live": "polite" }, notice) : null,
        ),
        !finished ? h("button", { type: "button", className: "dictation__hint", onClick: useHint, disabled: showTargetHint, "aria-label": "Показать конечную точку" }, "Подсказка") : null,
      ),
      ),
    );
  }

  // A single point instead of a figure keeps the coordinate exercise honest:
  // the child must read the axes, not recognise a memorised silhouette.
  function CoordinatePracticeTask({ task, onCorrect, onMistake, sessionParams }) {
    const svgRef = useRef(null);
    const target = task.target;
    const shape = task.card;
    const columns = Number(shape?.columns ?? 7);
    const rows = Number(shape?.rows ?? 7);
    const isName = sessionParams?.coordinateExercise === "name";
    const [picked, setPicked] = useState({ letter: null, number: null });
    const [selectedPoint, setSelectedPoint] = useState(null);
    const [result, setResult] = useState(null);
    const [notice, setNotice] = useState("");

    function resolve(point) {
      const correct = point.col === target.col && point.row === target.row;
      // Leave a clear, animated footprint on the exact grid node the child
      // touched. The feedback frame alone does not make the selected point
      // obvious enough on a dense coordinate grid.
      setSelectedPoint(point);
      setResult(correct ? "good" : "bad");
      setNotice(correct ? "Верно!" : "Проверь букву и цифру ещё раз.");
      if (correct) {
        window.setTimeout(() => onCorrect?.(task.conceptId, shape?.id), 480);
      } else {
        onMistake?.(task.conceptId, shape?.id);
        window.setTimeout(() => {
          setResult(null);
          setNotice("");
          setPicked({ letter: null, number: null });
          setSelectedPoint(null);
        }, 700);
      }
    }

    function localPoint(event) {
      const svg = svgRef.current;
      if (!svg) return null;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const local = point.matrixTransform(ctm.inverse());
      if (local.x < -0.45 || local.x > columns + 0.45 || local.y < -0.45 || local.y > rows + 0.45) return null;
      return {
        col: Math.max(0, Math.min(columns, Math.round(local.x))),
        row: Math.max(0, Math.min(rows, Math.round(local.y))),
      };
    }

    function chooseLetter(letter) {
      if (result) return;
      const next = { ...picked, letter };
      setPicked(next);
      if (next.number != null) resolve({ col: next.letter, row: next.number });
    }

    function chooseNumber(number) {
      if (result) return;
      const next = { ...picked, number };
      setPicked(next);
      if (next.letter != null) resolve({ col: next.letter, row: next.number });
    }

    const gridLines = [];
    const grid = [];
    const labels = [];
    for (let col = 0; col <= columns; col += 1) {
      gridLines.push(h("line", { key: `v-${col}`, className: `coordinate-practice__grid-line${isMajorLine(col, columns) ? " coordinate-practice__grid-line--major" : ""}`, x1: col, y1: 0, x2: col, y2: rows }));
      labels.push(h("text", { key: `c-${col}`, className: "coordinate-practice__label", x: col, y: "-0.34", textAnchor: "middle" }, columnLabel(col)));
      for (let row = 0; row <= rows; row += 1) grid.push(h("circle", { key: `p-${col}-${row}`, className: "coordinate-practice__node", cx: col, cy: row, r: ".06" }));
    }
    for (let row = 0; row <= rows; row += 1) {
      gridLines.push(h("line", { key: `h-${row}`, className: `coordinate-practice__grid-line${isMajorLine(row, rows) ? " coordinate-practice__grid-line--major" : ""}`, x1: 0, y1: row, x2: columns, y2: row }));
      labels.push(h("text", { key: `r-${row}`, className: "coordinate-practice__label", x: "-0.35", y: row + 0.1, textAnchor: "middle" }, row + 1));
    }

    const targetLabel = { letter: columnLabel(target.col), number: target.row + 1 };
    return h("section", { className: `coordinate-practice${result ? ` coordinate-practice--${result}` : ""}`, "aria-label": "Координаты" },
      h("div", { className: "coordinate-practice__instruction" },
        isName
          ? "Назови координаты точки"
          : [
              h("span", { key: "prompt" }, "Найди точку"),
              h("span", { key: "letter", className: "coordinate-practice__token coordinate-practice__token--letter" }, targetLabel.letter),
              h("span", { key: "number", className: "coordinate-practice__token coordinate-practice__token--number" }, targetLabel.number),
            ],
      ),
      h("div", { className: "coordinate-practice__stage", style: { "--sd-aspect": (columns + 1.16) / (rows + 1.58) } },
      h("div", { className: "coordinate-practice__canvas" },
        h("svg", {
          ref: svgRef,
          className: "coordinate-practice__grid",
          viewBox: `-0.58 -0.78 ${columns + 1.16} ${rows + 1.58}`,
          onPointerUp: (event) => {
            if (isName || result) return;
            event.preventDefault();
            const point = localPoint(event);
            if (point) resolve(point);
          },
        },
          h("rect", { className: "coordinate-practice__paper", x: "-0.52", y: "-0.72", width: columns + 1.04, height: rows + 1.44, rx: ".14" }),
          orderGridLines(gridLines),
          grid,
          labels,
          !isName && selectedPoint ? h("g", {
            key: `${selectedPoint.col}-${selectedPoint.row}-${result}`,
            className: `coordinate-practice__selection coordinate-practice__selection--${result ?? "pending"}`,
            "aria-hidden": "true",
          },
            h("circle", { className: "coordinate-practice__selection-ripple", cx: selectedPoint.col, cy: selectedPoint.row, r: ".2" },
              h("animate", { attributeName: "r", values: ".2;.5;.62", dur: ".7s", fill: "freeze" }),
              h("animate", { attributeName: "opacity", values: ".9;.4;0", dur: ".7s", fill: "freeze" }),
            ),
            h("circle", { className: "coordinate-practice__selection-halo", cx: selectedPoint.col, cy: selectedPoint.row, r: ".3" }),
            h("circle", { className: "coordinate-practice__selection-core", cx: selectedPoint.col, cy: selectedPoint.row, r: ".16" },
              h("animate", { attributeName: "r", values: ".08;.25;.16", dur: ".42s", fill: "freeze" }),
            ),
          ) : null,
          isName ? h("circle", { className: "coordinate-practice__target", cx: target.col, cy: target.row, r: ".19" },
            h("animate", { attributeName: "r", values: ".19;.29;.19", dur: "1.15s", repeatCount: "indefinite" }),
          ) : null,
        ),
      ),
      ),
      isName ? h("div", { className: "coordinate-practice__answers", "aria-label": "Выбери координаты" },
        h("div", { className: "coordinate-practice__answer-row" }, Array.from({ length: columns + 1 }, (_, col) => h("button", {
          key: `letter-${col}`,
          type: "button",
          className: `coordinate-practice__answer coordinate-practice__answer--letter${picked.letter === col ? " is-selected" : ""}`,
          onClick: () => chooseLetter(col),
        }, columnLabel(col)))),
        h("div", { className: "coordinate-practice__answer-row" }, Array.from({ length: rows + 1 }, (_, row) => h("button", {
          key: `number-${row}`,
          type: "button",
          className: `coordinate-practice__answer coordinate-practice__answer--number${picked.number === row ? " is-selected" : ""}`,
          onClick: () => chooseNumber(row),
        }, row + 1))),
      ) : null,
      notice ? h("p", { className: "coordinate-practice__notice", "aria-live": "polite" }, notice) : null,
    );
  }

  // The eight arrows are visual orientation cues. The child always starts from
  // the single centre marker, then a broad directional swipe is enough — this
  // is a spatial-language exercise, not a test of tracing an arrow precisely.
  function NavigatorPracticeTask({ task, onCorrect, onMistake, streakCount = 0, bestStreak = 0, answersPerStar = 1, sessionParams, taskRetry = 0, topicId, soundEnabled, playTopicFiles }) {
    const svgRef = useRef(null);
    const drawingRef = useRef(false);
    const startRef = useRef(null);
    const resolvedRef = useRef(false);
    const [trail, setTrail] = useState(null);
    const [result, setResult] = useState(null);
    const [paused, setPaused] = useState(() => document.hidden || !document.hasFocus());
    const retryTimerRef = useRef(null);
    const isListening = sessionParams?.navigatorPractice === "listening";
    const canSpeak = Boolean(window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function");
    const canPlayRecording = Boolean(soundEnabled && topicId && playTopicFiles);
    // A listening task must still be solvable without any voice at all (no
    // recording and no Web Speech API, e.g. disabled by a device policy).
    const canVoice = canSpeak || canPlayRecording;
    const usesAuditoryPrompt = isListening && canVoice;
    const [waitingForInitialCommand, setWaitingForInitialCommand] = useState(() => isListening && canVoice);
    // With the timer off, a slow-processing child never has a timeout silently
    // scored as a wrong answer alongside genuine mistakes.
    const unlimitedTime = Boolean(sessionParams?.unlimitedResponseTime);
    const responseSeconds = Math.max(3, Math.min(10, Math.round(Number(sessionParams?.responseSeconds) || 5)));
    const durationMs = responseSeconds * 1000;
    const remainingRef = useRef(durationMs);
    const [remaining, setRemaining] = useState(durationMs);
    const direction = DIRECTION[task.direction] ?? DIRECTION.up;
    const navigatorDirection = DIRECTION[task.direction] ? task.direction : "up";
    const isGridRoute = sessionParams?.navigatorPractice === "grid_route";
    const gridSize = isGridRoute ? 8 : 12;
    const cells = Math.max(1, Math.min(3, Math.round(Number(task.cells) || 1)));
    const command = isGridRoute ? navigatorRouteText(task.direction, cells) : (NAVIGATOR_LABEL[task.direction] ?? "Вверх");
    const expected = { x: direction.col, y: direction.row };
    const inputStart = { x: gridSize / 2, y: gridSize / 2 };
    const routeEnd = { x: inputStart.x + expected.x * cells, y: inputStart.y + expected.y * cells };
    const showHint = taskRetry > 0;
    const canAddDiagonals = navigatorDirections(sessionParams).length === 4 && bestStreak >= 5;
    // The single star mirrors the shared "Серия для видеонаграды" setting:
    // 5 / 10 / 15 answers means one ray fills after 1 / 2 / 3 correct answers.
    // Use floor so a ray never appears before its full part of the streak.
    const answersPerRay = Math.max(1, Math.round(answersPerStar));
    const streakTarget = 5 * answersPerRay;
    const filledRays = Math.min(5, Math.max(0, Math.floor(streakCount / answersPerRay)));

    useEffect(() => {
      resolvedRef.current = false;
      drawingRef.current = false;
      startRef.current = null;
      setTrail(null);
      setResult(null);
      setRemaining(durationMs);
      remainingRef.current = durationMs;
      setPaused(document.hidden || !document.hasFocus());
      setWaitingForInitialCommand(isListening && canVoice);
    }, [task.id, durationMs, isListening, canVoice]); // Each generated task has a unique id; retries remount it after feedback.

    useEffect(() => () => window.clearTimeout(retryTimerRef.current), []);

    useEffect(() => {
      const pause = () => {
        drawingRef.current = false;
        startRef.current = null;
        setTrail(null);
        setPaused(true);
      };
      const resume = () => {
        if (!document.hidden && document.hasFocus()) setPaused(false);
      };
      const handleVisibilityChange = () => (document.hidden ? pause() : resume());
      document.addEventListener("visibilitychange", handleVisibilityChange);
      window.addEventListener("blur", pause);
      window.addEventListener("focus", resume);
      return () => {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
        window.removeEventListener("blur", pause);
        window.removeEventListener("focus", resume);
      };
    }, []);

    const retryAfterMistake = useCallback(() => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      drawingRef.current = false;
      startRef.current = null;
      setResult("miss");
      // SessionScreen intentionally remounts a task after an in-place error.
      // Report the error only after the child has seen the red trace; otherwise
      // that remount erases the feedback in the same render frame.
      retryTimerRef.current = window.setTimeout(() => {
        onMistake?.(task.conceptId, task.card?.id);
      }, 520);
    }, [onMistake, task.conceptId, task.card?.id]);

    useEffect(() => {
      if (unlimitedTime || paused || waitingForInitialCommand || resolvedRef.current) return undefined;
      const remainingAtStart = remainingRef.current;
      const startedAt = Date.now();
      const ticker = window.setInterval(() => {
        const next = Math.max(0, remainingAtStart - (Date.now() - startedAt));
        remainingRef.current = next;
        setRemaining(next);
        if (next === 0 && !resolvedRef.current) retryAfterMistake();
      }, 50);
      return () => window.clearInterval(ticker);
    }, [unlimitedTime, paused, waitingForInitialCommand, task.id, retryAfterMistake]);

    const speakWithSynthesis = useCallback((releaseTimer) => {
      if (!canSpeak) {
        releaseTimer();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(command);
      utterance.lang = "ru-RU";
      utterance.onend = releaseTimer;
      utterance.onerror = releaseTimer;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        releaseTimer();
      }
    }, [canSpeak, command]);

    // Listening commands are recorded in the same voice as the dictation;
    // browser speech is only the fallback when the recording cannot play.
    const speakRequestRef = useRef(0);
    // Any finished command starts the answer timer: a replay pressed during
    // the first command supersedes it and must not leave the timer stuck.
    const speakCommand = useCallback(() => {
      const request = ++speakRequestRef.current;
      const releaseTimer = () => setWaitingForInitialCommand(false);
      if (!canPlayRecording) {
        speakWithSynthesis(releaseTimer);
        return;
      }
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      Promise.resolve(playTopicFiles(topicId, ["audio/navigator/" + navigatorDirection + ".mp3"]))
        .catch(() => false)
        .then((played) => {
          if (request !== speakRequestRef.current) return;
          if (played) releaseTimer();
          else speakWithSynthesis(releaseTimer);
        });
    }, [canPlayRecording, playTopicFiles, topicId, navigatorDirection, speakWithSynthesis]);

    useEffect(() => {
      if (!isListening) {
        setWaitingForInitialCommand(false);
        return undefined;
      }
      if (!canVoice) {
        setWaitingForInitialCommand(false);
        return undefined;
      }
      setWaitingForInitialCommand(true);
      const timer = window.setTimeout(() => speakCommand(), 120);
      return () => {
        window.clearTimeout(timer);
        speakRequestRef.current += 1;
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      };
    }, [isListening, canVoice, task.id, speakCommand]);

    function localPoint(event) {
      const svg = svgRef.current;
      if (!svg) return null;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const local = point.matrixTransform(ctm.inverse());
      return { x: Math.max(0, Math.min(gridSize, local.x)), y: Math.max(0, Math.min(gridSize, local.y)) };
    }

    function resolve(correct) {
      if (paused || resolvedRef.current) return;
      if (!correct) {
        retryAfterMistake();
        return;
      }
      resolvedRef.current = true;
      setResult("good");
      window.setTimeout(() => onCorrect?.(task.conceptId, task.card?.id), 420);
    }

    function startGesture(event) {
      if (paused || resolvedRef.current) return;
      event.preventDefault();
      const point = localPoint(event);
      if (!point) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      drawingRef.current = true;
      startRef.current = point;
      setTrail([point, point]);
    }

    function moveGesture(event) {
      if (paused || !drawingRef.current || resolvedRef.current) return;
      event.preventDefault();
      const point = localPoint(event);
      if (!point || !startRef.current) return;
      setTrail([startRef.current, point]);
    }

    function finishGesture(event) {
      if (paused || !drawingRef.current || resolvedRef.current || !startRef.current) return;
      drawingRef.current = false;
      if (event.currentTarget?.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      const end = localPoint(event);
      const start = startRef.current;
      if (!end) return resolve(false);
      const move = { x: end.x - start.x, y: end.y - start.y };
      const moveLength = Math.hypot(move.x, move.y);
      const startDistance = Math.hypot(start.x - inputStart.x, start.y - inputStart.y);
      const directionCosine = moveLength ? (move.x * expected.x + move.y * expected.y) / (moveLength * Math.hypot(expected.x, expected.y)) : -1;
      const endDistance = Math.hypot(end.x - routeEnd.x, end.y - routeEnd.y);
      const correct = isGridRoute
        ? startDistance <= .72 && moveLength >= Math.max(.8, cells * .62) && directionCosine >= .8 && endDistance <= .72
        : startDistance <= 1.2 && moveLength >= 1.45 && directionCosine >= .68;
      resolve(correct);
    }

    const arrows = navigatorDirections(sessionParams).map((key) => {
      const item = DIRECTION[key];
      const start = { x: 6 + item.col * 1.75, y: 6 + item.row * 1.75 };
      const end = { x: 6 + item.col * 4.65, y: 6 + item.row * 4.65 };
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      const unit = { x: (end.x - start.x) / length, y: (end.y - start.y) / length };
      const side = { x: -unit.y, y: unit.x };
      const headBase = { x: end.x - unit.x * 0.92, y: end.y - unit.y * 0.92 };
      const shaftHalf = 0.31;
      const outerLeft = { x: headBase.x + side.x * 0.66, y: headBase.y + side.y * 0.66 };
      const innerLeft = { x: headBase.x + side.x * shaftHalf, y: headBase.y + side.y * shaftHalf };
      const tailLeft = { x: start.x + side.x * shaftHalf, y: start.y + side.y * shaftHalf };
      const tailRight = { x: start.x - side.x * shaftHalf, y: start.y - side.y * shaftHalf };
      const innerRight = { x: headBase.x - side.x * shaftHalf, y: headBase.y - side.y * shaftHalf };
      const outerRight = { x: headBase.x - side.x * 0.66, y: headBase.y - side.y * 0.66 };
      // A single filled outline keeps the broad, rounded mockup arrow intact.
      // Unlike an SVG marker, this silhouette is supported by every deck host.
      const arrowPath = [
        `M ${tailLeft.x} ${tailLeft.y}`,
        `L ${innerLeft.x} ${innerLeft.y}`,
        `L ${outerLeft.x} ${outerLeft.y}`,
        `L ${end.x} ${end.y}`,
        `L ${outerRight.x} ${outerRight.y}`,
        `L ${innerRight.x} ${innerRight.y}`,
        `L ${tailRight.x} ${tailRight.y}`,
        "Z",
      ].join(" ");
      return h("g", { key, className: `navigator__route navigator__route--${key}${showHint && key === task.direction ? " navigator__route--hint" : ""}` },
        h("path", { className: "navigator__arrow", d: arrowPath }),
        h("circle", { className: "navigator__dash", r: "0.105" },
          h("animateMotion", { path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`, dur: "1.25s", repeatCount: "indefinite" }),
        ),
      );
    });

    const trailPath = trail ? `M ${trail[0].x} ${trail[0].y} L ${trail[1].x} ${trail[1].y}` : null;
    const routeGrid = [];
    if (isGridRoute) {
      for (let index = 0; index <= gridSize; index += 1) {
        routeGrid.push(h("line", { key: `vertical-${index}`, x1: index, y1: 0, x2: index, y2: gridSize }));
        routeGrid.push(h("line", { key: `horizontal-${index}`, x1: 0, y1: index, x2: gridSize, y2: index }));
        for (let row = 0; row <= gridSize; row += 1) {
          routeGrid.push(h("circle", { key: `node-${index}-${row}`, cx: index, cy: row, r: ".055" }));
        }
      }
    }
    const timerState = paused
      ? " navigator__timer--paused"
      : waitingForInitialCommand
      ? " navigator__timer--waiting"
      : remaining <= 1500
      ? " navigator__timer--urgent"
      : remaining / durationMs <= .4
        ? " navigator__timer--warning"
        : "";
    return h("section", { className: `navigator${isGridRoute ? " navigator--grid-route" : ""}${paused ? " navigator--paused" : ""} navigator--target-${task.direction}${result ? ` navigator--${result}` : ""}`, "aria-label": "Навигатор" },
      h("div", { className: "navigator__instruction" },
        h("div", { className: "navigator__star", style: { "--navigator-star-fill": `${filledRays * 72}deg` }, "aria-label": `Серия: ${Math.min(streakCount, streakTarget)} из ${streakTarget}` }, "★"),
        h("div", { className: "navigator__command" }, usesAuditoryPrompt
          ? h("button", { type: "button", className: "navigator__listen", onClick: () => speakCommand(), "aria-label": "Повторить направление" }, "🔊 Послушай ещё раз")
          : command,
        ),
        isListening && !canVoice
          ? h("p", { className: "navigator__audio-fallback", role: "status" }, "Озвучка недоступна — команда показана текстом")
          : null,
      ),
      !unlimitedTime ? h("div", { className: `navigator__timer${timerState}`, "aria-label": waitingForInitialCommand ? "Сначала послушайте команду" : "Время на ответ" },
        h("div", { className: "navigator__timer-track" }, h("i", { style: { transform: `scaleX(${remaining / durationMs})` } })),
        h("svg", { className: "navigator__timer-clock", viewBox: "0 0 24 24", "aria-hidden": "true" },
          h("circle", { cx: "12", cy: "12", r: "8.5" }),
          h("path", { d: "M12 7.3v5.1l3.5 2" }),
        ),
      ) : null,
      showHint ? h("p", { className: "navigator__hint", role: "status" }, isGridRoute
        ? "Подсказка: проведи по подсвеченному маршруту"
        : "Подсказка: найди подсвеченную стрелку",
      ) : null,
      canAddDiagonals ? h("p", { className: "navigator__mastery", role: "status" }, "Пять верных ответов — можно добавить диагонали в настройках") : null,
      h("div", { className: "navigator__board" },
        h("svg", { ref: svgRef, viewBox: `0 0 ${gridSize} ${gridSize}`, className: "navigator__svg", onPointerDown: startGesture, onPointerMove: moveGesture, onPointerUp: finishGesture, onPointerCancel: finishGesture },
          isGridRoute ? h("g", { className: "navigator__grid" }, routeGrid) : arrows,
          showHint && isGridRoute ? h("line", { className: "navigator__route-hint", x1: inputStart.x, y1: inputStart.y, x2: routeEnd.x, y2: routeEnd.y }) : null,
          h("circle", { className: "navigator__input-start", cx: inputStart.x, cy: inputStart.y, r: isGridRoute ? "0.22" : "0.3" },
            isGridRoute ? h("animate", { attributeName: "r", values: ".22;.34;.22", dur: "1.1s", repeatCount: "indefinite" }) : null,
          ),
          trailPath ? h("path", { className: "navigator__trail", d: trailPath }) : null,
        ),
        paused ? h("div", { className: "navigator__pause-overlay", role: "status" }, "Пауза") : null,
      ),
    );
  }

  function NavigatorLearningArrow({ direction }) {
    const vector = DIRECTION[direction] ?? DIRECTION.up;
    const magnitude = Math.hypot(vector.col, vector.row);
    const unit = { x: vector.col / magnitude, y: vector.row / magnitude };
    const side = { x: -unit.y, y: unit.x };
    const start = { x: 5 - unit.x * 3.1, y: 5 - unit.y * 3.1 };
    const end = { x: 5 + unit.x * 3.1, y: 5 + unit.y * 3.1 };
    const headBase = { x: end.x - unit.x * 1.45, y: end.y - unit.y * 1.45 };
    const shaftHalf = .48;
    const d = [
      `M ${start.x + side.x * shaftHalf} ${start.y + side.y * shaftHalf}`,
      `L ${headBase.x + side.x * shaftHalf} ${headBase.y + side.y * shaftHalf}`,
      `L ${headBase.x + side.x * 1.18} ${headBase.y + side.y * 1.18}`,
      `L ${end.x} ${end.y}`,
      `L ${headBase.x - side.x * 1.18} ${headBase.y - side.y * 1.18}`,
      `L ${headBase.x - side.x * shaftHalf} ${headBase.y - side.y * shaftHalf}`,
      `L ${start.x - side.x * shaftHalf} ${start.y - side.y * shaftHalf}`,
      "Z",
    ].join(" ");
    return h("svg", { className: "navigator-learning__arrow", viewBox: "0 0 10 10", "aria-hidden": "true" }, h("path", { d }));
  }

  function NavigatorLearningCards({ sessionParams }) {
    const directions = navigatorDirections(sessionParams);
    // A flash-card run is a short, predictable learning path. It must not
    // inherit the random first task from the practice drill.
    const [index, setIndex] = useState(0);
    const direction = directions[index];
    return h("section", { className: "navigator-learning", "aria-label": "Обучалка направлений" },
      h("div", { className: "navigator-learning__eyebrow" }, "Запоминай направление"),
      h("button", {
        type: "button",
        className: "navigator-learning__card navigator-learning__card--tap",
        onClick: () => setIndex((current) => (current + 1) % directions.length),
        "aria-label": `Направление: ${NAVIGATOR_LABEL[direction]}. Нажми, чтобы увидеть следующую карточку`,
      },
        h(NavigatorLearningArrow, { direction }),
        h("div", { className: "navigator-learning__word" }, NAVIGATOR_LABEL[direction]),
        h("div", { className: "navigator-learning__tap-hint" }, "Нажми на карточку — дальше"),
      ),
      h("div", { className: "navigator-learning__dots", "aria-hidden": "true" }, directions.map((item, dotIndex) => h("i", { key: item, className: dotIndex === index ? "is-active" : "" }))),
      h("p", { className: "navigator-learning__next-step" }, "Когда запомнишь — выбери вариант «Выбери слово» или «Выбери стрелку»."),
    );
  }

  function learningChoices(direction, taskId, directions) {
    const index = Math.max(0, directions.indexOf(direction));
    const choices = directions.length === 4
      ? [...directions]
      : [
        direction,
        directions[(index + 1) % directions.length],
        directions[(index + 3) % directions.length],
        directions[(index + 5) % directions.length],
      ];
    const seed = String(taskId ?? direction).split("").reduce((sum, character) => sum + character.charCodeAt(0), 0);
    const offset = seed % choices.length;
    return [...choices.slice(offset), ...choices.slice(0, offset)];
  }

  function NavigatorLearningChoiceTask({ task, onCorrect, onMistake, sessionParams, taskRetry = 0 }) {
    const exercise = sessionParams?.learningExercise === "choose_arrow" ? "choose_arrow" : "choose_word";
    const direction = task?.direction ?? "up";
    const directions = navigatorDirections(sessionParams);
    const choices = useMemo(() => learningChoices(direction, task?.id, directions), [direction, task?.id, directions]);
    const [answer, setAnswer] = useState(null);
    const resolvedRef = useRef(false);
    const feedbackTimerRef = useRef(null);

    useEffect(() => () => window.clearTimeout(feedbackTimerRef.current), []);

    useEffect(() => {
      resolvedRef.current = false;
      setAnswer(null);
    }, [task?.id, exercise]);

    function choose(choice) {
      if (resolvedRef.current) return;
      const correct = choice === direction;
      setAnswer({ choice, correct });
      if (correct) {
        resolvedRef.current = true;
        feedbackTimerRef.current = window.setTimeout(() => onCorrect?.(task?.conceptId, task?.card?.id), 450);
        return;
      }
      // As above, keep the wrong answer visible before SessionScreen remounts
      // this task to start its retry and record the strict-stars reset.
      feedbackTimerRef.current = window.setTimeout(() => {
        setAnswer(null);
        onMistake?.(task?.conceptId, task?.card?.id);
      }, 650);
    }

    const isWordChoice = exercise === "choose_word";
    const showHint = taskRetry > 0;
    return h("section", { className: "navigator-learning", "aria-label": isWordChoice ? "Выбери слово к стрелке" : "Выбери стрелку к слову" },
      h("div", { className: "navigator-learning__eyebrow" }, isWordChoice ? "Куда показывает стрелка?" : "Найди нужную стрелку"),
      h("div", { className: "navigator-learning__card navigator-learning__card--quiz" },
        isWordChoice
          ? h(NavigatorLearningArrow, { direction })
          : h("div", { className: "navigator-learning__word" }, NAVIGATOR_LABEL[direction]),
      ),
      h("div", { className: `navigator-learning__choices${isWordChoice ? "" : " navigator-learning__choices--arrows"}` }, choices.map((choice) => {
        const state = answer?.choice === choice ? (answer.correct ? " is-correct" : " is-wrong") : "";
        return h("button", {
          key: choice,
          type: "button",
          className: `navigator-learning__choice${state}${showHint && choice === direction ? " is-hinted" : ""}`,
          disabled: Boolean(answer),
          onClick: () => choose(choice),
        }, isWordChoice ? NAVIGATOR_LABEL[choice] : DIRECTION[choice].arrow);
      })),
      showHint ? h("div", { className: "navigator-learning__hint", role: "status" }, "Подсказка: правильный ответ подсвечен") : null,
      answer ? h("div", { className: `navigator-learning__feedback${answer.correct ? " is-correct" : " is-wrong"}`, "aria-live": "polite" }, answer.correct ? "Верно!" : "Попробуй ещё раз") : null,
    );
  }

  function NavigatorLearningTask(props) {
    return props.sessionParams?.learningExercise === "cards" || !props.sessionParams?.learningExercise
      ? h(NavigatorLearningCards, props)
      : h(NavigatorLearningChoiceTask, props);
  }

  function NavigatorTask(props) {
    return props.mode?.id === "navigator_learning"
      ? h(NavigatorLearningTask, props)
      : h(NavigatorPracticeTask, props);
  }
  function GridTask({ task, mode, onCorrect, onMistake, onAdvance }) {
    const svgRef = useRef(null);
    const drawingRef = useRef(false);
    const [drawnPaths, setDrawnPaths] = useState([]);
    const [showHint, setShowHint] = useState(false);
    const [hintUsed, setHintUsed] = useState(false);
    const [result, setResult] = useState(null); // { percent, complete } | null
    const [resolved, setResolved] = useState(false);
    const shape = task.card ?? task;
    const columns = Number(shape.columns ?? 10);
    const rows = Number(shape.rows ?? 8);
    const axisCol = Number(shape.axisCol ?? 5);
    const sourcePaths = shape.sourcePaths || EMPTY_PATHS;
    const sourceDots = shape.sourceDots || EMPTY_DOTS;
    const sourceCircles = shape.sourceCircles || EMPTY_CIRCLES;
    const fixedPaths = shape.fixedPaths || EMPTY_PATHS;
    const fixedDots = shape.fixedDots || EMPTY_DOTS;
    const fixedCircles = shape.fixedCircles || EMPTY_CIRCLES;
    const isRepeat = shape.taskKind === "repeat";
    // A repeat is two separate workspaces, not two halves around an axis.
    // Keep a narrow visual gutter so it cannot be mistaken for symmetry.
    const repeatGap = isRepeat ? 1.5 : 0;
    const workOrigin = isRepeat ? axisCol + repeatGap : axisCol;
    const canvasColumns = columns + repeatGap;
    const targetPaths = useMemo(() => {
      const reflected = isRepeat ? translatePaths(sourcePaths, workOrigin) : mirrorPaths(sourcePaths, axisCol);
      return isRepeat ? reflected : omitSelfMirroredSegments(reflected, axisCol);
    }, [sourcePaths, axisCol, workOrigin, isRepeat]);
    const targetDots = useMemo(() => {
      const reflected = isRepeat ? translateDots(sourceDots, workOrigin) : mirrorDots(sourceDots, axisCol);
      return isRepeat ? reflected : reflected.filter((point) => !isOnMirrorAxis(point, axisCol));
    }, [sourceDots, axisCol, workOrigin, isRepeat]);
    const targetCircles = useMemo(() => {
      const reflected = isRepeat ? translateCircles(sourceCircles, workOrigin) : mirrorCircles(sourceCircles, axisCol);
      return isRepeat ? reflected : reflected.filter((circle) => !isOnMirrorAxis(circle, axisCol));
    }, [sourceCircles, axisCol, workOrigin, isRepeat]);
    // Fixed elements are authored in the sample coordinate space, then shown
    // immediately in the child's panel. They complete the picture (for
    // example, a mouse's nose and whiskers), but are intentionally absent
    // from targetSegments and the coverage check below.
    const fixedTargetPaths = useMemo(
      () => isRepeat ? translatePaths(fixedPaths, workOrigin) : mirrorPaths(fixedPaths, axisCol),
      [fixedPaths, axisCol, workOrigin, isRepeat],
    );
    const fixedTargetDots = useMemo(
      () => isRepeat ? translateDots(fixedDots, workOrigin) : mirrorDots(fixedDots, axisCol),
      [fixedDots, axisCol, workOrigin, isRepeat],
    );
    const fixedTargetCircles = useMemo(
      () => isRepeat ? translateCircles(fixedCircles, workOrigin) : mirrorCircles(fixedCircles, axisCol),
      [fixedCircles, axisCol, workOrigin, isRepeat],
    );
    const targetSegments = useMemo(() => pathsToSegments(targetPaths), [targetPaths]);
    const hintPoints = useMemo(() => [...targetPaths.flat(), ...targetDots, ...targetCircles], [targetPaths, targetDots, targetCircles]);

    function pointFromEvent(event) {
      const svg = svgRef.current;
      if (!svg) return null;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const local = point.matrixTransform(ctm.inverse());
      if (local.x < -0.45 || local.x > canvasColumns + 0.45 || local.y < -0.45 || local.y > rows + 0.45) return null;
      // The model on the left is deliberately inert in "Repeat". Drawing
      // can only begin in the clearly marked workspace on the right.
      if (isRepeat && local.x < workOrigin - 0.35) return null;
      return {
        // In repeat mode the work panel is shifted to the right by the visual
        // gutter, so its last column sits beyond the original card width.
        col: Math.max(0, Math.min(canvasColumns, local.x)),
        row: Math.max(0, Math.min(rows, local.y)),
      };
    }

    function startDrawing(event) {
      if (resolved) return;
      event.preventDefault();
      const point = pointFromEvent(event);
      if (!point) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      drawingRef.current = true;
      setResult(null);
      setDrawnPaths((paths) => [...paths, [point]]);
    }

    function continueDrawing(event) {
      if (!drawingRef.current || resolved) return;
      event.preventDefault();
      const point = pointFromEvent(event);
      if (!point) return;
      setDrawnPaths((paths) => {
        const current = paths.at(-1);
        const previous = current?.at(-1);
        // Skip points that barely moved - keeps the stroke smooth without flooding
        // the array with near-duplicate samples every pointermove.
        if (previous && distance(previous, point) < 0.03) return paths;
        return [...paths.slice(0, -1), [...current, point]];
      });
    }

    function stopDrawing(event) {
      if (!drawingRef.current) return;
      drawingRef.current = false;
      if (event?.currentTarget?.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    }

    // `keep` turns the strokes into the ones that stay: the last one gone
    // («Отменить») or none left («Очистить»).
    function removeStrokes(keep) {
      drawingRef.current = false;
      setDrawnPaths(keep);
      setResult(null);
    }

    function checkDrawing() {
      if (resolved) return;
      const coverage = evaluateCoverage(drawnPaths, targetSegments, targetDots, targetCircles, COVERAGE_TOLERANCE, HORIZONTAL_SHIFT_TOLERANCE);
      const percent = coverage.total > 0 ? Math.round((coverage.covered / coverage.total) * 100) : 0;
      if (coverage.complete) {
        setResolved(true);
        setResult({
          percent: 100,
          complete: true,
          coveredIndexes: coverage.coveredIndexes,
          coveredDotIndexes: coverage.coveredDotIndexes,
          coveredCircleIndexes: coverage.coveredCircleIndexes,
        });
        // A card solved with the hint showing still counts as done for the
        // child, but shouldn't earn a star - skip onCorrect (which drives the
        // streak/reward count) and just move on ourselves instead.
        if (hintUsed) setTimeout(() => onAdvance?.(), 1200);
        else onCorrect?.(task.conceptId, shape.id);
        return;
      }
      onMistake?.(task.conceptId, shape.id);
      setResult({
        percent,
        covered: coverage.covered,
        total: coverage.total,
        complete: false,
        coveredIndexes: coverage.coveredIndexes,
        coveredDotIndexes: coverage.coveredDotIndexes,
        coveredCircleIndexes: coverage.coveredCircleIndexes,
      });
    }

    const gridLines = [];
    const paper = [];
    const addGrid = (origin, width, keyPrefix) => {
      paper.push(h("rect", { key: `${keyPrefix}-paper`, className: "symmetry-draw__paper", x: origin - 0.4, y: -0.4, width: width + 0.8, height: rows + 0.8 }));
      for (let col = 0; col <= width; col += 1) gridLines.push(h("line", { key: `${keyPrefix}-v-${col}`, className: "symmetry-draw__line", x1: origin + col, y1: 0, x2: origin + col, y2: rows }));
      for (let row = 0; row <= rows; row += 1) gridLines.push(h("line", { key: `${keyPrefix}-h-${row}`, className: "symmetry-draw__line", x1: origin, y1: row, x2: origin + width, y2: row }));
    };
    if (isRepeat) {
      addGrid(0, axisCol, "sample");
      addGrid(workOrigin, axisCol, "work");
    } else {
      addGrid(0, columns, "grid");
    }

    const instruction = mode?.ui?.instruction ?? "Дорисуй вторую половину фигуры";
    // Start-point support scales with the figure's level: a starter figure
    // marks where every contour begins, a reinforce figure only the first one,
    // and a challenge figure none - finding the anchor is part of that skill.
    // Each mark appears twice, in the sample and in the work panel, so the
    // child pairs "this corner here" with "that dot there" instead of guessing.
    const repeatStarts = useMemo(() => {
      if (!isRepeat || shape.difficulty === "challenge") return [];
      const firstOnly = [sourcePaths[0]?.[0] ?? sourceDots[0] ?? sourceCircles[0]];
      const candidates = shape.difficulty === "starter" && sourcePaths.length ? sourcePaths.map((path) => path[0]) : firstOnly;
      const seen = new Set();
      return candidates.filter((point) => {
        if (!point) return false;
        const key = `${point.col}:${point.row}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).map((point) => ({ sample: { col: point.col, row: point.row }, work: { col: point.col + workOrigin, row: point.row } }));
    }, [isRepeat, shape.difficulty, sourcePaths, sourceDots, sourceCircles, workOrigin]);
    const coveredSegments = new Set(result?.coveredIndexes ?? []);
    const coveredDots = new Set(result?.coveredDotIndexes ?? []);
    const coveredCircles = new Set(result?.coveredCircleIndexes ?? []);

    const viewWidth = canvasColumns + 0.8;
    const viewHeight = rows + 0.8;

    return h("section", { className: `symmetry-draw${isRepeat ? " symmetry-draw--repeat" : ""}`, style: { "--sd-aspect": viewWidth / viewHeight }, "aria-label": `${shape.label ?? "Фигура"}. ${instruction}` },
      // Same fit-to-stage sizing as the dictation canvas: CSS derives the
      // sheet's width from the stage's height and this aspect ratio.
      h("div", { className: "symmetry-draw__stage" },
      h("div", { className: "symmetry-draw__canvas" },
        h("svg", {
          ref: svgRef,
          className: "symmetry-draw__grid",
          viewBox: `-0.4 -0.4 ${viewWidth} ${viewHeight}`,
          onPointerDown: startDrawing,
          onPointerMove: continueDrawing,
          onPointerUp: stopDrawing,
          onPointerCancel: stopDrawing,
        },
          paper,
          gridLines,
          !isRepeat ? [
                h("line", { key: "axis", className: "symmetry-draw__mirror-line", x1: axisCol, y1: 0.15, x2: axisCol, y2: rows - 0.15 }),
                h("path", { key: "chev-top", className: "symmetry-draw__mirror-chevron", d: `M ${axisCol - 0.22} 0.55 L ${axisCol} 0.1 L ${axisCol + 0.22} 0.55 Z` }),
                h("path", { key: "chev-bottom", className: "symmetry-draw__mirror-chevron", d: `M ${axisCol - 0.22} ${rows - 0.55} L ${axisCol} ${rows - 0.1} L ${axisCol + 0.22} ${rows - 0.55} Z` }),
              ] : null,
          sourcePaths.map((path, index) => h("path", { key: `source-${index}`, className: "symmetry-draw__source", d: pathToD(path) })),
          sourceDots.map((point, index) => h("circle", { key: `source-dot-${index}`, className: "symmetry-draw__source-dot", cx: point.col, cy: point.row, r: "0.05" })),
          sourceCircles.map((circle, index) => h("circle", { key: `source-circle-${index}`, className: "symmetry-draw__source-circle", cx: circle.col, cy: circle.row, r: circle.diameter / 2 })),
          fixedPaths.map((path, index) => h("path", { key: `fixed-source-${index}`, className: "symmetry-draw__fixed-source", d: pathToD(path) })),
          fixedDots.map((point, index) => h("circle", { key: `fixed-source-dot-${index}`, className: "symmetry-draw__fixed-source-dot", cx: point.col, cy: point.row, r: "0.06" })),
          fixedCircles.map((circle, index) => h("circle", { key: `fixed-source-circle-${index}`, className: "symmetry-draw__fixed-source-circle", cx: circle.col, cy: circle.row, r: circle.diameter / 2 })),
          fixedTargetPaths.map((path, index) => h("path", { key: `fixed-target-${index}`, className: "symmetry-draw__fixed-target", d: pathToD(path) })),
          fixedTargetDots.map((point, index) => h("circle", { key: `fixed-target-dot-${index}`, className: "symmetry-draw__fixed-target-dot", cx: point.col, cy: point.row, r: "0.06" })),
          fixedTargetCircles.map((circle, index) => h("circle", { key: `fixed-target-circle-${index}`, className: "symmetry-draw__fixed-target-circle", cx: circle.col, cy: circle.row, r: circle.diameter / 2 })),
          // Only the first start in the work panel pulses - that is where to put
          // the pencil. Every other mark (and the whole sample) stays still.
          repeatStarts.map(({ sample, work }, index) => h("g", { key: `repeat-start-${index}`, "aria-hidden": "true" },
            h("g", { className: "symmetry-draw__repeat-start symmetry-draw__repeat-start--sample" },
              h("circle", { cx: sample.col, cy: sample.row, r: ".23" }),
              h("circle", { cx: sample.col, cy: sample.row, r: ".11" }),
            ),
            h("g", { className: "symmetry-draw__repeat-start" },
              h("circle", { cx: work.col, cy: work.row, r: ".23" }),
              h("circle", { cx: work.col, cy: work.row, r: ".11" },
                index === 0 ? h("animate", { attributeName: "r", values: ".11;.17;.11", dur: "1.15s", repeatCount: "indefinite" }) : null,
              ),
            ),
          )),
          drawnPaths.map((path, index) => path.length > 1 ? h("path", { key: `drawn-glow-${index}`, className: "symmetry-draw__stroke-glow", d: pathToD(path) }) : null),
          drawnPaths.map((path, index) => path.length > 1 ? h("path", { key: `drawn-${index}`, className: "symmetry-draw__stroke", d: pathToD(path) }) : null),
          drawnPaths.map((path, index) => path.length === 1 ? h("circle", { key: `drawn-dot-${index}`, className: "symmetry-draw__stroke-dot", cx: path[0].col, cy: path[0].row, r: "0.11" }) : null),
          result ? targetSegments.map((segment, index) => h("line", {
            key: `feedback-${index}`,
            className: `symmetry-draw__answer-feedback symmetry-draw__answer-feedback--${coveredSegments.has(index) ? "covered" : "missed"}`,
            x1: segment.a.col, y1: segment.a.row, x2: segment.b.col, y2: segment.b.row,
          })) : null,
          result ? targetDots.map((point, index) => h("circle", {
            key: `dot-feedback-${index}`,
            className: `symmetry-draw__answer-feedback-dot symmetry-draw__answer-feedback-dot--${coveredDots.has(index) ? "covered" : "missed"}`,
            cx: point.col, cy: point.row, r: "0.12",
          })) : null,
          result ? targetCircles.map((circle, index) => h("circle", {
            key: `circle-feedback-${index}`,
            className: `symmetry-draw__answer-feedback symmetry-draw__answer-feedback--${coveredCircles.has(index) ? "covered" : "missed"}`,
            cx: circle.col, cy: circle.row, r: circle.diameter / 2,
          })) : null,
          showHint ? targetPaths.map((path, index) => h("path", { key: `hint-line-${index}`, className: "symmetry-draw__hint-line", d: pathToD(path) })) : null,
          showHint ? targetCircles.map((circle, index) => h("circle", { key: `hint-circle-${index}`, className: "symmetry-draw__hint-circle", cx: circle.col, cy: circle.row, r: circle.diameter / 2 })) : null,
          showHint ? hintPoints.map((point, index) => h("circle", { key: `hint-point-${index}`, className: "symmetry-draw__hint-point", cx: point.col, cy: point.row, r: "0.17" })) : null,
        ),
      ),
      ),
      h("div", { className: "symmetry-draw__controls" },
        h("button", { type: "button", className: "symmetry-draw__button", onClick: () => removeStrokes((paths) => paths.slice(0, -1)), disabled: !drawnPaths.length || resolved, "aria-label": "Отменить последнюю линию" }, "Отменить"),
        h("button", { type: "button", className: "symmetry-draw__button", onClick: () => removeStrokes(() => []), disabled: !drawnPaths.length || resolved }, "Очистить"),
        h("button", { type: "button", className: `symmetry-draw__button symmetry-draw__button--hint${showHint ? " symmetry-draw__button--hint-on" : ""}`, onClick: () => { setShowHint((shown) => !shown); setHintUsed(true); }, disabled: resolved }, showHint ? "Скрыть" : "Подсказка"),
        h("button", { type: "button", className: "symmetry-draw__button symmetry-draw__button--primary", onClick: checkDrawing, disabled: resolved }, "Готово"),
      ),
      // An unfinished drawing is a checkpoint, not a failure: a warm "try"
      // banner that counts what already matches and points at the orange
      // dashes on the grid (the parts still missing), instead of a red "0%".
      h("div", { className: "symmetry-draw__result-wrap" },
        result
          ? h("div", { className: `symmetry-draw__result${result.complete ? " symmetry-draw__result--good" : " symmetry-draw__result--try"}`, "aria-live": "polite" },
              result.complete
                ? h("span", { className: "symmetry-draw__result-percent" }, "Совпало!")
                : h("span", { className: "symmetry-draw__result-percent" }, `${result.covered} из ${result.total}`),
              h("span", { className: "symmetry-draw__result-text" }, result.complete
                ? "Отличная работа."
                : result.covered > 0 ? "уже совпало. Дорисуй оранжевый пунктир." : "Пока не совпало. Дорисуй по оранжевому пунктиру."),
            )
          : null,
      ),
    );
  }

  window.__MirocardRenderer = function SymmetryDrawRenderer(props) {
    const isDictationLike = props.task?.type === "graphic_dictation" || props.task?.type === "coordinate_dictation";
    if (props.task?.type === "coordinates") return h(CoordinatePracticeTask, props);
    if (props.task?.type === "navigator") return h(NavigatorTask, props);
    return isDictationLike ? h(DictationTask, props) : h(GridTask, props);
  };
})();
