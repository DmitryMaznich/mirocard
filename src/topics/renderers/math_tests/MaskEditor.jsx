import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  MASK_PRESETS, PRESET_GROUPS, REL, ACT, INEQ, normalizeMask, fixSeeks, relSign, relIndex, relAllowed, isSeek, seekable, limits, maxPlaces,
  formWhyNot, formOf, cAny, cLink, relParts, relOf, num, cellName, linkFormula, parseFormula, sign, growRows, cellSpan, cellOfSpan, rowValues,
} from "./mask.js";
import { buildBlock } from "./blocks.js";
import SheetSvg from "./SheetSvg.jsx";
import RangeBar from "./RangeBar.jsx";
import { layoutTest, textWidth900 } from "./layout.js";
import { IconRefresh } from "./icons";
import { translateUi } from "../../../shared/i18n/uiLanguage.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { sheetText } from "./sheetText.js";

// «Пример» of «Листы по математике»: the mask editor (owner, 2026-11-30; the live prototype is
// docs/mockups/math-tests-constructor-2026-11-30/index.html). The example is written on a notebook page
// like a column: numbers by units, the sign on the line between them, a «?» on the right — the child writes
// this number; the button left of an action sign — «через десяток» (no / yes / as it comes).
// one notebook cell of the editor: as large as the panel lets (2026-11-30: a fixed 44 px ran a wide mask off
// the right edge of the 340-px side panel)
const R_MAX = 44;
// «поле ввода» is on: a tick, not a «?» — the empty dashed circle is «off» (owner, 2026-12-09)
const TickIcon = () => (
  <svg viewBox="0 0 24 24" width="55%" height="55%" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
const R_MIN = 30;

const REGROUP_NEXT = { none: "with", with: "any", any: "none" };
// interface text: keys of src/shared/i18n/mathTestsMessages.js
const REGROUP_TIP = { none: "mathTests.mask.regroupNone", with: "mathTests.mask.regroupWith", any: "mathTests.mask.regroupAny" };
const PLACE = (i) => translateUi(`mathTests.mask.place${i}`);
// a link's relation in words: «на 3 меньше»
function relWords(rel) {
  const r = relParts(rel);
  if (!r) return "";
  return r.op === "+" ? translateUi("mathTests.mask.rel.more", { n: r.n }) : r.op === "−" ? translateUi("mathTests.mask.rel.less", { n: r.n }) : translateUi(`mathTests.mask.rel.${r.op}`);
}
// a link: this digit depends on a digit of another number (owner, 2026-12-18; mockup math-tests-mask-links-2026-12-18)
function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  );
}

