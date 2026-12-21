// «Листы по математике»: the sheet as a school notebook page. Everything stands on the
// grid: one digit or sign per cell, an answer box is as many cells as the biggest answer has
// digits, a sign box is one cell. A block is a frame with its number and name, its examples in
// columns (top to bottom, like in a notebook). Pages follow from the blocks: a block that does not
// fit the rest of a page starts the next one (a block is never cut).
// `layoutTest(test)` gives the pages; `pagePrimitives(page, …)` turns one page into plain shapes
// (lines, rects, texts) that both the screen (SheetSvg.jsx) and the PDF (pdf.js) draw — one
// source for what the child sees and what is printed.
import { PRIMO_DIGITS } from "./primoDigits.js";
import { buildBlock, blockTitle, blockInstruction } from "./blocks.js";
import { sheetText, sheetTitle, normalizeSheetLang } from "./sheetText.js";
import { NUNITO_900 } from "./nunitoWidths.js";

// width of a text in Nunito 900 at `size` (the block's name on the frame)
export function textWidth900(s, size) {
  let u = 0;
  for (const ch of String(s)) u += NUNITO_900.w[ch] ?? NUNITO_900.w["?"] ?? 600;
  return (u / NUNITO_900.upm) * size;
}

// the block's instruction in lines that fit inside the frame (cells 2 … cols−2) at 0.62 of a cell:
// on a phone a long one («Реши столбиком, переносы и займы пиши сверху») runs over the frame in one line,
// so it breaks by words, a row of the grid per line
export function instructionLines(block, grid) {
  const words = blockInstruction(block, grid.lang).split(/\s+/).filter(Boolean);
  const room = grid.cols - 4;
  const lines = [];
  for (const w of words) {
    const tail = lines.length ? `${lines[lines.length - 1]} ${w}` : null;
    if (tail != null && textWidth900(tail, 0.62) <= room) lines[lines.length - 1] = tail;
    else lines.push(w);
  }
  return lines.length ? lines : [""];
}

export const FORMATS = {
  a4: { id: "a4", label: "А4", w: 210, h: 297 },
  a5: { id: "a5", label: "А5", w: 148, h: 210 },
};
export const PAPERS = {
  cell: { id: "cell", label: "Клетка", cell: 5 },
  bigcell: { id: "bigcell", label: "Крупная клетка", cell: 7.5 },
};
const MARGIN = 5; // mm, the printer's margin

export function gridOf(test) {
  const f = FORMATS[test.format] ?? FORMATS.a4;
  const cell = (PAPERS[test.paper] ?? PAPERS.cell).cell;
  const cols = Math.floor((f.w - 2 * MARGIN) / cell);
  const rows = Math.floor((f.h - 2 * MARGIN) / cell);
  return { w: f.w, h: f.h, cell, cols, rows, ox: (f.w - cols * cell) / 2, oy: (f.h - rows * cell) / 2, lang: normalizeSheetLang(test.lang) };
}

const tokenWidth = (t, bw) => (t.t === "num" ? String(t.v).length : t.t === "arrow" ? 3 : t.t === "blank" ? (t.kind === "num" || !t.kind ? bw : 1) : 1);

