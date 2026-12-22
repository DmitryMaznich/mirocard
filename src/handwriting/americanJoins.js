import { anchorPos, cubicSegs, pointAtPos, subPathD } from "./letterParts.js";
import { samplePath, transformPathD } from "./pathGeometry.js";
import { AMERICAN_PAIR_ADVANCES } from "./americanPairAdvances.js";

// Zaner-Bloser writes the undercurve between letters once. The leading part of an
// oval is retraced from its left edge up to its usual start before writing the oval.
const OVAL_ENTRY = { a: 1.35, c: 1.24, d: 1.25, g: 1.25, o: 1.39, q: 1.29 };
const CHECKSTROKE = "bvw";
const TALL_LEAD = "bfhklt";
const JOINING_CAPITALS = "ACEHJKMNRUYZ";
const MARKED_LOWERCASE = "ijtx";
// Clearances in x-heights, fitted to the capital and first lowercase in the
// Zaner-Bloser word samples.
const CAPITAL_CLEARANCE = {
  B: 0.40, D: 0.59, F: 0.71, G: 0.47, I: 0.14, L: 0.64,
  O: 0.48, P: 0.59, S: 0.55, T: 0.30, W: 0.50,
};
const CAPITAL_PAIR_CLEARANCE = {
  Bo: 0.50, Da: 0.555, Ge: 0.59, La: 0.56, Le: 0.31, Pa: 0.70, Pe: 0.715,
  Sa: 0.417, Se: 0.456, So: 0.48, Sy: 0.362, Th: 0.325,
};
const FREE_E_ADVANCES = { eo: 2.902, et: 0.958, ex: 1.293 };
const LOOP_E_ADVANCES = { eb: 1.079, et: 0.924 };
const L_LOOP_E_ADVANCES = { ei: 0.932, ew: 0.920, ex: 1.258 };
const M_LOOP_E_ADVANCES = { em: 1.267, en: 1.265 };
// Small advances measured between neighboring letter bodies in the workbook.
const PAIR_ADVANCE = { ex: 0.085 };
// Position on the incoming path, then run and control lengths in x-heights.
// These rises start at the foot and continue into the next letter in one curve.
const FOOT_JOINS = {
  an: [0.97, 1.383, 0.41, 0.49],
  dr: [0.945, 1.346, 0.58, 0.075],
  ri: [0.945, 1.30, 0.55, 0.09],
  ia: [1.37, 1.255, 0.42, 0.13],
  ak: [1.01, 1.284, 0.48, 0.14],
  ko: [1.37, 1.255, 0.42, 0.22],
  ta: [1.37, 1.30, 0.49, 0.075],
  ph: [1.05, 1.65, 0.80, 0.25],
  hi: [0.945, 1.30, 0.55, 0.09],
  ar: [0.945, 1.346, 0.58, 0.075],
  er: [0.945, 1.485, 0.60, 0.09],
  rr: [0.945, 1.319, 0.58, 0.075],
  ro: [1.37, 1.25, 0.45, 0.135],
  ea: [1.37, 1.50, 0.65, 0.08],
  Rh: [0.95, 1.445, 0.65, 0.04, 4.55],
  ho: [1.37, 1.255, 0.48, 0.05],
  st: [0.99, 1.696, 0.83, 0.49],
  tr: [0.945, 1.346, 0.80, 0.04],
  ap: [0.945, 1.337, 0.43, 0.53],
  pa: [1.37, 1.762, 1.14, 0.23],
  en: [0.97, 1.50, 0.51, 0.42],
  ev: [0.97, 1.50, 0.51, 0.42],
  el: [1.067, 1.576, 0.644, 0.11],
  et: [1.15, 1.52, 0.56, 0.13],
  ep: [0.945, 1.485, 0.63, 0.13],
};
// Entry position and glyph advance, followed by the two handle lengths in
// x-heights and the downward departure angle in radians.
const OVAL_JOINS = {
  a: [1.365, 1.652, 0.327, 0.312, 0.649],
  b: [0.893, -0.404, 0.212, 0.216, 0.482],
  c: [1.112, 1.302, 0.318, 0.312, 0.305],
  d: [1.158, 1.638, 0.207, 0.425, 0.745],
  f: [1.098, -0.393, 0.319, 0.312, 0.586],
  g: [1.259, 1.625, 0.238, 0.223, 0.660],
  i: [0.980, -0.484, 0.314, 0.311, 0.518],
  j: [0.873, -0.527, 0.208, 0.211, 0.316],
  k: [1.086, -0.424, 0.302, 0.470, 0.388],
  l: [1.080, -0.402, 0.309, 0.311, 0.556],
  m: [0.748, -0.225, 0.219, 0.221, 0.285],
  n: [0.748, -0.223, 0.219, 0.221, 0.285],
  p: [0.994, -0.500, 0.287, 0.460, 0.406],
  r: [0.939, -0.497, 0.309, 0.310, 0.628],
  s: [0.895, -0.015, 0.309, 0.308, 0.798],
  t: [1.554, -0.492, 0.311, 0.469, 0.484],
  u: [0.973, -0.500, 0.319, 0.311, 0.580],
  v: [0.747, -0.232, 0.219, 0.221, 0.285],
  w: [0.978, -0.495, 0.311, 0.310, 0.508],
  x: [0.732, -0.229, 0.222, 0.221, 0.286],
  y: [0.731, -0.262, 0.222, 0.221, 0.285],
};
// Where a rising exit meets o's leading oval. The measured advance fixes the
// position of the oval, and these settings shape the approaching stroke.
const APPROACH_TO_O = {
  c: [1.589, 0.471, 0.268, 0.04],
  d: [1.286, 0.458, 0.265, 0.001],
  g: [1.186, 0.348, 0.24, 0.058],
  h: [1.490, 0.336, 0.23, 0.018],
  j: [1.251, 0.35, 0.236, 0.025],
  l: [1.491, 0.341, 0.234, 0.022],
  m: [1.388, 0.362, 0.218, 0.018],
  n: [1.307, 0.35, 0.232, 0.66],
  p: [1.612, 0.547, 0.368, 0.101],
  s: [1.603, 0.524, 0.352, 0.176],
  t: [1.493, 0.341, 0.231, 0.06],
  u: [1.483, 0.345, 0.232, 0.088],
};
// Continue the rise from the preceding foot into the next letter's opening
// curve. The measured glyph advance fixes its position independently.
const I_TO_ROUNDED_TOP = [1.002, 0.393, 0.425];
const I_TO_DESCENDING_OVAL = [1.133, 0.394, 0.499];
const I_TO_UPPER_LOOP = [1.121, 0.397, 0.433];
const BASELINE_RISES = {
  Co: [1.53, 0.539, 0.336, 0],
  Cy: [1.01, 0.469, 0.23, 0.378],
  Eq: [1.468, 0.534, 0.318, 0.001],
  Ra: [1.529, 0.541, 0.574, 0],
  ab: [1.002, 0.435, 0.278],
  ac: [1.042, 0.438, 0.388, 0.235],
  af: [0.918, 0.417, 0.282],
  ah: [1.009, 0.442, 0.272],
  al: [0.995, 0.435, 0.269, 0.028],
  ax: [1.009, 0.437, 0.441, 0.004],
  ay: [1, 0.429, 0.385],
  az: [1, 0.424, 0.378, 0.001],
  av: [1.013, 0.428, 0.417, 0.001],
  ca: [1.512, 0.507, 0.342, 0.072],
  ci: [0.997, 0.49, 0.303, 0.065],
  ct: [1.43, 0.479, 0.315, 0.084],
  da: [1.353, 0.42, 0.316, 0],
  dm: [1, 0.395, 0.398, 0],
  dn: [1.001, 0.41, 0.374],
  ds: [0.841, 0.587, 0.371, 0],
  dy: [0.993, 0.399, 0.411, 0],
  ed: [1.369, 0.49, 0.335],
  eo: [1.53, 0.529, 0.326],
  eq: [1.278, 0.498, 0.324, 0],
  eu: [0.979, 0.482, 0.308, 0.026],
  ew: [0.973, 0.502, 0.312],
  ex: [0.793, 0.534, 0.293, 0.036],
  fa: [1.493, 0.532, 0.324, 0.062],
  ff: [0.917, 0.455, 0.288, 0.099],
  ga: [1.189, 0.386, 0.242, 0.065],
  gi: [0.82, 0.312, 0.418],
  gt: [0.93, 0.309, 0.469],
  gy: [0.869, 0.462, 0.201, 0.38],
  ib: [1.154, 0.401, 0.434],
  ic: [1.063, 0.446, 0.48],
  id: [1.13, 0.387, 0.535],
  if: [0.963, 0.373, 0.41],
  ig: I_TO_DESCENDING_OVAL,
  ih: I_TO_UPPER_LOOP,
  ik: [1.325, 0.415, 0.444],
  il: I_TO_UPPER_LOOP,
  im: I_TO_ROUNDED_TOP,
  in: I_TO_ROUNDED_TOP,
  io: [1.171, 0.497, 0.374],
  iq: I_TO_DESCENDING_OVAL,
  iv: I_TO_ROUNDED_TOP,
  ix: [1, 0.405, 0.395],
  iy: I_TO_ROUNDED_TOP,
  iz: I_TO_ROUNDED_TOP,
  ju: [0.83, 0.21, 0.479],
  ll: [1.035, 0.31, 0.53],
  lv: [1.02, 0.408, 0.416],
  mn: [1.001, 0.366, 0.402],
  na: [1.265, 0.387, 0.307, 0.002],
  nc: [1.055, 0.372, 0.386],
  nd: [1.40, 0.33, 0.07],
  ng: [1.099, 0.345, 0.338],
  ni: [0.999, 0.38, 0.199, 0.204],
  nn: [1.018, 0.338, 0.381],
  nt: [1.43, 0.451, 0.239, 0.152],
  nv: [1.02, 0.335, 0.405],
  pm: [1.018, 0.479, 0.375, 0.203],
  pr: [0.94, 0.541, 0.344, 0.233],
  pu: [0.986, 0.575, 0.343, 0.244],
  rb: [1.453, 0.423, 0.282, 0.005],
  rg: [1.218, 0.331, 0.256],
  ry: [0.999, 0.38, 0.402],
  sk: [1.031, 0.486, 0.278, 0.26],
  sq: [1.323, 0.621, 0.371, 0.151],
  sy: [0.891, 0.469, 0.344, 0.174],
  tb: [1.003, 0.44, 0.271, 0.003],
  th: [1.023, 0.449, 0.274],
  ty: [1, 0.438, 0.409, 0.004],
  uf: [0.928, 0.427, 0.275, 0.002],
  um: [1.006, 0.438, 0.382],
  un: [1, 0.433, 0.403, 0.015],
  ur: [0.942, 0.498, 0.308, 0.009],
  ux: [1.011, 0.44, 0.439, 0.021],
  xa: [1.37, 0.67, 0.09],
  xc: [1.12, 0.617, 0.344],
  xi: [0.997, 0.50, 0.314, 0.039],
  xu: [0.979, 0.48, 0.31, 0.034],
  ya: [1.255, 0.433, 0.283, 0.009],
  yd: [1.05, 0.488, 0.294],
  ym: [0.78, 0.471, 0.277, 0.38],
  yp: [0.84, 0.212, 0.485, 0],
  zy: [0.924, 0.459, 0.198, 0.342],
};
// Entry point, dip depth and arrival handle, followed by optional dip width
// and the three handles controlling the departure and the flat turn.
const CHECKSTROKE_JOINS = {
  ba: [1.073, 0.217, 0.161, 0.645, 0.341, 0.159, 0.102],
  bl: [1.375, 0.171, 0.116, 0.526, 0.259, 0.11, 0.269],
  br: [0.994, 0.257, 0.17],
  bu: [0.997, 0.257, 0.14],
  va: [1.123, 0.219, 0.085, 0.585, 0.292, 0.185, 0.139],
  vi: [0.989, 0.235, 0.086, 0.488, 0.296, 0.219, 0.136],
  wa: [1.101, 0.227, 0.113, 0.587, 0.296, 0.23, 0.14],
  wh: [1, 0.19, 0.11],
  wi: [0.997, 0.257, 0.14],
  wr: [0.994, 0.257, 0.17],
};

