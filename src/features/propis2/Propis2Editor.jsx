import { fourLinePaper } from "@/handwriting/fourLinePapers.js";
import { isPrintPaper } from "@/handwriting/printPapers.js";
import { scriptOf } from "@/topics/renderers/propis2/myLanguages.js";
import Propis2StyleSample from "./Propis2StyleSample.jsx";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useCanvasZoom } from "./useCanvasZoom";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { letterPieces } from "@/handwriting/letterParts.js";
import { inkColorOf } from "@/handwriting/propisRuling.js";
import { ROW_INKS, pageMidDash, rowPartsOf, PARTS_VERSION, SLANT_PAPERS, SOLID_REPEAT, followingSameRows, otherRowsOtherwise, mixedRowSettings, rowGlyphMap, rowSetting, GRIDS, GRID_KINDS, PAGE_FORMATS, deckPapers, menuPapers, MARGINS, multipliesByDefault, pageAspect, pageFormat, RULINGS, pageMargin, rowParams, analyzePage, clearPage, duplicateRow, isLocked, lineOwners, moveRow, newRow, pageGridKind, selectRowAt , withRowDrop, pageHasDropRows, BAND_FILLS, bandFillId, bandFillPaper } from "@/topics/renderers/propis2/model.js";
import { buildGlyphMap } from "@/topics/renderers/propis2/pageTask.js";
import { dropLetters, suggestDrop } from "@/topics/renderers/propis2/dropCap.js";
import { buildTiles } from "./Propis2Carousel";
import { ElementPicker, LetterPicker } from "./Propis2Field";
import Propis2Keys from "./Propis2Keys";
import Propis2Thumbs from "./Propis2Thumbs";
import { useKeyboardInset } from "./useKeyboardInset";
import { bracesIn, bracesOut, caretAtLineEnd, caretAtLineStart, cleanPastedText, fieldFromRows, insertToken, rowIdAtCaret, rowsFromField } from "@/topics/renderers/propis2/fieldText.js";
import { caretFromSheet, caretOnSheet } from "@/topics/renderers/propis2/caret.js";
import Propis2Preview from "./Propis2Preview";
import PartsPad from "./Propis2PartsPad";
import * as I from "./Propis2Icons";
import Propis2Picker from "./Propis2Picker";
import { useHint } from "./Propis2Hint";
import { PopupLayer, inside, usePopupPos } from "./usePopupPos";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { canJoinRepeatedElement, canJoinRepeatedLetter } from "@/handwriting/wordEngine.js";

// The page constructor: the page canvas with the settings of the page and of the row above it. The text is typed STRAIGHT ONTO THE
// SHEET (owner, 2026-10-23, «как в Word»): a click on a row puts the caret there, between the letters, and the keyboard writes into the
// row; there is no text field to look at. The page's text is one string, one line per row (fieldText.js), held by an invisible
// textarea (Propis2Keys) — the caret, the selection, Enter, Backspace, the arrows are its own; caret.js maps them onto the sheet.
// The selected row (the one the caret is in) gets its options from the row strip. The page is saved by the parent on every change.
const OFFER_MS = 5000;
const MAX_OVERFLOW = 1.2; // portrait tablet: the page may be this much taller than the room for it (a little scroll)

// Landscape tablet and wider: the page takes the whole height on the left, all tools sit in a side panel.
const SIDE_QUERY = "(min-width: 900px) and (min-aspect-ratio: 1/1)";
// Phone (narrow portrait): the page is as wide as the screen but only about half of it shows; the rest scrolls inside
// the canvas. Full toolsets above and below it.
const PHONE_QUERY = "(max-width: 640px)";
function useMedia(query) {
  const get = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false);
  const [on, setOn] = useState(get);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [query]);
  return on;
}

// The dot on a strip button: the pages of the notebook differ in this setting (owner, 2026-10-15).
export const MIXED_TEXT = "в тетради по-разному";
// What a strip button did, for the offer to do it on the whole notebook.
const optionName = (list, id, field = "label") => String(list.find((o) => o.id === id)?.[field] ?? id).toLowerCase();
// «Подсветка»: none, then the six tints; the pictogram is the row with its band in the tint, deepened a little (24 px)
const deepen = (hex, k = 0.3, to = [138, 148, 166]) => `#${[1, 3, 5].map((i, n) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to[n] * k).toString(16).padStart(2, "0")).join("")}`;
const BAND_FILL_OPTS = [
  { id: "none", label: "Без подсветки", Icon: () => <I.IconBandFill /> },
  ...BAND_FILLS.map((f) => ({ id: f.id, label: f.label, Icon: () => <I.IconBandFill color={deepen(f.color, 0.12)} /> })),
];
const SETTING_SAYS = {
  gridKind: (v) => `Бумага: ${optionName(GRID_KINDS, v)}`,
  ruling: (v) => `Строки: ${optionName(RULINGS, v, "short")}`,
  grid: (v) => `Наклон: ${optionName(GRIDS, v, "short")}`,
  margin: (v) => `Поля: ${optionName(MARGINS, v)}`,
  midDash: (v) => (v ? "Пунктир включён" : "Пунктир выключен"),
  bandFill: (v) => `Подсветка: ${BAND_FILL_OPTS.find((o) => o.id === v)?.label ?? "нет"}`,
  bgDash: (v) => (v ? "Пунктир включён" : "Пунктир выключен"),
  writeAfter: (v) => (v ? "Строки для письма добавлены" : "Строки для письма убраны"),
  // the short name («Соед»), as on the button: the full one made the offer three lines on a phone (owner, 2026-11-21)
  style: (v, styles) => { const st = styles?.find((x) => x.id === v); return `Стиль: ${st?.short ?? st?.title ?? v}`; },
  ink: (v, _styles, t) => `${t("propis2.ink")}: ${t(`propis2.ink.${v}`)}`,
};
// a writing style in the strips: its abbreviation on the button («П», «БР», «БС», «БСН»), the abbreviation and the full name in the list
// (owner, 2026-11-11: the button stays light, the list says what the letters stand for)

