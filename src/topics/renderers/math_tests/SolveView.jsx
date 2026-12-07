import { draftSolved } from "./draft.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "@/core/store";
import { useAdultVideoBonus } from "@/features/rewards/useAdultVideoBonus";
import SheetSvg from "./SheetSvg";
import { layoutTest, blanksOf, itemText, answerText } from "./layout.js";
import { blockTitle, isAnswerRight } from "./blocks.js";
import { eqHolds } from "./mask.js";
import { usePdfSaver } from "./PdfDialog";
import { makeTestPdf, pdfFileName } from "./pdf.js";
import { NARROW_QUERY, useMediaQuery } from "./hooks.js";
import { IconBack, IconVideo } from "./icons";

// how big one notebook cell is on screen while solving; 24 on a phone so two column examples stand side by side
const CELL_PX = { wide: 46, narrow: 40 }; // +20 % (owner, 2026-12-06: was 38 / 34; 2026-12-03: 32 / 28; 2026-11-30: 27 / 24)
const MIN_CELL_PX = 22; // a slightly wider example gets cells this small before it is broken into lines

const SIGN_KEYS = [{ v: "add", label: "+", aria: "Плюс" }, { v: "subtract", label: "−", aria: "Минус" }];
const CMP_KEYS = [{ v: "<", label: "<", aria: "Меньше" }, { v: "=", label: "=", aria: "Равно" }, { v: ">", label: ">", aria: "Больше" }];
const SIGN_VALUES = { sign: ["add", "subtract"], cmp: ["<", ">", "="] };

// The keypad (owner, 2026-12-01: modern keys, pictograms instead of words, no «↑ сверху» — a mark over a column
// is reached by a tap on its cell). Fixed places: the digits as a ten-frame, 1 2 3 4 5 / 6 7 8 9 0 (Nunito,
// upright — Primo is the sheet's); then the sign block if the sheet has signs (+ − / < = >); then the two
// service keys — «Дальше» (teal, a solid arrow) on top, «Стереть» (light, the delete-left pictogram) under it.
// Keys that don't fit the focused box stay in place, dimmed. The pad stands clear of the bottom edge: the
// system Back of some Android tablets is right under it.
// the same key again within this time is ignored: perseverative double taps, tremor, the edge of a palm
const REPEAT_MS = 250;
const IconNext = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
    <path fill="currentColor" d="M4.5 10.4h10.3l-3.7-3.7a1.6 1.6 0 0 1 2.26-2.26l6.43 6.43a1.6 1.6 0 0 1 0 2.26l-6.43 6.43a1.6 1.6 0 0 1-2.26-2.26l3.7-3.7H4.5a1.6 1.6 0 0 1 0-3.2z" />
  </svg>
);
const IconErase = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.6 5h9.9A2.5 2.5 0 0 1 22 7.5v9a2.5 2.5 0 0 1-2.5 2.5H9.6a2 2 0 0 1-1.48-.66L2.6 12.67a1 1 0 0 1 0-1.34l5.52-6.67A2 2 0 0 1 9.6 5z" fill="currentColor" fillOpacity=".08" />
    <path d="m12.5 9.5 5 5m0-5-5 5" />
  </svg>
);
function Numpad({ kind, kinds, onDigit, onSign, onErase, onNext }) {
  const last = useRef({ id: null, at: -Infinity });
  // called from a click only; the time is the event's own
  function press(e, id, fn, arg) {
    const now = e.timeStamp;
    if (last.current.id === id && now - last.current.at < REPEAT_MS) return;
    last.current = { id, at: now };
    fn(arg);
  }
  const showCmp = kinds.has("cmp");
  const showSign = kinds.has("sign");
  const signs = [...(showSign ? SIGN_KEYS.map((k) => ({ ...k, kind: "sign" })) : []), ...(showCmp ? CMP_KEYS.map((k) => ({ ...k, kind: "cmp" })) : [])];
  return (
    <div className={`mt-pad${kind !== "num" ? " is-sign" : ""}`} role="group" aria-label="Клавиатура">
      <div className="mt-pad-digits">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
          <button key={d} type="button" className="mt-key mt-key--digit" disabled={kind !== "num"} onClick={(e) => press(e, `d${d}`, onDigit, String(d))}>{d}</button>
        ))}
      </div>
      {signs.length > 0 && (
        <div className="mt-pad-signs" style={{ "--mt-sign-cols": Math.min(signs.length, 3) }}>
          {signs.map((k) => (
            <button key={k.v} type="button" className={`mt-key mt-key--sign${kind === k.kind ? " is-active" : ""}`} disabled={kind !== k.kind} onClick={(e) => press(e, `s${k.v}`, onSign, k.v)} aria-label={k.aria}>{k.label}</button>
          ))}
        </div>
      )}
      <div className="mt-pad-side">
        <button type="button" className="mt-key mt-key--erase" onClick={(e) => press(e, "erase", onErase)} aria-label="Стереть" title="Стереть"><IconErase /></button>
        <button type="button" className="mt-key mt-key--next" onClick={(e) => press(e, "next", onNext)} aria-label="Дальше" title="Дальше"><IconNext /></button>
      </div>
    </div>
  );
}