export function americanMarkFollowsWord(label, strokeIndex) {
  return strokeIndex === 1 && label.length === 1 && MARKED_LOWERCASE.includes(label);
}

const difference = (a, b) => [a[0] - b[0], a[1] - b[1]];
const unit = ([x, y]) => {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
};
const point = (p) => p.map(n => n.toFixed(3)).join(" ");

function tangent(d, { seg, t }) {
  const P = cubicSegs(d)[seg];
  const a = difference(P[1], P[0]);
  const b = difference(P[2], P[1]);
  const c = difference(P[3], P[2]);
  return unit(a.map((x, i) => (1 - t) ** 2 * x + 2 * t * (1 - t) * b[i] + t ** 2 * c[i]));
}

// Sample the ink at each height. Descenders can go under empty space, but
// the two letter bodies must remain clear even when a splice moves sideways.
function profile(paths, step, left) {
  const edge = new Map();
  const pick = left ? Math.min : Math.max;
  for (const d of paths) {
    for (const [x, y] of samplePath(d, 24)) {
      const row = Math.round(y / step);
      edge.set(row, pick(x, edge.get(row) ?? x));
    }
  }
  return edge;
}

function clearShift(rightEdge, leftEdge, gap) {
  let shift = -Infinity;
  for (const [row, x] of leftEdge) {
    const near = Math.max(rightEdge.get(row - 1) ?? -Infinity, rightEdge.get(row) ?? -Infinity, rightEdge.get(row + 1) ?? -Infinity);
    shift = Math.max(shift, near - x + gap);
  }
  return shift;
}

