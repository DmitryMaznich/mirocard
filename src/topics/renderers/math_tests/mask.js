// «Листы по математике», block «Пример» (`expr`): the example drawn as a mask, top to bottom, like a
// column in a notebook (owner, 2026-11-30; the prototype is docs/mockups/math-tests-constructor-2026-11-30/).
// It replaces the separate kinds «Пример в одно действие», «Найди неизвестное», «Поставь знак», «Цепочка»
// and «Сравни…»: they are ready masks (MASK_PRESETS).
//
// A mask: { rows, seeks }
//   rows — a number first, then a sign and a number, and so on:
//     { t: "num", cells: [cell…] }  cells from the highest place to the units (1–4), a cell:
//       { k: "any" }            any digit; 0 never leads a number (and a one-place number is never 0)
//       { k: "all" }            «0–9»: any digit, the 0 too, even in front (305 = 300 + 0 + 5)
//       { k: "d", d, f }        the digit d; f "ge" / "le" makes it a bound (≥ d / ≤ d)
//       { k: "opt", lo?, hi? }  «или нет»: the highest place is there or not (7 and 47 on one sheet); when there,
//                               its digit is lo…hi (1…9 if not given)
//       { k: "r", lo, hi }      a digit from lo to hi — the editor's two-thumb bar (owner, 2026-12-12); the lead place
//                               of a longer number never 0, a one-place number may be 0 when lo is 0 (5 + 0, 7 − 7 = 0).
//                               The editor writes «any» / «d» when the span is exactly that; «all» and «d» with f are
//                               older masks, read as they always were
//       { k: "ln", row, at, rel } a link (owner, 2026-12-18): the digit follows the digit of another number of the
//                               mask — mask row `row`, place `at` counted from the units (0 = units, so a place
//                               added in front keeps it) — by `rel`: "eq" the same, "m1"/"m2" 1/2 less, "p1"/"p2"
//                               1/2 more, "to10" the two make 10. No chains: the source is never a link itself.
//                               An example where the rule can't hold (15: 1 − 1 = 0 in front) is not taken. Older code
//                               reads an unknown cell as «any» — a sheet with links stays a sheet without them
//     { t: "sign", s, rg }      s: "+" "−" "±" (an action, ± — either) or "=" "≶" (a relation, one per example);
//                               rg — «через десяток» of an action: "none" | "with" | "any"
//   seeks — indexes of the rows the child writes (windows). A number window keeps its cells: they are the
//   form of the answer, a filter the child doesn't see. A sign window stands alone; with «≶» the window is
//   always the relation sign.
// A number is never 0 unless its cells allow it on purpose (a fixed 0 in the units, or «0–9» everywhere).
import { makeRng } from "../addition_subtraction/worksheet/sections.js";
import { columnItem } from "./column.js";
import { translateUi } from "../../../shared/i18n/uiLanguage.js";

// relations: «=»; «≶» — the child puts > < or =; «>» «<» — the sign is given, the child writes a number that
// makes it true (7 > ☐: any smaller number counts)
export const REL = new Set(["=", "≶", ">", "<"]);
export const INEQ = new Set([">", "<"]);
export const ACT = new Set(["+", "−", "±"]);
export const MAX_PLACES = 4;
export const FORMS = ["line", "chain", "column"];
export const REGROUP = ["none", "with", "any"];

export const cAny = () => ({ k: "any" });
export const cAll = () => ({ k: "all" });
export const cOpt = (lo = 1, hi = 9) => (lo === 1 && hi === 9 ? { k: "opt" } : { k: "opt", lo, hi });
export const cRange = (lo, hi) => ({ k: "r", lo, hi });
export const cDig = (d, f = null) => ({ k: "d", d, f });
export const num = (...cells) => ({ t: "num", cells });
// a link's relation: "eq" the same, "to10" together they make 10, "p3" 3 more, "m3" 3 less (1…9; owner, 2026-12-18)
export const cLink = (row, at, rel = "eq") => ({ k: "ln", row, at, rel });
export function relParts(rel) {
  if (rel === "eq" || rel === "to10") return { op: rel, n: 0 };
  const x = /^([pm])([1-9])$/.exec(rel ?? "");
  return x ? { op: x[1] === "p" ? "+" : "−", n: Number(x[2]) } : null;
}
export const relOf = (op, n = 1) => (op === "+" ? `p${n}` : op === "−" ? `m${n}` : op);
export const isLinkRel = (rel) => relParts(rel) !== null;
// the digit a link asks for, given the source's digit; null when there is none (7 − 9 below 0, 10 − 0)
export function linkDigit(rel, d) {
  const r = relParts(rel);
  if (!r) return null;
  const v = r.op === "eq" ? d : r.op === "to10" ? 10 - d : r.op === "+" ? d + r.n : d - r.n;
  return Number.isInteger(v) && v >= 0 && v <= 9 ? v : null;
}
export const sign = (s, rg = "any") => ({ t: "sign", s, ...(ACT.has(s) ? { rg } : {}) });

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const digitsOf = (v) => String(Math.max(0, Math.floor(v))).length;

