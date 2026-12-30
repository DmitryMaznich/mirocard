import { FINE_MM } from "./Ruling";
import { canMiss, describeTask, isSmallMark, missParts } from "./tasks";
import { strokeName, tr } from "./ui";

// ---- Page formats -------------------------------------------------------
// A notebook-wide setting (one physical paper size per print job). The sheet
// on screen is the printable area: the paper minus the printer margin set in
// @page, so what fits on screen is exactly what fits on paper.
export const PAGE_MARGIN_MM = 5;
export const FORMATS = {
  a4: { id: "a4", label: "A4", w: 210, h: 297 },
  a5: { id: "a5", label: "A5", w: 148, h: 210 },
};

export function formatOf(id) {
  return FORMATS[id] ?? FORMATS.a4;
}

export function sheetSizeMm(formatId) {
  const f = formatOf(formatId);
  return { w: f.w - 2 * PAGE_MARGIN_MM, h: f.h - 2 * PAGE_MARGIN_MM };
}

// ---- Block geometry, in whole notebook cells (FINE_MM) -------------------
export const LETTER_H = 2; // a letter is 2 cells tall at the normal size

// Letter size, per block (methodology: large before small — a new letter is
// written big, a practised one at the working size). Only 2 and 4 cells:
// doubling keeps every stroke on a grid line (3 cells would put crossbars
// and right sticks in the middle of a cell, or change the letter's shape).
export const SIZES = [
  { id: 2, get label() { return tr("sizeNormal"); }, get hint() { return tr("sizeNormalHint"); } },
  { id: 4, get label() { return tr("sizeLarge"); }, get hint() { return tr("sizeLargeHint"); } },
];

export function blockSize(block) {
  return block?.size === 4 ? 4 : 2;
}

// The size a block is actually drawn at on a page. On линейка the ruling
// sets the size (owner, 2026-11-03): one letter = one row between the lines,
// the same for every block on the page — a child gets used to that row; the
// large size is a step on клетка only (large → normal → then линейка).
export function drawnSize(block, paper) {
  return paper === "cell" ? blockSize(block) : 2;
}

// Blank space, in our 5mm cells, around rows on a paper: above each row,
// before its first letter, after its last one, under the block and between
// blocks. On the 1cm big cell it is a whole big cell (2 of ours), so every
// edge — block, plate, each letter's left side, top and bottom — lands on a
// 1cm line, and writing rows go every other row, as in Ilyukhina's workbook.
export function paperGap(paper = "cell") {
  return paper === "bigcell" ? 2 : GAP;
}

// The sheet header plus the blank space under it.
export function headerCells(paper = "cell") {
  return 2 + paperGap(paper);
}

// Height and width of a letter, in cells, at a block size.
export function letterH(size = 2) {
  return size;
}
export const TILE = 4;     // letter plate: 4×4 cells, flush with the block's top-left corner
export const GAP = 1;      // blank cell: between letters, above each row, after the tile, page padding

// Usable cells inside the sheet's own 1-cell padding.
export function sheetCells(formatId) {
  const { w, h } = sheetSizeMm(formatId);
  return { cols: Math.floor(w / FINE_MM) - 2 * GAP, rows: Math.floor(h / FINE_MM) - 2 * GAP };
}

// A block spans the whole usable width: tile, gap, writing row, gap.
export function blockCells(formatId) {
  return sheetCells(formatId).cols;
}

// Rows beside the letter plate start one cell after it; every row below the
// plate uses the block from edge to edge (owner, 2026-11-03: no wasted space
// under the plate). A row is beside the plate when its letters would start
// higher than one blank cell below the plate's bottom edge.
export function rowBesidePlate(index, size = 2, paper = "cell") {
  const g = paperGap(paper);
  return index * (g + letterH(size)) + g < TILE + GAP;
}

// The plate's height (owner, 2026-11-03, drawing: «размер цветной плашки как на рисунке»): it runs
// down the block's left side beside every row that stands next to it — to the band of the first row
// that uses the full block width — never shorter than its 4 cells. With 2-cell letters on клетка
// that is 2 rows = 6 cells; on крупная клетка and for large letters 1 row.
export function plateHeightCells(rowCount, size = 2, paper = "cell") {
  const g = paperGap(paper);
  let beside = 0;
  while (beside < rowCount && rowBesidePlate(beside, size, paper)) beside++;
  return Math.max(TILE, beside * (g + letterH(size)));
}