export function americanCapitalShift(previous, previousLabel, next, label, height) {
  if (!previous || !/^[A-Z]$/.test(previousLabel) || !/^[a-z]$/.test(label)) return null;
  // As in the printed Dakota and The, the lowercase begins under the capital's
  // overhang. Use the nearest contours at the same height to leave room for the lift.
  const step = height / 32;
  const rightEdge = profile(previous.map(stroke => stroke.d), step, false);
  const leftEdge = profile(next.strokes.map(({ d }) => label === "o" ? ovalBody(d) : d), step, true);
  const gap = CAPITAL_PAIR_CLEARANCE[previousLabel + label] ?? CAPITAL_CLEARANCE[previousLabel] ?? 0.26;
  const dx = clearShift(rightEdge, leftEdge, gap * height);
  return Number.isFinite(dx) ? dx : null;
}

const dot = ([x, y], [a, b]) => x * a + y * b;
const offset = (p, t, length) => [p[0] + t[0] * length, p[1] + t[1] * length];

function chooseJoin(exits, entries, height, high, measuredShift) {
  let best = null;
  for (const exit of exits) for (const entry of entries) {
    const from = exit.point;
    const rise = from[1] - entry.point[1];
    const hint = unit([exit.dir[0] + entry.dir[0], exit.dir[1] + entry.dir[1]]);
    // Match the slopes first. As in the Slovene joins, move the following
    // letter to the tangent's meeting point if the ink clearance allows it.
    const suggested = -rise * hint[0] / (hint[1] || 1);
    const run = Math.max((high ? 0.065 : 0.10) * height, Math.abs(rise) * 0.32,
      Math.min(suggested, Math.abs(rise) * 1.65 + height * 0.10));
    const gap = measuredShift == null ? 0.12 : 0.07;
    const inkShift = clearShift(exit.edge, entry.edge, gap * height);
    const dx = measuredShift == null
      ? Math.max(inkShift, from[0] + run - entry.point[0])
      : Math.max(inkShift, from[0] + Math.max(0.042 * height, Math.abs(rise) * 0.2) - entry.point[0], measuredShift);
    const end = [entry.point[0] + dx, entry.point[1]];
    const chord = difference(end, from);
    const length = Math.hypot(...chord);
    const direction = unit(chord);
    const score = 2 - dot(direction, exit.dir) - dot(direction, entry.dir)
      + (0.16 * length + (measuredShift == null ? 0 : 4 * (dx - measuredShift))) / height;
    if (!best || score < best.score) best = { exit, entry, end, dx, score };
  }
  return best;
}

// Older decks' o ends at the closure of its oval. Turn onto the upper exit
// there if the letter has no measured terminal checkstroke.
function joinedOvalExit(d, height) {
  const segments = cubicSegs(d);
  const [start, a, , end] = segments.at(-1);
  const to = { seg: segments.length - 1, t: 0 };
  const b = offset(end, [-1, 0.1], 0.045 * height);
  if (segments.length === 1) return `M ${point(start)} C ${point(a)} ${point(b)} ${point(end)}`;
  return `${subPathD(d, anchorPos(d, 0), to)} C ${point(a)} ${point(b)} ${point(end)}`;
}