// ───────────── normalize ─────────────
function normCell(c, lead) {
  if (c?.k === "all") return cAll();
  if (c?.k === "ln" && Number.isInteger(c.row) && Number.isInteger(c.at) && c.at >= 0 && isLinkRel(c.rel)) return cLink(c.row, c.at, c.rel);
  const okD = (d) => Number.isInteger(d) && d >= 0 && d <= 9;
  if (c?.k === "opt" && lead) return okD(c.lo) && okD(c.hi) && c.lo >= 1 && c.lo <= c.hi ? cOpt(c.lo, c.hi) : cOpt();
  if (c?.k === "r" && okD(c.lo) && okD(c.hi) && c.lo <= c.hi) {
    const lo = lead ? Math.max(1, c.lo) : c.lo;
    return lo <= c.hi ? cRange(lo, c.hi) : cAny();
  }
  if (c?.k === "d" && Number.isInteger(c.d) && c.d >= 0 && c.d <= 9) return cDig(c.d, c.f === "ge" || c.f === "le" ? c.f : null);
  return cAny();
}
// ── coordinates (owner, 2026-12-18): numbers are lettered A, B, C … top down, places numbered 1, 2, 3 … from
// the units; adding a lead place or a number at the bottom renames nothing. «B2» — the tens of number B.
export function rowLetter(rows, row) {
  const n = rows.slice(0, row + 1).filter((r) => r.t === "num").length;
  return n ? String.fromCharCode(64 + n) : "?";
}
export const cellName = (rows, row, at) => `${rowLetter(rows, row)}${at + 1}`;
function rowOfLetter(rows, letter) {
  const want = letter.charCodeAt(0) - 64;
  let n = 0;
  for (let i = 0; i < rows.length; i++) if (rows[i].t === "num" && ++n === want) return i;
  return -1;
}
// a link as a formula's right side: «A2», «A2 + 1», «A2 − 3», «10 − A2»
export function linkFormula(rows, c) {
  const r = relParts(c.rel);
  const src = cellName(rows, c.row, c.at);
  if (!r || r.op === "eq") return src;
  return r.op === "to10" ? `10 − ${src}` : `${src} ${r.op} ${r.n}`;
}
// the right side typed by an adult → a link cell for the cell of row `i`, or { err, name }
export function parseFormula(text, rows, i) {
  const t = String(text ?? "").toUpperCase().replace(/[\s=]/g, "").replace(/[-–—]/g, "−").replace(/[АВС]/g, (x) => ({ А: "A", В: "B", С: "C" })[x]);
  let x = /^([A-Z])([1-9])$/.exec(t), rel = "eq";
  if (!x && (x = /^([A-Z])([1-9])([+−])(\d+)$/.exec(t))) {
    const n = Number(x[4]);
    if (n > 9) return { err: "big" };
    rel = n === 0 ? "eq" : relOf(x[3], n);
  } else if (!x && (x = /^10−([A-Z])([1-9])$/.exec(t))) rel = "to10";
  if (!x) return { err: "bad" };
  const name = `${x[1]}${x[2]}`;
  const row = rowOfLetter(rows, x[1]);
  const at = Number(x[2]) - 1;
  if (row < 0 || at >= rows[row].cells.length) return { err: "none", name };
  if (row === i) return { err: "own", name };
  if (rows[row].cells[rows[row].cells.length - 1 - at].k === "ln") return { err: "chain", name };
  return { cell: cLink(row, at, rel) };
}

// the source cell of a link in `rows` (number row `i` holds it), or null when it can't be one
export function linkSource(rows, i, c) {
  const src = rows[c.row];
  if (c.row === i || src?.t !== "num" || c.at >= src.cells.length) return null;
  const sc = src.cells[src.cells.length - 1 - c.at];
  return sc && sc.k !== "ln" ? sc : null;
}
export function normalizeMask(m) {
  const src = Array.isArray(m?.rows) && m.rows.length ? m.rows : [num(cAny()), sign("+"), num(cAny()), sign("="), num(cOpt(), cAny())];
  const rows = [];
  let relSeen = false;
  for (const r of src) {
    const wantNum = rows.length % 2 === 0;
    if (wantNum) {
      if (r?.t !== "num") break;
      const cells = (Array.isArray(r.cells) && r.cells.length ? r.cells : [cAny()]).slice(-MAX_PLACES);
      rows.push(num(...cells.map((c, i) => normCell(c, i === 0 && cells.length > 1))));
    } else {
      if (r?.t !== "sign" || !(ACT.has(r.s) || REL.has(r.s))) break;
      // several «=» make a chain of equal parts (93 + 8 = 93 + 7 + 1 = 101; owner, 2026-12-26); ≶ > < stay alone
      if (REL.has(r.s)) { if (relSeen && (r.s !== "=" || relSeen !== "=")) break; relSeen = r.s; }
      rows.push(sign(r.s, REGROUP.includes(r.rg) ? r.rg : "any"));
    }
  }
  while (rows.length && rows[rows.length - 1].t === "sign") rows.pop();
  if (!rows.length) rows.push(num(cAny()));
  // a link whose source is gone (its number or place removed), is its own number, or is a link itself → «any»
  rows.forEach((r, i) => {
    if (r.t !== "num") return;
    r.cells = r.cells.map((c) => (c.k !== "ln" || linkSource(rows, i, c) ? c : cAny()));
  });
  const mask = { rows, seeks: Array.isArray(m?.seeks) ? [...new Set(m.seeks.filter(Number.isInteger))].sort((a, b) => a - b) : [] };
  return fixSeeks(mask);
}

// ───────────── structure ─────────────
export const relIndex = (m) => m.rows.findIndex((r) => r.t === "sign" && REL.has(r.s));
export const relSign = (m) => (relIndex(m) >= 0 ? m.rows[relIndex(m)].s : null);
export const isSeek = (m, i) => m.seeks.includes(i);
// the «=» rows of a chain of equal parts, and the parts themselves as [from, to] row ranges
export const eqRows = (m) => m.rows.map((r, i) => (r.t === "sign" && r.s === "=" ? i : -1)).filter((i) => i >= 0);
export const isEqChain = (m) => eqRows(m).length > 1;
export function partsOf(m) {
  const cut = [-1, ...eqRows(m), m.rows.length];
  return cut.slice(1).map((c, k) => [cut[k] + 1, c - 1]);
}
// may sign g go at row `at` (null — a new sign at the end)? one ≶ > < per example; «=» may repeat, alone of its kind
export function relAllowed(m, g, at = null) {
  if (!REL.has(g)) return true;
  const others = m.rows.filter((r, i) => i !== at && r.t === "sign" && REL.has(r.s)).map((r) => r.s);
  return !others.length || (g === "=" && others.every((s) => s === "="));
}