// Where a row's letters start, in cells from the block's left edge. `plateW`: the plate's width —
// 4 cells for a letter, wider for a syllable or word (words.js plateCells).
export function rowStartCells(besidePlate, paper = "cell", plateW = TILE) {
  const g = paperGap(paper);
  return besidePlate ? plateW + g : g;
}

// Writing width of a row: from its start to one blank cell before the right edge.
export function rowCells(formatId, besidePlate = true, paper = "cell", plateW = TILE) {
  return blockCells(formatId) - rowStartCells(besidePlate, paper, plateW) - paperGap(paper);
}

// Width of a letter in our 5mm cells at the normal size. Ilyukhina
// (docs/print-letters-ilyukhina.md): a letter stands in one letter-cell
// (≈1cm = our 2×2 cells) at its left line and takes half of it (most letters:
// 1 of our cells) or two thirds (`wide`: Д Ж Л М Ф Ш Щ Ю Ы А Т — 4/3 cells).
export function letterCells(letter) {
  if (letter?.wide) return 4 / 3;
  return Math.max(1, Number(letter?.cells) || 1);
}

export function letterW(letter, size = 2) {
  return (letterCells(letter) * size) / 2;
}

// Copies of a letter in one row: its own width plus one blank cell each, no
// trailing gap after the last one.
// One copy per letter-cell: the step is the letter's own height (a square
// letter-cell — 2 of our cells at the normal size, 4 at the large one); the
// letter stands at the cell's left line, the rest of the cell stays blank.
export function copyPitch(size = 2) {
  return letterH(size);
}

// `step` (a row's own, `row.step`): 2 — a copy in every second letter-cell, half as many in the row.
export function copiesPerRow(letter, formatId, besidePlate = true, size = 2, paper = "cell", step = 1) {
  const w = letterW(letter, size);
  return Math.max(1, Math.floor((rowCells(formatId, besidePlate, paper) - w) / (copyPitch(size) * step)) + 1);
}

// A row may have a size of its own (`row.size: 4` — a large first row in a block of the normal size, the
// ready lessons); without it the row is the block's size. Large exists on клетка only (drawnSize).
export function rowSize(row, size = 2, paper = "cell") {
  return paper === "cell" && (row?.size === 2 || row?.size === 4) ? row.size : size;
}
export function rowStep(row) {
  return row?.step === 2 ? 2 : 1;
}

// Where every row of a block stands: { size, top (cells from the block's top), beside (the plate) }, and
// the heights of the block and of its plate. Rows of one size give the same numbers as rowBesidePlate and
// plateHeightCells.
export function blockLayout(rows, size = 2, paper = "cell") {
  const g = paperGap(paper);
  let top = 0, plate = 0, open = true;
  const out = rows.map((row) => {
    const s = rowSize(row, size, paper);
    const beside = open && top + g < TILE + GAP;
    open = beside;
    const at = { size: s, top, beside };
    top += g + letterH(s);
    if (beside) plate = top;
    return at;
  });
  return { rows: out, height: Math.max(TILE, top + g), plate: Math.max(TILE, plate) };
}

export function blockHeightCells(block, paper = "cell") {
  return blockLayout(block.rows, drawnSize(block, paper), paper).height;
}

export function pageHeightCells(page) {
  if (!page.blocks.length) return 0;
  const paper = paperOf(page);
  return page.blocks.reduce((sum, b) => sum + blockHeightCells(b, paper), 0) + (page.blocks.length - 1) * paperGap(paper);
}


export function pageOverflows(page, formatId) {
  return pageHeightCells(page) > sheetCells(formatId).rows - headerCells(paperOf(page));
}

// ---- Paper ---------------------------------------------------------------
// Page-level (owner, 2026-11-03), three papers:
//  - bigcell: the 1cm cell of Ilyukhina's workbook — one letter in one cell,
//    at its left line; the child divides the cell "with the eyes";
//  - cell: the 5mm school-notebook cell — top, bottom, left side and middle
//    of a letter all on lines (the most support);
//  - line: school ruled paper, rows 1cm tall: the letter stands on the solid
//    baseline, a dashed line marks its height, a blank gap between rows.
// The large letter size exists on `cell` only; on the other two one letter
// is always one cell / one row (1cm).
export const PAPERS = [
  { id: "bigcell", get label() { return tr("bigcell"); } },
  { id: "cell", get label() { return tr("cell"); } },
  { id: "line", get label() { return tr("line"); } },
];

// Unpublished drafts once had two ruled papers ("line3", "line2").
export function paperOf(page) {
  const p = page?.paper;
  if (p === "line3" || p === "line2") return "line";
  return PAPERS.some((x) => x.id === p) ? p : "cell";
}

