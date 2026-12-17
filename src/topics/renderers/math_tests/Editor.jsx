import { useMemo, useRef, useState } from "react";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import SheetSvg from "./SheetSvg";
import Inspector from "./Inspector";
import BlockPicker from "./BlockPicker";
import PdfDialog from "./PdfDialog";
import { isAutoTitle } from "./store.js";
import { layoutTest, blanksOf, fillCount } from "./layout.js";
import { newBlock, newId, newSeed, normalizeBlock, blockTitle, EXPR_COUNT_MAX } from "./blocks.js";
import { COUNT_MIN } from "../addition_subtraction/worksheet/sections.js";
import { SHEET_LANGS, sheetLangName, sheetTitle } from "./sheetText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { NARROW_QUERY, useFitScale, useMediaQuery } from "./hooks.js";
import {
  IconUndo, IconRedo, IconA4, IconA5, IconGrid, IconBigGrid, IconName, IconDice, IconLock, IconUnlock, IconTrash, IconPdf, IconSolve, IconChevUp, IconChevDown,
} from "./icons";

const THUMB_W = 116;
const ZOOMS = [1, 1.25, 1.5, 2];
const DOCK_KEY = "math_tests:dock-open";
const DOCK_H_KEY = "math_tests:dock-height";
const DOCK_MIN = 140; // a panel let go lower than this folds
const dockMax = () => Math.max(DOCK_MIN, window.innerHeight - 96); // the header stays in sight

function Tool({ label, caption, onClick, disabled, on, danger, children }) {
  return (
    <button type="button" className={`mt-tool${on ? " is-on" : ""}${danger ? " is-danger" : ""}`} aria-label={label} title={label} onClick={onClick} disabled={disabled} aria-pressed={on === undefined ? undefined : on}>
      <span className="mt-tool-ico">{children}</span>
      <span className="mt-cap">{caption}</span>
    </button>
  );
}