// rows that may be windows
export function seekable(m) {
  const rel = relSign(m);
  if (rel === "≶") return [relIndex(m)];
  if (INEQ.has(rel)) return m.rows.map((r, i) => i).filter((i) => m.rows[i].t === "num");
  if (rel !== "=") return [];
  return m.rows.map((r, i) => i).filter((i) => m.rows[i].t === "num" || ACT.has(m.rows[i].s));
}
export function fixSeeks(m) {
  const ok = seekable(m);
  let seeks = m.seeks.filter((i) => ok.includes(i));
  const s = seeks.find((i) => m.rows[i].t === "sign");
  if (s != null) seeks = [s];
  if (!seeks.length && ok.length) seeks = [relSign(m) === "≶" ? ok[0] : ok[ok.length - 1]];
  return { ...m, seeks };
}

// the number the generator computes (the others come from their cells)
export function solvedIndex(m) {
  if (relSign(m) !== "=") return null;
  const nums = m.rows.map((r, i) => i).filter((i) => m.rows[i].t === "num");
  const wins = nums.filter((i) => isSeek(m, i));
  if (!wins.length) return nums[nums.length - 1];
  if (wins.length === 1) return wins[0];
  const given = nums.filter((i) => !isSeek(m, i));
  return given.length === 1 ? given[0] : wins[wins.length - 1];
}

// signed terms of «=»: the left side as written, the right side negated; cs — the coefficients ± can take
function terms(m) {
  const r = relIndex(m);
  const out = [];
  m.rows.forEach((row, i) => {
    if (row.t !== "num") return;
    const prev = m.rows[i - 1];
    let cs = !prev || REL.has(prev.s) ? [1] : prev.s === "+" ? [1] : prev.s === "−" ? [-1] : [1, -1];
    if (r >= 0 && i > r) cs = cs.map((c) => -c);
    out.push({ i, cs });
  });
  return out;
}

// ───────────── numbers of a row ─────────────
function cellDigits(c, lead, single) {
  if (c.k === "opt") return [null, ...range(c.lo ?? 1, c.hi ?? 9)];
  if (c.k === "r") return range(lead ? Math.max(1, c.lo) : c.lo, c.hi);
  if (c.k === "all") return range(0, 9);
  if (c.k === "ln") return range(lead || single ? 1 : 0, 9); // any digit here; the link is checked on the example
  let ds = c.k === "any" ? range(0, 9) : c.f === "le" ? range(0, c.d) : c.f === "ge" ? range(c.d, 9) : [c.d];
  if (c.k === "any" || c.f) ds = ds.filter((d) => d !== 0 || !(lead || single));
  return ds;
}
const valCache = new Map();
export function rowValues(row) {
  const key = JSON.stringify(row.cells);
  const hit = valCache.get(key);
  if (hit) return hit;
  const n = row.cells.length;
  let acc = [0];
  row.cells.forEach((c, i) => {
    const ds = cellDigits(c, i === 0 && n > 1, n === 1);
    const next = [];
    for (const v of acc) for (const d of ds) next.push(d === null ? v : v * 10 + d);
    acc = next;
  });
  const units = row.cells[n - 1];
  const zeroOk = (units.k === "d" && units.d === 0 && !units.f) || row.cells.every((c) => c.k === "all" || (c.k === "r" && c.lo === 0) || (c.k === "d" && c.d === 0 && !c.f));
  const out = [...new Set(acc)].filter((v) => v > 0 || zeroOk).sort((a, b) => a - b);
  if (valCache.size > 500) valCache.clear();
  valCache.set(key, out);
  return out;
}

// the editor's bar: the digits a cell takes as [lo, hi] (whatever kind it is stored as), and back
export function cellSpan(c, lead, single) {
  const ds = cellDigits(c, lead, single).filter((d) => d !== null);
  return ds.length ? [ds[0], ds[ds.length - 1]] : [lead || single ? 1 : 0, 9];
}
export function cellOfSpan(lo, hi, lead, single, opt = false) {
  if (opt) return cOpt(lo, hi);
  if (lo === hi) return cDig(lo);
  if (lo === (lead || single ? 1 : 0) && hi === 9) return cAny();
  return cRange(lo, hi);
}

// with «=»: the range each number can take given the others — how many places it may have
export function limits(m) {
  if (relSign(m) !== "=") return {};
  if (isEqChain(m)) {
    const parts = partsOf(m), out = {};
    for (let k = 1; k < parts.length; k++) {
      const sub = { ...m, rows: [...m.rows.slice(parts[0][0], parts[0][1] + 1), sign("="), ...m.rows.slice(parts[k][0], parts[k][1] + 1)] };
      const back = (j) => (j <= parts[0][1] ? j : j - (parts[0][1] + 2) + parts[k][0]);
      const lim = limits(sub);
      for (const [j, [lo, hi]] of Object.entries(lim)) {
        const i = back(Number(j));
        out[i] = out[i] ? [Math.max(out[i][0], lo), Math.min(out[i][1], hi)] : [lo, hi];
      }
    }
    return out;
  }
  const T = terms(m);
  const rangeOf = (i) => { const v = rowValues(m.rows[i]); return v.length ? [v[0], v[v.length - 1]] : [0, 0]; };
  const out = {};
  for (const t of T) {
    let lo = 0, hi = 0;
    for (const o of T) {
      if (o === t) continue;
      const [a, b] = rangeOf(o.i);
      lo += Math.min(...o.cs.map((c) => Math.min(c * a, c * b)));
      hi += Math.max(...o.cs.map((c) => Math.max(c * a, c * b)));
    }
    let mn = Infinity, mx = -Infinity;
    for (const c of t.cs) { const a = -hi / c, b = -lo / c; mn = Math.min(mn, a, b); mx = Math.max(mx, a, b); }
    out[t.i] = [Math.max(0, mn), Math.min(9999, mx)];
  }
  return out;
}
export const maxPlaces = (lim, i) => (lim[i] ? digitsOf(lim[i][1]) : MAX_PLACES);