// one block laid out from row r0 (relative cells); returns its height and items with cell positions
// `from`/`to` — a part of the block's examples (a block longer than a page goes on on the next one); the examples
// keep their own numbers (`index`), so the answers' keys don't change with the paging
function layoutBlock(block, built, grid, r0, { from = 0, to = built.items.length } = {}) {
  const bw = String(built.maxNumber ?? 20).length;
  // «Образец»: a solved example over the block's first part, set out like the others (it goes through the same
  // shaping, then is taken off the front)
  const hasWorked = from === 0 && Boolean(built.worked);
  let items = (hasWorked ? [built.worked, ...built.items.slice(from, to)] : built.items.slice(from, to)).map((item) => {
    // an item with a grid of its own (a column example) has its tokens placed already
    if (item.grid) return { ...item, width: item.grid.w, height: item.grid.h };
    let c = 0;
    const tokens = item.tokens.map((t) => {
      const w = tokenWidth(t, bw);
      const placed = { ...t, c, w };
      c += w;
      return placed;
    });
    return { ...item, tokens, width: c, height: 1 };
  });
  const inner = grid.cols - 4; // frame on columns 1 and cols-1, one cell of padding inside
  // on the screen an example wider than the frame (a long chain on a phone) goes on in the next line,
  // broken between its steps (an arrow and its box stay together), two rows lower
  if (grid.screen) {
    items = items.map((it) => {
      if (it.grid || it.width <= inner) return it;
      // a sign never ends a line: + 3, = ☐ and →+3 ☐ go over together
      const chunks = [];
      for (const t of it.tokens) {
        const last = chunks.at(-1);
        if (last && last.length === 1 && ["op", "eq", "arrow"].includes(last[0].t)) last.push(t);
        else chunks.push([t]);
      }
      let line = 0;
      let c = 0;
      let maxW = 0;
      const tokens = [];
      for (const ch of chunks) {
        const w = ch.reduce((n, t) => n + t.w, 0);
        if (c > 0 && c + w > inner) { line += 1; c = 0; }
        for (const t of ch) { tokens.push({ ...t, c, dr: line * 2 }); c += t.w; }
        maxW = Math.max(maxW, c);
      }
      return { ...it, tokens, width: maxW, height: 1 + line * 2 };
    });
  }
  // comparisons stand one under another by their sign box: the left sides end at the same cell
  const signAt = (it) => it.tokens.find((t) => t.t === "blank" && t.kind === "cmp")?.c;
  if (items.length && items.every((it) => signAt(it) != null)) {
    const left = Math.max(...items.map(signAt));
    items = items.map((it) => {
      const d = left - signAt(it);
      return d ? { ...it, tokens: it.tokens.map((t) => ({ ...t, c: t.c + d })), width: it.width + d } : it;
    });
  }
  let worked = null;
  if (hasWorked) [worked, ...items] = items;
  const itemW = Math.max(1, ...items.map((it) => it.width));
  let gap = items.some((it) => it.grid) ? 2 : 3; // column examples: two cells apart, so two fit a phone
  let fitCols = Math.max(1, Math.floor((inner + gap) / (itemW + gap)));
  // a wide line example on narrow paper (three-digit on A5): two in a row one cell apart rather than a lone
  // column with half the sheet empty — the answer's own cells already keep them apart
  if (fitCols === 1 && !grid.screen && !items.some((it) => it.grid) && 2 * itemW + 1 <= inner) { gap = 1; fitCols = 2; }
  const cols = Math.max(1, Math.min(block.cols === "auto" ? Math.min(fitCols, 4) : block.cols, fitCols, items.length));
  const perCol = Math.ceil(items.length / cols);
  const hasArrows = items.some((it) => it.tokens.some((t) => t.t === "arrow"));
  const itemH = Math.max(1, ...items.map((it) => it.height));
  const pitch = hasArrows ? itemH + 2 : itemH + 1; // a chain's steps stand in the row above it
  const colStep = cols > 1 ? Math.max(itemW + gap, Math.floor((inner - itemW) / (cols - 1))) : 0;
  // the block's name sits on the frame's top line (row r0); inside: the instruction (row r0+1), then the items
  const extra = from === 0 ? instructionLines(block, grid).length - 1 : 0;
  // the worked example stands first, alone in its row, «Образец» after it; the examples start two rows lower
  const workedRow = r0 + 3 + extra + (worked?.tokens.some((t) => t.t === "arrow") ? 1 : 0);
  const firstRow = (worked ? workedRow + worked.height + 1 + 1 : r0 + 3 + extra) + (hasArrows ? 1 : 0);
  const placed = items.map((it, k) => {
    const col = Math.floor(k / perCol);
    const row = k % perCol;
    return { ...it, index: from + k, c0: 2 + col * colStep, r: firstRow + row * pitch };
  });
  const lastRow = firstRow + (perCol - 1) * pitch;
  const h = (items.length ? lastRow + itemH : workedRow + (worked?.height ?? 1)) + 1 - r0;
  return { h, items: placed, ...(worked ? { worked: { ...worked, index: "w", c0: 2, r: workedRow } } : {}) };
}