// «Решать на экране»: the same sheet, the child fills the boxes with the keypad at the bottom (one
// digit per cell; + and − for a sign box, < = > for a comparison). «Проверить» marks everything at once: right boxes green,
// a wrong one red and a red dot left of its example (never the right answer, 2026-12-01), the score and each block's result. From there:
// «Исправить ошибки» (only the wrong boxes open again), «Решать заново», and — when the test has
// «Смотреть видео» whenever the student has videos: behind the adult PIN (owner, 2026-12-07 — the adult is next to a
// child solving on the screen and decides; no per-test switch, no «every box filled» rule).
// `initial` — a saved draft to go on from (draft.js); `onProgress` — every change, to be kept;
// `backRef.current` — what the system Back does here (index.jsx's back interceptor): it never leaves
// a half-solved sheet at once, it asks first (and the work is kept either way).
export default function SolveView({ test, onBack, onResult, initial = null, onProgress, backRef, checkMode = "end" }) {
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
  const [prize, setPrize] = useState("none"); // none | ready | watching | used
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
  }, [focus, checked, byKey, locked, values, nextOpen, answerOf, wrong, leave]);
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
  }, [focus, checked, locked, values, nextOpen, byKey, wrong]);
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
    // «Сразу» / «После блока»: the score counts first tries — a box put right after a red one is a mistake
    const missed = (b) => m[b.key] === "wrong" || (live && b.key in first);
    const right = graded.filter((b) => !missed(b)).length;
    // the mistakes as text: an open test is other numbers every time, the record keeps what was solved
    const mistakes = graded.filter(missed).slice(0, 40)
      .map((b) => ({ example: itemText(layout, b.item), answer: answerText(b.key in first ? first[b.key] : values[b.key]), right: answerText(b.answer) }));
    onResult?.({ right, total: graded.length, at: Date.now(), mistakes, check: checkMode });
    if (hasVideos && prize === "none") setPrize("ready");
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
  function restart() {
    setLocked(new Set());
    setValues({});
    setMarks(null);
    setWrong(new Set());
    setTries({});
    setFirst({});
    setOpened(new Set());
    setFocus(graded[0]?.key ?? null);
  }

  const right = marks ? graded.filter((b) => marks[b.key] === "right" && !(live && b.key in first)).length : 0;
  const perBlock = useMemo(() => {
    if (!marks) return [];
    const rows = [];
    for (const p of layout.pages) for (const b of p.blocks) {
      const keys = graded.filter((x) => x.blockId === b.block.id).map((x) => x.key);
      rows.push({ no: b.no, title: blockTitle(b.block), right: keys.filter((k) => marks[k] === "right" && !(live && k in first)).length, total: keys.length });
    }
    return rows;
  }, [marks, layout, graded, live, first]);

  const childPdf = usePdfSaver();
  const focusKind = byKey[focus]?.kind === "mark" ? "num" : byKey[focus]?.kind ?? "num";
  const kinds = useMemo(() => new Set(blanks.map((b) => b.kind)), [blanks]);
  const lockedMarks = !checked && (locked.size || wrong.size)
    ? { ...Object.fromEntries([...locked].map((k) => [k, "right"])), ...Object.fromEntries([...wrong].map((k) => [k, "wrong"])) }
    : null;


  const prizeButton = prize === "ready" && (
    <button type="button" className="mt-prize" onClick={() => {
      if (videoBonus.request({ title: "Контрольная решена — молодец!", onComplete: () => setPrize("used"), onCancel: () => setPrize("ready") })) setPrize("watching");
    }}><IconVideo />Смотреть видео</button>
  );
  const scoreCard = checked && (
    <div className="mt-score">
      <span className="mt-score-cap">{live ? "Верно с первого раза" : "Верно"}</span>
      <b className="mt-score-num">{right} <span>из {graded.length}</span></b>
      <span className="mt-score-sub">{right === graded.length ? "Без ошибок!" : `Ошибок: ${graded.length - right}`}</span>
      {prizeButton}
    </div>
  );

  return (
    <div className={`screen mt-root mt-solve${narrow ? " mt-solve--phone" : ""}${checked ? " is-checked" : ""}`} data-testid="math-tests-solve">
      <div className="screen-header mt-header">
        <button className="back-btn" onClick={requestExit} aria-label="Выйти из контрольной"><IconBack /></button>
        <div className="mt-solve-title">
          <b>{test.title || "Контрольная"}</b>
          {!checked && <span className="mt-progress"><span className="mt-progress-bar"><span style={{ width: `${graded.length ? (filled / graded.length) * 100 : 0}%` }} /></span>{narrow ? "" : "заполнено "}{filled} из {graded.length}{!narrow && live ? ` · проверка ${checkMode === "now" ? "сразу" : "после блока"}` : ""}</span>}
          {checked && <span className="mt-progress">{live ? "с первого раза" : "верно"} {right} из {graded.length}</span>}
        </div>
        {!checked && <button type="button" className="mt-solve-btn" onClick={check} disabled={filled === 0}>Проверить</button>}
        {checked && !narrow && <>
          <button type="button" className="mt-ghost-btn" disabled={childPdf.job?.status === "making"} onClick={() => (childPdf.job?.status === "ready" ? childPdf.save() : childPdf.job?.status === "saved" && childPdf.canOpen ? childPdf.open() : childPdf.make(pdfFileName(`${test.title} — решение`), () => makeTestPdf(test, { values, marks })))}>
            {childPdf.job?.status === "making" ? "Готовлю PDF…" : childPdf.job?.status === "ready" ? "Сохранить PDF" : childPdf.job?.status === "saved" && childPdf.canOpen ? "Открыть PDF" : "PDF с решением"}
          </button>
          <button type="button" className="mt-ghost-btn" onClick={restart}>Решать заново</button>
          {right < graded.length && <button type="button" className="mt-solve-btn" onClick={fixErrors}>Исправить ошибки</button>}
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
                onFocusBlank={checked ? undefined : (k) => { if (!locked.has(k)) setFocus(k); }}
                onToggleCross={checked ? undefined : toggleCross}
              />
            </div>
          ))}
        </div>
        {checked && !narrow && (
          <aside className="mt-result-side">
            {scoreCard}
            <div className="mt-result-blocks">
              <b>По заданиям</b>
              {perBlock.map((r) => (
                <div key={r.no} className="mt-result-row">
                  <span>{r.no}. {r.title}</span>
                  <b className={r.right === r.total ? "is-ok" : "is-bad"}>{r.right} из {r.total}</b>
                </div>
              ))}
            </div>
            <p className="mt-muted">Зелёная клетка — верно. Красная клетка и красная точка слева — ошибка. «Исправить ошибки» откроет только неверные клетки.</p>
          </aside>
        )}
      </div>

      {asking && (
        <div className="mt-modal" role="dialog" aria-modal="true" aria-label="Выйти из контрольной?">
          <div className="mt-modal-card mt-exit-card">
            <h2>Выйти из контрольной?</h2>
            <p>Всё, что написано, сохранится — потом можно продолжить с этого места.</p>
            <button type="button" className="mt-solve-btn mt-exit-stay" onClick={() => setAsking(false)}>Решать дальше</button>
            <button type="button" className="mt-ghost-btn mt-exit-leave" onClick={() => { setAsking(false); onBack(); }}>Выйти</button>
            {/* no «Сбросить» here (owner, 2026-12-06): the child pressed it by chance at the end of a sheet and lost it
                all; a sheet is dropped only by the adult, on the list, and can be brought back */}
          </div>
        </div>
      )}
      {!checked && <Numpad kind={focusKind} kinds={kinds} onDigit={typeDigit} onSign={typeSign} onErase={erase} onNext={goNext} />}
      {checked && narrow && (
        <div className="mt-phone-actions">
          <button type="button" className="mt-ghost-btn" onClick={restart}>Заново</button>
          {right < graded.length && <button type="button" className="mt-solve-btn" onClick={fixErrors}>Исправить ошибки</button>}
        </div>
      )}
      {videoBonus.modal}
    </div>
  );
}