// «добавить разряд» at number `i` (owner, 2026-12-09): the rows with one more place in front, or null when it can't be.
// A place the other numbers leave no room for (two-digit + two-digit = a two-place answer: no three-digit first
// number) makes another number grow with it — the answer first — by one place, then two; that number's new lead
// place is «или нет», so the example may stay as small as before. Null when nothing makes it fit.
export function growRows(m, i) {
  const copy = (rows) => rows.map((r) => (r.t === "num" ? { ...r, cells: r.cells.map((c) => ({ ...c })) } : { ...r }));
  const fits = (rows) => {
    const next = fixSeeks(normalizeMask({ rows, seeks: m.seeks }));
    const lim = limits(next);
    return next.rows.every((r, k) => r.t !== "num" || r.cells.length <= maxPlaces(lim, k));
  };
  if (m.rows[i]?.t !== "num" || m.rows[i].cells.length >= MAX_PLACES) return null;
  const base = copy(m.rows);
  base[i].cells.unshift(cAny());
  if (fits(base)) return base;
  const rel = relIndex(m);
  const others = m.rows.map((r, k) => k).filter((k) => k !== i && m.rows[k].t === "num")
    .sort((a, b) => (b > rel) - (a > rel)); // the numbers after «=» first: the answer
  for (const j of others) {
    let rows = base;
    for (let step = 0; step < 2; step += 1) {
      if (rows[j].cells.length >= MAX_PLACES) break;
      rows = copy(rows);
      const cells = rows[j].cells;
      if (cells[0]?.k === "opt") cells[0] = cAny();
      cells.unshift(cOpt());
      if (fits(rows)) return rows;
    }
  }
  return null;
}

// ───────────── forms of writing ─────────────
export function columnOk(m) {
  return relSign(m) === "=" && m.rows.length === 5 && ACT.has(m.rows[1].s) && m.rows[3].s === "=" && m.seeks.length === 1 && m.seeks[0] === 4;
}
export function chainOk(m) {
  const r = relIndex(m);
  return relSign(m) === "=" && r === m.rows.length - 2 && m.seeks.length === 1 && m.seeks[0] === m.rows.length - 1 && r >= 5;
}
export function formWhyNot(m) {
  return {
    line: relSign(m) ? "" : translateUi("mathTests.mask.whyLine"),
    chain: chainOk(m) ? "" : translateUi("mathTests.mask.whyChain"),
    column: columnOk(m) ? "" : translateUi("mathTests.mask.whyColumn"),
  };
}
export const formOf = (m, form) => (FORMS.includes(form) && !formWhyNot(m)[form] ? form : "line");

// ───────────── generator ─────────────
function regroups(a, b, op) {
  for (let p = 1; p <= Math.max(a, b) * 10; p *= 10) {
    const x = Math.floor(a / p) % 10, y = Math.floor(b / p) % 10;
    if (op === "+" ? x + y >= 10 : x < y) return true;
  }
  return false;
}
function stepsOk(list, ops, rgs) {
  let acc = list[0];
  for (let k = 0; k < ops.length; k++) {
    const b = list[k + 1], op = ops[k];
    const mode = rgs[k] ?? "any";
    if (mode !== "any" && regroups(acc, b, op) !== (mode === "with")) return false;
    acc = op === "+" ? acc + b : acc - b;
    if (acc < 0) return false;
  }
  return true;
}
function side(m, from, to, nums, ops) {
  const idx = [], o = [], rg = [];
  for (let i = from; i <= to; i++) { if (m.rows[i].t === "num") idx.push(i); else { o.push(ops[i]); rg.push(m.rows[i].rg ?? "any"); } }
  let v = nums[idx[0]];
  o.forEach((op, k) => { v = op === "+" ? v + nums[idx[k + 1]] : v - nums[idx[k + 1]]; });
  return { v, list: idx.map((i) => nums[i]), o, rg };
}

// ── links ──
const digitAt = (v, at) => (v >= 10 ** at || at === 0 ? Math.floor(v / 10 ** at) % 10 : null);
function linksOf(m) {
  const out = [];
  m.rows.forEach((r, i) => {
    if (r.t !== "num") return;
    r.cells.forEach((c, j) => { if (c.k === "ln") out.push({ row: i, at: r.cells.length - 1 - j, src: c.row, srcAt: c.at, rel: c.rel }); });
  });
  return out;
}
// the linked digits of the numbers drawn at random (not the one worked out) set from their sources; false when
// a number can't be made (its lead would be 0, a source place is missing)
function putLinks(m, links, nums, sol) {
  for (const l of links) {
    if (l.row === sol || l.src === sol) continue;
    const d = digitAt(nums[l.src], l.srcAt);
    const want = d === null ? null : linkDigit(l.rel, d);
    if (want === null) return false;
    const v = nums[l.row], have = digitAt(v, l.at);
    if (have === null) return false;
    nums[l.row] = v + (want - have) * 10 ** l.at;
  }
  for (const l of links) if (l.row !== sol && !rowValues(m.rows[l.row]).includes(nums[l.row])) return false;
  return true;
}
const linksHold = (links, nums) => links.every((l) => {
  const d = digitAt(nums[l.src], l.srcAt), have = digitAt(nums[l.row], l.at);
  return d !== null && have !== null && linkDigit(l.rel, d) === have;
});