// The paper layout (pages of the test's format), or — with `screenCols` — the screen layout of
// «Решать на экране»: the same blocks re-flowed for the width of the screen, one long page with no
// page breaks and no «Имя / Дата», so the screen does not travel over a shrunken sheet of paper.
export function layoutTest(test, { screenCols = null, maxScreenCols = null } = {}) {
  if (screenCols) return layoutScreen(test, screenCols, maxScreenCols ?? screenCols);
  const grid = gridOf(test);
  const pages = [];
  let page = null;
  let r = 0;
  const startPage = (spill = false) => {
    page = { index: pages.length, blocks: [], spill };
    pages.push(page);
    r = pages.length === 1 ? (test.nameLine !== false ? 6 : 4) : 2; // the block's name stands half a cell above its frame
  };
  startPage();
  let no = 0;
  const room = grid.rows - 1;
  for (const block of test.blocks ?? []) {
    const built = buildBlock(block);
    const n = built.items.length;
    no += 1;
    // «С новой страницы» (2026-12-01): a part starts on a clean page — unless the page it would leave is itself
    // only the spill of the part before (owner, 2026-12-03: page 1 grew by a block, it spilled onto page 2, and
    // the break pushed page 2's own part to page 3, leaving page 2 half-empty). Then the part goes on right
    // under the spill, and the pages re-flow as the sheet changes.
    if (block.pageBreak && !page.spill && page.blocks.length > 0) startPage(false);
    // a block longer than what is left of the page (owner, 2026-12-06: up to 60 examples, a whole sheet of one kind):
    // a block that fits a clean page moves there whole, as before; a longer one fills the rest of this page and goes
    // on on the next one — the name again with «(продолжение)», the instruction only in the first part
    let from = 0;
    while (from < n || (n === 0 && from === 0)) {
      const whole = layoutBlock(block, built, grid, r, { from });
      if (r + whole.h <= room || n === 0) {
        page.blocks.push({ block, built, no, r0: r, h: whole.h, items: whole.items, worked: whole.worked, cont: from > 0 });
        r += whole.h + 2;
        break;
      }
      const freshTop = 2;
      if (from === 0 && page.blocks.length > 0 && freshTop + whole.h <= room) { startPage(true); continue; }
      // the most examples that fit here
      let k = n;
      let part = null;
      while (k > from + 1) {
        k -= 1;
        part = layoutBlock(block, built, grid, r, { from, to: k });
        if (r + part.h <= room) break;
        part = null;
      }
      if (!part) {
        if (page.blocks.length > 0) { startPage(true); continue; }
        k = from + 1; // not even one example fits a clean page: put it anyway, the sheet shows the overflow
        part = layoutBlock(block, built, grid, r, { from, to: k });
      }
      page.blocks.push({ block, built, no, r0: r, h: part.h, items: part.items, worked: part.worked, cont: from > 0 });
      from = k;
      startPage(true);
    }
  }
  return { grid, pages, overflow: pages.some((p) => p.blocks.some((b) => b.r0 + b.h > grid.rows)) };
}

// the narrowest screen grid every block's widest item still fits in (frame + padding: 4 cells)
function tokenRowWidth(item, block) {
  const bw = String(buildBlock(block).maxNumber ?? 20).length;
  return item.tokens.reduce((n, t) => n + tokenWidth(t, bw), 0);
}
export function minScreenCols(test) {
  let need = 12;
  for (const block of test.blocks ?? []) {
    for (const item of buildBlock(block).items) {
      need = Math.max(need, (item.grid ? item.grid.w : tokenRowWidth(item, block)) + 4);
    }
  }
  return need;
}

// `screenCols` cells fit at the usual cell size, `maxScreenCols` at the smallest one: a slightly wider
// example gets smaller cells; one wider still (a long chain on a phone) is broken into lines, and only a
// column example, which can't be broken, may make the sheet wider than the screen
function layoutScreen(test, screenCols, maxScreenCols) {
  const cell = (PAPERS[test.paper] ?? PAPERS.cell).cell;
  const need = minScreenCols(test);
  const columnNeed = Math.max(12, ...(test.blocks ?? []).flatMap((b) => buildBlock(b).items.filter((it) => it.grid).map((it) => it.grid.w + 4)));
  const cols = Math.max(columnNeed, need <= maxScreenCols ? Math.max(screenCols, need) : Math.max(screenCols, maxScreenCols));
  const grid = { cell, cols, rows: 0, ox: cell * 0.5, oy: cell * 0.5, screen: true, lang: normalizeSheetLang(test.lang) };
  const page = { index: 0, blocks: [] };
  let r = 2; // no title and no «Имя / Дата» on the screen: the header above shows the test's name
  let no = 0;
  for (const block of test.blocks ?? []) {
    const built = buildBlock(block);
    no += 1;
    const laid = layoutBlock(block, built, grid, r);
    page.blocks.push({ block, built, no, r0: r, h: laid.h, items: laid.items, worked: laid.worked });
    r += laid.h + 2;
  }
  grid.rows = Math.max(r, 8);
  grid.w = cols * cell + cell;
  grid.h = grid.rows * cell + cell;
  return { grid, pages: [page], overflow: false };
}

// every answer box of the test, in solving order (block by block, column by column)
// An example as a line of text, its boxes as «☐» — for the lesson record (what was solved, where the
// mistakes were), since an open test gets other numbers every time.
const SIGN_TEXT = { add: "+", subtract: "−" };
export const answerText = (v) => (v == null ? "" : SIGN_TEXT[v] ?? String(v));
export function itemText(layout, itemKey) {
  for (const page of layout.pages) for (const b of page.blocks) for (const it of b.items) {
    if (`${b.block.id}:${it.index}` !== itemKey) continue;
    if (it.column) return `${it.column.a} ${SIGN_TEXT[it.column.op]} ${it.column.b} = ☐`;
    return it.tokens.map((t) => (t.t === "num" ? String(t.v) : t.t === "op" ? SIGN_TEXT[t.op] : t.t === "eq" ? "="
      : t.t === "arrow" ? `→${SIGN_TEXT[t.op]}${t.d}→` : t.t === "blank" ? "☐" : "")).filter(Boolean).join(" ");
  }
  return "";
}

