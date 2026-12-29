// Gesture-matching math for DictationTask in tools/symmetry_draw/renderer.js.
// Duplicated inline in renderer.js (raw browser script inside the topic ZIP,
// no bundler pass, no imports) — keep both copies in sync
// (gesture_match.test.mjs compares them).

export function distance(p, q) {
  return Math.hypot(p.col - q.col, p.row - q.row);
}

// How far from the active point a line may begin, in cells. On a big figure a
// cell is smaller than a fingertip, so the reach is a fingertip (24 px), not
// a share of the cell; never more than one whole cell.
export function startReach(cellPx) {
  return Math.min(1, Math.max(0.55, 24 / (cellPx || 44)));
}

// A touch that never left its own spot: a tap, a resting palm, a jitter.
// Not an attempt to draw, so it is neither right nor wrong.
export function isIdleTouch(points) {
  return points.every((point) => distance(point, points[0]) < 0.5);
}

// The grid point a line from `start` ends on when the finger is at `point`.
// Dictated lines run only along the 8 directions, so with `straight` a finger
// that drifts sideways still draws the straight line it is following. The
// preview shows exactly this point - what the child sees is what is judged.
export function snapLineEnd(start, point, { minCol = 0, minRow = 0, columns, rows, straight }) {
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
export function isCorrectMove(points, start, end, options) {
  if (points.length < 2 || distance(points[0], start) > startReach(options.cellPx)) return false;
  const snapped = snapLineEnd(start, points.at(-1), options);
  return snapped.col === end.col && snapped.row === end.row;
}

// A tap (or short jitter) landing on the target, regardless of where it
// started - lets a child pick the next point directly instead of dragging a
// line all the way to it. Every recorded point must stay near `end`, which
// is what tells a genuine tap apart from a drag that merely passes near the
// target on its way through.
export function isCorrectTap(points, end, tolerance = 0.55) {
  if (!points.length) return false;
  return points.every((point) => distance(point, end) <= tolerance);
}