// `count` examples: [{ nums: {row: value}, ops: {row: "+"|"−"}, cmp: "<"|">"|"=" }]; `why` — when none
export function generate(maskIn, count, seed) {
  const m = fixSeeks(maskIn);
  const rel = relSign(m);
  if (!rel) return { items: [], why: translateUi("mathTests.mask.whyNoRel") };
  const r = relIndex(m), last = m.rows.length - 1;
  if (r === 0 || r === last) return { items: [], why: translateUi("mathTests.mask.whyRelSides") };
  for (const row of m.rows) if (row.t === "num" && !rowValues(row).length) return { items: [], why: translateUi("mathTests.mask.whyNoValues") };
  if (isEqChain(m)) return generateChain(m, count, seed);
  const rng = makeRng(seed ?? 1);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const sol = solvedIndex(m);
  const seen = new Set(), items = [];
  const T = rel === "=" ? terms(m) : [];
  const links = linksOf(m);
  // «±» alternates + and − from example to example (a check shouldn't come out all minus by chance);
  // when the turn's sign gives nothing for a while, either sign
  const flip = Math.floor(rng() * 2);
  let since = 0;
  for (let tries = 0; items.length < count && tries < 6000; tries++, since++) {
    const nums = {}, ops = {};
    m.rows.forEach((row, i) => {
      if (row.t === "sign") ops[i] = row.s !== "±" ? row.s : since < 300 ? ((items.length + i + flip) % 2 ? "+" : "−") : pick(["+", "−"]);
      else if (i !== sol) nums[i] = pick(rowValues(row));
    });
    if (links.length && !putLinks(m, links, nums, sol)) continue;
    if (rel === "=") {
      let rest = 0, cx = 0;
      for (const t of T) {
        const prev = m.rows[t.i - 1];
        let c = !prev || REL.has(prev.s) ? 1 : ops[t.i - 1] === "−" ? -1 : 1;
        if (t.i > r) c = -c;
        if (t.i === sol) cx = c; else rest += c * nums[t.i];
      }
      const x = -rest / cx;
      if (!Number.isInteger(x) || x < 0 || x > 9999) continue;
      if (!rowValues(m.rows[sol]).includes(x)) continue;
      nums[sol] = x;
    }
    if (links.length && !linksHold(links, nums)) continue;
    const L = side(m, 0, r - 1, nums, ops), R = side(m, r + 1, last, nums, ops);
    if (L.v < 0 || R.v < 0) continue;
    if (!stepsOk(L.list, L.o, L.rg) || (R.o.length && !stepsOk(R.list, R.o, R.rg))) continue;
    let cmp = null;
    if (INEQ.has(rel) && !(rel === ">" ? L.v > R.v : L.v < R.v)) continue;
    if (rel === "≶") {
      // the same example on both sides is silly (7 − 6 ○ 7 − 6); the same number is a fair «=» (47 ○ 47)
      if (L.o.length + R.o.length > 0 && JSON.stringify([L.list, L.o]) === JSON.stringify([R.list, R.o])) continue;
      // about a third equal, the rest close — counted, not guessed by eye; «=» never forced when it can't come
      const wantEq = items.length % 3 === 0 && tries < 3000;
      const d = L.v - R.v;
      if (wantEq ? d !== 0 : d === 0 && tries < 3000) continue;
      if (Math.abs(d) > Math.max(3, Math.round(Math.max(L.v, R.v) * 0.15))) continue;
      cmp = d > 0 ? ">" : d < 0 ? "<" : "=";
    }
    const key = JSON.stringify([nums, ops]);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ nums, ops, cmp });
    since = 0;
  }
  if (!items.length) {
    // the cells are fine and «через десяток» is what rules every example out (owner, 2026-12-06: 47 + 3 = 50 under
    // «без перехода» — a round answer is always a crossing): name the button, not «a cell»
    const strict = m.rows.filter((row) => row.t === "sign" && ACT.has(row.s) && (row.rg ?? "any") !== "any");
    if (strict.length) {
      const loose = { ...m, rows: m.rows.map((row) => (row.t === "sign" && ACT.has(row.s) ? { ...row, rg: "any" } : row)) };
      if (generate(loose, 1, seed).items.length) {
        const none = strict.every((row) => row.rg === "none");
        return { items: [], why: none
          ? translateUi("mathTests.mask.whyNoneEmpty")
          : translateUi("mathTests.mask.whyWithEmpty") };
      }
    }
    return { items: [], why: translateUi("mathTests.mask.whyEmpty") };
  }
  return { items, why: "" };
}

