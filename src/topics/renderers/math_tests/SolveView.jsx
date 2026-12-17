import { draftSolved } from "./draft.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "@/core/store";
import { useAdultVideoBonus } from "@/features/rewards/useAdultVideoBonus";
import MathNumpad from "@/shared/components/math-numpad/MathNumpad.jsx";
import { cellsOf, valueOfCells, nextCell } from "./cells.js";
import SheetSvg from "./SheetSvg";
import { layoutTest, blanksOf, itemText, answerText } from "./layout.js";
import { blockTitle, isAnswerRight } from "./blocks.js";
import { eqHolds } from "./mask.js";
import { usePdfSaver } from "./PdfDialog";
import { makeTestPdf, pdfFileName } from "./pdf.js";
import { sheetTitle, sheetFileTitle } from "./sheetText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { NARROW_QUERY, useMediaQuery } from "./hooks.js";
import { IconBack, IconVideo } from "./icons";

// how big one notebook cell is on screen while solving; 24 on a phone so two column examples stand side by side
const CELL_PX = { wide: 46, narrow: 40 }; // +20 % (owner, 2026-12-06: was 38 / 34; 2026-12-03: 32 / 28; 2026-11-30: 27 / 24)
const MIN_CELL_PX = 22; // a slightly wider example gets cells this small before it is broken into lines

const SIGN_VALUES = { sign: ["add", "subtract"], cmp: ["<", ">", "="] };

