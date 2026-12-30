import { useState, useRef } from "react";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import BlockPickerButton from "./BlockPickerButton";
import OptionPicker from "./OptionPicker";
import Sheet from "./Sheet";
import RowInspector from "./RowInspector";
import PrintPages from "./PrintPages";
import { NARROW_QUERY, useFitZoom, useMediaQuery } from "./hooks";
import { FORMATS, DEFAULT_STYLE, describeStyle, withStyle, paperOf, allElements, ladderRows, starterRows, pageOverflows, sheetSizeMm } from "./model";
import { PALETTE, blankPage, newId } from "./library";
import { WORD_STYLE, allLetterIdx, isWordBlock, wordLadderRows } from "./words";
import {
  IconTrash, IconPdf, IconNameLine, IconDuplicate, IconP2Save, IconUndo, IconRedo, IconAddPage, IconFitWidth, IconChevronUp, IconChevronDown,
  IconPaperSquare, IconPaperBigCell, IconPaperLine, IconFormatA4, IconFormatA5, LANG_ICONS,
} from "./icons";
import { tr } from "./ui";
import { LANG_NAMES, NOTEBOOK_LANGS, notebookLang } from "./letterSet";

const PAPER_OPTIONS = [
  { id: "bigcell", get label() { return tr("bigcell"); }, Icon: IconPaperBigCell },
  { id: "cell", get label() { return tr("cell"); }, Icon: IconPaperSquare },
  { id: "line", get label() { return tr("line"); }, Icon: IconPaperLine },
];
const FORMAT_OPTIONS = [
  { id: "a4", label: FORMATS.a4.label, Icon: IconFormatA4 },
  { id: "a5", label: FORMATS.a5.label, Icon: IconFormatA5 },
];
const PX_PER_MM = 96 / 25.4;
const THUMB_W = 124; // px — the sheet in the page rail (propis2's p2-thumbs column)
const ZOOM_STEP = 0.25;
const ZOOM_MAX = 3;

const LANG_OPTIONS = NOTEBOOK_LANGS.map((id) => ({ id, label: LANG_NAMES[id], Icon: LANG_ICONS[id] }));

const DOCK_KEY = "print_letters:dock-open";

const withIds = (rows) => rows.map((r) => ({ id: newId(), ...r }));

// A strip tool: propis2's IconBtn with a caption (p2-ib p2-tool: the icon over its caption).
function Tool({ label, caption, onClick, disabled, danger = false, on, children }) {
  return (
    <button type="button" className={`pl2-ib pl2-tool${danger ? " pl2-ib--danger" : ""}${on ? " is-on" : ""}`} aria-label={label} title={label} onClick={onClick} disabled={disabled}
      aria-pressed={on === undefined ? undefined : on}>
      <span className="pl2-tool-ico">{children}</span>
      <span className="pl2-cap">{caption}</span>
    </button>
  );
}