// A chain of equal parts: the first part is drawn at random, every other part works out one of its numbers — its
// window, or its last number — so that it equals the first (93 + 8 = 93 + 7 + ☐ = ☐)
function chainSolved(m) {
  return partsOf(m).slice(1).map(([a, b]) => {
    const nums = [];
    for (let i = a; i <= b; i++) if (m.rows[i].t === "num") nums.push(i);
    const wins = nums.filter((i) => isSeek(m, i));
    return wins.length === 1 ? wins[0] : nums[nums.length - 1];
  });
}
function generateChain(m, count, seed) {
  const rng = makeRng(seed ?? 1);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const parts = partsOf(m);
  const sols = chainSolved(m);
  const solSet = new Set(sols);
  const links = linksOf(m);
  const free = links.filter((l) => !solSet.has(l.row) && !solSet.has(l.src));
  const seen = new Set(), items = [];
  const flip = Math.floor(rng() * 2);
  let since = 0;
  for (let tries = 0; items.length < count && tries < 8000; tries++, since++) {
    const nums = {}, ops = {};
    m.rows.forEach((row, i) => {
      if (row.t === "sign") ops[i] = row.s !== "±" ? row.s : since < 300 ? ((items.length + i + flip) % 2 ? "+" : "−") : pick(["+", "−"]);
      else if (!solSet.has(i)) nums[i] = pick(rowValues(row));
    });
    if (free.length && !putLinks(m, free, nums, -1)) continue;
    const V = side(m, parts[0][0], parts[0][1], nums, ops).v;
    if (V < 0) continue;
    let ok = true;
    parts.slice(1).forEach(([a, b], k) => {
      if (!ok) return;
      const x0 = sols[k];
      let rest = 0, cx = 0;
      for (let i = a; i <= b; i++) {
        if (m.rows[i].t !== "num") continue;
        const c = i === a ? 1 : ops[i - 1] === "−" ? -1 : 1;
        if (i === x0) cx = c; else rest += c * nums[i];
      }
      const x = (V - rest) / cx;
      if (!Number.isInteger(x) || x < 0 || x > 9999 || !rowValues(m.rows[x0]).includes(x)) ok = false;
      else nums[x0] = x;
    });
    if (!ok) continue;
    if (links.length && !linksHold(links, nums)) continue;
    if (!parts.every(([a, b]) => { const P = side(m, a, b, nums, ops); return P.v === V && stepsOk(P.list, P.o, P.rg); })) continue;
    const key = JSON.stringify([nums, ops]);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ nums, ops, cmp: null });
    since = 0;
  }
  if (!items.length) {
    const strict = m.rows.filter((row) => row.t === "sign" && ACT.has(row.s) && (row.rg ?? "any") !== "any");
    if (strict.length) {
      const loose = { ...m, rows: m.rows.map((row) => (row.t === "sign" && ACT.has(row.s) ? { ...row, rg: "any" } : row)) };
      if (generateChain(loose, 1, seed).items.length) {
        return { items: [], why: translateUi(strict.every((row) => row.rg === "none") ? "mathTests.mask.whyNoneEmpty" : "mathTests.mask.whyWithEmpty") };
      }
    }
    return { items: [], why: translateUi("mathTests.mask.whyEmpty") };
  }
  return { items, why: "" };
}

// ───────────── sheet items ─────────────
const OP = { "+": "add", "−": "subtract" };
// all windows of an example are one width on the sheet — the widest form, so the boxes don't tell which is which
export function windowWidth(m) {
  return Math.max(1, ...m.seeks.filter((i) => m.rows[i].t === "num").map((i) => m.rows[i].cells.length));
}

// An example as the sheet's tokens (blocks.js): a line, a chain or a column. Several number windows:
// `eq` lets the check accept any right answer — the equality holds and each answer fits its window's form.
function itemOf(m, form, ex) {
  const last = m.rows.length - 1;
  if (form === "column") {
    const it = columnItem(ex.nums[0], ex.nums[2], OP[ex.ops[1]], { newPlace: m.rows[4].cells.length > Math.max(m.rows[0].cells.length, m.rows[2].cells.length) });
    return it;
  }
  if (form === "chain") {
    const nIdx = m.rows.map((r, i) => i).filter((i) => m.rows[i].t === "num" && i < last);
    const tokens = [{ t: "num", v: ex.nums[nIdx[0]] }];
    const answers = [];
    let acc = ex.nums[nIdx[0]];
    for (let k = 1; k < nIdx.length; k++) {
      const op = ex.ops[nIdx[k] - 1], d = ex.nums[nIdx[k]];
      acc = op === "+" ? acc + d : acc - d;
      tokens.push({ t: "arrow", op: OP[op], d }, { t: "blank", i: k - 1, kind: "num" });
      answers.push(acc);
    }
    return { tokens, answers };
  }
  const tokens = [], answers = [];
  const wins = m.seeks.filter((i) => m.rows[i].t === "num");
  m.rows.forEach((row, i) => {
    if (row.t === "num") {
      if (isSeek(m, i)) { tokens.push({ t: "blank", i: answers.length, kind: "num" }); answers.push(ex.nums[i]); }
      else tokens.push({ t: "num", v: ex.nums[i] });
    } else if (row.s === "=") tokens.push({ t: "eq" });
    else if (INEQ.has(row.s)) tokens.push({ t: "rel", s: row.s });
    else if (row.s === "≶") { tokens.push({ t: "blank", i: answers.length, kind: "cmp" }); answers.push(ex.cmp); }
    else if (isSeek(m, i)) { tokens.push({ t: "blank", i: answers.length, kind: "sign" }); answers.push(OP[ex.ops[i]]); }
    else tokens.push({ t: "op", op: OP[ex.ops[i]] });
  });
  const item = { tokens, answers };
  if (wins.length > 1 && isEqChain(m)) {
    // a chain: every part equals the first — one equality per part, all of them must hold
    const pts = partsOf(m);
    const blankOf = {};
    let b = 0;
    m.rows.forEach((row, i) => { if (isSeek(m, i) && row.t === "num") blankOf[i] = b++; else if (isSeek(m, i)) b++; });
    const termsOf = ([a, z], sgn) => {
      const out = [];
      for (let i = a; i <= z; i++) {
        if (m.rows[i].t !== "num") continue;
        const c = sgn * (i === a ? 1 : ex.ops[i - 1] === "−" ? -1 : 1);
        out.push(isSeek(m, i) ? { c, blank: blankOf[i], cells: m.rows[i].cells } : { c, v: ex.nums[i] });
      }
      return out;
    };
    const eqs = pts.slice(1).map((p) => [...termsOf(pts[0], 1), ...termsOf(p, -1)]);
    // a window with a link keeps its link (47 + 5 = 47 + 3 + 2: the 3 is «10 − 7», not any split of 5)
    const ties = linksOf(m).filter((l) => blankOf[l.row] != null).map((l) => ({
      blank: blankOf[l.row], at: l.at, rel: l.rel, srcAt: l.srcAt, ...(blankOf[l.src] != null ? { srcBlank: blankOf[l.src] } : { srcV: ex.nums[l.src] }),
    }));
    item.eq = { rel: "=", parts: eqs[0], more: eqs.slice(1), ...(ties.length ? { ties } : {}) };
  } else if (wins.length > 1 || (wins.length && INEQ.has(relSign(m)))) {
    // the equality (or the inequality) of the item, for checking any right set of answers
    const rel = relIndex(m);
    const parts = [];
    let b = 0;
    m.rows.forEach((row, i) => {
      if (row.t !== "num") return;
      const prev = m.rows[i - 1];
      let c = !prev || REL.has(prev.s) ? 1 : ex.ops[i - 1] === "−" ? -1 : 1;
      if (i > rel) c = -c;
      parts.push(isSeek(m, i) ? { c, blank: b++, cells: m.rows[i].cells } : { c, v: ex.nums[i] });
    });
    item.eq = { rel: relSign(m), parts };
  }
  return item;
}

