// One cell of a many-digit answer (owner, 2026-12-09): a tap picks a cell, a digit typed goes over what is in it, a
// double tap empties it — a child fixes the wrong tens of 52 without rewriting the right units. The answer stays one
// string: an empty cell inside it is a space («4 2» — not a number, so judged wrong), the empty cells at its start
// (a column answer, written from the right) or at its end (a line answer) are dropped, so a whole number reads as before.
export function cellsOf(value, w, rtl) {
  const s = String(value ?? "").slice(0, w);
  const out = Array(w).fill("");
  const shift = rtl ? w - s.length : 0;
  s.split("").forEach((ch, k) => { out[shift + k] = ch === " " ? "" : ch; });
  return out;
}
export function valueOfCells(cells, rtl) {
  const s = cells.map((ch) => ch || " ").join("");
  const t = rtl ? s.trimStart() : s.trimEnd();
  return t.trim() === "" ? "" : t;
}
// the next cell in the order of writing: a column answer from the units to the left, a line answer to the right
export const nextCell = (k, w, rtl, dir = 1) => {
  const n = rtl ? k - dir : k + dir;
  return n >= 0 && n < w ? n : null;
};