export function blanksOf(layout) {
  const list = [];
  for (const page of layout.pages) {
    for (const b of page.blocks) {
      for (const it of b.items) {
        for (const t of it.tokens) {
          if (t.t !== "blank") continue;
          const key = `${b.block.id}:${it.index}:${t.i}`;
          // a mark (carry / borrowed digit over a column) is the child's help, not an answer: `aux`
          if (t.kind === "mark") list.push({ key, blockId: b.block.id, kind: "mark", w: 1, aux: true, item: `${b.block.id}:${it.index}`, pos: t.pos, op: it.column?.op, page: page.index });
          else list.push({ key, blockId: b.block.id, kind: t.kind, w: t.w, rtl: Boolean(t.rtl), answer: it.answers[t.i], item: `${b.block.id}:${it.index}`, page: page.index, ...(it.eq ? { eq: it.eq, bi: t.i } : {}) });
        }
      }
    }
  }
  return list;
}

const DIGIT_SPAN = { default: 0.78, 1: 0.55, 4: 0.7, 7: 0.6 };
const SIGN_SHIFT = (1 - DIGIT_SPAN.default) / 2;

export const COLORS = {
  grid: "#b9d3ea",
  ink: "#263131",
  muted: "#5b6663",
  frame: "#45524f",
  child: "#1d4ed8",
  // an empty answer cell on the screen: only tinted, no frame (owner, 2026-11-29)
  cellFill: "#d3e6f5",
  markFill: "#e8f1f8",
  focusFill: "#ffe48a",
  replace: "#93a9e6", // a digit in a picked cell: a new one goes over it
  gap: "#7f8e8b", // the frame of a gap inside an example, on paper
  // a right answer: a green clearly apart from the blue of an empty cell (owner, 2026-12-06 — the old #e3f5e9 was
  // hardly told from #d3e6f5), and a whole example right gets a green tick after it
  right: "#bfe9cb",
  tick: "#16a34a",
  wrong: "#fde8e8",
  fix: "#1f7a4f",
  teacher: "#e5121b",
  // «Образец»: the worked example's answers and its label — a quiet grey-blue, apart from the child's blue
  worked: "#6b7f99",
  workedFill: "#eef1f5", // the teacher's red pen: the dot by a wrong example
};