// The current o has a five-cubic oval followed by two cubics for its terminal
// checkstroke. Earlier decks ended at the closure and have no tail to trim.
function ovalBody(d) {
  if (cubicSegs(d).length !== 7) return d;
  return subPathD(d, anchorPos(d, 0), anchorPos(d, 5));
}

// Turn at the closure so the connector can leave in the measured direction
// without a corner or a change to the rest of the oval.
function ovalExitInDirection(exit, direction, height) {
  const last = cubicSegs(exit).length - 1;
  const [, firstControl, , from] = cubicSegs(exit)[last];
  const before = offset(from, direction, -0.035 * height);
  return `${subPathD(exit, anchorPos(exit, 0), anchorPos(exit, last))} C ${point(firstControl)} ${point(before)} ${point(from)}`;
}

function retraceOval(path, to, dx) {
  const lead = subPathD(path, anchorPos(path, 0), to);
  return [...cubicSegs(transformPathD(lead, { translateX: dx }))].reverse()
    .map(([start, a, b]) => ` C ${point(b)} ${point(a)} ${point(start)}`).join("");
}

function joinFromFoot(exit, path, height, settings, oval, exitIndex, measuredShift) {
  const [at, run, departure, arrival, release = { seg: cubicSegs(exit).length - 2, t: 1 }] = settings;
  const foot = anchorPos(exit, release);
  const entryPos = anchorPos(path, at);
  const from = pointAtPos(exit, foot);
  const entry = pointAtPos(path, entryPos);
  const dx = measuredShift ?? from[0] + run * height - entry[0];
  const end = [entry[0] + dx, entry[1]];
  const c1 = offset(from, tangent(exit, foot), departure * height);
  const c2 = offset(end, tangent(path, entryPos), arrival * height * (oval ? 1 : -1));
  let connector = `M ${point(from)} C ${point(c1)} ${point(c2)} ${point(end)}`;
  if (oval) connector += retraceOval(path, entryPos, dx);
  return {
    dx, exitIndex, connector,
    exitD: subPathD(exit, anchorPos(exit, 0), foot),
    body: oval ? path : subPathD(path, entryPos, anchorPos(path, cubicSegs(path).length)),
  };
}

function joinBaselineRise(exit, path, height, [entry, departure, arrival, release], oval, dx, exitIndex) {
  const foot = release == null ? undefined : { seg: cubicSegs(exit).length - 1, t: release };
  return joinFromFoot(exit, path, height, [entry, 0, departure, arrival, foot], oval, exitIndex, dx);
}

function joinedOo(exit, path, height) {
  const exitPos = anchorPos(exit, 5);
  const entryPos = anchorPos(path, { seg: 1, t: 0.40 });
  const from = pointAtPos(exit, exitPos);
  const dx = pointAtPos(exit, anchorPos(exit, 0))[0] + 1.413 * height - pointAtPos(path, anchorPos(path, 0))[0];
  const entry = pointAtPos(path, entryPos);
  const end = [entry[0] + dx, entry[1]];
  const c1 = offset(from, tangent(exit, exitPos), 0.33 * height);
  const c2 = offset(end, tangent(path, entryPos), 0.29 * height);
  return { dx, exitIndex: 0, exitD: exit, body: path,
    connector: `M ${point(from)} C ${point(c1)} ${point(c2)} ${point(end)}${retraceOval(path, entryPos, dx)}` };
}

function eBody(apexY, height) {
  const bodyPoint = (x, y) => point([(1.163 + x) * height, apexY + y * height]);
  return `M ${bodyPoint(0, 0)} C ${bodyPoint(-0.072, 0)} ${bodyPoint(-0.124, 0.037)} ${bodyPoint(-0.228, 0.254)}`
    + ` C ${bodyPoint(-0.294, 0.386)} ${bodyPoint(-0.343, 0.497)} ${bodyPoint(-0.4, 0.615)}`
    + ` C ${bodyPoint(-0.43, 0.68)} ${bodyPoint(-0.459, 0.775)} ${bodyPoint(-0.459, 0.801)}`
    + ` C ${bodyPoint(-0.459, 0.901)} ${bodyPoint(-0.397, 0.925)} ${bodyPoint(-0.303, 0.925)}`
    + ` C ${bodyPoint(0.156, 0.925)} ${bodyPoint(0.776, 0.307)} ${bodyPoint(0.975, -0.013)}`;
}

// Workbook offsets from the preceding letter's exit through the rise into e.
const E_APPROACHES = {
  c: { span: 1.520, rise: 0.946, departure: 0.40, bendControl: [0.810, -0.167], bend: [1.046, -0.289], loopControl: [1.456, -0.501] },
  d: { span: 1.401, rise: 0.925, departure: 0.333, bendControl: [0.745, -0.145], bend: [1.002, -0.300], loopControl: [1.236, -0.442] },
  g: { span: 1.367, rise: 0.970, departure: 0.34, bendControl: [0.670, -0.160], bend: [1.025, -0.360], loopControl: [1.285, -0.506] },
  l: { span: 1.408, rise: 0.930, departure: 0.354, bendControl: [0.786, -0.167], bend: [1.012, -0.304], loopControl: [1.242, -0.445] },
  m: { span: 1.393, rise: 0.936, departure: 0.283, bendControl: [0.781, -0.183], bend: [0.975, -0.299], loopControl: [1.242, -0.459] },
  s: { span: 1.678, rise: 0.925, departure: 0.60, bendControl: [0.997, -0.148], bend: [1.294, -0.332], loopControl: [1.620, -0.534] },
  u: { span: 1.440, rise: 0.930, departure: 0.378, bendControl: [0.776, -0.150], bend: [1.022, -0.294], loopControl: [1.278, -0.444] },
  z: { span: 1.445, rise: 0.996, departure: 0.37, bendControl: [0.730, -0.170], bend: [1.090, -0.385], loopControl: [1.350, -0.539] },
};

