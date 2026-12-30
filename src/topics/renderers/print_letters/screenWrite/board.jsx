import { CELL, glyphWidth, outerPlaces } from "./boardGeometry";

// The board shared by the screen modes of print_letters — «Пишу на экране» (ScreenWriteView) and
// «Почини букву» (../fixLetter/FixLetterView): the ordinary notebook grid edge to edge, the letter's own
// cells lightly tinted inside a thin dashed frame with dashed guide lines, and a quiet tone.

// Red ruler ticks on the top and bottom lines of the letter's own cells only (owner: «рисками только ту
// зону, где мы рисуем букву»), in each of those cells: a long one at the
// middle, short ones at ¼ and ¾ (owner, 2026-11-04: «риски как на линейке… по верхней и нижней линиям…
// красного цвета»). Red, so they are read neither as the grid nor as a path to trace; they mark where
// a stroke starts (Т's stick at ¾, О's top at ½) without lines through the cell. Earlier tries: dashed
// lines across the board (read as «trace me»), Ilyukhina's big cell (thirds — too hard to see).
// Replaced 2026-11-06 by guide lines, the ticks' places kept:
// Guide lines instead of ticks (owner, 2026-11-06: «риски выглядят инородно… такие же тонкие пунктирные
// линии вместо рисок»): inside the letter's frame only, top to bottom, in the frame's thin dashes — at the
// middle of each cell as the frame, at ¼ and ¾ paler (the old long and short ticks). Only inside the
// letter's own width (a wide letter's second cell gets only the ¼ line).
function RulerLines({ width, top = 0 }) {
  const lines = [];
  for (let c = 0; c < width; c += CELL) {
    for (const [dx, cls] of [[CELL / 4, "plw-guide plw-guide--q"], [CELL / 2, "plw-guide"], [(3 * CELL) / 4, "plw-guide plw-guide--q"]]) {
      const x = c + dx;
      if (x > width - 1) continue;
      lines.push(<line key={`g${x}`} x1={x} y1={top} x2={x} y2={2 * CELL} className={cls} />);
    }
  }
  return <g>{lines}</g>;
}

// `frame` (the modes' «Рамка», on by default; owner, 2026-11-06: «тонкий контур пространства для
// буквы, чтобы было видно какая ширина буквы ожидается… обозначить где должна буква начинаться»): a thin
// outline of the letter's place — its width × 2 cells — in the ticks' red, paler, so the outline and the
// ticks read as one ruler, not as a path to trace; the place inside lightly tinted. Off: the bare grid.
// `guides` («Вспомогательные линии», on by default, owner 2026-11-06): the dashed lines inside the letter's
// place, a setting of its own beside «Рамка».
export function Grid({ box, card, frame = true, guides = true }) {
  const w = glyphWidth(card);
  const places = outerPlaces(card);
  const lines = [];
  const x1 = box.x0 + box.w, y1 = box.y0 + box.h;
  for (let x = Math.floor(box.x0 / CELL) * CELL; x <= x1; x += CELL) {
    lines.push(<line key={`x${x}`} x1={x} y1={box.y0} x2={x} y2={y1} className="plw-grid-cell" />);
  }
  for (let y = Math.floor(box.y0 / CELL) * CELL; y <= y1; y += CELL) {
    lines.push(<line key={`y${y}`} x1={box.x0} y1={y} x2={x1} y2={y} className="plw-grid-cell" />);
  }
  return (
    <g>
      <rect x={box.x0} y={box.y0} width={box.w} height={box.h} className="plw-paper" />
      {frame && <rect x={0} y={0} width={w} height={2 * CELL} className="plw-cell-own" />}
      {frame && places.map((p) => <rect key={p.side} x={p.x} y={p.y} width={p.w} height={p.h} className="plw-cell-own" />)}
      {lines}
      {frame && <rect x={0} y={0} width={w} height={2 * CELL} className="plw-frame" />}
      {/* three sides: the fourth is the letter's own frame (for Ц Щ — the line under the tail's pocket) */}
      {frame && places.map((p) => {
        const [near, far] = p.side === "top" ? [p.y + p.h, p.y] : [p.y, p.y + p.h];
        const open = p.x > 0 ? ` L ${p.x},${near}` : ""; // the pocket's top is not on the letter's frame
        return <path key={p.side} d={`M ${p.x},${near} L ${p.x},${far} L ${p.x + p.w},${far} L ${p.x + p.w},${near}${open}`} className="plw-frame" />;
      })}
      {guides && <RulerLines width={w} top={places.find((p) => p.side === "top")?.y} />}
    </g>
  );
}