// The editor of one test, laid out like the «Печатные буквы» constructor: header (back · name ·
// undo/redo), one tool bar (page settings · the block tier in blue · PDF · «Решать» · zoom), the pages
// as thumbnails on the left, the sheets in the middle, the selected block's panel on the right;
// on a phone the panel is docked at the bottom.
export default function Editor({ test, onChange, onUndo, onRedo, canUndo, canRedo, onBack, onSolve, draftNote = false }) {
  const narrow = useMediaQuery(NARROW_QUERY);
  const { t: tr } = useUiTranslation();
  const canvasRef = useRef(null);
  const pageRefs = useRef([]);
  const [selectedId, setSelectedId] = useState(test.blocks[0]?.id ?? null);
  const [zoom, setZoom] = useState(1);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [dockOpen, setDockOpen] = useState(() => { try { return window.localStorage.getItem(DOCK_KEY) !== "0"; } catch { return true; } });

  const layout = useMemo(() => layoutTest(test), [test]);
  const { grid } = layout;
  const fit = useFitScale(canvasRef, grid.w, grid.h, { fitHeight: !narrow, pad: narrow ? 16 : 40 });
  const scale = fit * zoom;
  const total = useMemo(() => blanksOf(layout).filter((b) => !b.aux).length, [layout]);

  const index = test.blocks.findIndex((b) => b.id === selectedId);
  const block = index >= 0 ? test.blocks[index] : null;
  const pageOfBlock = (id) => layout.pages.findIndex((p) => p.blocks.some((b) => b.block.id === id));

  const set = (fn, opts) => onChange((t) => ({ ...t, ...fn(t) }), opts);
  const setBlocks = (fn, opts) => onChange((t) => ({ ...t, blocks: fn(t.blocks) }), opts);
  const patchBlock = (patch, opts) => setBlocks((bs) => bs.map((b) => (b.id === selectedId ? normalizeBlock({ ...b, ...patch }) : b)), opts);

  function addBlock(type, patch = {}) {
    const b = newBlock(type, patch);
    setBlocks((bs) => [...bs, b]);
    setSelectedId(b.id);
    requestAnimationFrame(() => {
      const el = canvasRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }
  function duplicate() {
    if (!block) return;
    const copy = { ...block, id: newId(), seed: newSeed() };
    setBlocks((bs) => [...bs.slice(0, index + 1), copy, ...bs.slice(index + 1)]);
    setSelectedId(copy.id);
  }
  function move(dir) {
    setBlocks((bs) => {
      const i = bs.findIndex((b) => b.id === selectedId);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= bs.length) return bs;
      const next = [...bs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function remove() {
    if (!block) return;
    const neighbour = test.blocks[index + 1] ?? test.blocks[index - 1] ?? null;
    setBlocks((bs) => bs.filter((b) => b.id !== selectedId));
    setSelectedId(neighbour?.id ?? null);
  }
  const reseedAll = () => setBlocks((bs) => bs.map((b) => ({ ...b, seed: newSeed() })));
  const toggleDock = () => setDockOpen((o) => { try { window.localStorage.setItem(DOCK_KEY, o ? "0" : "1"); } catch { /* */ } return !o; });
  // the phone's panel is pulled by its header to any height (owner, 2026-12-07); a tap still folds / unfolds it,
  // let go below DOCK_MIN it folds; the height is kept on the device
  const [dockH, setDockH] = useState(() => { try { return Number(window.localStorage.getItem(DOCK_H_KEY)) || null; } catch { return null; } });
  const dockRef = useRef(null);
  const drag = useRef(null);
  const onDockDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    drag.current = { y: e.clientY, h: dockOpen ? dockRef.current?.getBoundingClientRect().height ?? 0 : 48, moved: false, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onDockMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = d.y - e.clientY;
    if (!d.moved && Math.abs(dy) < 6) return;
    d.moved = true;
    const h = Math.min(dockMax(), Math.max(48, d.h + dy));
    d.last = h;
    if (!dockOpen && h > 48) setDockOpen(true);
    setDockH(h);
  };
  const onDockUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) { toggleDock(); return; }
    if ((d.last ?? 0) < DOCK_MIN) {
      setDockOpen(false);
      // opened again, it comes back to the last height it was left at, not to the sliver it was folded from
      try { setDockH(Number(window.localStorage.getItem(DOCK_H_KEY)) || null); } catch { setDockH(null); }
      try { window.localStorage.setItem(DOCK_KEY, "0"); } catch { /* */ }
      return;
    }
    try { window.localStorage.setItem(DOCK_KEY, "1"); window.localStorage.setItem(DOCK_H_KEY, String(Math.round(d.last))); } catch { /* */ }
  };
  const dockStyle = dockOpen && dockH ? { height: Math.min(dockH, dockMax()), maxHeight: "none" } : undefined;
  const scrollToPage = (i) => pageRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" });

  const inspector = (
    <Inspector
      lang={test.lang}
      block={block}
      index={index}
      count={test.blocks.length}
      onPatch={patchBlock}
      preview={block ? { layout, test } : null}
      onFill={() => { const n = fillCount(test, index, COUNT_MIN, EXPR_COUNT_MAX); if (n) patchBlock({ count: n }); }}
      onDuplicate={duplicate}
      onMove={move}
      onRemove={remove}
      compact={narrow}
    />
  );

  const header = (
    <div className="screen-header mt-header">
      <button className="back-btn" onClick={onBack} aria-label={tr("mathTests.toList")}><BackArrowIcon /></button>
      <input className={`mt-title-input${isAutoTitle(test.title) ? " mt-title-input--suggest" : ""}`} title={isAutoTitle(test.title) ? tr("mathTests.editor.autoTitle") : undefined} value={test.title} onChange={(e) => set(() => ({ title: e.target.value }), { typing: true })} placeholder={tr("mathTests.untitled")} aria-label={tr("mathTests.editor.titleLabel")} />
      <button type="button" className="mt-hist" onClick={onUndo} disabled={!canUndo} aria-label={tr("mathTests.editor.undo")} title={tr("mathTests.editor.undo")}><IconUndo /></button>
      <button type="button" className="mt-hist" onClick={onRedo} disabled={!canRedo} aria-label={tr("mathTests.editor.redo")} title={tr("mathTests.editor.redo")}><IconRedo /></button>
      {narrow && <button type="button" className="mt-solve-btn mt-solve-btn--sm" onClick={onSolve} disabled={total === 0}>{tr("mathTests.solve")}</button>}
    </div>
  );
  // the student began solving this test and didn't finish (draft.js): what an edit does to it (owner, 2026-12-03)
  // It goes by itself once the test is changed, and can be closed (×) for as long as the test is open.
  const [noteClosed, setNoteClosed] = useState(false);
  const note = draftNote && !noteClosed && (
    <div className="mt-editor-note" role="note">
      <span>{tr("mathTests.editor.draftNote")}</span>
      <button type="button" className="mt-editor-note-close" aria-label={tr("mathTests.close")} onClick={() => setNoteClosed(true)}>×</button>
    </div>
  );

  // «Имя, дата»: the name and date lines at the top of the first page. On a phone it stands right after the
  // block tools — at the end of the sideways-scrolling strip nobody found it.
  const nameTool = <Tool label={tr("mathTests.editor.nameLine")} caption={tr("mathTests.editor.nameLineCap")} on={test.nameLine} onClick={() => set((t) => ({ nameLine: !t.nameLine }))}><IconName /></Tool>;
  // the language of the text on the sheet (sheetText.js): a tap goes to the next one; a known name goes along
  // («Nov list» ↔ «Новый лист»), the adult's own name stays
  const langTool = (
    <Tool
      label={tr("mathTests.editor.languageTip", { name: sheetLangName(test.lang) })}
      caption={tr("mathTests.editor.languageCap")}
      onClick={() => set((t) => {
        const lang = SHEET_LANGS[(SHEET_LANGS.indexOf(t.lang) + 1) % SHEET_LANGS.length];
        return { lang, title: sheetTitle(lang, t.title), basedOn: t.basedOn ? sheetTitle(lang, t.basedOn) : t.basedOn };
      })}
    ><span className="mt-lang-code">{test.lang.toUpperCase()}</span></Tool>
  );
  const pageTools = <>
    <Tool label={tr("mathTests.editor.format", { format: tr("mathTests.paper.a4") })} caption={tr("mathTests.paper.a4")} on={test.format === "a4"} onClick={() => set(() => ({ format: "a4" }))}><IconA4 /></Tool>
    <Tool label={tr("mathTests.editor.format", { format: tr("mathTests.paper.a5") })} caption={tr("mathTests.paper.a5")} on={test.format === "a5"} onClick={() => set(() => ({ format: "a5" }))}><IconA5 /></Tool>
    <Tool label={tr("mathTests.editor.cell")} caption={tr("mathTests.editor.cellCap")} on={test.paper === "cell"} onClick={() => set(() => ({ paper: "cell" }))}><IconGrid /></Tool>
    <Tool label={tr("mathTests.editor.bigCell")} caption={tr("mathTests.editor.bigCellCap")} on={test.paper === "bigcell"} onClick={() => set(() => ({ paper: "bigcell" }))}><IconBigGrid /></Tool>
    {!narrow && nameTool}
    {langTool}
  </>;
  const blockTools = <>
    <BlockPicker onPick={addBlock} />
    {/* one button for other numbers, the whole sheet (2026-11-30; was «Другие» per block and «Перемешать») */}
    <Tool label={tr("mathTests.editor.reseed")} caption={tr("mathTests.editor.reseedCap")} onClick={reseedAll} disabled={!test.blocks.length}><IconDice /></Tool>
    <Tool
      label={tr(test.locked ? "mathTests.editor.lockedTip" : "mathTests.editor.openTip")}
      caption={tr(test.locked ? "mathTests.editor.lockedCap" : "mathTests.editor.lockCap")}
      on={test.locked}
      onClick={() => set((t) => ({ locked: !t.locked }))}
    >{test.locked ? <IconLock /> : <IconUnlock />}</Tool>
    <Tool label={tr("mathTests.editor.deleteBlock")} caption={tr("mathTests.editor.deleteCap")} danger onClick={remove} disabled={!block}><IconTrash /></Tool>
  </>;
  const pdfTool = <Tool label={tr("mathTests.editor.pdf")} caption="PDF" onClick={() => setPdfOpen(true)} disabled={!test.blocks.length}><IconPdf /></Tool>;
  const zoomEl = (
    <div className="mt-zoom" role="group" aria-label={tr("mathTests.editor.zoom")}>
      <button type="button" onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)])} disabled={zoom === ZOOMS[0]} aria-label={tr("mathTests.editor.zoomOut")}>−</button>
      <button type="button" className="mt-zoom-pct" onClick={() => setZoom(1)} aria-label={tr("mathTests.editor.zoomFit")}>{Math.round(zoom * 100)}%</button>
      <button type="button" onClick={() => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)])} disabled={zoom === ZOOMS.at(-1)} aria-label={tr("mathTests.editor.zoomIn")}>+</button>
    </div>
  );

  const canvas = (
    <div className="mt-canvas" ref={canvasRef} onClick={() => setSelectedId(null)}>
      {layout.pages.map((p, i) => (
        <div key={i} className="mt-page" ref={(el) => { pageRefs.current[i] = el; }}>
          <SheetSvg layout={layout} pageIndex={i} test={test} scale={scale} selectedBlockId={selectedId} onSelectBlock={setSelectedId} />
          {layout.pages.length > 1 && <span className="mt-page-no">{tr("mathTests.editor.pageOf", { page: i + 1, pages: layout.pages.length })}</span>}
        </div>
      ))}
      {test.blocks.length === 0 && <div className="mt-empty-hint">{tr("mathTests.editor.emptySheet")}</div>}
    </div>
  );

  const pdf = <>
    {pdfOpen && <PdfDialog test={test} onClose={() => setPdfOpen(false)} />}
  </>;

  if (!narrow) {
    return (
      <div className="screen mt-root mt-editor mt-editor--desk" data-testid="math-tests-editor">
        {header}
        {note}
        <div className="mt-bar" role="toolbar" aria-label={tr("mathTests.editor.tools")}>
          <div className="mt-bar-group" role="group" aria-label={tr("mathTests.editor.sheetGroup")}>{pageTools}</div>
          <span className="mt-sep" aria-hidden="true" />
          <div className="mt-bar-group mt-bar-group--block" role="group" aria-label={tr("mathTests.editor.blockGroup")}>{blockTools}</div>
          <span className="mt-sep" aria-hidden="true" />
          {pdfTool}
          <span className="mt-fill" />
          {zoomEl}
          <button type="button" className="mt-solve-btn" onClick={onSolve} disabled={total === 0} aria-label={tr("mathTests.editor.solveOnScreen")}><IconSolve />{tr("mathTests.solve")}<span className="mt-solve-long">&nbsp;{tr("mathTests.editor.onScreen")}</span></button>
        </div>
        <div className="mt-desk">
          <div className="mt-thumbs">
            {layout.pages.map((p, i) => (
              <button key={i} type="button" className={`mt-thumb-btn${block && pageOfBlock(block.id) === i ? " is-current" : ""}`} onClick={() => scrollToPage(i)} aria-label={tr("mathTests.editor.page", { page: i + 1 })}>
                <span className="mt-thumb-no">{i + 1}</span>
                <span className="mt-thumb">
                  <SheetSvg layout={layout} pageIndex={i} test={test} scale={THUMB_W / grid.w} selectedBlockId={selectedId} />
                </span>
              </button>
            ))}
          </div>
          {canvas}
          <aside className="mt-side" aria-label={tr("mathTests.editor.blockSettings")}>{inspector}</aside>
        </div>
        <div className="mt-status" role="status">
          <span>{tr("mathTests.editor.statusPages", { format: tr(`mathTests.paper.${test.format}`), pages: layout.pages.length })}</span>
          <span>{tr("mathTests.editor.statusBlocks", { blocks: test.blocks.length, answers: total })}</span>
          <span className="mt-status-hint">{tr("mathTests.editor.statusHint")}</span>
        </div>
        {pdf}
      </div>
    );
  }

  return (
    <div className="screen mt-root mt-editor mt-editor--phone" data-testid="math-tests-editor">
      {header}
      {note}
      <div className="mt-strip" role="toolbar" aria-label={tr("mathTests.editor.tools")}>
        <div className="mt-bar-group mt-bar-group--block" role="group" aria-label={tr("mathTests.editor.blockGroup")}>{blockTools}</div>
        <span className="mt-sep" aria-hidden="true" />
        {nameTool}
        {pdfTool}
        <span className="mt-sep" aria-hidden="true" />
        {pageTools}
      </div>
      {canvas}
      <div ref={dockRef} className={`mt-dock${dockOpen ? "" : " is-folded"}`} style={dockStyle}>
        <button type="button" className="mt-dock-toggle" onPointerDown={onDockDown} onPointerMove={onDockMove} onPointerUp={onDockUp} onPointerCancel={() => { drag.current = null; }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleDock(); } }} aria-expanded={dockOpen}>
          <span>{block ? <>{tr("mathTests.editor.blockNo", { no: index + 1 })} · {blockTitle(block, test.lang)}</> : tr("mathTests.editor.blockSettings")}</span>
          {dockOpen ? <IconChevDown /> : <IconChevUp />}
        </button>
        {dockOpen && <div className="mt-dock-body">{inspector}</div>}
      </div>
      {pdf}
    </div>
  );
}
