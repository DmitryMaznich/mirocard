export const LINE_OPERATIONS_MODE = "line_operations";
export const lineOperationDot = "center";

export const lineTicks = [17, 39, 61, 83];
const nodes = Object.fromEntries(lineTicks.flatMap((x, column) =>
  lineTicks.map((y, row) => [String(column) + row, [x, y]]),
));
Object.assign(nodes, {
  upperLeft: [28, 28], up: [50, 28], upperRight: [72, 28],
  left: [28, 50], center: [50, 50], right: [72, 50],
  lowerLeft: [28, 72], down: [50, 72], lowerRight: [72, 72],
  triangleTop: [50, 24], triangleRight: [72.5, 63], triangleLeft: [27.5, 63],
});

// A node is its column followed by its row. Each step is one cell wide or high.
const centerSquare = ["11", "21", "22", "12", "11"];
const leftToBottomStep = ["01", "11", "12", "22", "23"];
const topToRightStep = ["10", "11", "21", "22", "32"];

const gridExamples = {
  plus: [
    {
      first: [["01", "11", "21"], ["12", "22", "32"]],
      second: [["10", "11", "12"], ["20", "21", "22", "23"]],
    },
    {
      first: [["01", "11", "10"], ["32", "22", "23"]],
      second: [["20", "21", "31"], ["02", "12"]],
    },
    {
      first: [centerSquare],
      second: [["01", "11", "21", "20"], ["32", "22", "23"]],
    },
    {
      first: [leftToBottomStep],
      second: [topToRightStep],
    },
  ],
  minus: [
    {
      first: [["10", "11", "12", "13"], ["20", "21", "22", "23"]],
      second: [["10", "11"], ["21", "22", "23"]],
    },
    {
      first: [leftToBottomStep, topToRightStep],
      second: [topToRightStep],
    },
    {
      first: [centerSquare, ["01", "11", "10"], ["31", "21", "20"], ["32", "22"]],
      second: [centerSquare],
    },
    {
      first: [["01", "11", "21", "31"], ["02", "12", "22", "32"], ["10", "11", "12", "13"]],
      second: [["01", "11", "10"], ["12", "22", "32"]],
    },
  ],
};

const horizontal = ["left", "center", "right"];
const vertical = ["up", "center", "down"];
const descending = ["upperLeft", "center", "lowerRight"];
const ascending = ["lowerLeft", "center", "upperRight"];
const triangle = ["triangleTop", "triangleRight", "triangleLeft", "triangleTop"];
const cornerTriangles = [["00", "11", "10"], ["30", "21", "20"], ["03", "12", "13"], ["33", "22", "23"]];
const diagonalsAndBars = [["00", "11", "21", "30"], ["03", "12", "22", "33"]];
const insetStems = [["10", "11"], ["20", "21"], ["12", "13"], ["22", "23"]];
const longDiagonal = ["10", "21", "32"];
const centralElbow = ["11", "12", "22"];

const examples = {
  plus: [
    ...gridExamples.plus,
    { first: [horizontal], second: [vertical], showGrid: false },
    { first: [descending], second: [ascending], showGrid: false },
    { first: [descending, ascending], second: [horizontal, vertical], showGrid: false },
    {
      first: [["01", "11", "10"], ["32", "22", "23"]],
      second: [["20", "21", "31"], ["02", "12", "13"]],
    },
    { first: cornerTriangles, second: [centerSquare] },
    {
      first: [["00", "11", "01"], ["03", "12", "02"]],
      second: [["30", "21", "31"], ["33", "22", "32"]],
    },
    {
      first: [["00", "11", "12", "03"], ["30", "21", "22", "33"]],
      second: [["10", "11", "21", "20"], ["13", "12", "22", "23"]],
    },
  ],
  minus: [
    ...gridExamples.minus,
    { first: [triangle, [lineOperationDot]], second: [triangle], showGrid: false },
    { first: [descending, ascending, horizontal, vertical], second: [descending, ascending], showGrid: false },
    { first: [...diagonalsAndBars, ...insetStems], second: insetStems },
    {
      first: [longDiagonal, centralElbow, ["00", "11", "01"], ["20", "21", "31"], ["33", "22", "23"]],
      second: [longDiagonal, centralElbow],
    },
  ],
};

// Mix both operations in short, unequal runs so the sign stays informative.
const mixedOrder = [
  "plus", "minus", "plus", "plus", "minus", "minus", "plus", "minus",
  "minus", "plus", "minus", "plus", "plus", "minus", "minus", "plus",
  "plus", "minus", "plus", "minus", "minus", "plus", "minus", "plus",
];

const edgeKey = (a, b) => a < b ? a + "-" + b : b + "-" + a;
const marks = (paths) => paths.flatMap((path) => path.length === 1
  ? path
  : path.slice(1).map((node, i) => edgeKey(path[i], node)));