// In ze the lower loop is wider and its return flattens at the baseline
// before rising to e. Keep the existing lead up to the top of z.
function zLoopBeforeE(exit, height) {
  const top = anchorPos(exit, cubicSegs(exit).length - 8);
  const apex = pointAtPos(exit, top);
  const at = (x, y) => point([apex[0] + x * height, apex[1] + y * height]);
  const lead = top.seg === 0 && top.t === 0 ? `M ${point(apex)}` : subPathD(exit, anchorPos(exit, 0), top);
  const crossing = at(-0.128, 0.995);
  return `${lead} C ${at(0.073, 0)} ${at(0.104, 0.035)} ${at(0.104, 0.105)}`
    + ` C ${at(0.104, 0.250)} ${at(-0.208, 0.671)} ${at(-0.429, 0.925)}`
    + ` C ${at(-0.391, 0.874)} ${at(-0.333, 0.825)} ${at(-0.258, 0.825)}`
    + ` C ${at(-0.176, 0.825)} ${at(-0.128, 0.880)} ${crossing}`
    + ` C ${at(-0.138, 1.468)} ${at(-0.594, 1.924)} ${at(-0.812, 1.924)}`
    + ` C ${at(-0.909, 1.924)} ${at(-0.962, 1.876)} ${at(-0.962, 1.753)}`
    + ` C ${at(-0.962, 1.455)} ${at(-0.423, 1.122)} ${crossing}`;
}

// The rise from the foot forms the right side of e's loop, then turns left
// at the top. Consecutive e's have a slightly broader approach.
function joinThroughE(exit, height, previousLabel) {
  const zLoop = previousLabel === "z" ? zLoopBeforeE(exit, height) : null;
  const source = zLoop ?? exit;
  const foot = anchorPos(source, { seg: cubicSegs(source).length - (zLoop ? 1 : 2), t: 1 });
  const from = pointAtPos(source, foot);
  const extra = { e: 0.105, p: 0.23 }[previousLabel] ?? 0;
  const { span, rise, departure, bendControl, bend, loopControl } = E_APPROACHES[previousLabel] ?? {
    span: 1.398 + extra, rise: 0.925, departure: 0.35,
    bendControl: [0.735 + 0.735 / 1.398 * extra, -0.151],
    bend: [0.975 + 0.975 / 1.398 * extra, -0.277],
    loopControl: [1.362 + 1.362 / 1.398 * extra, -0.469],
  };
  const at = (x, y) => [from[0] + x * height, from[1] + y * height];
  const apex = at(span, -rise);
  const p1 = offset(from, tangent(source, foot), departure * height);
  const connector = `M ${point(from)} C ${point(p1)} ${point(at(...bendControl))} ${point(at(...bend))}`
    + ` C ${point(at(...loopControl))} ${point(at(span + 0.120, 0.295 - rise))} ${point(at(span + 0.122, 0.146 - rise))}`
    + ` C ${point(at(span + 0.122, 0.056 - rise))} ${point(at(span + 0.066, -rise))} ${point(apex)}`;
  return { dx: apex[0] - 1.163 * height, exitIndex: 0, connector, body: eBody(apex[1], height),
    exitD: zLoop ?? subPathD(exit, anchorPos(exit, 0), foot) };
}

// In goes and Phoenix the pen turns down at o's closure, then levels out
// across the middle of e. Reorient only the last handle of the oval to
// follow that turn without a corner.
function joinOvalE(exit, height) {
  const from = pointAtPos(exit, anchorPos(exit, 5));
  const at = (x, y) => [from[0] + x * height, from[1] + y * height];
  const departure = [0.052, 0.133];
  const apex = at(1.008, -0.171);
  const connector = `M ${point(from)} C ${point(at(...departure))} ${point(at(0.182, 0.295))} ${point(at(0.711, 0.295))}`
    + ` C ${point(at(1.000, 0.295))} ${point(at(1.126, 0.133))} ${point(at(1.126, -0.030))}`
    + ` C ${point(at(1.126, -0.124))} ${point(at(1.062, -0.171))} ${point(apex)}`;
  const exitD = ovalExitInDirection(exit, unit(departure), height);
  return { dx: apex[0] - 1.163 * height, exitIndex: 0, connector, body: eBody(apex[1], height), exitD };
}

// From a checkstroke, the approach dips to the middle of e before curling
// up and left. The body below its apex is the same curve.
function joinHighE(exit, height, previousLabel) {
  const last = cubicSegs(exit).length - 1;
  const crownSegment = previousLabel === "v" || previousLabel === "w" ? last - 1 : last;
  const release = anchorPos(exit, { seg: crownSegment, t: 0.13 });
  const crown = pointAtPos(exit, anchorPos(exit, crownSegment));
  const from = pointAtPos(exit, release);
  const at = (x, y) => [crown[0] + x * height, crown[1] + y * height];
  const span = previousLabel === "w" ? 0.900 : 0.885;
  const apex = at(span, 0);
  const right = at(span + 0.119, 0.141);
  const p1 = offset(from, tangent(exit, release), 0.27 * height);
  const connector = `M ${point(from)} C ${point(p1)} ${point(at(0.19, 0.465))} ${point(at(0.55, 0.465))}`
    + ` C ${point(at(0.87, 0.465))} ${point(at(span + 0.119, 0.31))} ${point(right)}`
    + ` C ${point(at(span + 0.119, 0.047))} ${point(at(span + 0.068, 0))} ${point(apex)}`;
  return { dx: apex[0] - 1.163 * height, exitIndex: 0, connector, body: eBody(apex[1], height),
    exitD: subPathD(exit, anchorPos(exit, 0), release) };
}