// The editor of one notebook — propis2's own editor (Propis2Editor), its two layouts copied:
//  - computer: header (back · the notebook's name · save), one tool bar (undo/redo · the page ·
//    the row's tools on their blue tier · print · zoom), the pages as thumbnails on the left, the
//    sheet in the middle, a status bar at the bottom — plus this topic's own row panel on the right
//    (the elements of the selected row are picked on the letter itself);
//  - phone / narrow: header, the page strip, the row strip, the zoom pill, the sheet, and the row
//    panel docked at the bottom.
// The notebook lives in PrintLettersHome (a session: saved copy, draft, undo/redo); every change
// goes up through onChange(updater, { typing }).
export default function ConstructorView({ notebook, onChange, byId, families, dirty, onSave, onBack, onUndo, onRedo, canUndo, canRedo, onPdf, pdfBusy = false }) {
  const narrow = useMediaQuery(NARROW_QUERY);
  const canvasRef = useRef(null);

  const pages = notebook.pages;
  const format = notebook.format ?? "a4";
  const setPages = (updater) => onChange((nb) => ({ ...nb, pages: typeof updater === "function" ? updater(nb.pages) : updater }));
  const lang = notebookLang(notebook);
  const setLang = (l) => onChange((nb) => ({ ...nb, lang: l }));
  const setFormat = (f) => onChange((nb) => ({ ...nb, format: f }));
  // «Имя / Дата» in every sheet's header — notebook-wide, like the format (owner, 2026-11-03)
  const nameLine = notebook.nameLine !== false;
  const toggleNameLine = () => onChange((nb) => ({ ...nb, nameLine: !(nb.nameLine !== false) }));
  const setTitle = (title) => onChange((nb) => ({ ...nb, title }), { typing: true });

  const [activePageState, setActivePageId] = useState(() => pages[0]?.id ?? null);
  const [selectedBlockState, setSelectedBlockId] = useState(null);
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [zoom, setZoom] = useState(1);
  // phone: the row panel folds down to one bar (owner, 2026-11-03); remembered on this device
  const [dockOpen, setDockOpen] = useState(() => {
    try { return window.localStorage.getItem(DOCK_KEY) !== "0"; } catch { return true; }
  });
  const toggleDock = () => setDockOpen((open) => {
    try { window.localStorage.setItem(DOCK_KEY, open ? "0" : "1"); } catch { /* private mode: just this session */ }
    return !open;
  });

  const sheet = sheetSizeMm(format);
  const fit = useFitZoom(canvasRef, sheet.w, narrow ? 0 : sheet.h);

  // The selection follows what the automatic page breaks moved (library.js reflowPages keeps row and
  // block ids): the selected row's block and page win over the remembered ones.
  const located = (() => {
    for (const p of pages) for (const b of p.blocks) {
      if (selectedRowId && b.rows.some((r) => r.id === selectedRowId)) return { pageId: p.id, blockId: b.id };
    }
    if (selectedBlockState) for (const p of pages) if (p.blocks.some((b) => b.id === selectedBlockState)) return { pageId: p.id, blockId: selectedBlockState };
    return null;
  })();
  const activePageId = located?.pageId ?? activePageState;
  const selectedBlockId = located?.blockId ?? null;
  const found = pages.findIndex((p) => p.id === activePageId);
  const activePageIndex = found >= 0 ? found : 0;
  const activePage = pages[activePageIndex] ?? null;
  const activeId = activePage?.id ?? null;
  const paper = activePage ? paperOf(activePage) : "cell";
  const selectedBlock = activePage?.blocks.find((b) => b.id === selectedBlockId) ?? null;
  const selectedWord = isWordBlock(selectedBlock) ? selectedBlock : null;
  const selectedLetter = selectedBlock && !selectedWord ? byId[selectedBlock.letterId] : null;
  const blockLabel = selectedWord ? selectedWord.words.join(" ") : selectedLetter?.label ?? "";
  const selectedRowIndex = selectedBlock ? selectedBlock.rows.findIndex((r) => r.id === selectedRowId) : -1;
  const selectedRow = selectedRowIndex >= 0 ? selectedBlock.rows[selectedRowIndex] : null;

  function updateActivePage(fn) {
    setPages((prev) => prev.map((p) => (p.id === activeId ? fn(p) : p)));
  }
  function updateSelectedBlock(fn) {
    if (!selectedBlockId) return;
    updateActivePage((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === selectedBlockId ? fn(b) : b)) }));
  }
  function updateSelectedRow(fn) {
    if (!selectedRowId) return;
    updateSelectedBlock((b) => ({ ...b, rows: b.rows.map((r) => (r.id === selectedRowId ? fn(r) : r)) }));
  }
  function clearSelection() {
    setSelectedBlockId(null);
    setSelectedRowId(null);
  }

  // ---- pages
  function switchPage(pageId) {
    setActivePageId(pageId);
    clearSelection();
  }
  function addPage() {
    const page = blankPage(paper);
    setPages((prev) => [...prev, page]);
    switchPage(page.id);
  }
  function duplicateActivePage() {
    if (!activePage) return;
    const copy = { ...activePage, id: newId(), blocks: activePage.blocks.map((b) => ({ ...b, id: newId(), rows: b.rows.map((r) => ({ ...r, id: newId() })) })) };
    setPages((prev) => {
      const next = [...prev];
      next.splice(activePageIndex + 1, 0, copy);
      return next;
    });
    switchPage(copy.id);
  }
  function moveActivePage(dir) {
    setPages((prev) => {
      const i = prev.findIndex((p) => p.id === activeId);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function removeActivePage() {
    if (!activePage) return;
    const next = pages.filter((p) => p.id !== activeId);
    const result = next.length > 0 ? next : [blankPage()];
    setPages(result);
    switchPage(result[Math.min(activePageIndex, result.length - 1)].id);
  }

  // ---- blocks and rows
  function selectBlock(blockId) {
    setSelectedBlockId(blockId);
    setSelectedRowId(null);
  }
  function selectRow(blockId, rowId) {
    setSelectedBlockId(blockId);
    setSelectedRowId(rowId);
  }
  function addBlock(letterId) {
    const letter = byId[letterId];
    if (!letter || !activePage) return;
    const id = newId();
    const rows = withIds(starterRows(letter)); // a short start; «Лесенка» gives the full ladder
    updateActivePage((p) => ({ ...p, blocks: [...p.blocks, { id, letterId, color: PALETTE[p.blocks.length % PALETTE.length], size: 2, rows }] }));
    setSelectedBlockId(id);
    setSelectedRowId(rows[0].id);
  }
  // a syllable / word block (words.js): its words, built by the ladder
  function addWordBlock(words) {
    if (!words.length || !activePage) return;
    const id = newId();
    const rows = withIds(wordLadderRows(words));
    updateActivePage((p) => ({ ...p, blocks: [...p.blocks, { id, kind: "word", words, color: PALETTE[p.blocks.length % PALETTE.length], size: 2, rows }] }));
    setSelectedBlockId(id);
    setSelectedRowId(rows[0].id);
  }
  function removeSelectedBlock() {
    if (!selectedBlockId) return;
    updateActivePage((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== selectedBlockId) }));
    clearSelection();
  }
  function addRow() {
    if (!selectedBlock || (!selectedLetter && !selectedWord)) return;
    let row;
    if (selectedWord) {
      const text = selectedRow?.text ?? selectedWord.words[0];
      row = { id: newId(), text, elements: allLetterIdx(text), ...WORD_STYLE };
    } else {
      row = { id: newId(), elements: allElements(selectedLetter), ...DEFAULT_STYLE };
    }
    const at = selectedRowIndex >= 0 ? selectedRowIndex + 1 : selectedBlock.rows.length;
    updateSelectedBlock((b) => ({ ...b, rows: [...b.rows.slice(0, at), row, ...b.rows.slice(at)] }));
    setSelectedRowId(row.id);
  }
  function removeSelectedRow() {
    if (!selectedRow) return;
    const rows = selectedBlock.rows;
    const neighbour = rows[selectedRowIndex + 1] ?? rows[selectedRowIndex - 1] ?? null;
    updateSelectedBlock((b) => ({ ...b, rows: b.rows.filter((r) => r.id !== selectedRowId) }));
    setSelectedRowId(neighbour?.id ?? null);
  }
  function moveSelectedRow(dir) {
    const i = selectedRowIndex;
    const j = i + dir;
    if (i < 0) return;
    updateSelectedBlock((b) => {
      if (j < 0 || j >= b.rows.length) return b;
      const rows = [...b.rows];
      [rows[i], rows[j]] = [rows[j], rows[i]];
      return { ...b, rows };
    });
  }
  function applyLadder() {
    if (!selectedLetter && !selectedWord) return;
    const rows = withIds(selectedWord ? wordLadderRows(selectedWord.words) : ladderRows(selectedLetter));
    updateSelectedBlock((b) => ({ ...b, rows }));
    setSelectedRowId(rows[0].id);
  }

  const hasContent = pages.some((p) => p.blocks.length > 0);
  const pageLetters = [...new Set((activePage?.blocks ?? []).filter((b) => !isWordBlock(b)).map((b) => b.letterId))];
  const overflow = activePage ? pageOverflows(activePage, format) : false;
  const sheetZoom = fit * zoom;

  const inspector = (
    <RowInspector
      letter={selectedLetter}
      wordBlock={selectedWord}
      byId={byId}
      color={selectedBlock?.color}
      row={selectedRow}
      rowIndex={selectedRowIndex}
      rowCount={selectedBlock?.rows.length ?? 0}
      onSetElements={(elements) => updateSelectedRow((r) => ({ ...r, elements }))}
      onSetText={(text) => updateSelectedRow((r) => ({ ...r, text, elements: r.elements.length ? allLetterIdx(text) : [] }))}
      onSetStyle={(patch) => updateSelectedRow((r) => withStyle(r, patch))}
      onPatchRow={(patch) => updateSelectedRow((r) => {
        const next = { ...r, ...patch };
        for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k];
        return next;
      })}
      onMoveRow={moveSelectedRow}
      onAddRow={addRow}
      onRemoveRow={removeSelectedRow}
      onLadder={applyLadder}
      size={selectedBlock?.size === 4 ? 4 : 2}
      paper={paper}
      onSetSize={(size) => updateSelectedBlock((b) => ({ ...b, size }))}
    />
  );

  // ---- the pieces, laid out per layout below (as Propis2Editor does)
  const headerEl = (
    <div className="screen-header pl2-header no-print">
      <button className="back-btn" onClick={onBack} aria-label={tr("back")}><BackArrowIcon /></button>
      <input className="plb-title-input" value={notebook.title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("untitled")} aria-label={tr("notebookName")} />
      {narrow && <>
        <button type="button" className="pl2-hist" onClick={onUndo} disabled={!canUndo} aria-label={tr("undo")} title={tr("undo")}><IconUndo /></button>
        <button type="button" className="pl2-hist" onClick={onRedo} disabled={!canRedo} aria-label={tr("redo")} title={tr("redo")}><IconRedo /></button>
      </>}
      <button type="button" className="pl2-save" onClick={onSave} disabled={!dirty} aria-label={tr("saveNotebook")} title={dirty ? tr("saveNotebook") : tr("nothingToSave")}><IconP2Save /></button>
    </div>
  );
  const pageEls = <>
    <OptionPicker label={tr("format")} caption={tr("format")} options={FORMAT_OPTIONS} value={format} onChange={setFormat} />
    <OptionPicker label={tr("paper")} caption={tr("paper")} options={PAPER_OPTIONS} value={paper} onChange={(p) => updateActivePage((pg) => ({ ...pg, paper: p }))} />
    <OptionPicker label={tr("languageLabel")} caption={tr("language")} options={LANG_OPTIONS} value={lang} onChange={setLang} />
    <Tool label={nameLine ? tr("nameLineOn") : tr("nameLineOff")} caption={tr("nameDate")} on={nameLine} onClick={toggleNameLine}><IconNameLine /></Tool>
  </>;
  // the top bar holds only the block: add one (the letter picker) and delete the selected one;
  // everything about a row lives in the row panel (RowInspector)
  const blockEls = <>
    <BlockPickerButton key={lang} lang={lang} families={families} byId={byId} onPickLetter={addBlock} onPickWords={addWordBlock} focusLetters={pageLetters} />
    <Tool label={tr("deleteBlockLabel")} caption={tr("deleteBlock")} danger disabled={!selectedBlockId} onClick={removeSelectedBlock}><IconTrash /></Tool>
  </>;
  // «PDF»: the notebook as a PDF file, «Сохранить как» (usePdfExport.jsx) — no print dialog
  const printEl = <Tool label={tr("savePdfLabel")} caption="PDF" disabled={!hasContent || pdfBusy} onClick={() => (onPdf ? onPdf() : window.print())}><IconPdf /></Tool>;
  const historyEls = <>
    <Tool label={tr("undoKey")} caption={tr("undo")} onClick={onUndo} disabled={!canUndo}><IconUndo /></Tool>
    <Tool label={tr("redoKey")} caption={tr("redo")} onClick={onRedo} disabled={!canRedo}><IconRedo /></Tool>
  </>;
  const zoomEl = (
    <div className="pl2-zoom no-print" role="group" aria-label={tr("zoom")}>
      <button type="button" className="pl2-zoom-btn" onClick={() => setZoom((z) => Math.max(1, z - ZOOM_STEP))} disabled={zoom <= 1.001} aria-label={tr("zoomOut")} title={tr("zoomOut")}>−</button>
      <button type="button" className="pl2-zoom-btn pl2-zoom-pct" onClick={() => setZoom(1)} disabled={zoom <= 1.001} aria-label={tr("fitPage")} title={tr("fitPageWhole")}>{Math.round(zoom * 100)}%</button>
      <button type="button" className="pl2-zoom-btn" onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_STEP))} disabled={zoom >= ZOOM_MAX - 0.001} aria-label={tr("zoomIn")} title={tr("zoomIn")}>+</button>
      {!narrow && <button type="button" className={`pl2-zoom-btn pl2-zoom-width${zoom === 1 ? " is-on" : ""}`} onClick={() => setZoom(1)} aria-label={tr("fitWidth")} title={tr("fitWidthTip")}><IconFitWidth /></button>}
    </div>
  );
  const canvasEl = (
    <div className={`plb-page-col no-print${zoom > 1.001 ? " is-zoomed" : ""}`} ref={canvasRef} onClick={clearSelection}>
      <div className="plb-page-box">
        {overflow && <div className="pl-overflow" role="status">{tr("overflow")}</div>}
        {activePage && (
          <Sheet
            page={activePage}
            format={format}
            lang={lang}
            byId={byId}
            className="pl-sheet--screen"
            style={sheetZoom !== 1 ? { zoom: sheetZoom } : undefined}
            nameLine={nameLine}
            selectedBlockId={selectedBlockId}
            selectedRowId={selectedRowId}
            onSelectBlock={selectBlock}
            onSelectRow={selectRow}
          />
        )}
      </div>
    </div>
  );
  const rowNo = selectedRowIndex >= 0 ? selectedRowIndex + 1 : 0;
  const styleName = selectedRow ? describeStyle(selectedRow) : "";

  if (!narrow) {
    const scale = THUMB_W / (sheet.w * PX_PER_MM);
    return (
      <div className="screen plb-home plb-editor2 plb-editor2--desk pl-editor" data-testid="print-letters-editor">
        {headerEl}
        <div className="pl2-desk-bar no-print" role="toolbar" aria-label={tr("tools")}>
          {historyEls}
          <span className="pl2-sep" aria-hidden="true" />
          <div className="pl2-desk-group" role="group" aria-label={tr("pageSettings")}>{pageEls}</div>
          <span className="pl2-sep" aria-hidden="true" />
          <div className="pl2-desk-group pl2-desk-group--row" role="group" aria-label={tr("letterBlock")}>{blockEls}</div>
          <span className="pl2-sep" aria-hidden="true" />
          {printEl}
          <span className="pl2-desk-fill" />
          {zoomEl}
        </div>
        <div className="pl2-desk-body no-print">
          <div className="pl2-thumbs">
            <div className="pl2-thumbs-list">
              {pages.map((p, i) => (
                <button key={p.id} type="button" className={`pl2-thumb${p.id === activeId ? " is-current" : ""}`} onClick={() => switchPage(p.id)} aria-label={tr("pageN", { n: i + 1 })} aria-current={p.id === activeId ? "page" : undefined}>
                  <span className="pl2-thumb-no">{i + 1}</span>
                  <span className="pl2-thumb-sheet pl-thumb-sheet2" style={{ width: THUMB_W, aspectRatio: `${sheet.w} / ${sheet.h}` }}>
                    <span className="pl-thumb-scale" style={{ transform: `scale(${scale})` }}>
                      <Sheet page={p} format={format} lang={lang} byId={byId} className="pl-sheet--thumb" nameLine={nameLine} />
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="pl2-thumbs-foot">
              <button type="button" className="pl2-thumbs-add" onClick={addPage}><IconAddPage />{tr("page")}</button>
              <div className="pl2-thumbs-acts">
                <button type="button" onClick={duplicateActivePage} aria-label={tr("copyPage")} title={tr("copyPage")}><IconDuplicate /></button>
                <button type="button" onClick={() => moveActivePage(-1)} disabled={activePageIndex <= 0} aria-label={tr("pageEarlier")} title={tr("earlier")}>↑</button>
                <button type="button" onClick={() => moveActivePage(1)} disabled={activePageIndex >= pages.length - 1} aria-label={tr("pageLater")} title={tr("later")}>↓</button>
                <button type="button" className="is-danger" onClick={removeActivePage} aria-label={tr("deletePage")} title={tr("deletePage")}><IconTrash /></button>
              </div>
            </div>
          </div>
          <div className="pl2-desk-canvas">{canvasEl}</div>
          <aside className="pl-inspector" aria-label={tr("rowSettings")}>{inspector}</aside>
        </div>
        <div className="pl2-status no-print" role="status">
          <span>{tr("pageShort")} <b>{activePageIndex + 1}</b> {tr("of")} {pages.length}</span>
          {rowNo > 0 && <span>{tr("row")} <b>{rowNo}</b>{styleName ? ` · ${styleName}` : ""}</span>}
          <span className="pl2-status-hint">{hasContent ? tr("statusRow") : tr("statusBlock")}</span>
        </div>
        <PrintPages notebook={notebook} byId={byId} />
      </div>
    );
  }

  return (
    <div className="screen plb-home plb-editor2 plb-editor2--phone pl-editor" data-testid="print-letters-editor">
      {headerEl}
      <div className="plb-main no-print">
        <div className="plb-settings" role="group" aria-label={tr("blockAndPage")}>
          <div className="pl2-blockgrp" role="group" aria-label={tr("letterBlock")}>{blockEls}</div>
          <span className="pl2-sep" aria-hidden="true" />
          {pages.length > 1 && (
            <>
              <button type="button" className="pl2-ib pl2-tool" aria-label={tr("prevPage")} disabled={activePageIndex <= 0} onClick={() => switchPage(pages[activePageIndex - 1].id)}><span className="pl2-tool-ico pl2-glyph">‹</span><span className="pl2-cap">{tr("back")}</span></button>
              <span className="pl2-pager-pos" aria-live="polite">{tr("pageShort")} {activePageIndex + 1} {tr("of")} {pages.length}</span>
              <button type="button" className="pl2-ib pl2-tool" aria-label={tr("nextPage")} disabled={activePageIndex >= pages.length - 1} onClick={() => switchPage(pages[activePageIndex + 1].id)}><span className="pl2-tool-ico pl2-glyph">›</span><span className="pl2-cap">{tr("forward")}</span></button>
              <span className="pl2-sep" aria-hidden="true" />
            </>
          )}
          {pageEls}
          <span className="pl2-sep" aria-hidden="true" />
          <Tool label={tr("addPage")} caption={tr("add")} onClick={addPage}><IconAddPage /></Tool>
          <Tool label={tr("copyPage")} caption={tr("copy")} onClick={duplicateActivePage}><IconDuplicate /></Tool>
          <Tool label={pages.length > 1 ? tr("deletePage") : tr("clearPage")} caption={tr("delete")} danger onClick={removeActivePage}><IconTrash /></Tool>
          {printEl}
        </div>
        {zoomEl}
        {canvasEl}
        <div className={`plb-dock pl-dock${dockOpen ? "" : " is-folded"}`}>
          <button type="button" className="pl-dock-toggle" onClick={toggleDock} aria-expanded={dockOpen} aria-label={dockOpen ? tr("foldRow") : tr("showRow")}>
            <span className="pl-dock-sum">{dockOpen ? null : <>
              {selectedBlock && <span className="pl-dock-tile" style={{ "--pl-block-color": selectedBlock.color }}>{blockLabel}</span>}
              <span className="pl-dock-text">{rowNo > 0 ? <>{tr("row")} <b>{rowNo}</b> {tr("of")} {selectedBlock.rows.length}{styleName ? ` · ${styleName}` : ""}</> : selectedBlock ? <>{selectedWord ? tr("block") : tr("letterWord")} <b>{blockLabel}</b></> : tr("rowSettings")}</span>
            </>}</span>
            <span className="pl-dock-chev" aria-hidden="true">{dockOpen ? <IconChevronDown /> : <IconChevronUp />}</span>
          </button>
          {dockOpen && <div className="pl-dock-body">{inspector}</div>}
        </div>
      </div>
      <PrintPages notebook={notebook} byId={byId} />
    </div>
  );
}