// «Решать на экране»: the same sheet, the child fills the boxes with the keypad at the bottom (one
// digit per cell; + and − for a sign box, < = > for a comparison). «Проверить» marks everything at once: right boxes green,
// a wrong one red and a red dot left of its example (never the right answer, 2026-12-01), the score and each block's result. From there:
// «Исправить ошибки» (only the wrong boxes open again; no «Заново» there since 2026-12-09 — right next to it a child
// wiped the sheet by chance; solving again is the adult's «Сбросить» on the list), and — when the test has
// «Смотреть видео» whenever the student has videos: behind the adult PIN (owner, 2026-12-07 — the adult is next to a
// child solving on the screen and decides; no per-test switch, no «every box filled» rule).
// `initial` — a saved draft to go on from (draft.js); `onProgress` — every change, to be kept;
// `backRef.current` — what the system Back does here (index.jsx's back interceptor): it never leaves
// a half-solved sheet at once, it asks first (and the work is kept either way).
export default function SolveView({ test, onBack, onResult, initial = null, onProgress, backRef, checkMode = "end", videoBar = 90 }) {
  const { t: tr, language } = useUiTranslation();
  const narrow = useMediaQuery(NARROW_QUERY);
  const canvasRef = useRef(null);
  const [width, setWidth] = useState(() => (typeof window !== "undefined" ? Math.min(window.innerWidth, 1100) : 800));
  const cellPx = narrow ? CELL_PX.narrow : CELL_PX.wide;
  // the blocks are laid out for this screen's width (not the paper's): as many cells as fit, one long page
  const screenCols = Math.max(12, Math.min(48, Math.floor((width - 16) / cellPx) - 1));
  const maxScreenCols = Math.max(screenCols, Math.min(48, Math.floor((width - 16) / MIN_CELL_PX) - 1));
  const layout = useMemo(() => layoutTest(test, { screenCols, maxScreenCols }), [test, screenCols, maxScreenCols]);
  const blanks = useMemo(() => blanksOf(layout), [layout]);
  // the answers; marks (carries / borrowed digits over a column) are the child's help, never graded
  const graded = useMemo(() => blanks.filter((b) => !b.aux), [blanks]);
  const byKey = useMemo(() => Object.fromEntries(blanks.map((b) => [b.key, b])), [blanks]);

  const [values, setValues] = useState(() => initial?.values ?? {});
  const [locked, setLocked] = useState(() => new Set(initial?.locked ?? []));
  const [marks, setMarks] = useState(() => initial?.marks ?? null);
  const [asking, setAsking] = useState(false); // «Выйти из контрольной?»
  const [focus, setFocus] = useState(() => graded.find((b) => !(initial?.locked ?? []).includes(b.key) && !(initial?.values?.[b.key]))?.key ?? graded[0]?.key ?? null);
  // one picked cell of a many-digit answer (cells.js): { key, k }; it counts only while its box has the focus
  const [cellPick, setCellPick] = useState(null);
  const lastTap = useRef(null);
  const [prize, setPrize] = useState("none"); // none | ready | locked (not right enough) | watching | used
  // «Проверка сразу / после блока» (checkMode.js): a right answer is kept (`locked`, green, can't be changed), a wrong
  // one turns red and can be written again; `tries` — wrong answers per box (after the second the child may go on, the
  // box stays red for «Исправить ошибки»); `first` — the first wrong answer (the score counts first tries);
  // `opened` — blocks already checked in «После блока» (their boxes are then checked one by one, like «Сразу»).
  const live = checkMode !== "end";
  const [wrong, setWrong] = useState(() => new Set(initial?.wrong ?? []));
  const [tries, setTries] = useState(() => initial?.tries ?? {});
  const [first, setFirst] = useState(() => initial?.first ?? {});
  const [opened, setOpened] = useState(() => new Set(initial?.opened ?? []));

  const students = useAppStore((s) => s.students);
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const student = students?.find((s) => s.id === activeStudentId) ?? null;
  const hasVideos = (student?.rewardVideos?.length ?? 0) > 0;
  const videoBonus = useAdultVideoBonus({ student, enabled: true });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  // a cell of cellPx; smaller only if a block's widest example needs more cells than fit (not below 20 px)
  const scale = Math.max(MIN_CELL_PX, Math.min(cellPx, (width - 16) / (layout.grid.w / layout.grid.cell))) / layout.grid.cell;

  // every change is kept (draft.js) — leaving by mistake loses nothing
  useEffect(() => { onProgress?.({ values, locked: [...locked], marks, wrong: [...wrong], tries, first, opened: [...opened] }); }, [values, locked, marks, wrong, tries, first, opened]); // eslint-disable-line react-hooks/exhaustive-deps

  const written = Object.values(values).some((v) => v !== "" && v != null);
  const requestExit = useCallback(() => {
    // nothing written, or checked without a mistake (the attempt is over) — nothing to keep or drop
    if (!written || draftSolved({ marks })) onBack();
    else setAsking(true);
  }, [marks, written, onBack]);
  useEffect(() => {
    if (!backRef) return undefined;
    backRef.current = () => {
      if (asking) { setAsking(false); return true; } // Back on the question = go on solving
      if (prize === "watching") return true; // the PIN / the video is open: its own buttons close it
      requestExit();
      return true;
    };
    return () => { backRef.current = null; };
  });

  const open = useMemo(() => graded.filter((b) => !locked.has(b.key)), [graded, locked]);
  const filled = graded.filter((b) => (values[b.key] ?? "") !== "").length;
  const checked = marks !== null;
  // the progress bar tells how the video prize stands (owner, 2026-12-11): by what can still be reached, not by the share
  // right so far (one early slip would turn it red while the prize is still well in reach) — «ok» while there is room
  // for a mistake, «edge» when one more first-try mistake loses the video, «lost» when it can't be got on this sheet
  const missed = graded.filter((b) => b.key in first || wrong.has(b.key)).length;
  const need = Math.ceil((videoBar * graded.length) / 100);
  const spare = graded.length - missed - need;
  const zone = !hasVideos ? null : spare < 0 ? "lost" : spare === 0 ? "edge" : "ok";

  // the focused box stays in view — the sheet moves only when the box is out of sight (owner, 2026-12-06: it was
  // centred on every move, so the canvas jumped even when the next box was right there on the screen)
  useEffect(() => {
    if (!focus || checked) return;
    const box = canvasRef.current;
    const el = box?.querySelector(`[data-blank="${focus}"]`);
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    const v = box.getBoundingClientRect();
    const m = 12; // a box touching the edge counts as out of sight
    if (r.top >= v.top + m && r.bottom <= v.bottom - m && r.left >= v.left && r.right <= v.right) return;
    el.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" });
  }, [focus, checked]);

  const nextOpen = useCallback((key, dir = 1) => {
    const i = open.findIndex((b) => b.key === key);
    if (open.length === 0) return null;
    if (i < 0) return open[0].key;
    const j = i + dir;
    return j >= 0 && j < open.length ? open[j].key : null;
  }, [open]);

  // right / wrong of the given answer boxes (written ones only); an example with several windows is judged when all
  // its windows are written, as a whole (like check() below)
  const judge = useCallback((keys, vals) => {
    const out = {};
    for (const k of keys) {
      const b = byKey[k];
      if (!b || b.aux) continue;
      if (b.eq) {
        const bs = graded.filter((x) => x.item === b.item && x.eq);
        if (bs.some((x) => (vals[x.key] ?? "") === "")) continue;
        const ok = eqHolds(b.eq, Object.fromEntries(bs.map((x) => [x.bi, vals[x.key]])));
        for (const x of bs) out[x.key] = ok || isAnswerRight(x.answer, vals[x.key]) ? "right" : "wrong";
      } else if ((vals[k] ?? "") !== "") out[k] = isAnswerRight(b.answer, vals[k]) ? "right" : "wrong";
    }
    return out;
  }, [byKey, graded]);
  // check boxes now («Сразу» / «После блока»); a wrong box gets the child back to it until the second wrong answer
  const settle = useCallback((keys, vals) => {
    const out = judge(keys.filter((k) => !locked.has(k)), vals);
    const ks = Object.keys(out);
    if (!ks.length) return;
    const rights = ks.filter((k) => out[k] === "right");
    const wrongs = ks.filter((k) => out[k] === "wrong");
    if (rights.length) setLocked((s) => new Set([...s, ...rights]));
    setWrong((s) => { const n = new Set(s); for (const k of rights) n.delete(k); for (const k of wrongs) n.add(k); return n; });
    if (!wrongs.length) return;
    setTries((t) => ({ ...t, ...Object.fromEntries(wrongs.map((k) => [k, (t[k] ?? 0) + 1])) }));
    setFirst((f) => ({ ...f, ...Object.fromEntries(wrongs.filter((k) => !(k in f)).map((k) => [k, vals[k]])) }));
    const back = graded.find((b) => wrongs.includes(b.key) && (tries[b.key] ?? 0) < 1);
    if (back) setFocus(back.key);
  }, [judge, locked, graded, tries]);
  // leaving a box (any way: the keypad, «Дальше», a tap on another box) checks it; in «После блока» the block is
  // checked once all its answers are written and the child leaves it
  const leave = useCallback((from, to, vals) => {
    if (!live || !from || from === to) return;
    // a column example is written in steps: the units, the carry / borrow mark above, then the tens (owner,
    // 2026-12-08: «0» of 45 + 45 was judged — and the sheet ended — the moment the child went up to write the 1).
    // Moves inside one example judge nothing; leaving it (from its answer or from a mark) judges its answer.
    const itemOf = (k) => byKey[k]?.item ?? null;
    if (to && itemOf(to) === itemOf(from) && (byKey[from]?.aux || byKey[to]?.aux)) return;
    if (byKey[from]?.aux) {
      const answer = graded.find((x) => x.item === itemOf(from) && !locked.has(x.key) && (vals[x.key] ?? "") !== "");
      if (!answer) return;
      from = answer.key;
    }
    const b = byKey[from];
    if (!b || b.aux || locked.has(from)) return;
    if (checkMode === "block" && !opened.has(b.blockId)) {
      if (to && byKey[to]?.blockId === b.blockId) return;
      const keys = graded.filter((x) => x.blockId === b.blockId).map((x) => x.key);
      if (keys.some((k) => (vals[k] ?? "") === "")) return;
      setOpened((s) => new Set([...s, b.blockId]));
      settle(keys, vals);
      return;
    }
    settle([from], vals);
  }, [live, byKey, locked, checkMode, opened, graded, settle]);
  // focus moves → the box left behind is checked (or, at the last box, nothing to move to — checked in place)
  const prevFocus = useRef(focus);
  useEffect(() => {
    const from = prevFocus.current;
    prevFocus.current = focus;
    if (from !== focus) leave(from, focus, values);
    // a picked cell belongs to its box: another box focused — the pick is gone (coming back starts afresh)
    if (from !== focus && cellPick && cellPick.key !== focus) setCellPick(null);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // every answer is green, or red after its second wrong answer: the sheet is done — the score, as after «Проверить»
  useEffect(() => {
    if (!live || marks !== null || !graded.length) return;
    if (graded.every((b) => locked.has(b.key) || (wrong.has(b.key) && (tries[b.key] ?? 0) >= 2))) check();
  }, [locked, wrong, tries]); // eslint-disable-line react-hooks/exhaustive-deps

  // the answer box of the same column example (back from a mark)
  const answerOf = useCallback((item) => graded.find((x) => x.item === item)?.key ?? null, [graded]);
  const typeDigit = useCallback((d) => {
    if (!focus || checked) return;
    const b = byKey[focus];
    if (!b || locked.has(focus)) return;
    if (b.kind === "mark") {
      // a carry / a lent-down digit: one digit over the column, then back to the answer. In a
      // subtraction the mark is written from the right like the answer: the lent-down 2 first, the
      // borrowed 1 in front of it later — «12», as in the «Столбик» trainer (one record, 2026-11-15)
      const cur = values[focus] ?? "";
      setValues((v) => ({ ...v, [focus]: b.op === "subtract" && cur.length === 1 ? d + cur : d }));
      const a = answerOf(b.item);
      if (a && !locked.has(a)) setFocus(a);
      return;
    }
    if (b.kind !== "num") return;
    const k = cellPick?.key === focus ? cellPick.k : null;
    if (k != null) {
      // a picked cell: the digit goes over what is there, the rest of the number stays — even in a red box
      const cells = cellsOf(values[focus], b.w, b.rtl);
      cells[k] = d;
      const v = valueOfCells(cells, b.rtl);
      if (wrong.has(focus)) setWrong((s) => { const n = new Set(s); n.delete(focus); return n; });
      setValues((x) => ({ ...x, [focus]: v }));
      const n = nextCell(k, b.w, b.rtl);
      if (n != null) { setCellPick({ key: focus, k: n }); return; }
      setCellPick(null);
      const nx = nextOpen(focus);
      if (nx) setFocus(nx);
      else leave(focus, null, { ...values, [focus]: v });
      return;
    }
    const cur = wrong.has(focus) ? "" : values[focus] ?? ""; // a red box is written afresh
    if (wrong.has(focus)) setWrong((s) => { const n = new Set(s); n.delete(focus); return n; });
    // a column answer is written from the right: each new digit goes in front
    const next = cur.length >= b.w ? d : b.rtl ? d + cur : cur + d;
    setValues((v) => ({ ...v, [focus]: next }));
    if (next.length >= b.w) {
      const n = nextOpen(focus);
      if (n) setFocus(n);
      else leave(focus, null, { ...values, [focus]: next }); // the last box: checked where it is
    }
  }, [focus, checked, byKey, locked, values, nextOpen, answerOf, wrong, leave, cellPick]);
  // «↑ сверху»: from a column answer to the mark over the next place (where the carry goes, or the
  // digit borrowed from)
  const goUp = useCallback(() => {
    if (!focus || checked) return;
    const b = byKey[focus];
    if (!b) return;
    const markKeys = blanks.filter((x) => x.aux && x.item === b.item);
    if (!markKeys.length) return;
    // after writing the digit of place k the carry goes over place k (counted from the units = 0):
    // the units written (1 digit) → over the tens (1)
    const pos = b.aux ? b.pos : Math.min(Math.max(1, (values[focus] ?? "").length), markKeys.length - 1);
    const m = markKeys.find((x) => x.pos === pos) ?? markKeys.at(-1);
    setFocus(m.key);
  }, [focus, checked, byKey, blanks, values]);
  // a tap on a digit of the top number crosses it out (a borrow) or back; crossing out goes on to the
  // mark over it, where the new digit is written
  const toggleCross = useCallback((key) => {
    if (checked) return;
    const crossing = !values[key];
    setValues((v) => ({ ...v, [key]: crossing ? "x" : "" }));
    if (crossing) {
      const markKey = key.replace(/:x(\d+)$/, ":m$1");
      if (byKey[markKey]) setFocus(markKey);
    }
  }, [checked, values, byKey]);
  const typeSign = useCallback((op) => {
    if (!focus || checked) return;
    const b = byKey[focus];
    if (!b || !SIGN_VALUES[b.kind]?.includes(op) || locked.has(focus)) return;
    setValues((v) => ({ ...v, [focus]: op }));
    if (wrong.has(focus)) setWrong((s) => { const n = new Set(s); n.delete(focus); return n; });
    const n = nextOpen(focus);
    if (n) setFocus(n);
    else leave(focus, null, { ...values, [focus]: op });
  }, [focus, checked, byKey, locked, nextOpen, wrong, values, leave]);
  const erase = useCallback(() => {
    if (!focus || checked || locked.has(focus)) return;
    const cur = values[focus] ?? "";
    const pb = byKey[focus];
    const pk = cellPick?.key === focus && pb?.kind === "num" ? cellPick.k : null;
    if (pk != null) {
      // a picked cell: «Стереть» empties it; an empty one — the cell written before it
      const cells = cellsOf(cur, pb.w, pb.rtl);
      if (cells[pk] === "") { const p = nextCell(pk, pb.w, pb.rtl, -1); if (p != null) setCellPick({ key: focus, k: p }); return; }
      cells[pk] = "";
      if (wrong.has(focus)) setWrong((s) => { const n = new Set(s); n.delete(focus); return n; });
      setValues((v) => ({ ...v, [focus]: valueOfCells(cells, pb.rtl) }));
      return;
    }
    if (cur === "") {
      const p = nextOpen(focus, -1);
      if (p) setFocus(p);
      return;
    }
    const b = byKey[focus];
    if (wrong.has(focus)) { // a red box is erased at once
      setWrong((s) => { const n = new Set(s); n.delete(focus); return n; });
      setValues((v) => ({ ...v, [focus]: "" }));
      return;
    }
    setValues((v) => ({ ...v, [focus]: b?.kind === "num" ? (b.rtl ? cur.slice(1) : cur.slice(0, -1)) : b?.kind === "mark" && b.op === "subtract" ? cur.slice(1) : "" }));
  }, [focus, checked, locked, values, nextOpen, byKey, wrong, cellPick]);
  // a tap on a box; on a many-digit answer — on one of its cells: picks it, a quick second tap there empties it
  // a tap on a box (on a many-digit answer — on one of its cells) picks it; a quick second tap on the same place empties
  // it — the cell, or a one-cell box (a digit, a sign) as a whole (owner, 2026-12-09)
  const tapBlank = useCallback((key, k = null) => {
    if (locked.has(key)) return;
    const now = Date.now();
    const b = byKey[key];
    const cellOf = k != null && b?.kind === "num" ? k : null;
    const last = lastTap.current;
    const again = last && last.key === key && last.k === cellOf && now - last.t < 450 && focus === key;
    lastTap.current = again ? null : { key, k: cellOf, t: now };
    if (again && b) {
      const cur = values[key] ?? "";
      let next = "";
      if (cellOf != null) { const cells = cellsOf(cur, b.w, b.rtl); cells[cellOf] = ""; next = valueOfCells(cells, b.rtl); }
      if (next !== cur) setValues((v) => ({ ...v, [key]: next }));
      if (wrong.has(key)) setWrong((s) => { const n = new Set(s); n.delete(key); return n; });
    }
    setCellPick(cellOf != null ? { key, k: cellOf } : null);
    setFocus(key);
  }, [locked, byKey, focus, values, wrong]);
  const goNext = useCallback(() => {
    const n = nextOpen(focus) ?? open[0]?.key ?? null;
    if (n === focus) leave(focus, null, values); // nowhere else to go: check it here
    setFocus(n);
  }, [focus, nextOpen, open, leave, values]);

  useEffect(() => {
    if (checked) return undefined;
    const onKey = (e) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (/^[0-9]$/.test(e.key)) typeDigit(e.key);
      else if (e.key === "+") typeSign("add");
      else if (e.key === "-" || e.key === "−") typeSign("subtract");
      else if (e.key === "<" || e.key === ">" || e.key === "=") typeSign(e.key);
      else if (e.key === "Backspace") erase();
      else if (e.key === "Enter" || e.key === "Tab" || e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") { const p = nextOpen(focus, -1); if (p) setFocus(p); }
      else if (e.key === "ArrowUp") goUp();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [checked, typeDigit, typeSign, erase, goNext, nextOpen, focus, goUp]);

  function check() {
    const m = {};
    for (const b of graded) m[b.key] = isAnswerRight(b.answer, values[b.key]) ? "right" : "wrong";
    // an example with several windows («Пример», 10 = ☐ + ☐): any right set counts — the equality holds and
    // every answer fits its window's form (mask.js eqHolds)
    const groups = new Map();
    for (const b of graded) if (b.eq) groups.set(b.item, [...(groups.get(b.item) ?? []), b]);
    for (const bs of groups.values()) {
      const vals = Object.fromEntries(bs.map((b) => [b.bi, values[b.key]]));
      if (eqHolds(bs[0].eq, vals)) for (const b of bs) m[b.key] = "right";
    }
    setMarks(m);
    // the score counts first tries — a box put right after a red one is a mistake, in «В конце» too: a box wrong at
    // the first «Проверить» stays a mistake after «Исправить ошибки» (owner, 2026-12-09: else trying every sign of a
    // comparison until it is right gives «Без ошибок» and the video)
    const firstNow = { ...first };
    for (const b of graded) if (m[b.key] === "wrong" && !(b.key in firstNow)) firstNow[b.key] = values[b.key] ?? "";
    if (Object.keys(firstNow).length !== Object.keys(first).length) setFirst(firstNow);
    const missed = (b) => m[b.key] === "wrong" || b.key in firstNow;
    const right = graded.filter((b) => !missed(b)).length;
    // the mistakes as text: an open test is other numbers every time, the record keeps what was solved
    const mistakes = graded.filter(missed).slice(0, 40)
      .map((b) => ({ example: itemText(layout, b.item), answer: answerText(b.key in firstNow ? firstNow[b.key] : values[b.key]), right: answerText(b.answer) }));
    onResult?.({ right, total: graded.length, at: Date.now(), mistakes, check: checkMode });
    // the video only for a sheet right enough at the first try (Home «Видео — если верно с первого раза»)
    if (hasVideos && (prize === "none" || prize === "locked")) setPrize(right * 100 >= videoBar * graded.length ? "ready" : "locked");
    canvasRef.current?.scrollTo?.({ top: 0, left: 0, behavior: "smooth" });
  }
  function fixErrors() {
    const keepRight = new Set(graded.filter((b) => marks?.[b.key] === "right").map((b) => b.key));
    setLocked(keepRight);
    // wrong answers are cleared; the child's marks and crossings stay
    setValues((v) => Object.fromEntries(Object.entries(v).filter(([k]) => keepRight.has(k) || !byKey[k] || byKey[k].aux)));
    setMarks(null);
    setWrong(new Set());
    setFocus(graded.find((b) => !keepRight.has(b.key))?.key ?? null);
  }

  const right = marks ? graded.filter((b) => marks[b.key] === "right" && !(b.key in first)).length : 0;
  // «Исправить ошибки» only while a box is still wrong: with «Сразу» the score counts first tries, so a sheet put right
  // box by box scores less than full, yet has nothing left to fix (owner, 2026-12-08)
  const anyWrong = Boolean(marks) && graded.some((b) => marks[b.key] === "wrong");
  const perBlock = useMemo(() => {
    if (!marks) return [];
    const rows = [];
    for (const p of layout.pages) for (const b of p.blocks) {
      const keys = graded.filter((x) => x.blockId === b.block.id).map((x) => x.key);
      rows.push({ no: b.no, title: blockTitle(b.block, test.lang), right: keys.filter((k) => marks[k] === "right" && !(k in first)).length, total: keys.length });
    }
    return rows;
  }, [marks, layout, graded, first, test.lang]);

  const childPdf = usePdfSaver();
  const focusKind = byKey[focus]?.kind === "mark" ? "num" : byKey[focus]?.kind ?? "num";
  const kinds = useMemo(() => new Set(blanks.map((b) => b.kind)), [blanks]);
  const lockedMarks = !checked && (locked.size || wrong.size)
    ? { ...Object.fromEntries([...locked].map((k) => [k, "right"])), ...Object.fromEntries([...wrong].map((k) => [k, "wrong"])) }
    : null;


  const prizeButton = prize === "ready" && (
    <button type="button" className="mt-prize" onClick={() => {
      if (videoBonus.request({ title: tr("mathTests.solvedWellDone"), onComplete: () => setPrize("used"), onCancel: () => setPrize("ready") })) setPrize("watching");
    }}><IconVideo />{tr("mathTests.watchVideo")}</button>
  );
  const scoreCard = checked && (
    <div className="mt-score">
      <span className="mt-score-cap">{tr("mathTests.solve.firstTry")}</span>
      <b className="mt-score-num">{right} <span>{tr("mathTests.solve.of", { total: graded.length })}</span></b>
      <span className="mt-score-sub">{right === graded.length ? tr("mathTests.solve.noMistakes") : tr("mathTests.solve.mistakes", { n: graded.length - right })}</span>
      {prizeButton}
      {prize === "locked" && <span className="mt-prize-need">{tr("mathTests.solve.videoNeed", { need: Math.ceil((videoBar * graded.length) / 100), total: graded.length })}</span>}
      {/* the adult may still give the video — a slip of the finger isn't a wrong answer (owner, 2026-12-14); a plain
          blue link behind the PIN, not the earned orange button */}
      {prize === "locked" && <button type="button" className="mt-prize-adult" onClick={() => {
        if (videoBonus.request({ title: tr("mathTests.video"), onComplete: () => setPrize("used"), onCancel: () => setPrize("locked") })) setPrize("watching");
      }}>{tr("mathTests.solve.videoByPin")}</button>}
    </div>
  );

  return (
    <div className={`screen mt-root mt-solve${narrow ? " mt-solve--phone" : ""}${checked ? " is-checked" : ""}`} data-testid="math-tests-solve">
      <div className="screen-header mt-header">
        <button className="back-btn" onClick={requestExit} aria-label={tr("mathTests.solve.leave")}><IconBack /></button>
        <div className="mt-solve-title">
          <b>{test.title ? sheetTitle(test.lang, test.title) : tr("mathTests.sheet")}</b>
          {!checked && <span className="mt-progress"><span className={`mt-progress-bar${zone ? ` is-${zone}` : ""}`} data-zone={zone ?? undefined} title={zone === "lost" ? tr("mathTests.solve.lost") : zone === "edge" ? tr("mathTests.solve.edge") : undefined}><span style={{ width: `${graded.length ? (filled / graded.length) * 100 : 0}%` }} /></span>{narrow ? tr("mathTests.sheet.progress", { filled, total: graded.length }) : tr("mathTests.home.filled", { filled, total: graded.length })}{!narrow && live ? ` · ${tr(checkMode === "now" ? "mathTests.solve.checkNow" : "mathTests.solve.checkBlock")}` : ""}</span>}
          {checked && <span className="mt-progress">{tr(live ? "mathTests.solve.firstTryShort" : "mathTests.solve.right")} {tr("mathTests.sheet.progress", { filled: right, total: graded.length })}</span>}
        </div>
        {!checked && <button type="button" className="mt-solve-btn" onClick={check} disabled={filled === 0}>{tr("mathTests.solve.check")}</button>}
        {checked && !narrow && <>
          <button type="button" className="mt-ghost-btn" disabled={childPdf.job?.status === "making"} onClick={() => (childPdf.job?.status === "ready" ? childPdf.save() : childPdf.job?.status === "saved" && childPdf.canOpen ? childPdf.open() : childPdf.make(pdfFileName(tr("mathTests.pdf.solutionFile", { title: sheetFileTitle(test) }), language), () => makeTestPdf(test, { values, marks })))}>
            {tr(childPdf.job?.status === "making" ? "mathTests.pdf.making" : childPdf.job?.status === "ready" ? "mathTests.pdf.save" : childPdf.job?.status === "saved" && childPdf.canOpen ? "mathTests.pdf.open" : "mathTests.pdf.withSolution")}
          </button>
          {anyWrong && <button type="button" className="mt-solve-btn" onClick={fixErrors}>{tr("mathTests.solve.fix")}</button>}
        </>}
      </div>

      <div className="mt-solve-body">
        <div className="mt-canvas mt-canvas--solve" ref={canvasRef}>
          {narrow && scoreCard}
          {layout.pages.map((p, i) => (
            <div key={i} className="mt-page">
              <SheetSvg
                layout={layout}
                pageIndex={i}
                test={test}
                scale={scale}
                values={values}
                marks={marks ?? lockedMarks}
                focus={checked ? null : focus}
                focusCell={cellPick?.key === focus ? cellPick.k : null}
                onFocusBlank={checked ? undefined : tapBlank}
                onToggleCross={checked ? undefined : toggleCross}
              />
            </div>
          ))}
        </div>
        {checked && !narrow && (
          <aside className="mt-result-side">
            {scoreCard}
            <div className="mt-result-blocks">
              <b>{tr("mathTests.solve.byBlock")}</b>
              {perBlock.map((r) => (
                <div key={r.no} className="mt-result-row">
                  <span>{r.no}. {r.title}</span>
                  <b className={r.right === r.total ? "is-ok" : "is-bad"}>{tr("mathTests.sheet.progress", { filled: r.right, total: r.total })}</b>
                </div>
              ))}
            </div>
            <p className="mt-muted">{tr("mathTests.solve.legend")}</p>
          </aside>
        )}
      </div>

      {asking && (
        <div className="mt-modal" role="dialog" aria-modal="true" aria-label={tr("mathTests.solve.leaveQ")}>
          <div className="mt-modal-card mt-exit-card">
            <h2>{tr("mathTests.solve.leaveQ")}</h2>
            <p>{tr("mathTests.solve.leaveNote")}</p>
            <button type="button" className="mt-solve-btn mt-exit-stay" onClick={() => setAsking(false)}>{tr("mathTests.solve.stay")}</button>
            <button type="button" className="mt-ghost-btn mt-exit-leave" onClick={() => { setAsking(false); onBack(); }}>{tr("mathTests.solve.leaveBtn")}</button>
            {/* no «Сбросить» here (owner, 2026-12-06): the child pressed it by chance at the end of a sheet and lost it
                all; a sheet is dropped only by the adult, on the list, and can be brought back */}
          </div>
        </div>
      )}
      {!checked && <MathNumpad kind={focusKind} kinds={kinds} onDigit={typeDigit} onSign={typeSign} onErase={erase} onNext={goNext} />}
      {checked && narrow && anyWrong && (
        <div className="mt-phone-actions">
          <button type="button" className="mt-solve-btn" onClick={fixErrors}>{tr("mathTests.solve.fix")}</button>
        </div>
      )}
      {videoBonus.modal}
    </div>
  );
}