// The long approach to s ends above its nearly vertical downcurve. Its lower
// hook is retraced back to the baseline before the final sweep.
function joinThroughS(exit, height, previousLabel, measuredShift) {
  const foot = anchorPos(exit, { seg: cubicSegs(exit).length - 2, t: 1 });
  const from = pointAtPos(exit, foot);
  const afterE = previousLabel === "e";
  const afterY = previousLabel === "y";
  const extra = afterE ? 0.15 : 0;
  const defaultSpan = 1.575 + extra;
  const dx = measuredShift ?? from[0] + (defaultSpan - 1.35) * height;
  const rise = afterY ? 0.978 : 0.925;
  const apex = [dx + 1.35 * height, from[1] - rise * height];
  const span = (apex[0] - from[0]) / height;
  const fromPoint = (x, y) => point([from[0] + x * height, from[1] + y * height]);
  const connect = fromPoint(span - 0.10, 0.092 - rise);
  const departure = (afterY ? 0.37 : afterE ? 0.70 : 0.745) * span / defaultSpan;
  const p1 = offset(from, tangent(exit, foot), departure * height);
  const connector = `M ${point(from)} C ${point(p1)} ${fromPoint(span - 0.445, 0.465 - rise)} ${connect}`;
  const at = (x, y) => point([apex[0] - dx + x * height, apex[1] + y * height]);
  const body = `M ${at(-0.1, 0.092)} C ${at(-0.064, 0.053)} ${at(-0.023, 0)} ${at(0, 0)}`
    + ` C ${at(0.010, 0.075)} ${at(0.007, 0.158)} ${at(0.004, 0.224)}`
    + ` C ${at(0.004, 0.58)} ${at(-0.18, 0.925)} ${at(-0.48, 0.925)}`
    + ` C ${at(-0.64, 0.925)} ${at(-0.727, 0.828)} ${at(-0.776, 0.747)}`
    + ` C ${at(-0.727, 0.828)} ${at(-0.64, 0.925)} ${at(-0.48, 0.925)}`
    + ` C ${at(0.20, 0.925)} ${at(0.76, 0.55)} ${at(1.13, -0.015)}`;
  return { dx, exitIndex: 0, connector, body, exitD: subPathD(exit, anchorPos(exit, 0), foot) };
}

function joinFromOval(exit, path, height, [at, advance, departure, arrival, angle], oval) {
  const release = anchorPos(exit, 5);
  const entryPos = anchorPos(path, at);
  const from = pointAtPos(exit, release);
  const entry = pointAtPos(path, entryPos);
  const dx = pointAtPos(exit, anchorPos(exit, 0))[0] + advance * height;
  const end = [entry[0] + dx, entry[1]];
  const direction = [Math.cos(angle), Math.sin(angle)];
  const c1 = offset(from, direction, departure * height);
  const c2 = offset(end, tangent(path, entryPos), arrival * height * (oval ? 1 : -1));
  let connector = `M ${point(from)} C ${point(c1)} ${point(c2)} ${point(end)}`;
  if (oval) connector += retraceOval(path, entryPos, dx);
  return { dx, exitIndex: 0, exitD: ovalExitInDirection(exit, direction, height),
    connector, body: oval ? path : subPathD(path, entryPos, anchorPos(path, cubicSegs(path).length)),
  };
}

function roundCheckstrokeCrest(exit, previousLabel, height) {
  const last = cubicSegs(exit).length - 1;
  const crownSeg = previousLabel === "b" ? last : last - 1;
  const crown = pointAtPos(exit, anchorPos(exit, crownSeg));
  const release = anchorPos(exit, { seg: crownSeg - 1, t: 0.966 });
  const turn = pointAtPos(exit, release);
  const from = [crown[0] + 0.025 * height, crown[1] + 0.018 * height];
  const down = unit([0.22, 0.976]);
  const upHandle = offset(turn, tangent(exit, release), 0.055 * height);
  const downHandle = offset(from, down, -0.034 * height);
  const exitD = `${subPathD(exit, anchorPos(exit, 0), release)} C ${point(upHandle)} ${point(downHandle)} ${point(from)}`;
  return { crown, from, down, exitD };
}

// A checkstroke drops early, levels out and then climbs into the next letter.
function joinCheckstroke(exit, path, previousLabel, height, dx, shape, oval) {
  const [entry, depth, arrival, dip = 0.37, departure = 0.16, dipIn = 0.24, dipOut = 0.24] = shape;
  const { crown, from, down, exitD } = roundCheckstrokeCrest(exit, previousLabel, height);
  const entryPos = anchorPos(path, entry);
  const [x, y] = pointAtPos(path, entryPos);
  const end = [x + dx, y];
  const low = [crown[0] + dip * height, crown[1] + depth * height];
  const c1 = offset(from, down, departure * height);
  const c2 = offset(end, tangent(path, entryPos), arrival * height * (oval ? 1 : -1));
  let connector = `M ${point(from)} C ${point(c1)} ${point(offset(low, [-1, 0], dipIn * height))} ${point(low)}`
    + ` C ${point(offset(low, [1, 0], dipOut * height))} ${point(c2)} ${point(end)}`;
  if (oval) connector += retraceOval(path, entryPos, dx);
  const body = oval ? path : subPathD(path, entryPos, anchorPos(path, cubicSegs(path).length));
  return { dx, exitIndex: 0, connector, body, exitD };
}

