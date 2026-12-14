import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  MASK_PRESETS, PRESET_GROUPS, REL, ACT, INEQ, normalizeMask, fixSeeks, relSign, relIndex, isSeek, seekable, limits, maxPlaces,
  formWhyNot, formOf, cAny, num, sign, growRows, cellSpan, cellOfSpan, rowValues,
} from "./mask.js";
import { buildBlock } from "./blocks.js";
import SheetSvg from "./SheetSvg.jsx";
import RangeBar from "./RangeBar.jsx";
import { layoutTest } from "./layout.js";
import { IconRefresh } from "./icons";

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
const REGROUP_TIP = { none: "Без перехода через десяток", with: "Только с переходом через десяток", any: "Переход через десяток — как выпадет" };
const PLACE = ["единицы", "десятки", "сотни", "тысячи"];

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

function cellClass(c) {
  return c.k === "any" ? "any" : c.k === "all" ? "all" : c.k === "opt" ? "opt" : c.k === "r" || c.f ? "lim" : "fix";
}
// a span in a cell: «≥5», «≤3», «3–7», one digit large; «любая» is the plain dot
function spanText(lo, hi, low) {
  return hi === 9 ? <><small>≥</small>{lo}</> : lo === low ? <><small>≤</small>{hi}</> : <small>{lo}–{hi}</small>;
}
function CellInner({ c, lead }) {
  if (c.k === "d") return c.f ? <><small>{c.f === "ge" ? "≥" : "≤"}</small>{c.d}</> : <>{c.d}</>;
  if (c.k === "all") return <small>0–9</small>;
  if (c.k === "r") return c.lo === c.hi ? <>{c.lo}</> : c.lo === 0 && c.hi === 9 ? <small>0–9</small> : spanText(c.lo, c.hi, lead ? 1 : 0);
  if (c.k === "opt" && ((c.lo ?? 1) !== 1 || (c.hi ?? 9) !== 9)) return c.lo === c.hi ? <>{c.lo}</> : spanText(c.lo, c.hi, 1);
  return null;
}
// the span in words, over the bar
function spanWords(lo, hi, low, single) {
  if (lo === hi) return `только ${lo}`;
  const zero = single && lo === 0;
  if (lo === low && hi === 9) return zero ? "любая, и 0 тоже" : "любая";
  if (hi === 9) return `${lo} и больше`;
  if (lo === low) return `${hi} и меньше${zero ? ", и 0" : ""}`;
  return `от ${lo} до ${hi}`;
}