export function lineExamplePoints(path) {
  // Saved sessions can still contain the triangle drawn with the X's endpoints.
  const currentPath = path.join(",") === "up,lowerRight,lowerLeft,up" ? triangle : path;
  return currentPath.map((node) => nodes[node]);
}

function rotateNode(node, turns) {
  let [x, y] = [...node].map(Number);
  for (let turn = 0; turn < turns; turn += 1) [x, y] = [3 - y, x];
  return String(x) + y;
}

function lineOperationTarget(first, second, operation) {
  const firstMarks = marks(first);
  const secondMarks = new Set(marks(second));
  return [...new Set(operation === "plus"
    ? [...firstMarks, ...secondMarks]
    : firstMarks.filter((mark) => !secondMarks.has(mark)))];
}

export function generateLineOperationTasks(selection, card) {
  if (!card) return [];
  const positions = { plus: 0, minus: 0 };
  const order = selection === "mixed" ? mixedOrder : mixedOrder.slice(0, 16);
  return order.map((mixedOperation) => {
    const operation = selection === "mixed" ? mixedOperation : selection === "minus" ? "minus" : "plus";
    const bank = examples[operation];
    const position = positions[operation]++;
    const gridBank = gridExamples[operation];
    const extra = position - bank.length;
    const base = bank[position] ?? gridBank[extra % gridBank.length];
    const turns = extra < 0 ? 0 : 1 + Math.floor(extra / gridBank.length);
    const rotate = (paths) => turns ? paths.map((path) => path.map((node) => rotateNode(node, turns))) : paths;
    const first = rotate(base.first);
    const second = rotate(base.second);
    return {
      type: LINE_OPERATIONS_MODE,
      conceptId: card.conceptId,
      card,
      operation,
      first,
      second,
      showGrid: base.showGrid,
      target: lineOperationTarget(first, second, operation),
    };
  });
}

function distanceToSegment([x, y], [left, top], [right, bottom]) {
  const dx = right - left;
  const dy = bottom - top;
  const t = Math.max(0, Math.min(1, ((x - left) * dx + (y - top) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - left - t * dx, y - top - t * dy);
}

function nearbyNode([x, y], candidates) {
  let closest = null;
  for (const node of candidates) {
    const [nx, ny] = nodes[node];
    const distance = Math.hypot(x - nx, y - ny);
    if (distance <= 8.5 && (!closest || distance < closest.distance)) closest = { node, distance };
  }
  return closest;
}

export function isLineOperationDotTap(points, target) {
  return target.has(lineOperationDot) && points.length > 0 &&
    points.every((point) => nearbyNode(point, [lineOperationDot]));
}

// Pointer events can skip the intersection between two consecutive edges.
function interpolate(points) {
  const samples = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const [x, y] = points[i - 1];
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const intervals = Math.ceil(Math.hypot(dx, dy) / 2.5);
    for (let step = 1; step <= intervals; step += 1) {
      samples.push([x + dx * step / intervals, y + dy * step / intervals]);
    }
  }
  return samples;
}

export function evaluateLineOperationStroke(points, target) {
  if (!points.length) return { kind: "idle" };
  const [x0, y0] = points[0];
  if (points.every(([x, y]) => Math.hypot(x - x0, y - y0) < 10)) return { kind: "idle" };
  const candidates = new Set([...target].filter((mark) => mark !== lineOperationDot).flatMap((edge) => edge.split("-")));
  if (!nearbyNode(points[0], candidates) || !nearbyNode(points.at(-1), candidates)) return { kind: "incorrect" };

  const samples = interpolate(points);
  const visits = [];
  samples.forEach((point, index) => {
    const hit = nearbyNode(point, candidates);
    if (!hit) return;
    const last = visits.at(-1);
    if (last?.node !== hit.node) visits.push({ ...hit, index });
    else if (hit.distance < last.distance) Object.assign(last, hit, { index });
  });

  const found = new Set();
  for (let i = 1; i < visits.length; i += 1) {
    const from = visits[i - 1];
    const to = visits[i];
    const edge = edgeKey(from.node, to.node);
    if (!target.has(edge) || found.has(edge)) return { kind: "incorrect" };
    const startIndex = i === 1 ? 0 : from.index;
    const endIndex = i === visits.length - 1 ? samples.length - 1 : to.index;
    const section = samples.slice(startIndex, endIndex + 1);
    if (section.some((point) => distanceToSegment(point, nodes[from.node], nodes[to.node]) > 9)) {
      return { kind: "incorrect" };
    }
    found.add(edge);
  }
  return found.size ? { kind: "correct", edges: [...found] } : { kind: "incorrect" };
}