// an arc jumping over «10»: to the right for «+», to the left for «−», both ways for «±»
function TenArc({ dir }) {
  return (
    <>
      <path d="M5 12 Q14 0 23 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      {dir !== "l" && <path d="M19.4 11 23.1 12.3 23.8 8.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
      {dir !== "r" && <path d="M8.6 11 4.9 12.3 4.2 8.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
      <text x="14" y="25.5" textAnchor="middle" fontFamily="Nunito, system-ui, sans-serif" fontSize="11" fontWeight="900" fill="currentColor">10</text>
    </>
  );
}
export function TenIcon({ dir = "r", mode = "with" }) {
  if (mode === "any") {
    // «as it comes»: the frame is the square loop arrows, the arc inside
    return (
      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 22V7.5a3 3 0 0 1 3-3H29" /><path d="m25.5 1.2 3.5 3.3-3.5 3.3" />
          <path d="M32.5 14v14.5a3 3 0 0 1-3 3H7" /><path d="m10.5 34.8-3.5-3.3 3.5-3.3" />
        </g>
        <g transform="translate(6.5 6.5) scale(.82)"><TenArc dir={dir} /></g>
      </svg>
    );
  }
  return <svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><TenArc dir={dir} /></svg>;
}
const dirOf = (s) => (s === "+" ? "r" : s === "−" ? "l" : "b");

function FlagIcon() {
  return (
    <svg className="mx-flag-i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 21V4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M5 4.5c4-2.2 7 2.2 14 0v9c-7 2.2-10-2.2-14 0z" fill="currentColor" />
    </svg>
  );
}

function cellClass(c) {
  if (c.k === "ln") return "ln";
  return c.k === "any" ? "any" : c.k === "all" ? "all" : c.k === "opt" ? "opt" : c.k === "r" || c.f ? "lim" : "fix";
}
// a span in a cell: «≥5», «≤3», «3–7», one digit large; «любая» is the plain dot
function spanText(lo, hi, low) {
  return hi === 9 ? <><small>≥</small>{lo}</> : lo === low ? <><small>≤</small>{hi}</> : <small>{lo}–{hi}</small>;
}
function CellInner({ c, lead, mark }) {
  if (c.k === "ln") return <small className="mx-ln-t">{mark}</small>;
  if (c.k === "d") return c.f ? <><small>{c.f === "ge" ? "≥" : "≤"}</small>{c.d}</> : <>{c.d}</>;
  if (c.k === "all") return <small>0–9</small>;
  if (c.k === "r") return c.lo === c.hi ? <>{c.lo}</> : c.lo === 0 && c.hi === 9 ? <small>0–9</small> : spanText(c.lo, c.hi, lead ? 1 : 0);
  if (c.k === "opt" && ((c.lo ?? 1) !== 1 || (c.hi ?? 9) !== 9)) return c.lo === c.hi ? <>{c.lo}</> : spanText(c.lo, c.hi, 1);
  return null;
}
// the span in words, over the bar
function spanWords(lo, hi, low, single) {
  if (lo === hi) return translateUi("mathTests.mask.only", { n: lo });
  const zero = single && lo === 0;
  if (lo === low && hi === 9) return translateUi(zero ? "mathTests.mask.anyZero" : "mathTests.mask.any");
  if (hi === 9) return translateUi("mathTests.mask.andMore", { n: lo });
  if (lo === low) return translateUi(zero ? "mathTests.mask.andLessZero" : "mathTests.mask.andLess", { n: hi });
  return translateUi("mathTests.mask.fromTo", { lo, hi });
}

// how an example of this block looks: a few of them, large, right under the mask — a parent sees at once what a
// change of the mask does (owner, 2026-12-09: the look of the example, not a piece of the sheet; the sheet is there)
// «Другой пример» rolls other numbers for the sample only — the sheet keeps its own (a look at the kind, not a
// change of the sheet)
const FORM_OPTIONS = [["line", "mathTests.opt.line"], ["chain", "mathTests.opt.chain"], ["column", "mathTests.opt.column"]];
const FORM_NO = { chain: "mathTests.mask.formChainOnly", column: "mathTests.mask.formColumnOnly" };
const COLS_OPTIONS = [["auto", "mathTests.opt.auto"], [1, "1"], [2, "2"], [3, "3"]]; // the chip draws a «columns» icon before it
function ExampleSamples({ preview, blockId, width, form, why, cols, worked, onPatch }) {
  const { t: tr } = useUiTranslation();
  const [salt, setSalt] = useState(0);
  const { test } = preview;
  const layout = useMemo(() => {
    if (!salt) return preview.layout;
    const b = test.blocks.find((x) => x.id === blockId);
    return b ? layoutTest({ ...test, blocks: [{ ...b, seed: ((b.seed + salt * 7919) % 2 ** 30) || 1 }] }) : preview.layout;
  }, [salt, preview.layout, test, blockId]);
  let found = null;
  layout.pages.some((pg, pageIndex) => pg.blocks.some((b) => (b.block.id === blockId && b.items.length ? (found = { pageIndex, b }) : false)));
  if (!found) return null;
  const { cell, ox, oy } = layout.grid;
  const cropOf = (it) => {
    const arrows = it.tokens?.some((t) => t.t === "arrow");
    const top = it.r - (arrows ? 1.4 : 0.35);
    const h = (it.height ?? 1) + (arrows ? 1.4 : 0.35) + 0.35;
    return { x: ox + (it.c0 - 0.35) * cell, y: oy + top * cell, w: (it.width + 0.7) * cell, h: h * cell };
  };
  const GAP = 18;
  let shown = [];
  let scale = 1;
  for (let n = Math.min(3, found.b.items.length); n >= 1; n -= 1) {
    shown = found.b.items.slice(0, n).map((it) => ({ it, crop: cropOf(it) }));
    const sum = shown.reduce((a, x) => a + x.crop.w, 0);
    scale = Math.min(7, (width - 24 - GAP * (n - 1)) / sum);
    if (scale >= 4) break;
  }
  return (
    <div className="mx-sample">
      <div className="mx-sample-h">
        <span className="mx-sample-t">{tr("mathTests.mask.view")}</span>
        <div className="mx-sample-ctl">
          <label className="mx-pick" title={[tr("mathTests.mask.form"), ...Object.entries(FORM_NO).filter(([v]) => why[v]).map(([v, t]) => `${tr(FORM_OPTIONS.find((o) => o[0] === v)[1])} — ${tr(t)}`)].join(". ")}>
            <select aria-label={tr("mathTests.mask.form")} value={form} onChange={(e) => onPatch({ form: e.target.value })}>
              {FORM_OPTIONS.map(([v, t]) => <option key={v} value={v} disabled={Boolean(why[v])} title={why[v] || undefined}>{tr(t)}</option>)}
            </select>
          </label>
          <label className="mx-pick mx-pick--cols" title={tr("mathTests.mask.colsTip")}>
            <select aria-label={tr("mathTests.mask.cols")} value={String(cols)} onChange={(e) => onPatch({ cols: e.target.value === "auto" ? "auto" : Number(e.target.value) })}>
              {COLS_OPTIONS.map(([v, t]) => <option key={v} value={String(v)}>{v === "auto" ? tr(t) : t}</option>)}
            </select>
          </label>
          {/* «Образец»: one more example over the block, solved (owner, 2026-12-19) */}
          <button type="button" className={`mx-worked${worked ? " is-on" : ""}`} aria-pressed={worked} title={tr("mathTests.mask.workedTip")}
            onClick={() => onPatch({ worked: !worked })}>{tr("mathTests.mask.worked")}</button>
        <button type="button" className="mx-sample-more" onClick={() => setSalt((x) => x + 1)} title={tr("mathTests.mask.anotherTip")} aria-label={tr("mathTests.mask.another")}><IconRefresh /></button>
        </div>
      </div>
      <div className="mx-sample-row">
        {shown.map(({ it, crop }) => (
          <SheetSvg key={it.index} layout={layout} pageIndex={found.pageIndex} test={test} crop={crop} scale={Math.max(1, scale)} bare className="mx-sample-svg" />
        ))}
      </div>
    </div>
  );
}

// the formula of a linked cell: «B2 = A2 − 3»; the right side can be typed (A2, A2 + 1, A2 − 3, 10 − A2) — a valid
// one applies at once, a wrong one waits for Enter / leaving the field to say what's wrong
function Formula({ name, value, parse, onCell }) {
  const { t: tr } = useUiTranslation();
  const [text, setText] = useState(value);
  const [err, setErr] = useState(null);
  const check = (t, say) => {
    const r = parse(t);
    if (r.cell) { setErr(null); if (t.replace(/\s/g, "") !== value.replace(/\s/g, "")) onCell(r.cell); } else if (say) setErr(r);
  };
  return (
    <div className="mx-fml">
      <label className="mx-fml-row">
        <span className="mx-fml-name"><b className="mx-name mx-name--lg">{name}</b> =</span>
        <input value={text} spellCheck={false} autoCapitalize="characters" autoComplete="off" aria-label={tr("mathTests.mask.fmlLabel", { name })}
          onChange={(e) => { setText(e.target.value); setErr(null); check(e.target.value, false); }}
          onBlur={() => check(text, true)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); check(text, true); } }} />
      </label>
      {err && <div className="mx-fml-err">{tr(`mathTests.mask.fml.${err.err}`, { name: err.name ?? "" })}</div>}
    </div>
  );
}