// how an example of this block looks: a few of them, large, right under the mask — a parent sees at once what a
// change of the mask does (owner, 2026-12-09: the look of the example, not a piece of the sheet; the sheet is there)
// «Другой пример» rolls other numbers for the sample only — the sheet keeps its own (a look at the kind, not a
// change of the sheet)
const FORM_OPTIONS = [["line", "строкой"], ["chain", "цепочкой"], ["column", "столбиком"]];
const FORM_NO = { chain: "только для нескольких действий", column: "только для одного действия с ответом" };
const COLS_OPTIONS = [["auto", "авто"], [1, "1"], [2, "2"], [3, "3"]]; // the chip draws a «columns» icon before it
function ExampleSamples({ preview, blockId, width, form, why, cols, onPatch }) {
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
        <span className="mx-sample-t">Вид примера</span>
        <div className="mx-sample-ctl">
          <label className="mx-pick" title={["Запись на листе", ...Object.entries(FORM_NO).filter(([v]) => why[v]).map(([v, t]) => `${FORM_OPTIONS.find((o) => o[0] === v)[1]} — ${t}`)].join(". ")}>
            <select aria-label="Запись на листе" value={form} onChange={(e) => onPatch({ form: e.target.value })}>
              {FORM_OPTIONS.map(([v, t]) => <option key={v} value={v} disabled={Boolean(why[v])} title={why[v] || undefined}>{t}</option>)}
            </select>
          </label>
          <label className="mx-pick mx-pick--cols" title="Сколько столбцов примеров на листе">
            <select aria-label="Столбцы" value={String(cols)} onChange={(e) => onPatch({ cols: e.target.value === "auto" ? "auto" : Number(e.target.value) })}>
              {COLS_OPTIONS.map(([v, t]) => <option key={v} value={String(v)}>{t}</option>)}
            </select>
          </label>
        <button type="button" className="mx-sample-more" onClick={() => setSalt((x) => x + 1)} title="Другой пример — только здесь, лист не меняется" aria-label="Другой пример"><IconRefresh /></button>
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

export default function MaskEditor({ block, onPatch, preview = null }) {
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
  const used = widest + 3;
  const padCols = Math.max(0, Math.min(fullCols - used, Math.floor((fullCols + 6) / 2) - used));
  const padX = avail ? Math.max(0, Math.floor((avail - fullCols * R) / 2)) : 0;
  const rel = relSign(m);
  const can = new Set(seekable(m));

  const items = [];
  const warns = [];
  let k = -1;
  m.rows.forEach((row, i) => {
    if (row.t === "sign") {
      const y = (k + 2) * R;
      const isRel = REL.has(row.s);
      const on = sel?.kind === "sign" && sel.row === i;
      items.push(
        <button key={`s${i}`} type="button" className={`mx-chip${isRel ? " mx-chip--rel" : ""}${isSeek(m, i) ? " mx-chip--seek" : ""}${on ? " is-sel" : ""}`}
          style={{ left: R * 1.5, top: y }} onClick={() => setSel(on ? null : { kind: "sign", row: i })} aria-label={`Знак ${row.s}`}>
          {isSeek(m, i) ? "?" : row.s}
        </button>,
      );
      if (ACT.has(row.s)) {
        const mode = row.rg ?? "any";
        items.push(
          <button key={`r${i}`} type="button" className={`mx-rg mx-rg--${mode}`} style={{ left: R * 0.5 - R * 0.39, top: y }}
            title={`${REGROUP_TIP[mode]} — нажмите, чтобы сменить`} aria-label={REGROUP_TIP[mode]}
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
        <button key={`a${i}`} type="button" className="mx-cell mx-cell--add" style={{ left: (units - n) * R, top }} title="Добавить разряд" aria-label="Добавить разряд"
          onClick={() => { set(grown); setSel({ kind: "cell", row: i, cell: 0 }); }} />,
      );
    }
    row.cells.forEach((c, j) => {
      const tooLong = lim[i] && n - j > maxLen;
      if (tooLong) warns.push(`Число ${k + 1}: больше ${maxLen === 1 ? "одной цифры" : `${maxLen} цифр`} здесь быть не может — лишний разряд красный.`);
      const on = sel?.kind === "cell" && sel.row === i && sel.cell === j;
      items.push(
        <button key={`c${i}-${j}`} type="button" className={`mx-cell mx-cell--${cellClass(c)}${win ? " mx-cell--win" : ""}${tooLong ? " mx-cell--bad" : ""}${on ? " is-sel" : ""}`}
          style={{ left: (units - (n - 1 - j)) * R, top }} onClick={() => setSel(on ? null : { kind: "cell", row: i, cell: j })}
          aria-label={`Число ${k + 1}, ${PLACE[n - 1 - j]}`}>
          <CellInner c={c} lead={j === 0 && n > 1} />
        </button>,
      );
    });
    if ((rel === "=" || INEQ.has(rel)) && can.has(i)) {
      items.push(
        <button key={`t${i}`} type="button" className={`mx-tog${win ? " is-on" : ""}`} style={{ left: togCol * R + R / 2, top: top + R / 2 }}
          title="Поле ввода: это число пишет ребёнок" aria-pressed={win} aria-label="Поле ввода: это число пишет ребёнок"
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
  items.push(<button key="addsign" type="button" className={`mx-chip mx-chip--add${sel?.kind === "add" ? " is-sel" : ""}`} style={{ left: R * 1.5, top: endY }} title="Добавить знак и число" aria-label="Добавить знак и число" onClick={() => setSel(sel?.kind === "add" ? null : { kind: "add" })} />);
  if (rel === "=" || INEQ.has(rel)) items.push(<span key="th" className="mx-toghead" style={{ left: togCol * R + R / 2 - R * 0.9, width: R * 1.8, top: R * 0.25 }}>поле<br />ввода</span>);

  // ── the picker under the page ──
  let picker = null;
  const selOk = sel && (sel.kind === "add" || (m.rows[sel.row] && (sel.kind === "sign" ? m.rows[sel.row].t === "sign" : m.rows[sel.row].t === "num" && m.rows[sel.row].cells[sel.cell])));
  if (selOk && (sel.kind === "sign" || sel.kind === "add")) {
    const row = sel.kind === "sign" ? m.rows[sel.row] : null;
    const relUsed = relIndex(m) >= 0 && (sel.kind === "add" || !REL.has(row.s));
    const pickSign = (g) => {
      const rows = rowsCopy();
      let seeks = m.seeks;
      if (sel.kind === "add") { rows.push(sign(g), num(cAny())); if (REL.has(g)) seeks = []; setSel(null); }
      else { rows[sel.row] = sign(g, rows[sel.row].rg ?? "any"); if (REL.has(g)) seeks = []; }
      set(rows, seeks);
    };
    const canSeek = sel.kind === "sign" && rel === "=" && ACT.has(row.s);
    picker = (
      <div className="mx-picker">
        <div className="mx-picker-t">{sel.kind === "add" ? "Следующий знак" : "Знак"}: + − ± (вперемешку) · = · ≶ (знак ставит ребёнок) · &gt; &lt; (знак дан, ребёнок пишет число){relUsed ? ". Знак = или ≶ в примере уже есть" : ""}</div>
        <div className="mx-tiles">
          {["+", "−", "±", "=", "≶", ">", "<"].map((g) => (
            <button key={g} type="button" className={`mx-tile mx-tile--sign${row?.s === g ? " is-on" : ""}`} disabled={REL.has(g) && relUsed} onClick={() => pickSign(g)}>{g}</button>
          ))}
          {sel.kind === "sign" && <button type="button" className="mx-tile mx-tile--del" onClick={() => { set(rowsCopy().slice(0, sel.row), m.seeks.filter((s) => s < sel.row)); setSel(null); }}>убрать знак и всё ниже</button>}
        </div>
        {canSeek && (
          <div className="mx-signseek">
            <button type="button" className={`mx-tile${isSeek(m, sel.row) ? " is-win" : ""}`}
              onClick={() => { const rows = rowsCopy(); const on = isSeek(m, sel.row); if (!on) rows[sel.row].s = "±"; set(rows, on ? [] : [sel.row]); }}>
              ? ставит ребёнок
            </button>
            <span>{isSeek(m, sel.row) ? "знак — поле ввода: + или − выпадает по очереди" : "знак пишет ребёнок"}</span>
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
    const nth = m.rows.slice(0, sel.row + 1).filter((r) => r.t === "num").length;
    const vals = rowValues(row);
    picker = (
      <div className="mx-picker mx-picker--cell">
        <div className="mx-picker-t">{isSeek(m, sel.row) ? "Поле ввода" : `Число ${nth}`}, {PLACE[n - 1 - sel.cell]}{lead && hiLead < 9 ? ` — больше ${hiLead} здесь не бывает` : ""}</div>
        <div className="mx-range-say">{spanWords(lo, hi, multiLead ? 1 : single ? 1 : 0, single)}</div>
        <RangeBar key={`${sel.row}-${sel.cell}`} lo={lo} hi={hi} min={low} max={lead ? hiLead : 9} onChange={(a, b) => putSpan(a, b)} />
        <div className="mx-tiles mx-range-chips">
          <button type="button" className={`mx-tile${lo === (multiLead || single ? 1 : 0) && hi === Math.min(9, lead ? hiLead : 9) ? " is-on" : ""}`} onClick={() => putSpan(multiLead || single ? 1 : 0, 9)}>любая</button>
          {multiLead && <button type="button" className={`mx-tile${isOpt ? " is-on" : ""}`} onClick={() => putSpan(lo, hi, !isOpt)}>или нет</button>}
          {multiLead && <button type="button" className="mx-tile mx-tile--del" onClick={() => { const rows = rowsCopy(); rows[sel.row].cells.splice(sel.cell, 1); set(rows); setSel(null); }}>убрать разряд</button>}
        </div>
        {vals.length > 0 && <div className="mx-range-vals">{isSeek(m, sel.row) ? "Ответ" : `Число ${nth}`} на листе: <b>{vals[0] === vals[vals.length - 1] ? vals[0] : `${vals[0]} … ${vals[vals.length - 1]}`}</b>{isOpt ? " (старшего разряда может не быть)" : ""}</div>}
        <div className="mx-range-hint">{multiLead ? "0 в начале числа не бывает: если разряда может не быть — «или нет»." : single ? "Левый ползунок на 0 — в листе будут примеры с нулём." : "Тап по цифре — к ней едет ближайший ползунок, двойной тап — только эта цифра."}</div>
      </div>
    );
  }

  const fresh = built.fresh ?? built.items.length;
  return (
    <div className="mx" ref={boxRef}>
      <details className="mx-typical">
        <summary>Типовые задачи <span>начать с готового примера</span></summary>
        {PRESET_GROUPS.map((g) => (
        <div key={g.id} className="mx-presets">
          <span className="mx-presets-g">{g.title}</span>
          {MASK_PRESETS.filter((p) => p.group === g.id).map((p) => (
            <button key={p.id} type="button" className={`mx-preset${block.preset === p.id ? " is-on" : ""}`}
              onClick={(e) => { const next = fixSeeks(normalizeMask(p.mask)); onPatch({ mask: next, form: p.form ?? "line", preset: p.id, label: p.title }); setSel(null); e.currentTarget.closest("details").open = false; }}>
              <b>{p.title}</b><span>{p.sample}</span>
            </button>
          ))}
        </div>
        ))}
      </details>

      {/* the legend is the constructor's own key: right under the paper, joined to it (owner, 2026-12-02) */}
      <div className="mx-sheet">
        <div className="mx-page" style={{ height: (k + 3) * R, "--mx-r": `${R}px`, backgroundPosition: `${padX}px 0` }}>
          <div className="mx-page-in" style={{ left: padX + padCols * R, width: used * R }}>{items}</div>
        </div>
        {/* the chosen cell's / sign's panel right under the mask, before the look of the example — on a phone it is
            reached without scrolling past the samples (owner, 2026-12-12) */}
        {picker}
        {preview && <ExampleSamples preview={preview} blockId={block.id} width={avail} form={form} why={why} cols={block.cols ?? "auto"} onPatch={onPatch} />}
        <details className="mx-legend" ref={legendRef}>
          <summary><span>Обозначения</span><span className="mx-peek" aria-hidden="true"><i className="mx-m mx-m--any" /><i className="mx-m mx-m--fix">7</i><i className="mx-m mx-m--lim"><b>≥</b>5</i><i className="mx-m mx-m--opt" /><i className="mx-m mx-m--win" /></span></summary>
          <div className="mx-lgd">
            <h4>Клетка — цифра в разряде</h4>
            <div className="mx-lgd-grid">
              <div><i className="mx-m mx-m--any" /><span>любая<small>0 — не в начале числа и не само число</small></span></div>
              <div><i className="mx-m mx-m--fix">7</i><span>только эта</span></div>
              <div><i className="mx-m mx-m--lim"><b>≥</b>5</i><span>от и до<small>≥5 — 5 и больше, ≤3 — 3 и меньше, 3–7</small></span></div>
              <div><i className="mx-m mx-m--opt" /><span>или нет<small>старший разряд — то есть, то нет</small></span></div>
              <div><i className="mx-m mx-m--add" /><span>добавить разряд</span></div>
            </div>
            <h4>Знак</h4>
            <div className="mx-lgd-grid">
              <div><i className="mx-m mx-m--chip">±</i><span>действие<small>+ − или ± вперемешку</small></span></div>
              <div><i className="mx-m mx-m--rel">=</i><span>отношение<small>= или ≶, одно на пример</small></span></div>
              <div><i className="mx-m mx-m--addchip" /><span>добавить знак и число</span></div>
              <div />
              <div><i className="mx-m mx-rg mx-rg--none"><TenIcon /></i><span>без перехода<small>через десяток</small></span></div>
              <div><i className="mx-m mx-rg mx-rg--with"><TenIcon /></i><span>с переходом<small>через десяток</small></span></div>
              <div><i className="mx-m mx-rg mx-rg--any"><TenIcon mode="any" /></i><span>как выпадет</span></div>
              <div><i className="mx-m mx-rg mx-rg--with"><TenIcon dir="l" /></i><span>дуга по знаку<small>«+» вправо, «−» влево, «±» в обе</small></span></div>
            </div>
            <h4>Поле ввода — пишет ребёнок</h4>
            <div className="mx-lgd-grid">
              <div><i className="mx-m mx-m--tog"><TickIcon /></i><span>поле ввода<small>у числа; можно несколько</small></span></div>
              <div><i className="mx-m mx-m--win" /><span>клетки поля ввода<small>форма ответа, ребёнок её не видит</small></span></div>
            </div>
          </div>
        </details>
      </div>
      {[...new Set(warns)].map((w) => <p key={w} className="mx-warn">{w}</p>)}
      {built.why ? <p className="mx-warn">{built.why}</p> : fresh < block.count ? <p className="mx-note">Разных примеров нашлось только {fresh} — на листе они повторяются.</p> : null}

    </div>
  );
}