// In ws, the top join runs farther to the right, and s sweeps back diagonally
// to its hook. The nearly vertical s from a lower join would crowd w.
function joinWideCheckstrokeS(exit, previousLabel, height, dx) {
  const { crown, from, down, exitD } = roundCheckstrokeCrest(exit, previousLabel, height);
  const pointFromCrown = (x, y) => [crown[0] + x * height, crown[1] + y * height];
  const atCrown = (x, y) => point(pointFromCrown(x, y));
  const apex = pointFromCrown(1.557, -0.002);
  const entry = [-0.147, 0.084];
  const atS = (x, y) => point([apex[0] - dx + x * height, apex[1] + y * height]);
  const connector = `M ${point(from)} C ${point(offset(from, down, 0.21 * height))} ${atCrown(0.134, 0.331)} ${atCrown(0.581, 0.331)}`
    + ` C ${atCrown(0.887, 0.331)} ${atCrown(1.170, 0.246)} ${atCrown(1.410, 0.082)}`;
  const body = `M ${atS(...entry)} C ${atS(-0.100, 0.052)} ${atS(-0.023, 0)} ${atS(0, 0)}`
    + ` C ${atS(-0.027, 0.111)} ${atS(-0.147, 0.449)} ${atS(-0.317, 0.670)}`
    + ` C ${atS(-0.454, 0.850)} ${atS(-0.635, 0.925)} ${atS(-0.820, 0.925)}`
    + ` C ${atS(-0.970, 0.925)} ${atS(-1.049, 0.810)} ${atS(-1.049, 0.686)}`
    + ` C ${atS(-1.049, 0.810)} ${atS(-0.970, 0.925)} ${atS(-0.820, 0.925)}`
    + ` C ${atS(-0.247, 0.925)} ${atS(0.480, 0.617)} ${atS(0.793, -0.012)}`;
  return { dx, exitIndex: 0, connector, body, exitD };
}

// In Al, Alto and Alex the foot of A supplies the whole leading curve to l.
// Keep its flat origin and splice into the rising side of l's upper loop.
function joinedAl(exit, exitIndex, path, height) {
  const keepExit = anchorPos(exit, cubicSegs(exit).length - 1);
  const keepEntry = anchorPos(path, { seg: 1, t: 0.70 });
  const from = pointAtPos(exit, keepExit);
  const entry = pointAtPos(path, keepEntry);
  const atXHeight = pointAtPos(path, anchorPos(path, 1));
  const dx = from[0] + 1.31 * height - atXHeight[0];
  const end = [entry[0] + dx, entry[1]];
  const c1 = offset(from, tangent(exit, keepExit), 0.63 * height);
  const c2 = offset(end, tangent(path, keepEntry), -0.10 * height);
  return {
    dx, exitIndex,
    exitD: subPathD(exit, anchorPos(exit, 0), keepExit),
    connector: `M ${point(from)} C ${point(c1)} ${point(c2)} ${point(end)}`,
    body: subPathD(path, keepEntry, anchorPos(path, cubicSegs(path).length)),
  };
}