// What the constructor shows are pictograms; the name of each control is its aria-label only.
const PAPER_ICONS = { propis: I.IconRowNarrow, square: I.IconPaperSquare, ruled: I.IconPaperRuled, bg: I.IconPaperBg, m1: I.IconPaperM1, m2: I.IconPaperM2, print_cell: I.IconPaperPrintCell, print_bigcell: I.IconPaperPrintBigCell, print_line: I.IconPaperPrintLine };
// every paper has an icon: a four-line paper without its own (the English ones, fourLinePapers.js) takes the four-line one of the
// Bulgarian paper — a missing icon was an undefined component, React #130, the editor of an English notebook crashed (1.0.2868)
// (the Slovene papers, three lines and a blank band: an icon drawn from the paper's own measures — I.fourLinePaperIcon)
// (2026-11-24: the British ones too — they all had the Bulgarian icon; one row, its lines, the arrow and the mm, as the Russian rows)
const paperIcon = (id) => PAPER_ICONS[id] ?? (fourLinePaper(id) ? I.fourLinePaperIcon(id, fourLinePaper(id)) : I.IconPaperRuled);
const RULING_ICONS = { narrow: I.IconRowNarrow, wide: I.IconRowWide };
const SLANT_ICONS = { regular: I.IconSlantSparse, dense: I.IconSlantDense, none: I.IconSlantNone };
const FORMAT_ICONS = { a5: I.IconFormatA5, a4: I.IconFormatA4 };
const MARGIN_ICONS = { off: I.IconMarginOff, left: I.IconMarginLeft, right: I.IconMarginRight };
const repeatChoice = (o) => (o.repeat === "all" && o.copies === "solid" ? SOLID_REPEAT : o.repeat);
const repeatPatch = (id) => (id === SOLID_REPEAT ? { repeat: "all", copies: "solid" } : { repeat: id, copies: "dash" });
const REPEAT_OPTS = [
  { id: "one", label: "Одна запись", short: "Один раз", Icon: I.IconRepOne },
  { id: "all", label: "Повтор пунктиром", short: "Пунктир", Icon: I.IconRepAll },
  // the copies as pale solid lines (row `copies: "solid"`): it was a «Копии» button of its own, the difference unseen at the size of
  // the page on a phone and the button looked dead (owner, 2026-10-15: make it a choice of «Образец»)
  { id: SOLID_REPEAT, label: "Повтор бледной линией", short: "Бледно", Icon: I.IconRepSolid },
  { id: "fade", label: "Повтор с затуханием", short: "Затухание", Icon: I.IconRepFade },
];
const DOT_OPTS = [
  { id: "none", label: "Без красных точек", short: "Нет", Icon: I.IconDotsNone },
  { id: "one", label: "Красная точка у образца", short: "У образца", Icon: I.IconDotsOne },
  { id: "all", label: "Красные точки у образца и у каждого повтора", short: "У повторов", Icon: I.IconDotsAll },
  // (owner, 2026-11-22) a row of one letter: a dot at every element of the sample, one at each copy; not for a word or a syllable
  { id: "strokes", label: "Красные точки у каждого штриха образца", short: "Каждый штрих", Icon: I.IconDotsStrokes },
];
// What a row strip button did, for the offer to do it on the next rows too (owner, 2026-10-24)
const ROW_SAYS = {
  repeat: (v) => `Образец: ${optionName(REPEAT_OPTS, v)}`,
  dots: (v) => `Точки: ${optionName(DOT_OPTS, v)}`,
  // the short name («Соед»), as on the button: the full one made the offer three lines on a phone (owner, 2026-11-21)
  style: (v, styles) => { const st = styles?.find((x) => x.id === v); return `Стиль: ${st?.short ?? st?.title ?? v}`; },
  ink: (v, _styles, t) => `${t("propis2.ink")}: ${t(`propis2.ink.${v}`)}`,
};
const ROW_PATCH = { repeat: (v) => repeatPatch(v), dots: (v) => ({ dots: v }), style: (v) => ({ style: v }), ink: (v) => ({ ink: v === "blue" ? undefined : v }) };
// «Цвет пера» (owner, 2026-11-27): a swatch of the colour as the option's picture
const inkSwatch = (id) => function InkSwatch() {
  return <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="8" fill={inkColorOf(id)} /></svg>;
};
const INK_SWATCHES = Object.fromEntries(ROW_INKS.map((id) => [id, inkSwatch(id)]));
const onRows = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "строке" : "строках"}`;


// A round/square icon button: 44px target, pressed state, the name only as aria-label.
// A choice of the row panel (as «Печатные буквы» RowInspector's Seg): every option in sight, its icon and a short caption, the current
// one raised; `mixed`: the rows of the page differ in it (only said, nothing is picked)
function Seg({ label, options, value, onChange, disabled = false }) {
  return (
    <div className="p2-iseg" role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} data-value={value}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} aria-label={o.label} title={o.label} className={o.id === value ? "is-on" : ""} disabled={disabled || o.disabled} onClick={() => o.id !== value && onChange(o.id)}>
          {o.Icon && <span className="p2-iseg-ico"><o.Icon /></span>}
          <span className="p2-iseg-cap">{o.short ?? o.label}</span>
        </button>
      ))}
    </div>
  );
}


// The letter of a row, large, its strokes to tap (the row panel's «Что пишем», as «Печатные буквы» ElementPad): a stroke that is written is
// ink, the others grey; any number can be on, at least one. Only the strokes — no dots, numbers or arrows (the sheet shows those).
// The letter on its own cells (the print letters: a capital two 52-unit cells tall in the engine's frame, top y = -42, baseline 62 —
// tools/handwriting/cyrillic/build-print.mjs), a clear cell around it, as «Печатные буквы» ElementPad draws its letter on the grid
// The phone's «Штрихи» (owner, 2026-11-19: the row panel at the bottom kept fighting the keyboard — on a phone the row's settings are the
// scrolling strip above the keyboard again): a button of the strip, the letter with its strokes to tap in a popup over the sheet. The popup
// keeps the field's focus, so the keyboard stays where it is.
function PartsPicker({ glyph, text, map, keep, onToggle, partial }) {
  const { t } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const panelStyle = usePopupPos(open, btnRef, 300, () => setOpen(false), true); // up over the sheet when the strip is at the bottom (a phone)
  const { bind, tip } = useHint(t("propis2.strokesLabel"));
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!inside([wrapRef, panelRef], e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="p2-pick p2-parts" ref={wrapRef}>
      <button type="button" ref={btnRef} className={`p2-ib p2-tool${open || partial ? " is-on" : ""}`} aria-label={t("propis2.strokesLabel")} aria-haspopup="dialog" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)} {...bind}>
        <span className="p2-tool-ico"><I.IconStrokes /></span>
        <span className="p2-cap">{t("propis2.strokes")}</span>
        {tip}
      </button>
      {open && (
        <PopupLayer>
        <div className="p2-parts-panel" ref={panelRef} role="dialog" aria-label={t("propis2.whatWeWrite")} onMouseDown={(e) => e.preventDefault()} style={panelStyle ? { bottom: "auto", right: "auto", ...panelStyle } : undefined}>
          <PartsPad glyph={glyph} text={text} map={map} keep={keep} onToggle={onToggle} />
        </div>
        </PopupLayer>
      )}
    </div>
  );
}

function IconBtn({ label, caption, on, onClick, disabled, children, className = "", mixed = false, ...rest }) {
  const { bind, tip } = useHint(label);
  return (
    <button type="button" className={`p2-ib${caption ? " p2-tool" : ""}${on ? " is-on" : ""} ${className}`} aria-label={label} aria-pressed={on === undefined ? undefined : Boolean(on)} aria-description={mixed ? MIXED_TEXT : undefined} disabled={disabled} onClick={onClick} {...bind} {...rest}>
      {mixed && <span className="p2-mixed" aria-hidden="true" />}
      {caption ? <><span className="p2-tool-ico">{children}</span><span className="p2-cap">{on !== undefined && <i className="p2-sw" aria-hidden="true" />}{caption}</span></> : children}
      {tip}
    </button>
  );
}

export default function Propis2Editor({ page, nav, topicRecord, onChange, onBack, onShow, dirty = false, onSave, title, onTitle, onUndo, onRedo, canUndo = false, canRedo = false, notebook = null, language = null, styles = null }) {
  const { t } = useUiTranslation();
  const glyphMap = useMemo(() => buildGlyphMap(topicRecord), [topicRecord]);
  // The checks of the rows and the map of the sheet's rows are worked out on a deferred copy of the page (as the preview is): a key
  // typed shows in the field at once, the marks on the sheet follow a moment later.
  const settled = useDeferredValue(page);
  const analysis = useMemo(() => analyzePage(settled, glyphMap), [settled, glyphMap]);
  const owners = useMemo(() => lineOwners(settled, glyphMap), [settled, glyphMap]);
  const [selectedId, setSelectedId] = useState(null);
  // the field shows the page's rows from `fieldStartId` to the end, one per line; no start = the place below the last row
  const [fieldStartId, setFieldStartId] = useState(null);
  const [draft, setDraft] = useState("");
  const [caretRequest, setCaretRequest] = useState(null);
  const keysRef = useRef(null);
  const [sel, setSel] = useState({ start: 0, end: 0 });
  // the phone's tool tray: the tool whose variants are open, the tab without the keyboard, the switch's short note
  const [trayTool, setTrayTool] = useState(null);
  const [typing, setTyping] = useState(false); // the invisible text has the focus: the caret shows on the sheet
  const [pageW, setPageW] = useState(0);
  const [colW, setColW] = useState(0); // the canvas width: the page at «По ширине»
  const [wholeW, setWholeW] = useState(0); // the page's width with ALL of it in sight: «Лист целиком»
  const locked = isLocked(page);
  // A setting changed on this page is offered for the whole notebook for a few seconds (owner, 2026-10-15: no «Всем» button, no
  // mode to forget): { key, value, done } — `done`: it went onto every page, the offer turns into «Отменить».
  const [offer, setOffer] = useState(null);
  const offerTimer = useRef(null);
  useEffect(() => () => clearTimeout(offerTimer.current), []);
  const showOffer = (o, ms) => { clearTimeout(offerTimer.current); setOffer(o); offerTimer.current = o ? setTimeout(() => setOffer(null), ms) : null; };
  const setSetting = (key, value) => {
    onChange({ ...page, [key]: value });
    showOffer(notebook?.othersDiffer(key, value) ? { key, value } : null, OFFER_MS);
  };
  const keyboard = useKeyboardInset();
  // every element has a short code of its own for the field, {э1}, {э2}... (its stable number, the one on its tile)
  const elementTiles = useMemo(() => buildTiles(topicRecord).elements.map((t) => ({ ...t, code: `э${t.no}` })), [topicRecord]);
  const elementCodes = useMemo(() => new Map(elementTiles.map((t) => [t.text, t.code])), [elementTiles]);
  // the printed letters of rows (dropCap.js): capitals of the deck's alphabet, on the narrow ruling of the methodology paper
  const dropLettersList = useMemo(() => dropLetters(topicRecord, glyphMap), [topicRecord, glyphMap]);
  const dropPage = pageHasDropRows(page);
  const side = useMedia(SIDE_QUERY);
  const phone = useMedia(PHONE_QUERY) && !side;
  // the invisible text holds the WHOLE page, one line per row (a locked kit page: the selected row only)
  const full = !locked;
  const sideRef = useRef(side);
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  sideRef.current = side;
  const wrapRef = useRef(null);
  const boxRef = useRef(null);
  const pageIndexRef = useRef(0);
  const gridKind = pageGridKind(page);
  const mx = notebook?.mixed ?? {};
  const styleOptions = useMemo(() => (styles?.options ?? []).map((st) => ({ id: st.id, label: st.title, text: st.title, ...(st.short ? { short: st.short } : {}) })), [styles?.options]);
  // a row's style: every style of the language, always (owner, 2026-11-20: the button must not come and go with the language). A style
  // goes on any ordinary paper — the Russian print capitals stand fine on the copybook ruling; only a print paper (printPapers.js: the cell
  // snap of the print letters splits a cursive word) takes just the styles that have it — the others stay in the list, greyed
  const rowStyleOptions = useMemo(() => styleOptions.map((o, i) => {
    const ids = styles?.options?.[i]?.paperIds;
    const off = isPrintPaper(gridKind) && ids && !ids.includes(gridKind) && o.id !== styles.value;
    return off ? { ...o, disabled: true } : o;
  }), [styleOptions, styles, gridKind]);
  const propisGrid = gridKind === "propis";
  const fourPaper = fourLinePaper(gridKind); // a four-line paper (fourLinePapers.js): no dense slant; its own dash, `bgDash`, if it has one
  const bgPaper = Boolean(fourPaper);
  const mazinaPaper = gridKind === "m1" || gridKind === "m2"; // the Mazina steps: a drawn slant (own step) or none, the dash is `midDash`
  // the Bulgarian paper has no dense slant: only «Редкая» / «Без наклонных»
  const slantValue = page.grid === "none" ? "none" : mazinaPaper || (page.grid === "dense" && propisGrid) ? "dense" : "regular";
  const aspect = pageAspect(page);

  // The page's width: the canvas width, but not so wide that the page is more than MAX_OVERFLOW times taller
  // than the room for it. Recomputed when the canvas resizes (rotation, dock height, keyboard).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      // the computer layout: the room inside the canvas's own padding (it pads the sheet off the edges of the desk)
      const cs = sideRef.current ? window.getComputedStyle(el) : null;
      const w = cs ? el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) + 8 : el.clientWidth;
      const h = cs ? el.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) : el.clientHeight;
      if (!w || !h) return;
      setPageW(Math.floor(phoneRef.current ? w - 8 : Math.min(w - 8, h * (sideRef.current ? 1 : MAX_OVERFLOW) * aspect)));
      setColW(Math.floor(w - 8));
      // (the page starts below the zoom bar: the room above it is not the page's)
      const box = boxRef.current;
      const top = box ? box.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop : 0;
      setWholeW(Math.floor(Math.min(w - 8, (el.clientHeight - top - 12) * aspect)));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [side, phone, aspect]);

  const selectedIndex = page.rows.findIndex((r) => r.id === selectedId);
  const selected = selectedIndex >= 0 ? page.rows[selectedIndex] : null;
  const selectedInfo = selectedIndex >= 0 ? analysis.rows[selectedIndex] : null;
  // What the red marks under the page mean: one chip per kind of problem; a tap opens a note with the cause and the way out
  const [warnOpen, setWarnOpen] = useState(null);
  const shownChars = (list) => list.map((c) => c.replace("№", "")).join(" ");
  const warnChips = [];
  if (selectedInfo?.unsupported.length > 0) {
    const chars = shownChars(selectedInfo.unsupported);
    warnChips.push({ kind: "unsupported", label: `Нет начертания: ${chars}. Нажмите, чтобы узнать подробнее`, icon: selectedInfo.unsupported.map((c) => <b key={c}>{c}</b>), title: `Нет начертания: ${chars}`,
      what: "Этих символов нет в прописях: на листе на их месте красная рамка, при печати она тоже видна. Поддерживаются русские буквы (строчные и заглавные), цифры, знаки + − = < >, точка, запятая, двоеточие, точка с запятой, ! ?, дефис (перенос, «кое-что»), тире между словами (с пробелами вокруг) и элементы из кнопки «Элемент». Кавычки, скобки и латинские буквы не пишутся.",
      fix: "замените эти символы другими или удалите их из строки — рамка исчезнет." });
  }
  if (selectedInfo?.outside?.length > 0) {
    const chars = shownChars(selectedInfo.outside);
    warnChips.push({ kind: "outside", label: `На широкой строке нельзя: ${chars}. Нажмите, чтобы узнать подробнее`, icon: <><I.IconRowWide />{selectedInfo.outside.map((c) => <b key={c}>{c.replace("№", "")}</b>)}</>, title: `На широкой строке нельзя: ${chars}`,
      what: "Широкая строка рассчитана на строчные буквы, которые целиком помещаются в строку, как в методике. Заглавные буквы, б, в, д, з, р, у, ф, ц, щ, цифры и знаки ! ? выходят за строку, поэтому здесь не пишутся.",
      fix: "переключите страницу на узкую строку (кнопка «Строки») или замените эти буквы." });
  }
  if (selectedInfo?.overflow) {
    warnChips.push({ kind: "overflow", label: "Строка не помещается по ширине. Нажмите, чтобы узнать подробнее", icon: <span className="p2-cut" aria-hidden="true" />, title: "Строка не помещается по ширине",
      what: "Запись длиннее, чем помещается в строке между краями листа и полями: конец строки уходит за лист и не будет виден и напечатан.",
      fix: "сократите запись, разбейте её на две строки клавишей Enter или включите кнопку «Текст»: тогда длинная фраза сама перенесётся на следующие строки. Помогут также формат А4 и страница без полей." });
  }
  if (analysis.problems > 0) {
    warnChips.push({ kind: "summary", label: `Строк с проблемами: ${analysis.problems}. Нажмите, чтобы узнать подробнее`, icon: <b>{analysis.problems}</b>, title: `Строк с проблемами: ${analysis.problems}`,
      what: "Такие строки на странице подсвечены красным. Это строки, где есть символы без начертания, буквы, которые нельзя на широкой строке, или запись, которая не помещается по ширине.",
      fix: "нажмите на красную строку на странице: под страницей появятся значки с причиной, нажатие на значок объяснит её." });
  }
  const openWarn = warnOpen && warnOpen.row === selectedId && warnChips.some((w) => w.kind === warnOpen.kind) ? warnOpen.kind : null;
  const rowEditable = !locked && Boolean(selected) && (selected.kind === "text" || selected.kind === "element");
  // a row of an ELEMENT (kind element, or a text row whose text is an element — typed as {эN}): elements are the copybook hand's, so the
  // row has no other style and is no running text (owner, 2026-11-22: no button that cannot do its job — «Печатные» wrote «РИТМ-ВОЛНА»)
  // a row of ONE symbol (a letter, a digit, an element): only it may have «Каждый штрих» (owner, 2026-11-22: on a word the dots are a load)
  const rowSingle = Boolean(selected) && (selected.kind === "element" || (selected.kind === "text" && (() => { const t = String(selected.text ?? "").trim(); return [...t].length === 1 || glyphMap?.get(t)?.kind === "element"; })()));
  const dotOpts = DOT_OPTS.map((o) => (o.id === "strokes" && !rowSingle ? { ...o, disabled: true } : o));
  const rowIsElement = Boolean(selected) && (selected.kind === "element" || (selected.kind === "text" && glyphMap?.get(String(selected.text ?? "").trim())?.kind === "element"));
  const sampleText = String(selected?.text ?? "").trim();
  const sampleMap = rowGlyphMap(glyphMap, selected);
  const canJoinElement = rowEditable && !isPrintPaper(gridKind) && canJoinRepeatedElement(sampleText, sampleMap);
  const canJoinRepeats = canJoinElement || (rowEditable && selected.kind === "text" && canJoinRepeatedLetter(sampleText, sampleMap));
  const joinRepeats = selected?.joinRepeats ?? (canJoinElement
    && (sampleMap.get(sampleText)?.repeatContinuous === true || rowParams(selected).repeat === "auto"));
  const elementSet = topicRecord?.elementSet;
  const activeStyle = selected ? rowSetting(selected, "style", glyphMap) : styles?.value;
  // The English warm-ups are a language-wide set. They use the sheet's ruling independently of the letters' style.
  const englishElements = language?.id === "en" && Boolean(elementSet);
  const elementsFit = !isPrintPaper(gridKind) && (elementSet
    ? englishElements || ((!elementSet.style || activeStyle === elementSet.style) && elementSet.papers.includes(gridKind))
    : (!language?.alphabet || scriptOf(language) === "cyrillic")
      && (!styles || !selected || (activeStyle ?? styles.value) === styles.options?.[0]?.id));
  const rowOpts = (() => {
    if (!selected) return null;
    const p = rowParams(selected);
    // a row from a ready sheet follows the engine's own rule until a repeat is picked: show what it does
    return p.repeat === "auto" ? { ...p, repeat: (canJoinRepeats && joinRepeats) || multipliesByDefault(selected.text, rowGlyphMap(glyphMap, selected)) ? "all" : "one" } : p;
  })();

  const setRows = (rows) => onChange({ ...page, rows: rows.length ? rows : [newRow()] });
  const patchSelected = (patch) => setRows(page.rows.map((r) => (r.id === selectedId ? { ...r, ...patch } : r)));
  const keepFocus = (e) => e.preventDefault();
  const toggleJoinRepeats = () => patchSelected({ joinRepeats: !joinRepeats });
  const joinRepeatSwitch = canJoinRepeats && (
    <button type="button" className="p2-repeat-switch" role="switch" aria-checked={joinRepeats} onMouseDown={keepFocus} onClick={toggleJoinRepeats}>
      <span className="p2-repeat-switch-track" aria-hidden="true" />
      <span>{t("propis2.joinRepeats")}</span>
    </button>
  );
  // A row setting (Образец, Точки) changed on the selected row; the rows below that were set as it was are offered the change too:
  // «… на строке 3 · На следующие строки» (as the paper's «На всю тетрадь»). Only down to the first row set otherwise, on this page.
  // a style that is a sample to read and copy, not to trace (`readingSample`, «Книжные»): the row it goes onto is written once, no red
  // dots (owner, 2026-11-21) — Образец / Точки can be changed after
  // (and back: a row leaving such a style takes the ordinary sample again, copies and dots, as a new row has them)
  const readingSample = (id) => Boolean(styles?.options?.find((st) => st.id === id)?.script?.readingSample);
  const stylePatch = (id, row) => ({
    ...ROW_PATCH.style(id),
    ...(readingSample(id) ? { ...repeatPatch("one"), dots: "none" } : row && readingSample(rowSetting(row, "style", glyphMap)) ? { ...repeatPatch("all"), dots: "all" } : {}),
  });
  const rowPatch = (key, value, row) => (key === "style" ? stylePatch(value, row) : ROW_PATCH[key](value));
  const setRowSetting = (key, value) => {
    const old = rowSetting(selected, key, glyphMap);
    patchSelected(rowPatch(key, value, selected));
    // a row's style is offered for the whole page (the page has no style button of its own since 2026-11-20); Образец / Точки — the rows below
    // the pen colour too, to the rows in the same style as this one (the print samples black, the copybook ones blue: owner, 2026-11-27)
    const page_ = key === "style" || key === "ink";
    const sameStyle = (id) => key !== "ink" || rowSetting(page.rows.find((r) => r.id === id), "style", glyphMap) === rowSetting(selected, "style", glyphMap);
    const ids = old === value ? [] : page_ ? otherRowsOtherwise(page.rows, selectedIndex, key, value, glyphMap).filter(sameStyle) : followingSameRows(page.rows, selectedIndex, key, old, glyphMap);
    showOffer(ids.length ? { scope: "rows", page: page_, key, value, ids, row: selectedIndex + 1 } : null, OFFER_MS);
  };
  const rowMixed = useMemo(() => mixedRowSettings(page.rows, glyphMap), [page.rows, glyphMap]);
  const inkOptions = ROW_INKS.map((id) => ({ id, label: t(`propis2.ink.${id}`), ...(id === "violet" ? { short: t("propis2.ink.violet.short") } : {}), Icon: INK_SWATCHES[id] }));

  // A click on the sheet (PrintPage onSheetPoint: the sheet row under it, the x in the row): the caret goes to the nearest letter
  // boundary of that row — an empty place on the sheet gets a new, empty row first (any ruled row can be clicked and typed into);
  // Shift + click selects from the caret to there. Outside the ruled rows: the caret goes away.
  const onSheetPoint = ({ row: abs, x, shiftKey }) => {
    if (abs < 0) { keysRef.current?.blur(); setSelectedId(null); setFieldStartId(null); return; }
    // focus now, inside the click: a phone opens its keyboard only for a field focused by the user's own tap
    keysRef.current?.focus({ preventScroll: true });
    if (locked) {
      const owner = abs < owners.length ? owners[abs] : undefined;
      setSelectedId(owner != null ? page.rows[owner].id : null);
      setCaretRequest({ pos: owner != null ? String(page.rows[owner].text ?? "").length : 0, n: Date.now() });
      return;
    }
    const result = selectRowAt(page, glyphMap, abs);
    if (result.page !== page) onChange(result.page);
    const next = result.page;
    const lines = bracesIn(fieldFromRows(next.rows, 0, true), elementCodes).split("\n");
    const hit = caretFromSheet({ page: next, glyphMap, owners: lineOwners(next, glyphMap), abs, x, lines, codes: elementCodes })
      ?? { rowIndex: Math.max(0, next.rows.findIndex((r) => r.id === result.rowId)), offset: 0 };
    const pos = lines.slice(0, hit.rowIndex).reduce((n, l) => n + l.length + 1, 0) + hit.offset;
    setSelectedId(next.rows[hit.rowIndex]?.id ?? result.rowId);
    setFieldStartId(next.rows[0]?.id ?? null);
    setCaretRequest({ pos, anchor: shiftKey ? sel.start : pos, n: Date.now() });
  };
  // a click on the canvas around the sheet: the caret goes away
  const onPageClick = (e) => { if (!e.target.closest?.("svg.propis-print-page-svg")) { keysRef.current?.blur(); setSelectedId(null); } };

  // undone, like any other change, with the undo arrow
  const clear = () => { if (typeof window !== "undefined" && window.confirm && !window.confirm("Очистить страницу? Все строки будут стёрты.")) return; setSelectedId(null); setFieldStartId(null); onChange(clearPage(page)); };

  // ---- the text field ----
  const startId = full ? (page.rows[0]?.id ?? null) : (page.rows.some((r) => r.id === fieldStartId) ? fieldStartId : null);
  const fieldIndex = startId ? page.rows.findIndex((r) => r.id === startId) : -1;
  const rowsSig = page.rows.map((r) => `${r.id}|${r.kind}|${r.text}`).join("\n");
  const draftKey = `${rowsSig}#${startId ?? ""}#${locked ? selectedId ?? "" : ""}`;
  const [draftSynced, setDraftSynced] = useState(null); // null: the first render fills the field from the page (it opened empty on a computer)
  // the draft is rebuilt from the page whenever the page or the starting row changed from outside the field
  if (draftSynced !== draftKey) {
    setDraftSynced(draftKey);
    setDraft(bracesIn(locked ? (selected ? String(selected.text ?? "") : "") : fieldFromRows(page.rows, fieldIndex < 0 ? page.rows.length : fieldIndex, full), elementCodes));
  }
  // `typing`: keys typed in the field (one undo step while typed without a pause); a tile inserted is a step of its own
  const onField = (shown, typing = true) => {
    const value = bracesOut(shown, elementCodes);
    if (locked) {
      if (!selected) return;
      setDraft(shown);
      const next = { ...page, rows: page.rows.map((r) => (r.id === selected.id ? { ...r, text: value } : r)) };
      setDraftSynced(`${next.rows.map((r) => `${r.id}|${r.kind}|${r.text}`).join("\n")}#${startId ?? ""}#${selectedId ?? ""}`);
      onChange(next, { typing });
      return;
    }
    const { rows, firstId } = rowsFromField({ rows: page.rows, startId, value, glyphMap, page });
    if (rows === page.rows) { setDraft(shown); return; }
    const nextStart = startId ?? firstId;
    setDraft(shown);
    setFieldStartId(nextStart);
    setDraftSynced(`${rows.map((r) => `${r.id}|${r.kind}|${r.text}`).join("\n")}#${nextStart ?? ""}#`);
    onChange({ ...page, rows: rows.length ? rows : [newRow()] }, { typing });
    if (!selectedId || !rows.some((r) => r.id === selectedId)) setSelectedId(nextStart);
  };
  const onCaret = (caret) => {
    if (locked) return;
    const id = rowIdAtCaret(page.rows, startId, draft, caret);
    if (id && id !== selectedId) setSelectedId(id);
  };
  const insertElement = (token, caret = sel.start) => {
    if (locked) { if (selected) onField(token, false); return; }
    const { value, caret: pos } = insertToken(draft, caret, token);
    onField(value, false);
    if (phone && !typing) setSel({ start: pos, end: pos });
    else setCaretRequest({ pos, n: Date.now() });
  };
  // A paste (Ctrl+V into the field, or the «Вставить» button on a phone / tablet, where the field is invisible and has no
  // system menu): cleaned (cleanPastedText) and put in place of the selection, one undo step. The caret goes after it only while
  // the field has the focus (the button does not open the keyboard on a phone).
  const canPaste = !(locked && !selected);
  const pasteText = (raw, range = sel) => {
    if (!canPaste) return;
    const clean = cleanPastedText(raw, { singleLine: locked });
    if (!clean) return;
    const start = Math.max(0, Math.min(draft.length, Math.min(range.start, range.end)));
    const end = Math.max(start, Math.min(draft.length, Math.max(range.start, range.end)));
    const pos = start + clean.length;
    setSel({ start: pos, end: pos });
    onField(draft.slice(0, start) + clean + draft.slice(end), false);
    if (typeof document !== "undefined" && document.activeElement === keysRef.current) setCaretRequest({ pos, n: Date.now() });
  };
  const pasteFromClipboard = async () => {
    const text = await Promise.resolve(navigator.clipboard?.readText?.()).catch(() => null);
    if (text == null) { window.alert?.("Не получилось прочитать буфер обмена. Разрешите браузеру доступ к нему или нажмите Ctrl+V, когда курсор стоит на строке."); return; }
    if (!cleanPastedText(text)) { window.alert?.("В буфере обмена нет текста."); return; }
    pasteText(text);
  };
  const onKeysSelect = ({ start, end }) => { setSel({ start, end }); onCaret(start); };
  const setRowAsText = (asText) => {
    if (!selected) return;
    patchSelected({ asText, kind: asText ? "passage" : "text" });
  };

  // Overlays on the page: the selected row (blue), problems (red), and while typing the caret / the selected stretch (caret.js).
  const ownersNow = useMemo(() => lineOwners(page, glyphMap), [page, glyphMap]);
  const caretMarks = useMemo(() => {
    if (!typing || locked) return [];
    const lines = draft.split("\n");
    const at = (pos) => {
      const before = draft.slice(0, Math.max(0, Math.min(draft.length, pos))).split("\n");
      const rowIndex = before.length - 1;
      return caretOnSheet({ page, glyphMap, owners: ownersNow, rowIndex, line: lines[rowIndex] ?? "", offset: before[rowIndex].length, codes: elementCodes });
    };
    const a = at(sel.start);
    if (!a) return [];
    if (sel.end <= sel.start) return [{ row: a.abs, tone: "caret", x: a.x }];
    const b = at(sel.end);
    if (!b) return [];
    if (a.abs === b.abs) return [{ row: a.abs, tone: "range", x: a.x, x2: b.x }];
    // over several sheet rows: from the start to the row's right edge, whole rows between, the last row from its start
    const out = [{ row: a.abs, tone: "range", x: a.x, x2: 10000 }];
    for (let r = a.abs + 1; r < b.abs; r += 1) out.push({ row: r, tone: "range", x: 0, x2: 10000 });
    out.push({ row: b.abs, tone: "range", x: 0, x2: b.x });
    return out;
  }, [typing, locked, draft, sel, page, glyphMap, ownersNow, elementCodes]);
  const overlays = useMemo(() => {
    const out = [];
    owners.forEach((o, abs) => {
      if (o == null) return;
      const info = analysis.rows[o];
      if (info && (info.unsupported.length || info.outside?.length || info.overflow)) out.push({ row: abs, tone: "warn" });
      // a phone: the chosen row / text — a warm tint with a bar on the left, over all its lines of the sheet (owner, 2026-12-13,
      // docs/mockups/propis2-builder-2026-12-13/phone-select.html); elsewhere the old pale band
      if (page.rows[o]?.id === selectedId) out.push({ row: abs, tone: phone ? "block" : "select" });
    });
    // phone, an empty page: a pale hint on the first row instead of a hint bar under the sheet (owner, 2026-12-13); gone with the first letter
    if (phone && !typing && !selected && !locked && page.rows.every((r) => !String(r.text ?? "").trim())) out.push({ row: 0, tone: "hint", text: t("propis2.canvasHint") });
    return [...out, ...caretMarks];
  }, [owners, analysis, page.rows, selectedId, caretMarks, phone, typing, selected, locked, t]);

  const zoom = useCanvasZoom({ colRef: wrapRef, boxRef, fitW: pageW, widthW: colW, wholeW });
  // the phone opens «по странице»: the whole sheet in sight (owner, 2026-12-13); not kept on the device — a pinch still is
  const wholeOnce = useRef(false);
  useEffect(() => { if (phone && zoom.canWhole && !wholeOnce.current) { wholeOnce.current = true; zoom.toWhole(false); } }, [phone, zoom.canWhole]); // eslint-disable-line react-hooks/exhaustive-deps
  // typing on a phone: never smaller than the screen's width — «по странице» is worked out from the canvas height, and the keyboard
  // leaves a strip of it: the sheet shrank to nothing (owner, 2026-12-13). Not kept on the device.
  useEffect(() => { if (phone && typing && zoom.z < 0.99) zoom.fit(false); }, [phone, typing]); // eslint-disable-line react-hooks/exhaustive-deps
  const atWhole = Math.abs(zoom.z - (zoom.canWhole ? zoom.wholeZ : 1)) < 0.01;
  // the page is chosen when no row is: the tray shows the page's tools; the sheet bigger than the canvas — the frame goes round the canvas
  const pageSel = !selected;
  const pageCut = zoom.z > (zoom.canWhole ? zoom.wholeZ : 1) + 0.01;
  const choosePage = () => { keysRef.current?.blur(); setSelectedId(null); setTrayTool(null); };
  // The caret (or, not typing, the selected row) stays in sight, the page zoomed in or not: the canvas scrolls to it. Also when the
  // canvas itself changes size — above all when a phone's or a tablet's keyboard opens (the editor then takes only the visible part
  // of the screen) — so the caret never stays under the keyboard (owner, 2026-10-23). Not on a zoom: Ctrl + wheel keeps the point under
  // the pointer.
  const keepInView = () => {
    const col = wrapRef.current;
    const mark = col?.querySelector('[data-overlay="caret"]') ?? col?.querySelector('[data-overlay="select"]') ?? col?.querySelector('[data-overlay="block"]');
    if (!mark) return;
    const c = col.getBoundingClientRect();
    const r = mark.getBoundingClientRect();
    // a phone while typing: the caret's row in the middle of what the keyboard leaves (owner, 2026-12-13)
    if (phone && typing && mark.getAttribute("data-overlay") === "caret") {
      col.scrollTop += r.top + r.height / 2 - (c.top + c.height / 2);
      if (r.left < c.left + 16) col.scrollLeft -= c.left + 16 - r.left;
      else if (r.right > c.right - 16) col.scrollLeft += r.right - (c.right - 16);
      return;
    }
    const pad = 16;
    const below = 28; // a little more room under the caret: the next row shows too
    if (r.top < c.top + pad) col.scrollTop -= c.top + pad - r.top;
    else if (r.bottom > c.bottom - below) col.scrollTop += Math.min(r.bottom - (c.bottom - below), r.top - (c.top + pad));
    // zoomed in: sideways too (the caret only; a selected row spans the whole width)
    if (mark.getAttribute("data-overlay") === "caret") {
      if (r.left < c.left + pad) col.scrollLeft -= c.left + pad - r.left;
      else if (r.right > c.right - pad) col.scrollLeft += r.right - (c.right - pad);
    }
  };
  const keepRef = useRef(keepInView);
  useEffect(() => { keepRef.current = keepInView; });
  useEffect(() => { keepRef.current(); }, [overlays, keyboard.open, keyboard.height, zoom.z]);
  useEffect(() => {
    const col = wrapRef.current;
    if (!col || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => requestAnimationFrame(() => keepRef.current()));
    ro.observe(col);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { if (selectedId && selectedIndex < 0) setSelectedId(null); }, [selectedId, selectedIndex]);

  const warnsEl = (selectedInfo?.unsupported.length > 0 || selectedInfo?.outside?.length > 0 || selectedInfo?.overflow || analysis.problems > 0) && (
            <div className="p2-warns">
              {warnChips.map((w) => (
                <button key={w.kind} type="button" className={`p2-warn${w.kind === "summary" ? " p2-warn--summary" : ""}${openWarn === w.kind ? " is-open" : ""}`} aria-label={w.label} aria-expanded={openWarn === w.kind} aria-controls="p2-warn-note" onClick={() => setWarnOpen(openWarn === w.kind ? null : { kind: w.kind, row: selectedId })}>
                  <I.IconWarn />{w.icon}
                </button>
              ))}
              {openWarn && warnChips.find((w) => w.kind === openWarn) && (
                <div className="p2-warn-note" id="p2-warn-note" role="status">
                  <b className="p2-warn-note-title">{warnChips.find((w) => w.kind === openWarn).title}</b>
                  <p>{warnChips.find((w) => w.kind === openWarn).what}</p>
                  <p className="p2-warn-note-fix"><b>Что сделать:</b> {warnChips.find((w) => w.kind === openWarn).fix}</p>
                </div>
              )}
            </div>
          );

  // ---- the pieces of the screen: the phone / tablet layout stacks them, the computer layout lays them out like a desktop editor ----
  const headerEl = (
      <div className="screen-header p2-header">
        <button className="back-btn" onClick={onBack} aria-label={t("propis2.backCap")}><BackArrowIcon /></button>
        <input className="propis2-title-input" value={title ?? page.title} onChange={(e) => (onTitle ? onTitle(e.target.value) : onChange({ ...page, title: e.target.value }, { typing: true }))} aria-label={onTitle ? "Название тетради" : "Название страницы"} />
        {/* a deck with several writing languages: the notebook's language (it never changes, docs/propis2-languages.md) */}
        {language && <span className={`p2-lang-badge p2-lang-tone-${language.tone ?? 0}`} title={`Язык тетради: ${language.title}`} aria-label={`Язык тетради: ${language.title}`} data-testid="propis2-notebook-lang">{language.short ?? language.title}</span>}
        {/* the writing style of the open page, when its language has several (English: «Печатные» / «Британские»); changed in the page strip («Стиль») */}
        {onSave && <button type="button" className="p2-save" onClick={onSave} disabled={!dirty} aria-label="Сохранить тетрадь" title={dirty ? "Сохранить тетрадь" : "Нет несохранённых изменений"}><I.IconSave /><span className="p2-save-text">{t("propis2.save")}</span></button>}
        <button type="button" className="p2-show" onClick={onShow} aria-label="Показать ученику"><I.IconPlay /></button>
      </div>
  );
  const formatEl = <>
          {/* the format is the whole notebook's (Propis2Home.onChange puts it onto every page); A4 is a whole sheet per page when printed (owner, 2026-11-05;
              before that the picker showed only on a page already made A4) */}
          <Propis2Picker label={t("propis2.format")} caption={t("propis2.format")} disabled={locked} value={pageFormat(page)} onChange={(id) => onChange({ ...page, format: id })} options={PAGE_FORMATS.map((f) => ({ id: f.id, label: f.label, Icon: FORMAT_ICONS[f.id] }))} />
  </>;
  // the page's settings as data (owner 2026-12-13, step 4 of the builder audit): the same list is the computer bar (pickers / toggles)
  // and the phone's «Страница» sheet (a row per setting: its name, the chosen value, the picker or a switch)
  const paperOptions = menuPapers(styles?.papers ?? deckPapers(topicRecord)).map((g) => ({ id: g.id, label: g.label, Icon: paperIcon(g.id), ...(g.group ? { group: g.group } : {}) }));
  const pageSettings = [
    { kind: "pick", key: "gridKind", label: "Тип бумаги", caption: "Бумага", disabled: locked, mixed: mx.gridKind, value: gridKind, onChange: (id) => setSetting("gridKind", id), options: paperOptions },
    // the wide row is gone from the choice (owner, 2026-11-05: the Mazina steps replace it); it shows only on a page that still has it
    ...((page.ruling === "wide" || mx.ruling) ? [{ kind: "pick", key: "ruling", label: "Разлиновка", caption: "Разлиновка", disabled: locked || !propisGrid, mixed: mx.ruling, value: page.ruling, onChange: (id) => setSetting("ruling", id), options: RULINGS.map((r) => ({ id: r.id, label: r.short ?? r.label, Icon: RULING_ICONS[r.id] })) }] : []),
    { kind: "pick", key: "grid", label: "Косая линейка", caption: "Наклон", disabled: locked || !SLANT_PAPERS.has(gridKind), mixed: mx.grid, value: slantValue, onChange: (id) => setSetting("grid", id), options: GRIDS.map((g) => ({ id: g.id, label: g.short, Icon: SLANT_ICONS[g.id], disabled: (mazinaPaper && g.id === "regular") || (bgPaper && g.id === "dense") })) },
    { kind: "pick", key: "margin", label: "Поля", caption: "Поля", disabled: locked, mixed: mx.margin, value: pageMargin(page), onChange: (id) => setSetting("margin", id), options: MARGINS.map((m) => ({ id: m.id, label: m.label, Icon: MARGIN_ICONS[m.id] })) },
    { kind: "toggle", key: "dash", label: "Пунктир в серединных линиях", caption: "Средняя линия", on: pageMidDash(page), disabled: locked || !(propisGrid || (bgPaper && fourPaper.midDash) || mazinaPaper), mixed: bgPaper ? mx.bgDash : mx.midDash, onClick: () => setSetting(bgPaper ? "bgDash" : "midDash", !pageMidDash(page)), Icon: I.IconDash },
    { kind: "pick", key: "bandFill", label: "Подсветка рабочей строки", caption: "Подсветка", disabled: locked || !bandFillPaper(page), mixed: mx.bandFill, value: bandFillId(page), onChange: (id) => setSetting("bandFill", id), options: BAND_FILL_OPTS },
    { kind: "toggle", key: "writeafter", label: "Строка для письма после каждой строки", caption: "Через строку", on: Boolean(page.writeAfter), disabled: locked, mixed: mx.writeAfter, onClick: () => setSetting("writeAfter", !page.writeAfter), Icon: I.IconWriteAfter },
  ];
  const pageEls = <>
          {pageSettings.map((st) => (st.kind === "pick"
            ? <Propis2Picker key={st.key} label={st.label} caption={st.caption} disabled={st.disabled} mixed={st.mixed} value={st.value} onChange={st.onChange} options={st.options} />
            : <IconBtn key={st.key} label={st.label} caption={st.caption} on={st.on} disabled={st.disabled} mixed={st.mixed} onClick={st.onClick} data-kind={st.key}><st.Icon /></IconBtn>))}
          {locked && (
            <>
              <span className="p2-lock" role="img" aria-label="Страница из тетради: раскладка закрыта, меняются только символы и слова"><I.IconLock /></span>
              <IconBtn label={t("propis2.editPage")} caption={t("propis2.editCap")} onClick={() => onChange({ ...page, locked: false })}><I.IconEditPage /></IconBtn>
              <IconBtn label={t("propis2.clearPage")} caption={t("propis2.clearCap")} className="p2-ib--danger" onClick={clear}><I.IconClearPage /></IconBtn>
            </>
          )}
  </>;
  const paperEls = <>{formatEl}{pageEls}</>;
  // The printed letter of a row (dropCap.js) goes only at an END of a row that has none yet: the caret at the start puts it at the left end, at the end at the
  // right one (an empty row is both: the list asks). Why not, in words (the button's name; a hint, not an error): one letter per row, none mid-row, none on
  // the wide ruling. The letter comes off with its × on the sheet, Backspace at the start (a left one) or Delete at the end (a right one).
  const caretRowId = locked ? null : rowIdAtCaret(page.rows, startId, draft, sel.start);
  const atRow = Boolean(selected) && caretRowId === selected.id;
  const atStart = atRow && caretAtLineStart(draft, sel.start);
  const atEnd = atRow && caretAtLineEnd(draft, sel.start);
  const dropSides = [...(atStart ? ["left"] : []), ...(atEnd ? ["right"] : [])];
  const dropBlock = locked ? "Буква: страница из тетради закрыта для правки"
    : !selected ? "Буква: выберите строку и поставьте курсор в её начало или в конец"
    : !dropPage ? "Буква: только на узкой строке методической тетради"
    : selected.drop ? "На строке уже есть буква. Убрать: × на рамке, Backspace в начале или Delete в конце строки"
    : !dropSides.length ? "Буква ставится в начале или в конце строки: поставьте курсор туда"
    : null;
  const dropLabel = dropBlock ?? (dropSides.length === 2 ? "Буква в начале или в конце строки" : dropSides[0] === "right" ? "Буква справа в строке" : "Буква слева в строке");
  const removeDrop = (rowId) => onChange(withRowDrop(page, rowId, null));
  const onEdgeKey = (key, pos) => {
    if (locked) return false;
    const row = page.rows.find((r) => r.id === rowIdAtCaret(page.rows, startId, draft, pos));
    // Backspace at the start takes off a LEFT letter, Delete at the end a RIGHT one (an empty row: whichever it has)
    if (!row?.drop || (row.dropSide === "right") !== (key === "Delete")) return false;
    removeDrop(row.id);
    return true;
  };
  const onDropRemove = locked ? null : (absLine) => { const ri = ownersNow[absLine]; if (ri != null && page.rows[ri]?.drop) removeDrop(page.rows[ri].id); };
  // the strip keeps only what TYPES at the caret (an element, the clipboard): it works while the keyboard is open; everything about the
  // row itself is in the row panel (rowPanelEl, owner 2026-11-16: «как в конструкторе печатных листов и контрольных»)
  const elementPicker = <ElementPicker elements={elementTiles} disabled={(locked && !selected) || !elementsFit} onInsert={(text) => { insertElement(text); }} />;
  const pasteButton = <IconBtn label="Вставить текст из буфера обмена" caption="Из буфера" disabled={!canPaste} onMouseDown={keepFocus} onClick={pasteFromClipboard}><I.IconPaste /></IconBtn>;
  const rowEls = <>
          {elementPicker}
          {pasteButton}
  </>;
  const rowNo = selectedIndex >= 0 ? owners.indexOf(selectedIndex) + 1 : 0;
  const kindName = !selected ? "" : selected.kind === "passage" ? "связный текст" : selected.kind === "blank" || !String(selected.text ?? "").trim() ? "пустая строка" : selected.kind === "element" ? "элемент" : "образец";
  // the parts of the row's letter (row.parts, model.js rowPartsOf): a row of ONE letter of several strokes (the print letters: their strokes
  // are lines of their own; most copybook letters are one line, they have nothing to pick)
  const partsGlyph = (() => {
    if (!rowEditable || selected.kind !== "text") return null;
    const map = rowGlyphMap(glyphMap, selected);
    const t = String(selected.text ?? "").trim();
    const g = t && [...t].length === 1 ? map?.get(map.script?.caps ? t.toLocaleUpperCase("ru") : t) : null;
    return (g?.kind === "letter" || g?.kind === "element") && !g.compose && letterPieces(g).length > 1 ? g : null;
  })();
  const partsText = partsGlyph ? String(selected.text ?? "").trim() : "";
  const partsSaved = partsGlyph ? rowPartsOf(selected, partsGlyph) : null;
  const partsCount = partsGlyph ? letterPieces(partsGlyph).length : 0;
  const partsKeep = partsSaved ?? Array.from({ length: partsCount }, (_, i) => i);
  const setParts = (keep) => {
    const all = !keep || keep.length >= partsCount;
    if (all) { const { parts: _p, ...rest } = selected; setRows(page.rows.map((r) => (r.id === selectedId ? rest : r))); return; }
    patchSelected({ parts: { of: String(selected.text ?? "").trim(), keep: [...keep].sort((a, b) => a - b), v: PARTS_VERSION } });
  };
  const togglePart = (i) => {
    const next = partsKeep.includes(i) ? partsKeep.filter((k) => k !== i) : [...partsKeep, i];
    if (next.length) setParts(next);
  };
  const rowStyleValue = selected ? rowSetting(selected, "style", glyphMap) ?? styles?.value : styles?.value;
  // The row panel (as «Печатные буквы» RowInspector / «Контрольные» Inspector): on a computer the column right of the sheet, on a phone
  // the dock at the bottom. Its head: which row, its own ↑ ↓ copy delete; then what the row is, how it repeats, its dots, its style, the
  // printed letter at its end. The buttons keep the field's focus (mousedown), so the caret stays where it was.
  const rowPanelEl = !selected ? (
    <div className="p2-insp p2-insp--empty" data-testid="propis2-row-panel">
      <p>Щёлкните по строке листа — здесь появятся её настройки: образец или текст, повтор, точки, стиль, буква на полях.</p>
      <p>Печатайте прямо на строке: слово — образец, фраза с пробелами — связный текст.</p>
    </div>
  ) : (
    <div className="p2-insp" data-testid="propis2-row-panel" onMouseDown={keepFocus}>
      <div className="p2-insp-head">
        <div className="p2-insp-title">Строка {rowNo}{kindName ? <span className="p2-insp-kind"> · {kindName}</span> : null}</div>
        <div className="p2-insp-acts" role="group" aria-label="Строка">
          <button type="button" onClick={() => setRows(moveRow(page.rows, selectedIndex, -1))} disabled={selectedIndex === 0} aria-label="Строку выше"><I.IconUp /><span>Выше</span></button>
          <button type="button" onClick={() => setRows(moveRow(page.rows, selectedIndex, 1))} disabled={selectedIndex === page.rows.length - 1} aria-label="Строку ниже"><I.IconDown /><span>Ниже</span></button>
          <button type="button" onClick={() => { const next = duplicateRow(page.rows, selectedIndex); setRows(next); setSelectedId(next[selectedIndex + 1].id); }} aria-label="Дублировать строку"><I.IconDuplicate /><span>Дубль</span></button>
          <button type="button" className="is-danger" onClick={() => { setRows(page.rows.filter((r) => r.id !== selectedId)); setSelectedId(null); }} aria-label="Удалить строку"><I.IconTrash /><span>Удалить</span></button>
        </div>
      </div>
      {selected.kind !== "blank" && !rowIsElement && (
        <section className="p2-insp-sec" aria-label="Что в строке">
          <span className="p2-insp-lbl">Что в строке</span>
          <Seg label="Что в строке" value={selected.kind === "passage" ? "passage" : "sample"} disabled={locked} onChange={(id) => setRowAsText(id === "passage")}
            options={[{ id: "sample", label: "Образец и копии по строке", short: "Образец", Icon: I.IconRepAll }, { id: "passage", label: "Связный текст с переносом на следующие строки", short: "Связный текст", Icon: I.IconTabText }]} />
        </section>
      )}
      {/* «Что пишем»: only the letter, its strokes to tap (owner, 2026-11-16: no captions, no buttons — they only take room) */}
      {partsGlyph && (
        <section className="p2-insp-sec" aria-label="Что пишем">
          <div className="p2-insp-els"><PartsPad glyph={partsGlyph} text={partsText} map={rowGlyphMap(glyphMap, selected)} keep={partsKeep} onToggle={togglePart} /></div>
        </section>
      )}
      {rowEditable && (
        <>
          <section className="p2-insp-sec" aria-label="Повтор">
            <span className="p2-insp-lbl">Повтор образца{rowMixed.repeat ? <span className="p2-insp-mixed"> · на странице по-разному</span> : null}</span>
            <Seg label="Повтор" options={REPEAT_OPTS} value={repeatChoice(rowOpts)} onChange={(id) => setRowSetting("repeat", id)} />
            {joinRepeatSwitch}
          </section>
          <section className="p2-insp-sec" aria-label="Красные точки">
            <span className="p2-insp-lbl">Красные точки — где начинать</span>
            <Seg label="Красные точки" options={dotOpts} value={rowOpts?.dots === "strokes" && !rowSingle ? "all" : rowOpts?.dots ?? "all"} onChange={(id) => setRowSetting("dots", id)} />
          </section>
        </>
      )}
      {/* the row's writing style (docs/propis2-languages.md «Стиль у строки»): only the styles on the page's paper */}
      {styles && rowStyleOptions.length > 1 && selected.kind !== "blank" && (
        <section className="p2-insp-sec" aria-label="Стиль строки">
          <span className="p2-insp-lbl">Стиль строки</span>
          <Seg label="Стиль строки" disabled={locked || rowIsElement} value={rowStyleValue} onChange={(id) => setRowSetting("style", id)}
            options={rowStyleOptions.map((o) => ({ id: o.id, label: o.label, short: o.label, disabled: o.disabled }))} />
        </section>
      )}
      {selected.kind !== "blank" && (
        <section className="p2-insp-sec" aria-label={t("propis2.ink")}>
          <span className="p2-insp-lbl">{t("propis2.ink")}</span>
          <Seg label={t("propis2.ink")} disabled={locked} value={rowSetting(selected, "ink", glyphMap)} onChange={(id) => setRowSetting("ink", id)} options={inkOptions} />
        </section>
      )}
      {/* (a printed letter goes only on the copybook's narrow rows: elsewhere the section is left out, not shown dead) */}
      {dropPage && <section className="p2-insp-sec" aria-label="Буква на полях">
        <span className="p2-insp-lbl">Печатная буква на краю строки</span>
        <div className="p2-insp-row p2-insp-row--drop">
          <LetterPicker letters={dropLettersList} suggestion={suggestDrop(selected, dropLettersList)} sides={dropSides} disabled={Boolean(dropBlock)} label={dropLabel}
            onPick={(l, side) => { onChange(withRowDrop(page, selectedId, l, side)); setCaretRequest({ pos: sel.start, n: Date.now() }); }} />
          <span className="p2-insp-hint">{dropBlock ?? "Ставится в начало или в конец строки — туда, где курсор."}</span>
        </div>
      </section>}
    </div>
  );
  // ---- the phone (≤ 640 px; owner 2026-12-13, docs/mockups/propis2-builder-2026-12-13/phone-v2.html): ONE tool tray, as in Edits ----
  // A tap on a tool turns the tray, in place, into the row of its variants (an icon and a name each); a variant applies at once and the
  // sheet stays in sight, «‹» goes back to the tools. A switch (средняя линия, через строку, текст) flips with one tap and says so for a
  // moment. While typing the tray stands above the keyboard: the insert tools first, then the row's; its buttons keep the field's focus.
  // Without the keyboard it is at the bottom, with «Страница / Строка N» above it. (13.12 morning: bottom sheets — they hid the page.)
  const tool = (key, o) => ({ key, kind: "pick", ...o });
  // «Соединять повторы» on a phone (owner, 2026-12-14: the switch in the tray's heading went unseen): a switch at the end of «Копии» — it is
  // how the copies are written — drawn as the row's own letter three times joined; the «Копии» button shows it too while it is on
  const joinSample = canJoinRepeats && [...sampleText].length === 1
    ? <Propis2StyleSample map={sampleMap} text={sampleText.repeat(3)} scale={0.24} />
    : <I.IconRepAll />;
  // the styles as their own handwriting (Propis2StyleSample), not as names: all of a language's styles fit the tray at once (owner, 2026-12-14)
  const sampleScript = language?.alphabet ? scriptOf(language) : "cyrillic";
  const rowStyleSamples = rowStyleOptions.map((o) => ({ ...o, sample: <Propis2StyleSample map={glyphMap?.styles?.get(o.id) ?? glyphMap} script={sampleScript} /> }));
  const rowTools = !selected ? [] : [
    ...(selected.kind !== "blank" && !rowIsElement ? [{ key: "text", kind: "toggle", caption: t("propis2.text"), label: t("propis2.rowAsText"), on: selected.kind === "passage", disabled: locked, onClick: () => setRowAsText(selected.kind !== "passage"), Icon: I.IconTabText }] : []),
    tool("repeat", { caption: t("propis2.copies"), label: t("propis2.repeat"), value: rowOpts ? repeatChoice(rowOpts) : "all", disabled: !rowEditable, mixed: rowMixed.repeat, onChange: (id) => setRowSetting("repeat", id), options: REPEAT_OPTS,
      ...(canJoinRepeats ? { join: { on: joinRepeats, disabled: rowOpts?.repeat === "one", onClick: toggleJoinRepeats, sample: joinSample } } : {}) }),
    tool("dots", { caption: t("propis2.dots"), label: t("propis2.redDots"), value: rowOpts?.dots === "strokes" && !rowSingle ? "all" : rowOpts?.dots ?? "all", disabled: !rowEditable, mixed: rowMixed.dots, onChange: (id) => setRowSetting("dots", id), options: dotOpts }),
    tool("ink", { caption: t("propis2.inkCap"), label: t("propis2.ink"), value: rowSetting(selected, "ink", glyphMap), disabled: locked || selected.kind === "blank", mixed: rowMixed.ink, onChange: (id) => setRowSetting("ink", id), options: inkOptions }),
    ...(styles && rowStyleOptions.length > 1 ? [tool("style", { caption: t("propis2.styleCap"), label: t("propis2.rowStyle"), value: rowStyleValue, disabled: locked || selected.kind === "blank" || rowIsElement, mixed: rowMixed.style, onChange: (id) => setRowSetting("style", id), options: rowStyleSamples })] : []),
    ...(typing ? [] : [
      { key: "up", kind: "act", label: t("propis2.rowUp"), caption: t("propis2.up"), Icon: I.IconUp, disabled: selectedIndex === 0, run: () => setRows(moveRow(page.rows, selectedIndex, -1)) },
      { key: "down", kind: "act", label: t("propis2.rowDown"), caption: t("propis2.down"), Icon: I.IconDown, disabled: selectedIndex === page.rows.length - 1, run: () => setRows(moveRow(page.rows, selectedIndex, 1)) },
      { key: "dup", kind: "act", label: t("propis2.rowDuplicate"), caption: t("propis2.duplicate"), Icon: I.IconDuplicate, run: () => { const next = duplicateRow(page.rows, selectedIndex); setRows(next); setSelectedId(next[selectedIndex + 1].id); } },
      { key: "del", kind: "act", label: t("propis2.rowDelete"), caption: t("propis2.delete"), Icon: I.IconTrash, danger: true, run: () => { setRows(page.rows.filter((r) => r.id !== selectedId)); setSelectedId(null); } },
    ]),
  ];
  const pageTools = [
    ...(locked ? [
      { key: "unlock", kind: "act", label: t("propis2.editPage"), caption: t("propis2.editCap"), Icon: I.IconEditPage, run: () => onChange({ ...page, locked: false }) },
      { key: "clear", kind: "act", label: t("propis2.clearPage"), caption: t("propis2.clearCap"), Icon: I.IconClearPage, danger: true, run: clear },
    ] : []),
    ...(nav ? [
      { key: "add", kind: "act", label: t("propis2.addPage"), caption: t("propis2.addCap"), Icon: I.IconAddPage, run: nav.onAdd },
      { key: "copy", kind: "act", label: t("propis2.copyPage"), caption: t("propis2.copyCap"), Icon: I.IconDuplicate, run: nav.onDuplicate },
      { key: "delpage", kind: "act", label: t("propis2.deletePage"), caption: "Удалить", Icon: I.IconTrash, danger: true, disabled: nav.total <= 1, run: nav.onDelete },
    ] : []),
    ...pageSettings,
    tool("format", { caption: t("propis2.format"), label: t("propis2.format"), value: pageFormat(page), disabled: locked, onChange: (id) => onChange({ ...page, format: id }), options: PAGE_FORMATS.map((f) => ({ id: f.id, label: f.label, short: f.id === "a4" ? "A4" : "A5", Icon: FORMAT_ICONS[f.id] })) }),
    ...(nav?.total > 1 ? [{ key: "order", kind: "acts", caption: t("propis2.orderCap"), label: t("propis2.pageOrder"), Icon: I.IconDuplicate, acts: [
      { key: "before", label: t("propis2.moveBefore"), caption: t("propis2.beforeCap"), glyph: "←", disabled: nav.index <= 0, run: nav.onMoveBefore },
      { key: "after", label: t("propis2.moveAfter"), caption: t("propis2.afterCap"), glyph: "→", disabled: nav.index >= nav.total - 1, run: nav.onMoveAfter },
    ] }] : []),
  ];
  // the line above the tools: what is chosen (the sheet shows it in yellow)
  const rowLines = selected ? owners.filter((o) => o === selectedIndex).length : 0;
  const trayLabel = !selected
    ? (nav ? t("propis2.pageOf", { n: nav.index + 1, total: nav.total }) : t("propis2.page"))
    : selected.kind === "passage" ? t("propis2.textLines", { count: rowLines })
    : selected.kind === "element" ? t("propis2.elementRow", { n: rowNo })
    : selected.kind === "blank" || !String(selected.text ?? "").trim() ? t("propis2.blankRow", { n: rowNo })
    : t("propis2.sampleRow", { n: rowNo });
  // which tools the tray shows: typing — the row's; otherwise the tab picked («Страница» when no row is chosen)
  const ctx = selected ? "row" : "page";
  const tools = ctx === "row" ? rowTools : pageTools;
  const openTool = tools.find((x) => x.key === trayTool) ?? null;
  const optName = (o) => o.short ?? o.text ?? o.label;
  // a chosen row without the keyboard: two lines in the same columns — what the row is (its settings) above, ↑ ↓ copy delete below
  const trayGrid = ctx === "row" && !typing;
  const trayCols = Math.max(4, tools.filter((x) => x.kind !== "act").length + (englishElements && elementsFit && !locked ? 1 : 0) + (partsGlyph ? 1 : 0));
  const trayEl = (
    <div className={`p2-tray${typing ? " p2-tray--typing" : ""}`} role="toolbar" aria-label={ctx === "row" ? `Строка ${rowNo}` : "Страница"} data-testid="propis2-tray" onMouseDown={keepFocus}>
      {/* what the tools below are about: the chosen row / text, or the page — with the yellow mark of the selection on the sheet */}
      {!openTool && <div className="p2-tray-lab" data-testid="propis2-tray-label"><i aria-hidden="true" />{trayLabel}</div>}
      <div className="p2-tray-row">
        {openTool ? (
          <>
            <button type="button" className="p2-tray-back" onClick={() => setTrayTool(null)} aria-label={`Назад: ${openTool.label}`}><span aria-hidden="true">‹</span>{!openTool.options?.[0]?.sample && !openTool.join && <b>{openTool.caption}</b>}</button>
            {openTool.kind === "pick"
              ? <div className="p2-tray-opts" role="radiogroup" aria-label={openTool.label}>{openTool.options.map((o) => (
                  <button key={o.id} type="button" role="radio" aria-checked={o.id === openTool.value} aria-label={o.label} disabled={openTool.disabled || o.disabled} className={`p2-tray-opt${o.id === openTool.value ? " is-on" : ""}`} onClick={() => o.id !== openTool.value && openTool.onChange(o.id)}>
                    {o.sample ? <span className="p2-tray-ico p2-tray-ico--sample">{o.sample}</span> : <>{o.Icon ? <span className="p2-tray-ico"><o.Icon /></span> : null}<span className="p2-tray-cap">{optName(o)}</span></>}
                  </button>))}
                  {openTool.join && <>
                    <span className="p2-sep" aria-hidden="true" />
                    <button type="button" role="switch" aria-checked={openTool.join.on} aria-label={t("propis2.joinRepeats")} disabled={openTool.disabled || openTool.join.disabled} className={`p2-tray-opt p2-tray-opt--join${openTool.join.on ? " is-on" : ""}`} onClick={openTool.join.onClick} data-testid="propis2-join-repeats">
                      <span className="p2-tray-ico p2-tray-ico--sample">{openTool.join.sample}</span><span className="p2-tray-cap">{t("propis2.joinCap")}</span>
                    </button>
                  </>}</div>
              : <div className="p2-tray-opts" role="group" aria-label={openTool.label}>{openTool.acts.map((a) => (
                  <button key={a.key} type="button" aria-label={a.label} disabled={a.disabled} className={`p2-tray-opt${a.danger ? " is-danger" : ""}`} onClick={() => { if (a.close) setTrayTool(null); a.run(); }}>
                    <span className="p2-tray-ico">{a.Icon ? <a.Icon /> : <span className="p2-glyph">{a.glyph}</span>}</span><span className="p2-tray-cap">{a.caption}</span>
                  </button>))}</div>}
          </>
        ) : (
          <div className={`p2-tray-tools${trayGrid ? " p2-tray-tools--grid" : ""}`} style={trayGrid ? { "--p2-cols": trayCols } : undefined}>
            {(typing || (englishElements && elementsFit && !locked)) && elementPicker}
            {typing && <>{pasteButton}{dropPage && <LetterPicker letters={dropLettersList} suggestion={suggestDrop(selected, dropLettersList)} sides={dropSides} disabled={Boolean(dropBlock)} label={dropLabel}
              onPick={(l, side) => { onChange(withRowDrop(page, selectedId, l, side)); setCaretRequest({ pos: sel.start, n: Date.now() }); }} />}<span className="p2-sep" aria-hidden="true" /></>}
            {ctx === "row" && partsGlyph && <PartsPicker glyph={partsGlyph} text={partsText} map={rowGlyphMap(glyphMap, selected)} keep={partsKeep} onToggle={togglePart} partial={Boolean(partsSaved)} />}
            {tools.map((x) => {
              if (x.kind === "toggle") return (
                <button key={x.key} type="button" role="switch" aria-checked={Boolean(x.on)} aria-label={x.label} disabled={x.disabled} className={`p2-tray-tool p2-tray-tool--sw${x.on ? " is-on" : ""}`} onClick={x.onClick} data-kind={x.key}>
                  <i className="p2-tray-dot" aria-hidden="true" /><span className="p2-tray-ico"><x.Icon /></span><span className="p2-tray-cap">{x.caption}</span>
                </button>);
              if (x.kind === "act") return (
                <button key={x.key} type="button" aria-label={x.label} disabled={x.disabled} className={`p2-tray-tool${x.danger ? " is-danger" : ""}`} onClick={x.run} data-kind={x.key}>
                  <span className="p2-tray-ico"><x.Icon /></span><span className="p2-tray-cap">{x.caption}</span>
                </button>);
              const cur = x.kind === "pick" ? x.options.find((o) => o.id === x.value) ?? x.options[0] : null;
              const Ico = cur?.Icon ?? x.Icon;
              const joinedNow = Boolean(x.join?.on && !x.join.disabled);
              return (
                <button key={x.key} type="button" aria-label={x.label} aria-haspopup="true" disabled={x.disabled} className="p2-tray-tool" onClick={() => setTrayTool(x.key)} data-kind={x.key} data-value={cur?.id}>
                  {x.mixed && <span className="p2-mixed" aria-hidden="true" />}
                  <span className={`p2-tray-ico${cur?.sample || joinedNow ? " p2-tray-ico--sample" : ""}`}>{joinedNow ? x.join.sample : cur?.sample ?? (Ico ? <Ico /> : <span className="p2-tray-txt">{cur ? optName(cur) : ""}</span>)}</span><span className="p2-tray-cap">{x.caption}</span>
                </button>);
            })}
          </div>
        )}
      </div>
    </div>
  );
  // a portrait tablet keeps the scrolling strip with every row setting (as 2026-11-19 … 12-13): there is room for it
  const stripRowEls = <>
          {selected && selected.kind !== "blank" && !rowIsElement && <IconBtn label={t("propis2.rowAsText")} caption={t("propis2.text")} on={selected.kind === "passage"} disabled={locked} onMouseDown={keepFocus} onClick={() => setRowAsText(selected.kind !== "passage")}><I.IconTabText /></IconBtn>}
          {partsGlyph && <PartsPicker glyph={partsGlyph} text={partsText} map={rowGlyphMap(glyphMap, selected)} keep={partsKeep} onToggle={togglePart} partial={Boolean(partsSaved)} />}
          <Propis2Picker label={t("propis2.repeat")} caption={t("propis2.copies")} nameFirst value={rowOpts ? repeatChoice(rowOpts) : "all"} disabled={!rowEditable} mixed={rowMixed.repeat} onChange={(id) => setRowSetting("repeat", id)} options={REPEAT_OPTS}
            toggle={canJoinRepeats ? { label: t("propis2.joinRepeats"), caption: t("propis2.joinCap"), on: joinRepeats, disabled: rowOpts?.repeat === "one", onClick: toggleJoinRepeats, sample: joinSample, testId: "propis2-join-repeats" } : null} />
          <Propis2Picker label={t("propis2.redDots")} caption={t("propis2.dots")} nameFirst value={rowOpts?.dots === "strokes" && !rowSingle ? "all" : rowOpts?.dots ?? "all"} disabled={!rowEditable} mixed={rowMixed.dots} onChange={(id) => setRowSetting("dots", id)} options={dotOpts} />
          {styles && rowStyleOptions.length > 1 && <Propis2Picker label={t("propis2.rowStyle")} caption={t("propis2.styleCap")} kind="style" value={rowStyleValue} disabled={locked || !selected || selected.kind === "blank" || rowIsElement} mixed={rowMixed.style} onChange={(id) => setRowSetting("style", id)} options={rowStyleSamples} />}
          <Propis2Picker label={t("propis2.ink")} caption={t("propis2.inkCap")} kind="ink" value={selected ? rowSetting(selected, "ink", glyphMap) : "blue"} disabled={locked || !selected || selected.kind === "blank"} mixed={rowMixed.ink} onChange={(id) => setRowSetting("ink", id)} options={inkOptions} />
          {rowEls}
          {dropPage && <LetterPicker letters={dropLettersList} suggestion={suggestDrop(selected, dropLettersList)} sides={dropSides} disabled={Boolean(dropBlock)} label={dropLabel}
            onPick={(l, side) => { onChange(withRowDrop(page, selectedId, l, side)); setCaretRequest({ pos: sel.start, n: Date.now() }); }} />}
          <span className="p2-sep" aria-hidden="true" />
          <div className="p2-seg" role="group" aria-label={t("propis2.row")}>
            <IconBtn label={t("propis2.rowUp")} caption={t("propis2.up")} onMouseDown={keepFocus} onClick={() => setRows(moveRow(page.rows, selectedIndex, -1))} disabled={!selected || selectedIndex === 0}><I.IconUp /></IconBtn>
            <IconBtn label={t("propis2.rowDown")} caption={t("propis2.down")} onMouseDown={keepFocus} onClick={() => setRows(moveRow(page.rows, selectedIndex, 1))} disabled={!selected || selectedIndex === page.rows.length - 1}><I.IconDown /></IconBtn>
            <IconBtn label={t("propis2.rowDuplicate")} caption={t("propis2.duplicate")} onMouseDown={keepFocus} disabled={!selected} onClick={() => { const next = duplicateRow(page.rows, selectedIndex); setRows(next); setSelectedId(next[selectedIndex + 1].id); }}><I.IconDuplicate /></IconBtn>
            <IconBtn label={t("propis2.rowDelete")} caption={t("propis2.delete")} className="p2-ib--danger" onMouseDown={keepFocus} disabled={!selected} onClick={() => { setRows(page.rows.filter((r) => r.id !== selectedId)); setSelectedId(null); }}><I.IconTrash /></IconBtn>
          </div>
  </>;
  // the canvas zoom (useCanvasZoom.js): − / the share / + / «По ширине»; the share brings the whole page back
  // `withHistory`: undo / redo in the same row as the zoom (phones / tablets, owner 2026-10-24: hides nothing there); the desk
  // layout has them in its tool bar
  const zoomEl = (withHistory = false) => (
        <div className="p2-zoom" role="group" aria-label="Масштаб страницы">
          {withHistory && onUndo && (
            <>
              <button type="button" className="p2-zoom-btn" onClick={onUndo} disabled={!canUndo} aria-label={t("propis2.undo")} title={t("propis2.undo")}><I.IconUndo /></button>
              <button type="button" className="p2-zoom-btn" onClick={onRedo} disabled={!canRedo} aria-label={t("propis2.redo")} title={t("propis2.redo")}><I.IconRedo /></button>
              <span className="p2-zoom-sep" aria-hidden="true" />
            </>
          )}
          <button type="button" className="p2-zoom-btn" onClick={zoom.zoomOut} disabled={zoom.z <= zoom.minZ + 0.001} aria-label="Уменьшить" title="Уменьшить (Ctrl + колесо)">−</button>
          <button type="button" className="p2-zoom-btn p2-zoom-pct" onClick={zoom.fit} disabled={Math.abs(zoom.z - 1) < 0.001} aria-label="Вписать страницу" title="Вписать страницу целиком">{Math.round(zoom.z * 100)}%</button>
          <button type="button" className="p2-zoom-btn" onClick={zoom.zoomIn} disabled={zoom.z >= zoom.maxZ - 0.001} aria-label="Увеличить" title="Увеличить (Ctrl + колесо)">+</button>
          {/* «Лист целиком» (phone / portrait tablet: the fitted page runs below the canvas; owner, 2026-11-21) — an icon, as «По ширине» */}
          {zoom.canWhole && <button type="button" className={`p2-zoom-btn p2-zoom-width${Math.abs(zoom.z - zoom.wholeZ) < 0.01 ? " is-on" : ""}`} onClick={zoom.toWhole} aria-label={t("propis2.wholePage")} title={t("propis2.wholePage")}><I.IconFitPage /></button>}
          {zoom.canWidth && <button type="button" className={`p2-zoom-btn p2-zoom-width${Math.abs(zoom.z - zoom.widthZ) < 0.01 ? " is-on" : ""}`} onClick={zoom.toWidth} aria-label="По ширине" title="Страница по ширине"><I.IconFitWidth /></button>}
        </div>
  );
  const canvasEl = (
        <div className={`propis2-page-col${zoom.z > 1.001 ? " is-zoomed" : ""}${phone && pageSel && !pageCut ? " is-page-sel" : ""}`} ref={wrapRef} onClick={onPageClick}>
          <div className="propis2-page-box" ref={boxRef} style={pageW ? { width: Math.round(pageW * zoom.z) } : undefined}>
            <Propis2Preview page={page} topicRecord={topicRecord} overlays={overlays} onSheetPoint={onSheetPoint} onDropRemove={onDropRemove} onPageIndexChange={(i) => { pageIndexRef.current = i; }} />
          </div>
        </div>
  );
  const rowOffer = offer?.scope === "rows";
  const applyRowOffer = () => {
    const ids = new Set(offer.ids);
    setRows(page.rows.map((r) => (ids.has(r.id) ? { ...r, ...rowPatch(offer.key, offer.value, r) } : r)));
    showOffer({ ...offer, done: true }, OFFER_MS - 1000);
  };
  const offerEl = offer && (rowOffer || notebook) && (
          <div className="p2-offer" role="status" data-testid="propis2-offer">
            <span className="p2-offer-msg">{rowOffer
              ? `${ROW_SAYS[offer.key](offer.value, styles?.options, t)} — ${offer.done ? (offer.page ? t("propis2.onWholePage") : `ещё на ${onRows(offer.ids.length)} ниже`) : `на строке ${offer.row}`}`
              : `${SETTING_SAYS[offer.key](offer.value, styles?.options)} — ${offer.done ? `на всех ${notebook.total} страницах` : `на стр. ${(nav?.index ?? 0) + 1}`}`}</span>
            {offer.done
              ? <button type="button" className="p2-offer-btn p2-offer-btn--ghost" onClick={() => { showOffer(null); onUndo?.(); }}>{t("propis2.undo")}</button>
              : rowOffer
                ? <button type="button" className="p2-offer-btn" onClick={applyRowOffer}><I.IconSpread />{offer.page ? t("propis2.toWholePage") : "На следующие строки"}</button>
                : <button type="button" className="p2-offer-btn" onClick={() => { notebook.applyAll(offer.key, offer.value); showOffer({ ...offer, done: true }, OFFER_MS - 1000); }}><I.IconSpread />На всю тетрадь</button>}
            <span className="p2-offer-timer" aria-hidden="true" key={offer.done ? "done" : "offer"}><i style={{ animationDuration: `${offer.done ? OFFER_MS - 1000 : OFFER_MS}ms` }} /></span>
          </div>
  );
  const keysEl = (
          <Propis2Keys inputRef={keysRef} onEdgeKey={onEdgeKey} value={draft} onChange={(v, pos) => { setSel({ start: pos, end: pos }); onField(v, true); }} onSelect={onKeysSelect} onFocusChange={setTyping} onUndo={onUndo} onRedo={onRedo} onPasteText={pasteText} request={caretRequest} readOnly={locked && !selected} />
  );

  if (side) {
    // The computer layout (owner, 2026-10-23, «вариант Б»): one tool bar across the screen — undo / redo, the page's paper, the row's
    // tools, the zoom — the notebook's pages as thumbnails on the left (a click opens one, the page's own actions under them), the
    // sheet in the middle, a status bar at the bottom (page, row, what Enter does, the problems).
    return (
      <div className={`screen propis2-home propis2-editor2 propis2-editor2--desk${keyboard.open ? " propis2-editor2--kb" : ""}`} data-testid="propis2-editor" style={keyboard.open ? { "--p2-vvtop": `${keyboard.top}px`, "--p2-vvh": `${keyboard.height}px` } : undefined}>
        {headerEl}
        <div className="p2-desk-bar" role="toolbar" aria-label="Инструменты">
          {onUndo && (
            <>
              <button type="button" className="p2-ib p2-tool" onClick={onUndo} disabled={!canUndo} aria-label={t("propis2.undo")} title="Отменить (Ctrl+Z)"><span className="p2-tool-ico"><I.IconUndo /></span><span className="p2-cap">{t("propis2.undo")}</span></button>
              <button type="button" className="p2-ib p2-tool" onClick={onRedo} disabled={!canRedo} aria-label={t("propis2.redo")} title="Вернуть (Ctrl+Y)"><span className="p2-tool-ico"><I.IconRedo /></span><span className="p2-cap">{t("propis2.redo")}</span></button>
              <span className="p2-sep" aria-hidden="true" />
            </>
          )}
          {/* named groups (owner 2026-12-13, docs/mockups/propis2-builder-2026-12-13): what a tool changes — the whole notebook, this page, or
              what is typed at the caret */}
          <div className="p2-desk-group p2-desk-group--named" role="group" aria-label="Тетрадь"><span className="p2-glabel" aria-hidden="true">Тетрадь</span><div className="p2-gtools">{formatEl}</div></div>
          <span className="p2-sep" aria-hidden="true" />
          <div className="p2-desk-group p2-desk-group--named" role="group" aria-label="Настройки страницы"><span className="p2-glabel" aria-hidden="true">Страница</span><div className="p2-gtools">{pageEls}</div></div>
          <span className="p2-sep" aria-hidden="true" />
          <div className="p2-desk-group p2-desk-group--named" role="group" aria-label="Набор"><span className="p2-glabel" aria-hidden="true">Вставить</span><div className="p2-gtools p2-desk-group--row">{rowEls}</div></div>
          <span className="p2-desk-fill" />
          {zoomEl()}
        </div>
        <div className="p2-desk-body">
          {nav && <Propis2Thumbs nav={nav} live={page} topicRecord={topicRecord} glyphMap={glyphMap} />}
          <div className="p2-desk-canvas">
            {canvasEl}
            {offerEl}
          </div>
          <aside className="p2-inspector" aria-label="Настройки строки">{rowPanelEl}</aside>
        </div>
        <div className="p2-status" role="status">
          {nav && <span>Стр. <b>{nav.index + 1}</b> из {nav.total}</span>}
          {rowNo > 0 && <span>Строка <b>{rowNo}</b>{kindName ? ` · ${kindName}` : ""}</span>}
          <span className="p2-status-hint">{typing ? "Enter — новая строка · слово — образец, фраза с пробелами — связный текст · Ctrl+V — вставить · Ctrl+Z — отменить" : "Щёлкните по строке листа и печатайте"}</span>
          {locked && <span>Страница закрыта: правится выбранная строка, «Править» откроет всю</span>}
          <span className="p2-desk-fill" />
          {warnsEl}
        </div>
        {keysEl}
      </div>
    );
  }

  return (
    <div className={`screen propis2-home propis2-editor2${phone ? " propis2-editor2--phone" : ""}${keyboard.open ? " propis2-editor2--kb" : ""}`} data-testid="propis2-editor" style={keyboard.open ? { "--p2-vvtop": `${keyboard.top}px`, "--p2-vvh": `${keyboard.height}px` } : undefined}>
      {headerEl}

      <div className="propis2-main">
        {phone ? (
          // the phone (owner, 2026-12-13): one bar under the header — edit (undo / redo) · page (‹ 3 / 24 ›, paging only) · view (the
          // zoom in % and «по странице»; no − / +: the fingers zoom). The floating zoom pill is gone: it covered the top rows.
          <div className="propis2-settings propis2-settings--pages p2-bar" role="group" aria-label={t("propis2.editBar")}>
            <div className="p2-bar-grp">
              {onUndo && <button type="button" className="p2-bar-btn" onClick={onUndo} disabled={!canUndo} aria-label={t("propis2.undo")}><I.IconUndo /></button>}
              {onUndo && <button type="button" className="p2-bar-btn" onClick={onRedo} disabled={!canRedo} aria-label={t("propis2.redo")}><I.IconRedo /></button>}
            </div>
            {nav?.total > 1 ? (
              <div className="p2-bar-pager">
                <button type="button" className="p2-bar-btn" aria-label={t("propis2.prevPage")} disabled={nav.index <= 0} onClick={nav.onPrev}>‹</button>
                <span className="p2-pager-pos" aria-live="polite" aria-label={t("propis2.pageOf", { n: nav.index + 1, total: nav.total })}>{nav.index + 1} / {nav.total}</span>
                <button type="button" className="p2-bar-btn" aria-label={t("propis2.nextPage")} disabled={nav.index >= nav.total - 1} onClick={nav.onNext}>›</button>
              </div>
            ) : <span />}
            <div className="p2-bar-grp">
              {locked && <span className="p2-lock" role="img" aria-label="Страница из тетради: раскладка закрыта, меняются только символы и слова"><I.IconLock /></span>}
              <span className="p2-bar-pct" aria-label={t("propis2.zoomNow")}>{Math.round(zoom.z * 100)}%</span>
              <button type="button" className="p2-bar-btn p2-bar-fit" onClick={() => (zoom.canWhole ? zoom.toWhole() : zoom.fit())} disabled={atWhole} aria-label={t("propis2.wholePage")}><I.IconFitPage /></button>
            </div>
          </div>
        ) : (
        <div className="propis2-settings" role="group" aria-label="Настройки страницы">
          {/* one strip for the page (owner, 2026-10-15): paging, then the paper, then what is done to the page; it scrolls on a phone */}
          {nav?.total > 1 && (
            <>
              <button type="button" className="p2-ib p2-tool" aria-label={t("propis2.prevPage")} disabled={nav.index <= 0} onClick={nav.onPrev}><span className="p2-tool-ico p2-glyph">‹</span><span className="p2-cap">{t("propis2.backCap")}</span></button>
              <span className="p2-pager-pos" aria-live="polite">Стр. {nav.index + 1} из {nav.total}</span>
              <button type="button" className="p2-ib p2-tool" aria-label={t("propis2.nextPage")} disabled={nav.index >= nav.total - 1} onClick={nav.onNext}><span className="p2-tool-ico p2-glyph">›</span><span className="p2-cap">{t("propis2.forwardCap")}</span></button>
              <span className="p2-sep" aria-hidden="true" />
            </>
          )}
          {paperEls}
          {nav && (
            <>
              <span className="p2-sep" aria-hidden="true" />
              <button type="button" className="p2-ib p2-tool" aria-label={t("propis2.addPage")} onClick={nav.onAdd}><span className="p2-tool-ico"><I.IconAddPage /></span><span className="p2-cap">{t("propis2.addCap")}</span></button>
              <button type="button" className="p2-ib p2-tool" aria-label={t("propis2.copyPage")} onClick={nav.onDuplicate}><span className="p2-tool-ico"><I.IconDuplicate /></span><span className="p2-cap">{t("propis2.copyCap")}</span></button>
              {nav.total > 1 && (
                <>
                  <button type="button" className="p2-ib p2-tool" aria-label={t("propis2.moveBefore")} disabled={nav.index <= 0} onClick={nav.onMoveBefore}><span className="p2-tool-ico p2-glyph">←</span><span className="p2-cap">{t("propis2.beforeCap")}</span></button>
                  <button type="button" className="p2-ib p2-tool" aria-label={t("propis2.moveAfter")} disabled={nav.index >= nav.total - 1} onClick={nav.onMoveAfter}><span className="p2-tool-ico p2-glyph">→</span><span className="p2-cap">{t("propis2.afterCap")}</span></button>
                </>
              )}
              <button type="button" className="p2-ib p2-tool p2-ib--danger" aria-label={t("propis2.deletePage")} disabled={nav.total <= 1} onClick={nav.onDelete}><span className="p2-tool-ico"><I.IconTrash /></span><span className="p2-cap">Удалить</span></button>
            </>
          )}
        </div>
        )}

        {!phone && (
          <div className="propis2-settings propis2-settings--row" role="group" aria-label="Набор">
            {stripRowEls}
          </div>
        )}

        {offerEl}
        {!phone && zoomEl(true)}
        {canvasEl}
        {/* the phone: the page's tab at the corner of the canvas (as a frame's name in Figma) — a tap chooses the page; the chosen
            page is framed in yellow (round the sheet, or round the canvas when the sheet is bigger than it) */}
        {phone && <button type="button" className={`p2-page-tab${pageSel ? " is-on" : ""}`} onClick={choosePage} aria-pressed={pageSel} aria-label={t("propis2.choosePage")} data-testid="propis2-page-tab"><I.IconPage />{nav ? t("propis2.pageShort", { n: nav.index + 1 }) : t("propis2.page")}</button>}
        {phone && pageSel && pageCut && <div className="p2-sel-frame" aria-hidden="true" />}

        <div className="propis2-dock propis2-dock--keys">
          {warnsEl}
          {/* with the keyboard open (or typing on a phone / portrait tablet: Android shrinks the window itself) the hint gives its room to the page */}
          {!phone && !keyboard.open && !typing && !selected && <p className="p2-keys-hint" data-testid="propis2-keys-hint">
            {typing
              ? "Enter — новая строка. Слово — образец, фраза с пробелами — связный текст. Элементы — кнопкой «Элемент»."
              : "Нажмите на строку листа и печатайте: буквы встают прямо на строку."}
          </p>}
          {keysEl}
        </div>
        {phone && trayEl}
      </div>
    </div>
  );
}