// The shapes of one page. Text is { k: "text", x, y (baseline), size, weight, fill, anchor };
// `values` (key → typed string), `marks` (key → "right"|"wrong"), `focus` (key) and
// `showAnswers` decide what the boxes show.
// `screen` (solving on the screen): the empty mark boxes over a column example are shown dashed, and
// the top digits get a tap target to cross them out.
export function pagePrimitives(layout, pageIndex, { test, values = {}, marks = null, focus = null, focusCell = null, showAnswers = false, answerTitle = false, screen = false } = {}) {
  const { grid } = layout;
  const page = layout.pages[pageIndex];
  const { cell, ox, oy } = grid;
  const X = (c) => ox + c * cell;
  const Y = (r) => oy + r * cell;
  const out = [];
  const lw = Math.max(0.3, cell * 0.06);
  // An input cell is only tinted, cell by cell, inset so the notebook grid stays visible between them;
  // on paper nothing at all (the notebook cells are the boxes, owner 2026-11-29). The tap target is a
  // separate invisible rect over the whole box.
  const hasGap = (it) => it.tokens.slice(0, -1).some((t) => t.t === "blank" && t.kind !== "mark");
  const tint = (c, r, w, fill) => {
    const g = 0.12;
    for (let k = 0; k < w; k += 1) out.push({ k: "rect", x: X(c + k) + g, y: Y(r) + g, w: cell - 2 * g, h: cell - 2 * g, rx: 0, stroke: "none", w2: 0, fill });
  };
  // Digits are the school hand of the column trainer (Primo), set in their cell the way the copybooks teach
  // (owner, 2026-11-29; the same rule as `propis2` on squared paper, docs/propis2.md «Клетка»): the whole
  // cell high — the ink touches the cell's bottom and top lines — and pressed to the cell's right side, the
  // room left on the left. Width on paper per digit (propis2's CELL_DIGIT_SPAN): 0.78 cell, «1» 0.55,
  // «4» 0.7, «7» 0.6 — Primo is squeezed or widened across only, which also brings its slant near the
  // copybook's 65°. Drawn from Primo's outlines (primoDigits.js) as a `glyph` shape, the same on screen
  // and in the PDF; Primo's line is thin for a 5 mm cell, so it is also stroked in its own colour.

  // the grid
  for (let c = 0; c <= grid.cols; c += 1) out.push({ k: "line", x1: X(c), y1: Y(0), x2: X(c), y2: Y(grid.rows), stroke: COLORS.grid, w: 0.18 });
  for (let r = 0; r <= grid.rows; r += 1) out.push({ k: "line", x1: X(0), y1: Y(r), x2: X(grid.cols), y2: Y(r), stroke: COLORS.grid, w: 0.18 });

  const text = (s, x, y, size, opts = {}) => out.push({ k: "text", text: String(s), x, y, size, weight: opts.weight ?? 700, fill: opts.fill ?? COLORS.ink, anchor: opts.anchor ?? "start" });
  const digitStroke = cell * 0.04;
  // one Primo digit, its ink box `w` × `h` with the bottom-right corner at (xr, yb) — outer edge of the
  // stroked ink
  const glyphAt = (ch, xr, yb, w, h, fill, stroke = digitStroke) => {
    const g = PRIMO_DIGITS[String(ch)];
    if (!g) return;
    const [x0, y0, x1, y1] = g.box;
    const pad = stroke / 2;
    const sy = (h - 2 * pad) / (y1 - y0);
    const sx = (w - 2 * pad) / (x1 - x0);
    // `ink`: the box the stroked digit fills — [left, top, width, height]
    out.push({ k: "glyph", ch: String(ch), d: g.d, m: [sx, 0, 0, -sy, xr - pad - sx * x1, yb - pad + sy * y0], fill, sw: stroke / sy, ink: [xr - w, yb - h, w, h] });
  };
  // on the cell's bottom line; a line's width short of the top and the right one (owner, 2026-11-29) —
  // so a digit never touches the frame of a box, the rule of a column or the cell on its right
  const gap = lw * 1.2;
  const digitAt = (s, c, r, fill = COLORS.ink) =>
    glyphAt(s, X(c + 1) - gap, Y(r + 1), (DIGIT_SPAN[s] ?? DIGIT_SPAN.default) * (cell - gap), cell - gap, fill);
  // a carry / borrowed digit over a column: small, as in a notebook — about half a cell high, in the
  // middle of its cell; the same slant and proportions as the big digits
  const MARK_H = 0.48;
  const markAt = (ch, xr, r) =>
    glyphAt(ch, xr, Y(r + 0.5) + cell * MARK_H / 2, (DIGIT_SPAN[ch] ?? DIGIT_SPAN.default) * cell * MARK_H, cell * MARK_H, COLORS.child, digitStroke * 0.8);
  // + − = drawn as strokes so they look the same on screen and in the PDF
  const opAt = (op, cx, cy, size, stroke = COLORS.ink) => {
    const a = size * 0.3;
    out.push({ k: "line", x1: cx - a, y1: cy, x2: cx + a, y2: cy, stroke, w: lw * 1.2, cap: "round" });
    if (op === "add") out.push({ k: "line", x1: cx, y1: cy - a, x2: cx, y2: cy + a, stroke, w: lw * 1.2, cap: "round" });
  };
  const eqAt = (cx, cy, size, stroke = COLORS.ink) => {
    const a = size * 0.28;
    out.push({ k: "line", x1: cx - a, y1: cy - size * 0.12, x2: cx + a, y2: cy - size * 0.12, stroke, w: lw * 1.2, cap: "round" });
    out.push({ k: "line", x1: cx - a, y1: cy + size * 0.12, x2: cx + a, y2: cy + size * 0.12, stroke, w: lw * 1.2, cap: "round" });
  };
  // < > = of a comparison, strokes too
  const cmpAt = (sign, cx, cy, size, stroke = COLORS.ink) => {
    if (sign === "=") { eqAt(cx, cy, size, stroke); return; }
    const a = size * 0.24;
    const h = size * 0.28;
    const tip = sign === "<" ? cx - a : cx + a;
    const back = sign === "<" ? cx + a : cx - a;
    out.push({ k: "path", d: `M ${back} ${cy - h} L ${tip} ${cy} L ${back} ${cy + h}`, stroke, w: lw * 1.2, fill: "none" });
  };
  const isCmp = (v) => v === "<" || v === ">" || v === "=";

  // the header of the first page
  if (pageIndex === 0 && !grid.screen) {
    const L = grid.lang;
    const title = (answerTitle ? `${sheetText(L, "Ответы")} · ` : "") + sheetTitle(L, test.title || "Лист по математике");
    text(title, X(1), Y(2) - cell * 0.22, cell * 1.05, { weight: 900 });
    if (test.nameLine !== false && !answerTitle) {
      const y = Y(4) - cell * 0.22;
      text(sheetText(grid.lang, "Имя"), X(1), y, cell * 0.7, { weight: 700, fill: COLORS.muted });
      out.push({ k: "line", x1: X(3.2), y1: Y(4) - cell * 0.12, x2: X(Math.floor(grid.cols * 0.62)), y2: Y(4) - cell * 0.12, stroke: COLORS.muted, w: 0.25 });
      const dc = Math.floor(grid.cols * 0.66);
      text(sheetText(grid.lang, "Дата"), X(dc), y, cell * 0.7, { weight: 700, fill: COLORS.muted });
      out.push({ k: "line", x1: X(dc + 2.4), y1: Y(4) - cell * 0.12, x2: X(grid.cols - 1), y2: Y(4) - cell * 0.12, stroke: COLORS.muted, w: 0.25 });
    }
  }

  for (const b of page.blocks) {
    const { block, no, r0, h } = b;
    out.push({ k: "rect", x: X(1), y: Y(r0), w: X(grid.cols - 1) - X(1), h: h * cell, rx: cell * 0.3, stroke: COLORS.frame, w2: lw, fill: "none", blockId: block.id, role: "frame" });
    // the number and the name on the frame's top line, the line broken under them (like a legend);
    // only the instruction stays inside
    let titleSize = cell * 0.72;
    const title = blockTitle(block, grid.lang) + (b.cont ? ` (${sheetText(grid.lang, "продолжение")})` : "");
    const fy = Y(r0);
    const tx = X(2) + cell * 0.7;
    // on a narrow screen a long name gets smaller instead of running over the frame
    const room = X(grid.cols - 2) - tx;
    if (grid.screen && textWidth900(title, titleSize) > room) titleSize = (titleSize * room) / textWidth900(title, titleSize);
    const tw = Math.min(textWidth900(title, titleSize), room);
    out.push({ k: "rect", x: X(2) - cell * 0.75, y: fy - cell * 0.5, w: tx + tw + cell * 0.3 - (X(2) - cell * 0.75), h: cell, rx: 0, stroke: "none", w2: 0, fill: "#ffffff" });
    out.push({ k: "circle", cx: X(2), cy: fy, r: cell * 0.42, stroke: COLORS.ink, w2: lw, fill: "#fff" });
    text(no, X(2), fy + cell * 0.22, cell * 0.6, { anchor: "middle", weight: 900 });
    text(title, tx, fy + titleSize * 0.36, titleSize, { weight: 900 });
    if (!b.cont) instructionLines(block, grid).forEach((line, i) => text(line, X(2), Y(r0 + 2 + i) - cell * 0.3, cell * 0.62, { weight: 600, fill: COLORS.muted }));

    for (const it of b.worked ? [b.worked, ...b.items] : b.items) {
      const isWorked = it === b.worked;
      if (isWorked) {
        const right = it.c0 + Math.max(...it.tokens.map((t) => t.c + (t.w ?? 1)));
        const label = sheetText(grid.lang, "Образец");
        const size = cell * 0.62;
        // after the example; on a narrow screen, where it wouldn't fit inside the frame, in the free row under it
        const fits = X(right + 1) + textWidth900(label, size) <= X(grid.cols - 2);
        const lr = fits ? it.r : it.r + it.height;
        text(label, fits ? X(right + 1) : X(it.c0), Y(lr + 1) - cell * 0.28, size, { weight: 800, fill: COLORS.worked });
      }
      // a wrong answer: a bright red dot left of the example, as a teacher's pen does (owner, 2026-12-01) —
      // never the right answer: the child finds the mistake himself («Исправить ошибки»)
      let wrongRow = null;
      let graded = 0;
      let rights = 0;
      let tickRow = null;
      for (const t of it.tokens) {
        const c = it.c0 + t.c;
        const r = it.r + (t.dr ?? 0);
        const itemKey = `${block.id}:${it.index}`;
        if (t.t === "digit") {
          digitAt(t.v, c, r);
          if (t.cross) {
            const key = `${itemKey}:${t.cross}`;
            if (values[key]) out.push({ k: "line", x1: X(c) + cell * 0.2, y1: Y(r + 1) - cell * 0.15, x2: X(c + 1) - cell * 0.12, y2: Y(r) + cell * 0.18, stroke: COLORS.child, w: lw * 1.3, cap: "round" });
            if (screen && !isWorked) out.push({ k: "rect", x: X(c), y: Y(r), w: cell, h: cell, rx: 0, stroke: "none", w2: 0, fill: "none", crossKey: key, role: "cross" });
          }
          continue;
        }
        if (t.t === "rule") {
          out.push({ k: "line", x1: X(c) + cell * 0.15, y1: Y(r), x2: X(c + t.w) - cell * 0.05, y2: Y(r), stroke: COLORS.ink, w: lw * 1.2, cap: "round" });
          continue;
        }
        if (t.t === "blank" && t.kind === "mark" && isWorked) continue; // the model shows the answer, not the carries
        if (t.t === "blank" && t.kind === "mark") {
          // carry / borrowed digit: small, over the column; on paper only what the child wrote
          const key = `${itemKey}:${t.i}`;
          const v = values[key] ?? "";
          const isFocus = focus === key;
          if (screen) {
            tint(c, r, 1, isFocus ? COLORS.focusFill : COLORS.markFill);
            out.push({ k: "rect", x: X(c), y: Y(r), w: cell, h: cell, rx: 0, stroke: "none", w2: 0, fill: "none", blankKey: key, role: "blank" });
          }
          if (v !== "") {
            const str = String(v).slice(0, 2);
            const mw = (ch) => (DIGIT_SPAN[ch] ?? DIGIT_SPAN.default) * cell * MARK_H;
            // centred in its cell, one digit or a pair («12»: the borrowed 1 in front) (owner, 2026-11-30)
            const step = cell * 0.08;
            const ws = [...str].map(mw);
            const total = ws.reduce((x, y) => x + y, 0) + step * (ws.length - 1);
            let xr = X(c + 0.5) - total / 2;
            [...str].forEach((ch, k) => { xr += ws[k]; markAt(ch, xr, r); xr += step; });
          }
          continue;
        }
        if (t.t === "op" && t.dr != null) { opAt(t.op, X(c + 0.5), Y(it.r + t.dr + 0.5), cell); continue; }
        if (t.t === "num") String(t.v).split("").forEach((d, k) => digitAt(d, c + k, r));
        // a sign in a line stands in the middle between the inks of its neighbours (as in propis2): the
        // digit on its left ends at the cell line, the one on its right starts ~0.22 cell into its cell
        else if (t.t === "op") opAt(t.op, X(c + 0.5) + SIGN_SHIFT * cell, Y(r + 0.5), cell);
        else if (t.t === "eq") eqAt(X(c + 0.5) + SIGN_SHIFT * cell, Y(r + 0.5), cell);
        else if (t.t === "rel") cmpAt(t.s, X(c + 0.5) + SIGN_SHIFT * cell, Y(r + 0.5), cell); // a given > or < («Пример»)
        else if (t.t === "arrow") {
          const y = Y(r + 0.5);
          out.push({ k: "line", x1: X(c) + cell * 0.2, y1: y, x2: X(c + 3) - cell * 0.25, y2: y, stroke: COLORS.ink, w: lw, cap: "round" });
          out.push({ k: "path", d: `M ${X(c + 3) - cell * 0.5} ${y - cell * 0.2} L ${X(c + 3) - cell * 0.22} ${y} L ${X(c + 3) - cell * 0.5} ${y + cell * 0.2}`, stroke: COLORS.ink, w: lw, fill: "none" });
          // the step above the arrow: sign in one cell, the number after it
          opAt(t.op, X(c + 0.5), Y(r - 0.5), cell * 0.9);
          String(t.d).split("").forEach((d, k) => digitAt(d, c + 1 + k, r - 1));
        } else if (t.t === "blank" && isWorked) {
          // the worked example's answers: written in, in the model's colour; no box to tap, nothing checked
          const v = it.answers[t.i];
          if (!screen && hasGap(it)) {
            const sw = lw * 0.8;
            const g = sw / 2 + 0.12;
            out.push({ k: "rect", x: X(c) - g, y: Y(r) - g, w: t.w * cell + 2 * g, h: cell + 2 * g, rx: cell * 0.08, stroke: COLORS.gap, w2: sw, fill: "none" });
          }
          if (screen) tint(c, r, t.w, COLORS.workedFill);
          if (t.kind === "sign") { if (v === "add" || v === "subtract") opAt(v, X(c + 0.5), Y(r + 0.5), cell, COLORS.worked); }
          else if (t.kind === "cmp") { if (isCmp(v)) cmpAt(v, X(c + 0.5), Y(r + 0.5), cell, COLORS.worked); }
          else {
            const ds = String(v ?? "").split("").slice(0, t.w);
            const shift = t.rtl ? t.w - ds.length : 0;
            ds.forEach((d, k) => digitAt(d, c + shift + k, r, COLORS.worked));
          }
        } else if (t.t === "blank") {
          const key = `${block.id}:${it.index}:${t.i}`;
          const answer = it.answers[t.i];
          const mark = marks?.[key] ?? null;
          const isFocus = focus === key;
          // on the screen every input cell is tinted; on paper (the PDF of a solved test too) only a
          // checked one is — green or red, still without a frame
          // one cell of a many-digit answer picked (cells.js): the box keeps its own colour, that cell is yellow
          const oneCell = isFocus && focusCell != null && t.kind !== "sign" && t.kind !== "cmp" && t.w > 1 ? focusCell : null;
          const fill = isFocus && oneCell == null ? COLORS.focusFill : mark === "right" ? COLORS.right : mark === "wrong" ? COLORS.wrong : screen ? COLORS.cellFill : null;
          if (fill) tint(c, r, t.w, fill);
          if (oneCell != null) tint(c + oneCell, r, 1, COLORS.focusFill);
          // on paper an example with a gap (3 + ☐ = 5, 7 ○ 5, a chain) keeps thin frames on all its boxes —
          // an empty notebook cell inside an example reads as a space (owner, 2026-11-29); an example
          // whose only box is its answer at the end (and a column) has none
          if (!screen && hasGap(it)) {
            // around the cells, just outside their grid lines — inside them the box looked smaller than a
            // cell (owner, 2026-11-29)
            const sw = lw * 0.8;
            const g = sw / 2 + 0.12;
            out.push({ k: "rect", x: X(c) - g, y: Y(r) - g, w: t.w * cell + 2 * g, h: cell + 2 * g, rx: cell * 0.08, stroke: COLORS.gap, w2: sw, fill: "none" });
          }
          out.push({ k: "rect", x: X(c), y: Y(r), w: t.w * cell, h: cell, rx: 0, stroke: "none", w2: 0, fill: "none", blankKey: key, role: "blank", cells: t.kind !== "sign" && t.kind !== "cmp" && t.w > 1 ? t.w : 1, rtl: Boolean(t.rtl) });
          const shown = showAnswers ? (typeof answer === "number" ? String(answer) : answer) : values[key] ?? "";
          const ink = showAnswers ? COLORS.fix : COLORS.child;
          if (t.kind === "sign") {
            if (shown === "add" || shown === "subtract") opAt(shown, X(c + 0.5), Y(r + 0.5), cell, ink);
          } else if (t.kind === "cmp") {
            if (isCmp(shown)) cmpAt(shown, X(c + 0.5), Y(r + 0.5), cell, ink);
          } else {
            const ds = String(shown).split("").slice(0, t.w);
            // a column answer is written from the right: its digits stand under their places
            const shift = t.rtl ? t.w - ds.length : 0;
            // the digit in the picked cell is pale: what is typed next goes over it
            ds.forEach((d, k) => { if (d !== " ") digitAt(d, c + shift + k, r, oneCell === shift + k ? COLORS.replace : ink); });
          }
          if (mark === "wrong" && wrongRow == null) wrongRow = r;
          if (t.kind !== "mark") {
            graded += 1;
            if (mark === "right") rights += 1;
            tickRow = r;
          }
        }
      }
      if (wrongRow != null) {
        const left = it.c0 + Math.min(...it.tokens.map((t) => t.c));
        out.push({ k: "circle", cx: X(left) - cell * 0.45, cy: Y(wrongRow + 0.5), r: cell * 0.25, stroke: "none", w2: 0, fill: COLORS.teacher });
      }
      // every answer of the example right: a green tick in the cell after it, on the answer's row
      if (graded && rights === graded) {
        const right = it.c0 + Math.max(...it.tokens.map((t) => t.c + (t.w ?? 1)));
        const x = X(right) + cell * 0.12;
        const y = Y(tickRow);
        out.push({ k: "path", d: `M ${x + cell * 0.14} ${y + cell * 0.52} L ${x + cell * 0.38} ${y + cell * 0.76} L ${x + cell * 0.82} ${y + cell * 0.22}`, stroke: COLORS.tick, w: cell * 0.12, fill: "none" });
      }
    }
  }
  return out;
}

// «До конца страницы» (owner, 2026-12-06): the number of examples that makes the block fill what is left of the page it
// starts on — the most that still keep it in one part on that page (a narrow mask then repeats its examples; the
// block's panel says so). Binary search: a block only grows with its count.
export function fillCount(test, blockIndex, min, max) {
  const block = test.blocks[blockIndex];
  if (!block) return null;
  const pagesOf = (t) => layoutTest(t).pages.filter((p) => p.blocks.some((b) => b.block.id === block.id)).map((p) => p.index);
  const page0 = pagesOf(test)[0];
  const ok = (n) => {
    const ps = pagesOf({ ...test, blocks: test.blocks.map((b, i) => (i === blockIndex ? { ...b, count: n } : b)) });
    return ps.length === 1 && ps[0] === page0;
  };
  if (!ok(min)) return null;
  let lo = min, hi = max;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid; else hi = mid - 1;
  }
  return lo;
}