export function americanJoin(previous, previousLabel, next, label, height, previousOrigin, precedingLabel) {
  if (!previous || !/^[a-z]$/.test(label) || !/^[A-Za-z]$/.test(previousLabel)) return null;
  const capital = previousLabel === previousLabel.toUpperCase();
  if (capital && !JOINING_CAPITALS.includes(previousLabel)) return null;

  // f's long downstroke belongs to the letter, but the bars and dots of t/i/j and
  // the crossing of x are added after the word. H, K and R exit on stroke two.
  const exitIndex = capital ? previous.length - 1 : 0;
  const overcurve = previousLabel === "o";
  const original = previous[exitIndex].d;
  const path = next.strokes[0].d;
  const pair = previousLabel + label;
  // The full initial e, the inserted e loop and the wide s have distinct
  // leading points relative to their glyph origins.
  const afterM = precedingLabel === "m" ? M_LOOP_E_ADVANCES[pair] : undefined;
  const loopAdvance = (precedingLabel === "l" ? L_LOOP_E_ADVANCES[pair] : afterM) ?? LOOP_E_ADVANCES[pair];
  const usesEntry = FREE_E_ADVANCES[pair] != null || loopAdvance != null || pair === "se";
  const entryOffset = usesEntry ? (cubicSegs(original)[0][0][0] - previousOrigin) / height : NaN;
  const freeE = Math.abs(entryOffset) < 0.01 ? FREE_E_ADVANCES[pair] : null;
  const loopE = Math.abs(entryOffset - 1.163) < 0.003 ? loopAdvance : null;
  const measuredAdvance = freeE ?? loopE ?? AMERICAN_PAIR_ADVANCES[pair];
  const measuredShift = measuredAdvance != null && Number.isFinite(previousOrigin) ? previousOrigin + measuredAdvance * height : null;
  if (previousLabel === "A" && label === "l") return joinedAl(original, exitIndex, path, height);
  if (label === "e" && ("acdeghiklmprtuz".includes(previousLabel) || (pair === "se" && entryOffset > 1.43))) {
    return joinThroughE(original, height, previousLabel);
  }
  if (CHECKSTROKE.includes(previousLabel) && label === "e") return joinHighE(original, height, previousLabel);
  if ("bw".includes(previousLabel) && label === "s" && measuredShift != null) {
    return joinWideCheckstrokeS(original, previousLabel, height, measuredShift);
  }
  const upperJoin = CHECKSTROKE_JOINS[pair];
  if (upperJoin && measuredShift != null) {
    return joinCheckstroke(original, path, previousLabel, height, measuredShift, upperJoin, Boolean(OVAL_ENTRY[label]));
  }
  const baselineRise = BASELINE_RISES[previousLabel + label];
  if (baselineRise && measuredShift != null) {
    return joinBaselineRise(original, path, height, baselineRise, Boolean(OVAL_ENTRY[label]), measuredShift, exitIndex);
  }
  if (label === "o" && measuredShift != null && ovalBody(path) !== path) {
    if (CHECKSTROKE.includes(previousLabel)) {
      return joinCheckstroke(original, path, previousLabel, height, measuredShift, [1.26, 0.232, 0.28], true);
    }
    const approach = APPROACH_TO_O[previousLabel];
    if (approach) {
      const [entry, departure, arrival, release] = approach;
      const foot = { seg: cubicSegs(original).length - 1, t: release };
      return joinFromFoot(original, path, height, [entry, 0, departure, arrival, foot], true, exitIndex, measuredShift);
    }
  }
  if ("aeik".includes(previousLabel) && label === "s") return joinThroughS(original, height, previousLabel, pair === "as" ? measuredShift : null);
  if ("psy".includes(previousLabel) && label === "s" && measuredShift != null) {
    return joinThroughS(original, height, previousLabel, measuredShift);
  }
  const footJoin = FOOT_JOINS[previousLabel + label];
  if (footJoin) {
    const advance = pair === "et" || (afterM != null && loopE != null) ? measuredShift : null;
    return joinFromFoot(original, path, height, footJoin, Boolean(OVAL_ENTRY[label]), exitIndex, advance);
  }
  const trimmedOval = overcurve ? ovalBody(original) : original;
  if (trimmedOval !== original && label === "e") return joinOvalE(trimmedOval, height);
  if (trimmedOval !== original && label === "o" && ovalBody(path) !== path) return joinedOo(trimmedOval, path, height);
  if (trimmedOval !== original && OVAL_JOINS[label]) return joinFromOval(trimmedOval, path, height, OVAL_JOINS[label], Boolean(OVAL_ENTRY[label]));
  const exit = overcurve && trimmedOval === original ? joinedOvalExit(original, height) : trimmedOval;
  const last = cubicSegs(exit).length;
  const high = overcurve || CHECKSTROKE.includes(previousLabel);
  const step = height / 32;
  const exitRange = overcurve ? [1]
    : high ? [0, 0.15, 0.32, 0.47, 0.61, 0.78]
    : [0.08, 0.22, 0.37, 0.52, 0.67, 0.82];
  const exits = exitRange.map(t => {
    const pos = anchorPos(exit, { seg: last - 1, t });
    const body = subPathD(exit, anchorPos(exit, 0), pos);
    const edge = profile(previous.map((s, i) => i === exitIndex ? body : s.d), step, false);
    return { point: pointAtPos(exit, pos), dir: tangent(exit, pos), body, edge };
  });

  const oval = OVAL_ENTRY[label];
  const entryRange = oval ? [-0.22, -0.10, 0, 0.14, 0.28].map(delta => oval + delta)
    : high && label === "e" ? [1.35, 1.50, 1.64, 1.77, 1.87]
    : high && TALL_LEAD.includes(label) ? [0.84, 0.96, 1.05, 1.20, 1.36]
    : high ? [0.78, 0.90, 0.96, 0.997]
    : [0.25, 0.43, 0.60, 0.76, 0.91];
  const entries = entryRange.map(at => {
    const pos = anchorPos(path, at);
    const dir = tangent(path, pos);
    const body = oval ? path : subPathD(path, pos, anchorPos(path, cubicSegs(path).length));
    const edge = profile([label === "o" ? ovalBody(body) : body, ...next.strokes.slice(1).map(s => s.d)], step, true);
    return { pos, point: pointAtPos(path, pos), dir: oval ? [-dir[0], -dir[1]] : dir, body, edge };
  });

  const join = chooseJoin(exits, entries, height, high, measuredShift);
  const from = join.exit.point;
  const advance = measuredShift == null
    ? (trimmedOval !== original ? 0.42 : PAIR_ADVANCE[previousLabel + label] ?? 0) * height
    : 0;
  const dx = join.dx + advance;
  // When the workbook has no sample of this pair, keep the same-height
  // clearance and use the rise for the matching letter shape.
  if (baselineRise) return joinBaselineRise(original, path, height, baselineRise, Boolean(oval), dx, exitIndex);
  const end = [join.end[0] + advance, join.end[1]];
  const length = Math.hypot(...difference(end, from));
  const handle = measuredShift == null ? Math.min(length / 3, 0.22 * height) : Math.min(length * 0.40, 0.31 * height);
  // Both control handles follow the exact tangents. Keep them short enough that
  // a shallow rise or a checkstroke can't grow a second swell between letters.
  const highLoop = high && label === "e";
  const c1 = offset(from, join.exit.dir, handle);
  // From a high exit into e, the approach is the bar of e. A short arrival
  // handle prevents that bar from dropping well below the loop before rising.
  const c2 = offset(end, join.entry.dir, -handle * (highLoop ? 0.45 : 1));
  let connector = `M ${point(from)} C ${point(c1)} ${point(c2)} ${point(end)}`;
  if (oval) connector += retraceOval(path, join.entry.pos, dx);
  return { dx, exitIndex, exitD: join.exit.body, body: join.entry.body, connector };
}