// Is a set of the child's answers right for an item with `eq`? values: blank index → typed string
export function eqHolds(eq, values) {
  let sum = 0;
  const parts = Array.isArray(eq) ? eq : eq.parts;
  const rel = Array.isArray(eq) ? "=" : eq.rel;
  for (const p of parts) {
    if (p.v != null) { sum += p.c * p.v; continue; }
    const raw = values[p.blank];
    if (raw == null || raw === "") return false;
    const v = Number(raw);
    if (!Number.isInteger(v) || !rowValues({ cells: p.cells }).includes(v)) return false;
    sum += p.c * v;
  }
  if (!Array.isArray(eq) && eq.more?.length && !eq.more.every((p) => eqHolds({ rel: "=", parts: p }, values))) return false;
  if (!Array.isArray(eq) && eq.ties?.length && !eq.ties.every((t) => {
    const src = t.srcBlank != null ? Number(values[t.srcBlank]) : t.srcV;
    const d = digitAt(src, t.srcAt), have = digitAt(Number(values[t.blank]), t.at);
    return d !== null && have !== null && linkDigit(t.rel, d) === have;
  })) return false;
  return rel === ">" ? sum > 0 : rel === "<" ? sum < 0 : sum === 0;
}

export function buildMaskBlock(block) {
  const m = fixSeeks(normalizeMask(block.mask));
  const form = formOf(m, block.form);
  // a worked example is one more of the same kind: generated with the rest, so its numbers are none of theirs
  const g = generate(m, block.count + (block.worked ? 1 : 0), block.seed);
  let items = g.items.map((ex) => itemOf(m, form, ex));
  const worked = block.worked && items.length > block.count ? items.pop() : null;
  // fewer fresh examples than asked: the sheet repeats them rather than coming out short
  if (items.length && items.length < block.count) items = Array.from({ length: block.count }, (_, k) => items[k % items.length]);
  const w = form === "line" ? windowWidth(m) : null;
  const widest = Math.max(0, ...(worked ? [...items, worked] : items).flatMap((it) => it.answers.filter((a) => typeof a === "number").map((a) => String(a).length)));
  return { items, worked, why: g.why, fresh: g.items.length - (worked ? 1 : 0), maxNumber: 10 ** Math.max(w ?? 1, widest, 1) - 1 };
}