export function isRuled(paper) {
  return paper === "line";
}

// ---- Rows ----------------------------------------------------------------
// A row is { id, elements, support }: `elements` — indices of the letter's
// strokes drawn in this row (sorted; [] = a blank row for writing on one's
// own); `support` — how much help each copy gives (most-to-least prompting).
// How the copies after the sample look — three independent options of a row (owner, 2026-11-03;
// they replace the single «опора» list: dotted / starts / fade / sample):
//   line   — what a contour is drawn with: a half-tone solid line or a dotted line;
//   guide  — contours to the end of the row, fading along it, or none (write on your own);
//   dots   — green start dots: only on the sample, on every contour too, or none at all.
// Every stroke of the row gets its own dot.
export const LINES = [
  { id: "tone", get label() { return tr("tone"); } },
  { id: "dash", get label() { return tr("dash"); } },
];
export const GUIDES = [
  { id: "full", get label() { return tr("guideFull"); } },
  { id: "fade", get label() { return tr("guideFade"); } },
  { id: "none", get label() { return tr("guideNone"); } },
];
export const DOTS = [
  { id: "sample", get label() { return tr("dotsSample"); } },
  { id: "all", get label() { return tr("dotsAll"); } },
  { id: "none", get label() { return tr("dotsNone"); } },
];
// `arrows`: the thin red direction arrows on the sample (owner, 2026-11-03: «опцией вкл/выкл»).
export const DEFAULT_STYLE = { line: "dash", guide: "full", dots: "all", arrows: true };

// A row's three options; notebooks saved before them carry `support` instead.
const FROM_SUPPORT = {
  dotted: { line: "dash", guide: "full", dots: "sample" },
  starts: { line: "tone", guide: "full", dots: "all" },
  fade: { line: "tone", guide: "fade", dots: "sample" },
  sample: { line: "tone", guide: "none", dots: "sample" },
};
export function rowStyle(row) {
  const base = FROM_SUPPORT[row?.support] ?? DEFAULT_STYLE;
  return {
    line: row?.line ?? base.line,
    guide: row?.guide ?? base.guide,
    dots: row?.dots ?? base.dots,
    arrows: row?.arrows ?? true,
  };
}
// Set one option; the row is rewritten in the new form (the old `support` goes).
export function withStyle(row, patch) {
  const { support, ...rest } = row;
  return { ...rest, ...rowStyle(row), ...patch };
}
// Short words for a status line: «пунктир · затухают · точки на всех».
export function describeStyle(row) {
  const task = describeTask(row);
  if (task) return task;
  if (!row.elements.length) return tr("dBlank");
  const st = rowStyle(row);
  const parts = [];
  if (st.guide === "none") parts.push(tr("dSampleOnly"));
  else parts.push(LINES.find((l) => l.id === st.line).label.toLowerCase(), GUIDES.find((g) => g.id === st.guide).label.toLowerCase());
  if (st.dots !== "none") parts.push(st.dots === "all" ? tr("dDotsAll") : tr("dDotsSample"));
  if (!st.arrows) parts.push(tr("dNoArrows"));
  if (row.sample === false && st.guide !== "none") parts.unshift(tr("dNoSample"));
  return parts.join(" · ");
}

export function allElements(letter) {
  return letter.strokes.map((_, i) => i);
}

export function isFull(letter, elements) {
  return elements.length === letter.strokes.length;
}

export function toggleElement(elements, index) {
  const set = new Set(elements);
  if (set.has(index)) set.delete(index); else set.add(index);
  return [...set].sort((a, b) => a - b);
}

export function elementName(letter, index) {
  return strokeName(letter.strokes[index]?.name) || tr("partN", { n: index + 1 });
}