// `lang` — the sheet's language: the names of the ready masks as they will be printed
export default function MaskEditor({ block, onPatch, preview = null, lang = "ru" }) {
  const { t: tr } = useUiTranslation();
  const boxRef = useRef(null);
  const [avail, setAvail] = useState(0);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const measure = () => setAvail(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const m = useMemo(() => fixSeeks(normalizeMask(block.mask)), [block.mask]);
  const [sel, setSel] = useState(null); // {kind: "cell", row, cell} | {kind: "sign", row} | {kind: "add"}
  // picking the digit a cell depends on: the other numbers' digits light up, a tap links to it
  // kept as the cell it was started for: another cell picked — the picking is over
  const selKey = sel ? `${sel.kind}:${sel.row}:${sel.cell}` : "";
  const [linkFor, setLinkFor] = useState("");
  const linking = Boolean(selKey) && linkFor === selKey;
  const setLinking = (on) => setLinkFor(on ? selKey : "");
  // a cell or a sign picked: the open legend folds, so the picker stands right under the paper (owner, 2026-12-02)
  const legendRef = useRef(null);
  useEffect(() => { if (sel && legendRef.current?.open) legendRef.current.open = false; }, [sel]);
  const lim = useMemo(() => limits(m), [m]);
  const built = buildBlock(block);
  const why = formWhyNot(m);
  const form = formOf(m, block.form);

  const set = (rows, seeks = m.seeks, extra = {}) => {
    const next = fixSeeks(normalizeMask({ rows, seeks }));
    onPatch({ mask: next, form: formOf(next, extra.form ?? block.form), preset: null, ...extra });
  };
  const rowsCopy = () => m.rows.map((r) => (r.t === "num" ? { ...r, cells: r.cells.map((c) => ({ ...c })) } : { ...r }));

  // layout: column 0 — «через десяток», 1 — signs, then the places (with an «add» cell), then the «?» column
  const widest = Math.max(1, ...m.rows.map((r, i) => (r.t !== "num" ? 0 : r.cells.length + (growRows(m, i) ? 1 : 0))));
  const units = 1 + widest;
  const togCol = units + 1;
  const cols = Math.max(5, togCol + 1);
  const R = avail ? Math.max(R_MIN, Math.min(R_MAX, Math.floor(avail / cols))) : R_MAX;
  // the paper spans the whole width and the example stands in its middle, on whole cells (owner, 2026-12-09)
  const fullCols = avail ? Math.max(cols, Math.floor(avail / R)) : cols;
  // a number grows to the left: the example's right edge is pinned near the middle (as if it were 6 cells
  // wide), so a new place appears right under the finger that tapped «добавить разряд» and the digits never
  // jump a cell; only on a narrow panel does the example slide to fit
  const used = widest + 4; // + the letters of the numbers on the right
  const padCols = Math.max(0, Math.min(fullCols - used, Math.floor((fullCols + 6) / 2) - used));
  const padX = avail ? Math.max(0, Math.floor((avail - fullCols * R) / 2)) : 0;
  const rel = relSign(m);
  const can = new Set(seekable(m));

  const items = [];
  const warns = [];
  let k = -1;
  const selCell = sel?.kind === "cell" ? m.rows[sel.row]?.cells?.[sel.cell] ?? null : null;
  const nthOf = (row) => m.rows.slice(0, row + 1).filter((r) => r.t === "num").length;
  const linkTo = (row, at) => {
    const rows = rowsCopy();
    rows[sel.row].cells[sel.cell] = cLink(row, at, selCell?.k === "ln" ? selCell.rel : "eq");
    set(rows);
    setLinking(false);
  };
  m.rows.forEach((row, i) => {
    if (row.t === "sign") {
      const y = (k + 2) * R;
      const isRel = REL.has(row.s);
      const on = sel?.kind === "sign" && sel.row === i;
      items.push(
        <button key={`s${i}`} type="button" className={`mx-chip${isRel ? " mx-chip--rel" : ""}${isSeek(m, i) ? " mx-chip--seek" : ""}${on ? " is-sel" : ""}`}
          style={{ left: R * 1.5, top: y }} onClick={() => setSel(on ? null : { kind: "sign", row: i })} aria-label={tr("mathTests.mask.sign", { s: row.s })}>
          {isSeek(m, i) ? "?" : row.s}
        </button>,
      );
      if (ACT.has(row.s)) {
        const mode = row.rg ?? "any";
        items.push(
          <button key={`r${i}`} type="button" className={`mx-rg mx-rg--${mode}`} style={{ left: R * 0.5 - R * 0.39, top: y }}
            title={tr("mathTests.mask.tapToChange", { tip: tr(REGROUP_TIP[mode]) })} aria-label={tr(REGROUP_TIP[mode])}
            onClick={() => { const rows = rowsCopy(); rows[i].rg = REGROUP_NEXT[mode]; set(rows); }}>
            <TenIcon dir={dirOf(row.s)} mode={mode} />
          </button>,
        );
      }
      return;
    }
    k += 1;
    const top = (k + 1) * R;
    const n = row.cells.length;
    const maxLen = maxPlaces(lim, i);
    const win = isSeek(m, i);
    const grown = growRows(m, i);
    if (grown) {
      items.push(
        <button key={`a${i}`} type="button" className="mx-cell mx-cell--add" style={{ left: (units - n) * R, top }} title={tr("mathTests.mask.addPlace")} aria-label={tr("mathTests.mask.addPlace")}
          onClick={() => { set(grown); setSel({ kind: "cell", row: i, cell: 0 }); }} />,
      );
    }
    row.cells.forEach((c, j) => {
      const tooLong = lim[i] && n - j > maxLen;
      if (tooLong) warns.push(maxLen === 1 ? tr("mathTests.mask.tooLongOne", { no: k + 1 }) : tr("mathTests.mask.tooLong", { no: k + 1, max: maxLen }));
      const on = sel?.kind === "cell" && sel.row === i && sel.cell === j;
      const at = n - 1 - j;
      const target = linking && selCell && i !== sel.row && c.k !== "ln";
      const src = !linking && selCell?.k === "ln" && selCell.row === i && selCell.at === at;
      items.push(
        <button key={`c${i}-${j}`} type="button" className={`mx-cell mx-cell--${cellClass(c)}${win ? " mx-cell--win" : ""}${tooLong ? " mx-cell--bad" : ""}${on ? " is-sel" : ""}${target ? " mx-cell--target" : ""}${src ? " mx-cell--src" : ""}`}
          style={{ left: (units - (n - 1 - j)) * R, top }}
          onClick={() => { if (linking) { if (target) linkTo(i, at); return; } setSel(on ? null : { kind: "cell", row: i, cell: j }); }}
          aria-label={tr("mathTests.mask.cellOf", { no: k + 1, place: PLACE(n - 1 - j) })}>
          <CellInner c={c} lead={j === 0 && n > 1} mark={c.k === "ln" ? linkFormula(m.rows, c).replace(/ /g, "") : null} />
        </button>,
      );
    });
    if ((rel === "=" || INEQ.has(rel)) && can.has(i)) {
      items.push(
        <button key={`t${i}`} type="button" className={`mx-tog${win ? " is-on" : ""}`} style={{ left: togCol * R + R / 2, top: top + R / 2 }}
          title={tr("mathTests.mask.window")} aria-pressed={win} aria-label={tr("mathTests.mask.window")}
          onClick={() => {
            let seeks;
            if (m.seeks.some((s) => m.rows[s].t === "sign")) seeks = [i];
            else if (win) seeks = m.seeks.length > 1 ? m.seeks.filter((s) => s !== i) : m.seeks;
            else seeks = [...m.seeks, i];
            set(m.rows, seeks);
          }}>{win && <TickIcon />}</button>,
      );
    }
  });
  const endY = (k + 2) * R;
  // coordinates: places 1, 2, 3 … over the columns from the units, numbers A, B, C … on the right
  const hasTog = rel === "=" || INEQ.has(rel);
  // the headers are tabs: one over each place's column and one right of each number, inset like the cells
  // and sitting on the grid line next to them, so a tab reads as the top (or the end) of its column (row);
  // the chosen cell tints its column's and its row's tab and puts an amber bar on the side facing it,
  // a link's source does the same in purple
  {
    const H = Math.round(R * 0.6);
    const W = Math.round(R * 0.5);
    // the place's word under its number; the short form where the full one doesn't fit the tab
    const fullFits = Math.max(...[0, 1, 2, 3].map((p) => textWidth900(PLACE(p).toUpperCase(), Math.max(8.5, R * 0.15)) * 1.08)) <= R - 12;
    const real = Math.max(...m.rows.map((r) => (r.t === "num" ? r.cells.length : 0)));
    const selAt = selCell ? m.rows[sel.row].cells.length - 1 - sel.cell : -1;
    const srcRow = selCell?.k === "ln" && !linking ? selCell.row : -1;
    const srcAt = srcRow >= 0 ? selCell.at : -1;
    const tone = (on, src) => (on ? " is-on" : src ? " is-src" : "");
    for (let p = 0; p < widest; p++) {
      items.push(
        <span key={`axx${p}`} className={`mx-ax mx-ax--x${p >= real ? " is-ghost" : ""}${tone(p === selAt, p === srcAt)}`} style={{ left: (units - p) * R + 3, top: R - H, width: R - 6, height: H }} aria-hidden="true">
          <b>{p + 1}</b><small>{fullFits ? PLACE(Math.min(3, p)) : tr(`mathTests.mask.placeShort${Math.min(3, p)}`)}</small>
        </span>,
      );
    }
    let nk = 0;
    m.rows.forEach((r, i) => {
      if (r.t !== "num") return;
      nk += 1;
      items.push(
        <span key={`axy${i}`} className={`mx-ax mx-ax--y${tone(selCell && i === sel.row, i === srcRow)}`} style={{ left: (hasTog ? togCol + 1 : togCol) * R, top: nk * R + 3, width: W, height: R - 6 }} aria-hidden="true">
          {cellName(m.rows, i, 0).slice(0, -1)}
        </span>,
      );
    });
    if (hasTog) items.push(
      <span key="th" className="mx-ax mx-ax--x mx-ax--tog" style={{ left: togCol * R + 3, top: R - H, width: R - 6, height: H }} aria-hidden="true">
        {(() => { const w = tr("mathTests.mask.windowHead"); const i = w.indexOf(" "); return i > 0 ? <><small>{w.slice(0, i)}</small><small>{w.slice(i + 1)}</small></> : <small>{w}</small>; })()}
      </span>,
    );
  }
  items.push(<button key="addsign" type="button" className={`mx-chip mx-chip--add${sel?.kind === "add" ? " is-sel" : ""}`} style={{ left: R * 1.5, top: endY }} title={tr("mathTests.mask.addSign")} aria-label={tr("mathTests.mask.addSign")} onClick={() => setSel(sel?.kind === "add" ? null : { kind: "add" })} />);

  // ── the picker under the page ──
  let picker = null;
  const selOk = sel && (sel.kind === "add" || (m.rows[sel.row] && (sel.kind === "sign" ? m.rows[sel.row].t === "sign" : m.rows[sel.row].t === "num" && m.rows[sel.row].cells[sel.cell])));
  if (selOk && (sel.kind === "sign" || sel.kind === "add")) {
    const row = sel.kind === "sign" ? m.rows[sel.row] : null;
    const at = sel.kind === "add" ? null : sel.row;
    const relUsed = ["≶", ">", "<"].some((g) => !relAllowed(m, g, at)); // «=» may still repeat — a chain of equal parts
    const pickSign = (g) => {
      const rows = rowsCopy();
      let seeks = m.seeks;
      if (sel.kind === "add") { rows.push(sign(g), num(cAny())); if (REL.has(g) && relIndex(m) < 0) seeks = []; setSel(null); }
      else { rows[sel.row] = sign(g, rows[sel.row].rg ?? "any"); if (REL.has(g)) seeks = []; }
      set(rows, seeks);
    };
    const canSeek = sel.kind === "sign" && rel === "=" && ACT.has(row.s);
    picker = (
      <div className="mx-picker">
        <div className="mx-picker-t">{tr(sel.kind === "add" ? "mathTests.mask.nextSign" : "mathTests.mask.signWord")}: {tr("mathTests.mask.signHelp")}{relUsed ? tr("mathTests.mask.relUsed") : ""}</div>
        <div className="mx-tiles">
          {["+", "−", "±", "=", "≶", ">", "<"].map((g) => (
            <button key={g} type="button" className={`mx-tile mx-tile--sign${row?.s === g ? " is-on" : ""}`} disabled={!relAllowed(m, g, at)} onClick={() => pickSign(g)}>{g}</button>
          ))}
          {sel.kind === "sign" && <button type="button" className="mx-tile mx-tile--del" onClick={() => { set(rowsCopy().slice(0, sel.row), m.seeks.filter((s) => s < sel.row)); setSel(null); }}>{tr("mathTests.mask.dropSign")}</button>}
        </div>
        {canSeek && (
          <div className="mx-signseek">
            <button type="button" className={`mx-tile${isSeek(m, sel.row) ? " is-win" : ""}`}
              onClick={() => { const rows = rowsCopy(); const on = isSeek(m, sel.row); if (!on) rows[sel.row].s = "±"; set(rows, on ? [] : [sel.row]); }}>
              {tr("mathTests.mask.childSets")}
            </button>
            <span>{tr(isSeek(m, sel.row) ? "mathTests.mask.signWindow" : "mathTests.mask.signChild")}</span>
          </div>
        )}
      </div>
    );
  } else if (selOk && sel.kind === "cell") {
    const row = m.rows[sel.row];
    const c = row.cells[sel.cell], n = row.cells.length, lead = sel.cell === 0;
    const maxLen = maxPlaces(lim, sel.row);
    const hiLead = lim[sel.row] && lead && n === maxLen ? Math.floor(lim[sel.row][1] / 10 ** (n - 1)) : 9;
    const put = (cell) => { const rows = rowsCopy(); rows[sel.row].cells[sel.cell] = cell; set(rows); };
    const single = n === 1;
    const multiLead = lead && n > 1;
    const low = multiLead ? 1 : 0; // a lead place never 0; a one-place number may be 0 — on purpose, by the bar
    const [lo, hi] = cellSpan(c, multiLead, single);
    const isOpt = c.k === "opt";
    const putSpan = (a, b, opt = isOpt) => put(cellOfSpan(a, Math.min(b, hiLead), multiLead, single, opt));
    const nth = nthOf(sel.row);
    const vals = rowValues(row);
    const rp = c.k === "ln" ? relParts(c.rel) ?? { op: "eq", n: 0 } : null;
    // the slider's value: 3 more → 3, 3 less → −3, the same → 0 (and «до 10» puts it in the middle)
    const rv = !rp || rp.op === "eq" || rp.op === "to10" ? 0 : rp.op === "+" ? rp.n : -rp.n;
    const stepTo = (v) => put(cLink(c.row, c.at, v === 0 ? "eq" : relOf(v > 0 ? "+" : "−", Math.min(9, Math.abs(v)))));
    const others = m.rows.some((r, i) => i !== sel.row && r.t === "num");
    const name = cellName(m.rows, sel.row, n - 1 - sel.cell);
    // picking the source: one slim bar, the lit digits on the sheet are the point (owner, 2026-12-18)
    if (linking) picker = (
      <div className="mx-picker mx-picker--cell mx-ln-bar">
        <div className="mx-ln-bar-row">
          <LinkIcon />
          <span className="mx-ln-bar-t">{tr("mathTests.mask.linkPick")}</span>
          <button type="button" className="mx-ln-bar-x" onClick={() => setLinking(false)}>{tr("mathTests.mask.cancel")}</button>
        </div>
        <div className="mx-ln-bar-h">{tr("mathTests.mask.linkPickHint")}</div>
      </div>
    );
    else if (c.k === "ln") picker = (
      <div className="mx-picker mx-picker--cell">
        {/* a slider (owner, 2026-12-18): −9 on the left, +9 on the right, 0 «такая же» in the middle; «до 10» apart */}
        <Formula key={`${sel.row}-${sel.cell}-${c.row}-${c.at}-${c.rel}`} name={name} value={linkFormula(m.rows, c)}
          parse={(t) => parseFormula(t, m.rows, sel.row)} onCell={put} />
        <div className="mx-ln-row">
          <div className={`mx-ln-slide${rp.op === "to10" ? "" : " is-on"}`}>
            <span aria-hidden="true">−9</span>
            <input type="range" min={-9} max={9} step={1} value={rv} style={{ "--a": `${50 + Math.min(0, rv) * 50 / 9}%`, "--b": `${50 + Math.max(0, rv) * 50 / 9}%` }} aria-label={relWords(c.rel)} aria-valuetext={relWords(c.rel)}
              onChange={(e) => stepTo(Number(e.target.value))} />
            <span aria-hidden="true">+9</span>
          </div>
          <button type="button" className={`mx-tile mx-ln-ten${rp.op === "to10" ? " is-on" : ""}`} aria-pressed={rp.op === "to10"}
            onClick={() => put(cLink(c.row, c.at, rp.op === "to10" ? "eq" : "to10"))}>{tr("mathTests.mask.relShort.to10")}</button>
        </div>
        <div className="mx-tiles">
          <button type="button" className="mx-tile mx-tile--del" onClick={() => put(cAny())}>{tr("mathTests.mask.unlink")}</button>
        </div>
      </div>
    );
    else picker = (
      <div className="mx-picker mx-picker--cell">
        {/* which cell it is shows on the sheet (its frame and its headers); only a limit is said here */}
        {lead && hiLead < 9 && <div className="mx-picker-t">{tr("mathTests.mask.notHereAlone", { n: hiLead })}</div>}
        <div className="mx-range-say">{spanWords(lo, hi, multiLead ? 1 : single ? 1 : 0, single)}</div>
        <RangeBar key={`${sel.row}-${sel.cell}`} lo={lo} hi={hi} min={low} max={lead ? hiLead : 9} onChange={(a, b) => putSpan(a, b)} />
        <div className="mx-tiles mx-range-chips">
          <button type="button" className={`mx-tile${lo === (multiLead || single ? 1 : 0) && hi === Math.min(9, lead ? hiLead : 9) ? " is-on" : ""}`} onClick={() => putSpan(multiLead || single ? 1 : 0, 9)}>{tr("mathTests.mask.any")}</button>
          {multiLead && <button type="button" className={`mx-tile${isOpt ? " is-on" : ""}`} onClick={() => putSpan(lo, hi, !isOpt)}>{tr("mathTests.mask.orNot")}</button>}
          {multiLead && <button type="button" className="mx-tile mx-tile--del" onClick={() => { const rows = rowsCopy(); rows[sel.row].cells.splice(sel.cell, 1); set(rows); setSel(null); }}>{tr("mathTests.mask.dropPlace")}</button>}
          {others && <button type="button" className="mx-tile mx-tile--ln" onClick={() => setLinking(true)}><LinkIcon />{tr("mathTests.mask.link")}</button>}
        </div>
        {vals.length > 0 && <div className="mx-range-vals">{isSeek(m, sel.row) ? tr("mathTests.mask.answer") : tr("mathTests.mask.number", { no: nth })} {tr("mathTests.mask.onSheet")} <b>{vals[0] === vals[vals.length - 1] ? vals[0] : `${vals[0]} … ${vals[vals.length - 1]}`}</b>{isOpt ? tr("mathTests.mask.mayLack") : ""}</div>}
        <div className="mx-range-hint">{tr(multiLead ? "mathTests.mask.hintLead" : single ? "mathTests.mask.hintSingle" : "mathTests.mask.hintBar")}</div>
      </div>
    );
  }

  const fresh = built.fresh ?? built.items.length;
  const flagged = [...new Set([...warns, ...(built.why ? [built.why] : [])])];
  const flag = flagged.length ? flagged : null;
  return (
    <div className="mx" ref={boxRef}>
      <details className="mx-typical">
        <summary>{tr("mathTests.mask.presets")} <span>{tr("mathTests.mask.presetsHint")}</span></summary>
        {PRESET_GROUPS.map((g) => (
        <div key={g.id} className="mx-presets">
          <span className="mx-presets-g">{sheetText(lang, g.title)}</span>
          {MASK_PRESETS.filter((p) => p.group === g.id).map((p) => (
            <button key={p.id} type="button" className={`mx-preset${block.preset === p.id ? " is-on" : ""}`}
              onClick={(e) => { const next = fixSeeks(normalizeMask(p.mask)); onPatch({ mask: next, form: p.form ?? "line", preset: p.id, label: p.title, worked: Boolean(p.worked) }); setSel(null); e.currentTarget.closest("details").open = false; }}>
              <b>{sheetText(lang, p.title)}</b><span>{p.form === "column" ? `${p.sample} ${tr("mathTests.opt.column")}` : p.sample}</span>
            </button>
          ))}
        </div>
        ))}
      </details>

      {/* the legend is the constructor's own key: right under the paper, joined to it (owner, 2026-12-02) */}
      <div className="mx-sheet">
        <div className={`mx-page${flag ? " is-bad" : ""}`} style={{ height: (k + 3) * R, "--mx-r": `${R}px`, backgroundPosition: `${padX}px 0` }}>
          <div className="mx-page-in" style={{ left: padX + padCols * R, width: used * R }}>{items}</div>
        </div>
        {/* no examples with this mask: a red flag right under it, not a line of text at the bottom (owner, 2026-12-19);
            fewer different examples than asked: the same place, amber */}
        {flag ? (
          <div className="mx-flag" role="alert">
            <FlagIcon />
            <div><b>{tr("mathTests.mask.noExamples")}</b>{flag.map((w) => <span key={w}>{w}</span>)}</div>
          </div>
        ) : fresh < block.count ? (
          <div className="mx-flag mx-flag--few" role="status">
            <FlagIcon />
            <div><b>{tr("mathTests.mask.fewExamples", { n: fresh })}</b><span>{tr("mathTests.mask.fewExamplesNote")}</span></div>
          </div>
        ) : null}
        {/* the chosen cell's / sign's panel right under the mask, before the look of the example — on a phone it is
            reached without scrolling past the samples (owner, 2026-12-12) */}
        {picker}
        {preview && <ExampleSamples preview={preview} blockId={block.id} width={avail} form={form} why={why} cols={block.cols ?? "auto"} worked={Boolean(block.worked)} onPatch={onPatch} />}
        <details className="mx-legend" ref={legendRef}>
          <summary><span>{tr("mathTests.mask.legend")}</span><span className="mx-peek" aria-hidden="true"><i className="mx-m mx-m--any" /><i className="mx-m mx-m--fix">7</i><i className="mx-m mx-m--lim"><b>≥</b>5</i><i className="mx-m mx-m--opt" /><i className="mx-m mx-m--win" /></span></summary>
          <div className="mx-lgd">
            <h4>{tr("mathTests.mask.lgCell")}</h4>
            <div className="mx-lgd-grid">
              <div><i className="mx-m mx-m--any" /><span>{tr("mathTests.mask.lgAny")}<small>{tr("mathTests.mask.lgAnyNote")}</small></span></div>
              <div><i className="mx-m mx-m--fix">7</i><span>{tr("mathTests.mask.lgFix")}</span></div>
              <div><i className="mx-m mx-m--lim"><b>≥</b>5</i><span>{tr("mathTests.mask.lgRange")}<small>{tr("mathTests.mask.lgRangeNote")}</small></span></div>
              <div><i className="mx-m mx-m--opt" /><span>{tr("mathTests.mask.lgOpt")}<small>{tr("mathTests.mask.lgOptNote")}</small></span></div>
              <div><i className="mx-m mx-m--add" /><span>{tr("mathTests.mask.lgAdd")}</span></div>
              <div><i className="mx-m mx-m--ln">−1</i><span>{tr("mathTests.mask.lgLink")}<small>{tr("mathTests.mask.lgLinkNote")}</small></span></div>
            </div>
            <h4>{tr("mathTests.mask.lgSign")}</h4>
            <div className="mx-lgd-grid">
              <div><i className="mx-m mx-m--chip">±</i><span>{tr("mathTests.mask.lgOp")}<small>{tr("mathTests.mask.lgOpNote")}</small></span></div>
              <div><i className="mx-m mx-m--rel">=</i><span>{tr("mathTests.mask.lgRel")}<small>{tr("mathTests.mask.lgRelNote")}</small></span></div>
              <div><i className="mx-m mx-m--addchip" /><span>{tr("mathTests.mask.lgAddSign")}</span></div>
              <div />
              <div><i className="mx-m mx-rg mx-rg--none"><TenIcon /></i><span>{tr("mathTests.mask.lgNone")}<small>{tr("mathTests.mask.lgThroughTen")}</small></span></div>
              <div><i className="mx-m mx-rg mx-rg--with"><TenIcon /></i><span>{tr("mathTests.mask.lgWith")}<small>{tr("mathTests.mask.lgThroughTen")}</small></span></div>
              <div><i className="mx-m mx-rg mx-rg--any"><TenIcon mode="any" /></i><span>{tr("mathTests.mask.lgAnyWay")}</span></div>
              <div><i className="mx-m mx-rg mx-rg--with"><TenIcon dir="l" /></i><span>{tr("mathTests.mask.lgArc")}<small>{tr("mathTests.mask.lgArcNote")}</small></span></div>
            </div>
            <h4>{tr("mathTests.mask.lgWindowHead")}</h4>
            <div className="mx-lgd-grid">
              <div><i className="mx-m mx-m--tog"><TickIcon /></i><span>{tr("mathTests.mask.lgWindow")}<small>{tr("mathTests.mask.lgWindowNote")}</small></span></div>
              <div><i className="mx-m mx-m--win" /><span>{tr("mathTests.mask.lgWindowCells")}<small>{tr("mathTests.mask.lgWindowCellsNote")}</small></span></div>
            </div>
          </div>
        </details>
      </div>

    </div>
  );
}