// ───────────── ready masks («Типовые задачи») ─────────────
export const PRESET_GROUPS = [
  { id: "addsub", title: "Сложение и вычитание" },
  { id: "column", title: "Столбик" },
  { id: "compare", title: "Сравнение" },
  { id: "place", title: "Разряды" },
];
export const MASK_PRESETS = [
  { id: "count10", group: "addsub", title: "Досчитывание до 10", sample: "6 + 2 = ☐", mask: { rows: [num(cDig(7, "le")), sign("+"), num(cDig(3, "le")), sign("="), num(cOpt(), cAny())], seeks: [4] } },
  { id: "one10", group: "addsub", title: "Пример до 10", sample: "7 − 3 = ☐", mask: { rows: [num(cAny()), sign("±"), num(cAny()), sign("="), num(cOpt(), cAny())], seeks: [4] } },
  { id: "two", group: "addsub", title: "Двузначные", sample: "57 + 20 = ☐", mask: { rows: [num(cDig(5, "ge"), cAny()), sign("+"), num(cDig(3, "le"), cDig(0)), sign("="), num(cOpt(), cAny(), cAny())], seeks: [4] } },
  { id: "find", group: "addsub", title: "Найди число", sample: "3 + ☐ = 10", mask: { rows: [num(cAny()), sign("+"), num(cAny()), sign("="), num(cDig(1), cDig(0))], seeks: [2] } },
  { id: "make10", group: "addsub", title: "Состав числа 10", sample: "10 = 3 + ☐", mask: { rows: [num(cDig(1), cDig(0)), sign("="), num(cAny()), sign("+"), num(cAny())], seeks: [4] } },
  { id: "sign", group: "addsub", title: "Поставь знак", sample: "7 ☐ 3 = 4", mask: { rows: [num(cDig(5, "ge")), sign("±"), num(cDig(4, "le")), sign("="), num(cAny())], seeks: [1] } },
  // через десяток по частям (owner, 2026-12-26): 47 + 5 = 47 + 3 + 2 = 50 + 2 = 52 — the complement is «10 − units»,
  // the round number ends in 0, its partner is the remainder
  { id: "bridge10", group: "addsub", title: "Через десяток по частям", sample: "47 + 5 = 47 + ☐ + ☐ = ☐ + ☐ = ☐", worked: true, mask: { rows: [
    num(cAny(), cDig(1, "ge")), sign("+", "with"), num(cAny()), sign("="),
    num(cLink(0, 1), cLink(0, 0)), sign("+"), num(cLink(0, 0, "to10")), sign("+"), num(cAny()), sign("="),
    num(cOpt(), cAny(), cDig(0)), sign("+"), num(cLink(8, 0)), sign("="), num(cOpt(), cAny(), cAny())], seeks: [6, 8, 10, 12, 14] } },
  { id: "chain", group: "addsub", title: "Несколько действий", sample: "5 + 3 − 2 = ☐", mask: { rows: [num(cAny()), sign("+"), num(cDig(3, "le")), sign("−"), num(cDig(2, "le")), sign("="), num(cOpt(), cAny())], seeks: [6] } },
  { id: "gt", group: "compare", title: "Выбери больше", sample: "7 > ☐", mask: { rows: [num(cAny()), sign(">"), num(cAny())], seeks: [2] } },
  { id: "lt", group: "compare", title: "Выбери меньше", sample: "☐ < 6", mask: { rows: [num(cAny()), sign("<"), num(cAny())], seeks: [0] } },
  { id: "cmpn", group: "compare", title: "Выбери знак: числа", sample: "47 ○ 45", mask: { rows: [num(cOpt(), cAny()), sign("≶"), num(cOpt(), cAny())], seeks: [1] } },
  { id: "cmp", group: "compare", title: "Сравни пример и число", sample: "34 − 6 ○ 28", mask: { rows: [num(cDig(2, "ge"), cAny()), sign("−"), num(cDig(6, "ge")), sign("≶"), num(cAny(), cAny())], seeks: [3] } },
  { id: "cmp2", group: "compare", title: "Сравни два примера", sample: "4 + 6 ○ 8 + 2", mask: { rows: [num(cAny()), sign("±"), num(cAny()), sign("≶"), num(cAny()), sign("±"), num(cAny())], seeks: [3] } },
  // «Реши в столбик» as masks (2026-11-30): перенос / заём — the sign's «через десяток»; «новый разряд» — the answer's
  // cells (one more, «или нет» in front — it may come; as wide as the numbers — it never does)
  { id: "col100", group: "column", title: "Столбик до 100", sample: "47 + 38", form: "column", mask: { rows: [num(cAny(), cAny()), sign("±"), num(cAny(), cAny()), sign("="), num(cOpt(), cAny())], seeks: [4] } },
  { id: "col100carry", group: "column", title: "Столбик с переносом и заёмом", sample: "56 − 29", form: "column", mask: { rows: [num(cAny(), cAny()), sign("±", "with"), num(cAny(), cAny()), sign("="), num(cOpt(), cAny())], seeks: [4] } },
  { id: "col1000", group: "column", title: "Столбик до 1000", sample: "347 + 285", form: "column", mask: { rows: [num(cAny(), cAny(), cAny()), sign("±"), num(cOpt(), cAny(), cAny()), sign("="), num(cOpt(), cAny(), cAny())], seeks: [4] } },
  { id: "col0", group: "column", title: "Столбик с нулём", sample: "305 − 47", form: "column", mask: { rows: [num(cAny(), cDig(0), cAny()), sign("−", "with"), num(cOpt(), cAny(), cAny()), sign("="), num(cOpt(), cAny(), cAny())], seeks: [4] } },
  { id: "place", group: "place", title: "Разложи на разряды", sample: "385 = ☐ + ☐ + ☐", worked: true, mask: { rows: [num(cAny(), cAny(), cAny()), sign("="), num(cAny(), cDig(0), cDig(0)), sign("+"), num(cAny(), cDig(0)), sign("+"), num(cAny())], seeks: [2, 4, 6] } },
  { id: "place0", group: "place", title: "Разложи, с нулём", sample: "305 = ☐ + ☐ + ☐", worked: true, mask: { rows: [num(cAny(), cAny(), cAny()), sign("="), num(cAny(), cDig(0), cDig(0)), sign("+"), num(cAll(), cDig(0)), sign("+"), num(cAll())], seeks: [2, 4, 6] } },
];
export const presetById = (id) => MASK_PRESETS.find((p) => p.id === id) ?? MASK_PRESETS[0];

// the instruction a mask implies (the adult can write their own)
export function maskInstruction(maskIn, form) {
  const m = fixSeeks(normalizeMask(maskIn));
  if (relSign(m) === "≶") return "Поставь знак >, < или =";
  if (INEQ.has(relSign(m))) return "Впиши число, чтобы было верно";
  if (m.seeks.some((i) => m.rows[i].t === "sign")) return "Поставь знак + или −";
  const f = formOf(m, form);
  if (f === "column") return "Реши столбиком, переносы и займы пиши сверху";
  if (f === "chain") return "Заполни цепочку";
  const wins = m.seeks.filter((i) => m.rows[i].t === "num");
  if (wins.length > 1) return "Впиши пропущенные числа";
  return wins[0] === m.rows.length - 1 ? "Реши примеры" : "Впиши пропущенное число";
}