// «Лесенка»: the letter assembled one element at a time (1, 1+2, … whole,
// all dotted), then the support fades (whole letter fading), then «допиши штрих» with a start dot and
// without (tasks.js; owner, 2026-11-05 — after the contours, where the child has traced the letter),
// one sample and write on, then a blank row. Matches the printed workbook the owner sent
// (first row one stroke, then strokes add up, last row the whole letter)
// plus the most-to-least prompting ladder from docs/print-letters.md.
export function ladderRows(letter) {
  const n = letter.strokes.length;
  const all = allElements(letter);
  const rows = [];
  for (let k = 1; k <= n; k++) rows.push({ elements: all.slice(0, k), ...DEFAULT_STYLE });
  rows.push({ elements: all, line: "tone", guide: "fade", dots: "all" });
  if (canMiss(letter)) {
    // a letter of two parts lacks the same one all along the row (in turn, Л's sticks read «V V V»):
    // the second part in the first row, the first in the next
    const same = (stroke) => (missParts(letter).length === 2 ? { stroke } : {});
    rows.push({ elements: all, ...DEFAULT_STYLE, task: "miss", hint: "dot", ...same(1) });
    rows.push({ elements: all, ...DEFAULT_STYLE, task: "miss", hint: "none", ...same(0) });
  }
  rows.push({ elements: all, line: "tone", guide: "none", dots: "sample" });
  rows.push({ elements: [], ...DEFAULT_STYLE });
  return rows;
}

// A NEW letter block (owner, 2026-11-10: «слишком много вариантов в каждый новый блок… ограничиться
// 3-4 строками с разной комбинацией штрихов и обязательно внизу целая буква»): the letter assembled in a
// few steps, the whole letter always last — the full ladder above stays on the block's «Лесенка» button
// and in the ready notebooks.
//   1 stroke (О, С): the whole letter dotted, fading, then after a sample only;
//   2 strokes: the first, the second, the whole letter;
//   3 strokes: the first, the first two, the whole letter;
//   4 and more: the first, two, three, the whole letter.
export function starterRows(letter) {
  const n = letter.strokes.length;
  // Č, Š: never a row of carons alone — the letter without it, then the whole letter
  const all = allElements(letter);
  if (n <= 1) {
    return [
      { elements: all, ...DEFAULT_STYLE },
      { elements: all, line: "tone", guide: "fade", dots: "all", arrows: true },
      { elements: all, line: "tone", guide: "none", dots: "sample", arrows: true },
    ];
  }
  const steps = n === 2 ? (isSmallMark(letter.strokes[1]) ? [[0]] : [[0], [1]]) : all.slice(0, Math.min(n - 1, 3)).map((_, k) => all.slice(0, k + 1));
  return [...steps, all].map((elements) => ({ elements, ...DEFAULT_STYLE }));
}

// A new letter in the ready lessons (owner, 2026-12-30: 4–5 rows a letter, the first one large, 6–8 copies in a
// row — the full ladder gave a preschooler 100–185 copies on a page). Five rows, the help fading as in «Постепенно»
// on the screen: large and dotted → dotted → fading → «допиши штрих» → a sample and on one's own.
export function lessonRows(letter) {
  const all = allElements(letter);
  return [
    { elements: all, ...DEFAULT_STYLE, size: 4 },
    { elements: all, ...DEFAULT_STYLE, step: 2 },
    { elements: all, line: "tone", guide: "fade", dots: "all", arrows: true, step: 2 },
    ...(canMiss(letter) ? [{ elements: all, ...DEFAULT_STYLE, task: "miss", hint: "dot", step: 2, ...(missParts(letter).length === 2 ? { stroke: 1 } : {}) }] : []),
    { elements: all, line: "tone", guide: "none", dots: "sample", arrows: true, step: 2 },
  ];
}

// What each copy in a row draws. The first copy of every non-blank row is the SAMPLE — solid, with
// arrows and (unless dots are off) numbered start dots: the child first sees how the letter is
// written, then practises. The others follow the row's options (rowStyle): a half-tone or dotted
// contour, to the end of the row or fading along it, or nothing after the sample; start dots on
// them too when dots are «на всех». One entry per copy: null or { variant, opacity, dots }.
export function copyPlan(row, copies) {
  if (!row.elements.length) return Array.from({ length: copies }, () => null);
  const st = rowStyle(row);
  // `row.sample === false` (syllable / word rows, owner 2026-11-03): no sample at the start — the row
  // is contours from its first copy; a «sample only» row always keeps it (it would be empty otherwise)
  const withSample = row.sample !== false || st.guide === "none";
  const first = withSample ? 1 : 0;
  return Array.from({ length: copies }, (_, i) => {
    if (i === 0 && withSample) return { variant: "sample", opacity: 1, dots: st.dots !== "none", arrows: st.arrows };
    if (st.guide === "none") return null;
    const variant = st.line === "dash" ? "dotted" : "trace";
    let opacity = 1;
    if (st.guide === "fade") {
      const t = copies - first > 1 ? (i - first) / (copies - first - 1) : 0;
      opacity = Math.max(0.15, 1 - t * 0.85);
    }
    return { variant, opacity, dots: st.dots === "all" };
  });
}
