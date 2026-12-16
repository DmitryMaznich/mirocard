// «Задачи» (word_problems): the solving screen. Mechanics agreed with the owner — docs/word-problems-review.md.
// Deck 0.9.0 (2026-12-15): «тетрадь и наклейка» — the design accepted on docs/mockups/word-problems-sticker-2026-12-15/nunito.html.
// A notebook grid (cell C: 32px on a tablet, ≈16px on a phone), the picture is a sticker on it, all text is Nunito of one
// size and one weight standing on the grid lines (a line = 2 cells, a capital = 1 cell), the example fills cells 2 × 3.
// The picture and the problem stand on the same place while reading and solving (landscape: the left half; portrait and
// phone: the top); «Решить задачу» and then the solution («Решение:» on every screen) appear on the free place. Every block's size and gap is a whole
// number of cells, so the flow of blocks stays on the grid.
// The question hangs in a bubble over the cell being filled; «Стало больше или меньше?» with the pill stands on the
// keypad's place. No red, no shaking: a wrong number greys for a moment, a wrong half of the pill greys,
// a wrong answer plays «стало» and numbers the items one by one.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { kindOf, stepOf } from "./engine.js";
import { ITEMS, SCENES, bubblesOf, plural, questionOf, storyLines } from "./scenes.js";
import { playScene, scenePictures, sceneSVG } from "./sceneSvg.js";
import "./wordProblems.css";

const cx = (...names) => names.filter(Boolean).map(n => `wq-${n}`).join(" ");
const ERASE = <svg viewBox="0 0 32 32"><path d="M11 7 H27 a2 2 0 0 1 2 2 V23 a2 2 0 0 1 -2 2 H11 L3 16Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /><path d="M15 12 L22 20 M22 12 L15 20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>;
const KEYS = ["1", "2", "3", "4", "5", "erase", "6", "7", "8", "9", "0"];
const WIDE = 820; // px of the renderer's own width: two columns (landscape tablet) from here
const PORT = 600; // narrower than WIDE but from here: a portrait tablet — one column, tablet cells
// The grid of each layout: cells across, the largest cell, and the rows the whole screen needs for a problem of
// `story` rows (2 a line) — the cell shrinks so that the problem and the solution fit without scrolling. The lines of
// the problem break the same way at any cell (the text and its width both scale with the cell).
// landscape: the sticker 10 rows, the problem; the right half ≈ 21 rows; portrait: the sticker 9, the problem, the solution
// 17 (heading, example, answer, keys); phone: the sticker 13, the problem, the solution 18 (taller keys)
// `more`: rows of a second line of the solution («как изменилось»: the equation, then x).
const GRID = {
  land: { cols: 40, max: 32, rows: (story, more) => Math.max(22 + more, 11 + story + 1) },
  port: { cols: 25, max: 32, rows: (story, more) => 10 + story + 18 + more },
  ph: { cols: 24, max: 18, rows: (story, more) => 14 + story + 21 + more },
};
const layoutOf = w => w >= WIDE ? "land" : w >= PORT ? "port" : "ph";
function gridOf(w, h, layout, story, more = 0) {
  const g = GRID[layout];
  const c = Math.max(12, Math.min(g.max, Math.floor(w / g.cols) || g.max, h ? Math.floor(h / g.rows(story, more)) : Infinity));
  return { c, rows: h ? Math.floor(h / c) : 0, x0: Math.max(0, Math.floor((Math.floor(w / c) - g.cols) / 2)) };
}
// Letters on the lines (as on the mockup): a capital is one cell, the baseline sits on the line under the 2-cell row;
// the example's digits are ≈ 1.9 cells tall with the baseline 2.5 cells down the 3-cell row. The baselines are measured
// in the page itself (a zero-size inline-block stands on the baseline).
function capRatio() {
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return 0.72;
  const ctx = document.createElement("canvas").getContext?.("2d");
  if (!ctx) return 0.72;
  ctx.font = "100px Nunito";
  return ctx.measureText("Н").actualBoundingBoxAscent / 100 || 0.72;
}
function baselineOf(host, fontSize, lineHeight) {
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;font:400 ${fontSize}px Nunito,sans-serif;line-height:${lineHeight}px;white-space:nowrap`;
  probe.innerHTML = '<i style="display:inline-block;width:0;height:0"></i>Ну4';
  host.append(probe);
  const y = probe.firstChild.offsetTop;
  probe.remove();
  return y;
}
function typeMetrics(host, c) {
  const cap = capRatio();
  const fs = Math.floor(c / cap), efs = Math.round(c * 1.9 / cap);
  const base = baselineOf(host, fs, 2 * c), ebase = baselineOf(host, efs, efs);
  return { "--fs": `${fs}px`, "--shift": `${base ? 2 * c - 1 - base : Math.round(c - 1 - 0.33 * fs)}px`,
    "--bf": `${Math.max(16, Math.round(fs * 0.72))}px`, "--efs": `${efs}px`,
    "--eshift": `${ebase ? 2.5 * c - ebase : Math.round(2.5 * c - 0.83 * efs)}px` };
}

/* Pictures of the task's scene as URLs (blob: from the installed deck). */
function useScenePictures(scene, topicId, loadTopicFileUrl) {
  const [urls, setUrls] = useState(null);
  useEffect(() => {
    let live = true;
    const owned = [];
    const names = scenePictures(scene);
    Promise.all(names.map(async name => {
      const url = await loadTopicFileUrl?.(topicId, `media/scenes/${name}.webp`).catch(() => null);
      if (url?.startsWith("blob:")) { if (live) owned.push(url); else URL.revokeObjectURL(url); }
      return [name, url];
    })).then(pairs => { if (live) setUrls(Object.fromEntries(pairs)); });
    return () => { live = false; owned.forEach(url => URL.revokeObjectURL(url)); };
  }, [scene, topicId, loadTopicFileUrl]);
  return urls;
}

// «меньше | больше» — a pill of two halves, tapped (owner 2026-12-11: no slider), inside the bubble over the sign (0.6.0).
// A wrong half greys for a moment; on step 1 the right one is outlined after that.
function Pill({ pos, hint, onChoose }) {
  return (
    <span className={cx("pill")} role="group" aria-label="Стало больше или меньше?">
      {[["down", "меньше"], ["up", "больше"]].map(([dir, word]) => (
        <button type="button" key={dir} data-dir={dir} onClick={() => onChoose(dir)}
          className={cx("half", dir === "down" ? "dn" : "up", pos === dir && "nope", hint === dir && "hint")}>{word}</button>
      ))}
    </span>
  );
}

const fresh = () => ({ v: {}, active: "a", used: {}, here: null, nope: null, hint: null, pos: null, signHint: null, arrive: false,
  solved: false, wrongK: null, wordStage: false, wordMiss: 0, nopeWord: null, wordHint: null, nopeWhat: null, whatHint: null });

// `demo`: a still frame for the setup screen's preview — the text without the picture, the solution, the keys row.
// The frame is the moment the settings differ most: «было» taken from the text; with the circle it is already moved,
// and the sign has either come by itself (s1, «сколько взяла?» next) or waits for the «+ −» keys (s2–s4).
// Nothing reacts to taps; remount with a new key when the settings change.
// a number never stands alone at the start of a line: it is glued to the word after it («2 печенья»)
const glue = parts => parts.reduce((out, part) => {
  const prev = out[out.length - 1];
  if (typeof part === "string" && prev && typeof prev !== "string" && prev.after === undefined) {
    const m = part.match(/^(\s*\S+)([\s\S]*)$/);
    out[out.length - 1] = { ...prev, after: m ? m[1] : part };
    if (m && m[2]) out.push(m[2]);
  } else out.push(part);
  return out;
}, []);
// a one-letter word («у», «в», «и», «с») never ends a line: it is glued to the next word; a number of the text is glued to
// the word before it too («Осталось 4 утки» never breaks before «4»)
const nbsp = text => text.replace(/(^|[\s\u00a0])([А-Яа-яЁё])\s(?=\S)/g, "$1$2\u00a0").replace(/(^|[\s\u00a0])([А-Яа-яЁё])\s(?=\S)/g, "$1$2\u00a0");
const dirOf = op => op === "+" ? "up" : "down";
// The sign of the example: «сколько всего» is always «+», otherwise it follows the story. «Как изменилось» and «Сколько
// было» are solved in two actions (owner 2026-12-16): the story as an equation with x (4 + x = 7, x − 2 = 4), then x is
// found (x = 7 − 4, x = 4 + 2). The sign of the x line is always the child's (owner: it can be «+» or «−»).
const signOf = (kind, op) => kind === "total" ? "+" : op;
// what stands in the example by itself: only «+» of «сколько всего» on step 1
const presetFor = (kind, step) => kind === "total" && step === 1 ? { sign: "+" } : {};
const freshFor = (kind, step, order) => { const v = presetFor(kind, step); return { ...fresh(), v, active: order.find(k => !v[k]) }; };
const demoState = (task, step, kind) => kind === "total"
  ? { ...fresh(), v: { a: String(task.a), ...(step === 1 && { sign: "+" }) }, used: { a: true }, active: step === 1 ? "b" : "sign" }
  : kind === "start"
  ? { ...fresh(), v: { ...(step <= 2 && { dir: dirOf(task.op) }), ...(step === 1 && { sign: task.op }) }, active: step === 1 ? "b" : "sign" }
  : step === 1
  ? { ...fresh(), v: { a: String(task.a), dir: dirOf(task.op), sign: task.op }, used: { a: true }, active: kind === "delta" ? "c" : "b" }
  : { ...fresh(), v: { a: String(task.a), ...(step === 2 && { dir: dirOf(task.op) }) }, used: { a: true }, active: "sign" };

export default function WordProblemsRenderer({ task, topicId, loadTopicFileUrl, interactionDisabled, onCorrect, onStreakReset, onAdvance, demo = false }) {
  const legacy = stepOf(task.type);
  const step = Math.min(4, task.step ?? legacy);
  const word = task.word ?? legacy === 5;
  const S = SCENES[task.scene], I = ITEMS[S.item];
  // the kind of problem (engine.js): result a ± b = □, total a + b = □ («сколько всего»), delta («как изменилось»):
  // a ± x = c, then x = big − small = □; start («сколько было»): x ± b = c, then x = c ∓ b = □
  const kind = task.kind ?? kindOf(task.type);
  const c = task.op === "+" ? task.a + task.b : task.a - task.b;
  // two actions («как изменилось», «сколько было», owner 2026-12-16): first «? — сколько …» — what we look for, the child
  // picks the word on buttons (было / прилетело / стало); then the story as an equation with «?» for the unknown (not x:
  // the child does not know Latin letters yet), then «?» is found
  const two = kind === "delta" || kind === "start";
  const changeWord = S.lbl(task.op).replace(/^Сколько\s+/, "").replace(/\?$/, "");
  const whatWords = two ? ["было", changeWord, task.op === "+" ? "стало" : "осталось"] : [];
  const whatRight = kind === "start" ? "было" : changeWord;
  // the right content of every field of the example (lines: LINES)
  const want0 = kind === "delta"
    ? { a: String(task.a), sign: task.op, c: String(c), p: String(Math.max(task.a, c)), sign2: "−", q: String(Math.min(task.a, c)), ans: String(task.b) }
    : kind === "start"
    ? { sign: task.op, b: String(task.b), c: String(c), p: String(c), sign2: task.op === "+" ? "−" : "+", q: String(task.b), ans: String(task.a) }
    : { a: String(task.a), sign: signOf(kind, task.op), b: String(task.b), ans: String(c) };
  const want = two ? { what: whatRight, ...want0 } : want0;
  const NUMS = Object.keys(want).filter(k => !k.startsWith("sign") && k !== "what");
  const xLine = ["x", "eq", "p", "sign2", "q", "eq", "ans"];
  const LINES = kind === "delta" ? [["a", "sign", "x", "eq", "c"], xLine] : kind === "start" ? [["x", "sign", "b", "eq", "c"], xLine] : [["a", "sign", "b", "eq", "ans"]];
  const target = "ans"; // the cell of the answer: checked on «Проверить», not digit by digit
  const answer = Number(want.ans);
  const order = kind === "total" ? (step === 1 ? ["a", "b", "ans"] : ["a", "sign", "b", "ans"])
    : kind === "delta" ? ["what", ...(step <= 2 ? ["a", "dir", "sign"] : ["a", "sign"]), "c", "p", "sign2", "q", "ans"]
    : kind === "start" ? ["what", ...(step <= 2 ? ["dir", "sign"] : ["sign"]), "b", "c", "p", "sign2", "q", "ans"]
    : step <= 2 ? ["a", "dir", "sign", "b", "ans"] : ["a", "sign", "b", "ans"];
  const withWhat = d => two ? { ...d, v: { what: whatRight, ...d.v } } : d;
  const [st, setSt] = useState(() => demo ? withWhat(demoState(task, step, kind)) : freshFor(kind, step, order));
  // «сколько было»: the picture stands as «стало» — «было» would show the answer; «ещё раз» is not there
  const [phase, setPhase] = useState(kind === "start" ? "after" : "before");
  // first the child only reads the problem (owner 2026-12-14): «Задача», the text and the picture, one button «Решить задачу»
  const [reading, setReading] = useState(!demo);
  const [counting, setCounting] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const layout = layoutOf(box.w); // "land" | "port" | "ph"
  const [story, setStory] = useState(8); // rows of the problem's text («Задача», 2–3 lines, the question)
  const grid = gridOf(box.w, demo ? 0 : box.h, layout, story, two ? 6 : 0);
  const [type, setType] = useState(null); // CSS lengths of the letters on the grid (typeMetrics)
  const root = useRef(null), sceneBox = useRef(null), timers = useRef([]);
  const urls = useScenePictures(task.scene, topicId, loadTopicFileUrl);
  const lines = useMemo(() => storyLines({ ...task, kind, step, extra: task.extra ?? legacy >= 3 }), [task, kind, step, legacy]);
  // one object for the same picture: React 19 rewrites innerHTML whenever the dangerouslySetInnerHTML object changes,
  // which would redraw the scene (items back to «было») on every keypress
  const svg = useMemo(() => ({ __html: urls ? sceneSVG({ ...task, kind }, urls) : "" }), [task, kind, urls]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useLayoutEffect(() => {
    const el = root.current; if (!el) return undefined;
    const measure = () => setBox(prev => prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  // the letters' size and baselines for this cell, again once Nunito has loaded
  useLayoutEffect(() => {
    const el = root.current; if (!el) return undefined;
    let live = true;
    setType(typeMetrics(el, grid.c));
    document.fonts?.load?.("20px Nunito", "Ира4")?.then(() => { if (live && root.current) setType(typeMetrics(root.current, grid.c)); }).catch(() => {});
    return () => { live = false; };
  }, [grid.c]);
  // the problem's height in rows; it only grows for one problem, so the cell can't swing between two sizes
  const textBox = useRef(null);
  useLayoutEffect(() => {
    const t = textBox.current;
    if (!t || !type || !t.offsetHeight) return;
    const rows = Math.round(t.offsetHeight / grid.c);
    if (rows > story) setStory(rows);
  }, [type, grid.c, lines, story]);
  // items follow the phase; «ещё раз» goes back to «было» and plays again
  useEffect(() => { playScene(sceneBox.current, phase); }, [phase, svg]);
  // the scene node can be re-created (phone ↔ tablet layout, a re-render of the session):
  // a new node starts drawn as «было», so put it straight into the current phase, before paint
  const phaseNow = useRef(phase); phaseNow.current = phase;
  const sceneRef = node => { if (node && node !== sceneBox.current) playScene(node, phaseNow.current); sceneBox.current = node; };
  // phone: keep the current step (or the answer) in view inside the scroll area, without moving the page
  useEffect(() => {
    const R = root.current, sc = R?.querySelector(".wq-paper");
    if (!sc) return;
    const t = st.solved || st.wordStage ? R.querySelector(".wq-ans") : R.querySelector(".wq-bub") || R.querySelector(".wq-ex .wq-fld.wq-on");
    if (!t) return;
    const sr = sc.getBoundingClientRect(), tr = t.getBoundingClientRect();
    const below = tr.bottom - sr.bottom + 8, above = sr.top - tr.top + 8;
    const dy = below > 0 ? below : above > 0 ? -above : 0;
    if (dy) sc.scrollBy?.({ top: dy, behavior: "smooth" });
  }, [st, layout]);

  const set = patch => setSt(prev => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }));
  const nextOf = v => order.find(k => !v[k]) || target;
  const playAfter = () => requestAnimationFrame(() => requestAnimationFrame(() => setPhase("after")));
  const locked = demo || interactionDisabled || st.solved;

  function chooseDir(dir) {
    if (locked || st.v.dir) return;
    if ((task.op === "+") !== (dir === "up")) { // the half greys for a moment; on step 1 the right half is outlined
      set({ pos: dir });
      later(() => set({ pos: null, hint: step === 1 ? (task.op === "+" ? "up" : "down") : null }), 700);
      return;
    }
    const v = { ...st.v, dir };
    if (step === 1) { v.sign = task.op; later(() => set({ arrive: false }), 800); }
    set({ v, hint: null, pos: null, arrive: step === 1, active: nextOf(v) });
  }
  function pressSign(s) {
    const k = st.active;
    if (locked || !k?.startsWith("sign")) return;
    if (step <= 3 && s !== want[k]) { set({ signHint: want[k] }); return; }
    const v = { ...st.v, [k]: s };
    set({ v, signHint: null, active: nextOf(v) });
  }
  // The numbers of the problem are typed on the keypad, as the answer is (owner 2026-12-10: tapping them in the text
  // confused the child). Steps 1–3 check each digit at once: right — next field; a wrong number greys for a moment,
  // empties, and the right number lights up in the text. Step 4 checks everything on «Проверить».
  const textNums = useMemo(() => lines.flat().filter(part => typeof part !== "string"), [lines]);
  // the number of the text a field takes: its own mark (a, b, c) or, in the x line, the same number again
  const tokOf = k => textNums.find(n => n.tok === k)?.tok ?? textNums.find(n => n.tok !== "x" && String(n.value) === want[k])?.tok ?? k;
  function digit(d) {
    const k = st.active;
    if (locked || st.wrongK || !NUMS.includes(k)) return;
    const cur = st.v[k] || "";
    const val = d === "erase" ? "" : (cur.length >= 2 ? "" : cur) + d;
    if (k === target || d === "erase") { set({ v: { ...st.v, [k]: val } }); return; }
    if (step >= 4) { // advance unless a longer number of the text starts with what is typed («1» → «10»)
      const v = { ...st.v, [k]: val };
      const longer = textNums.some(n => String(n.value).length > val.length && String(n.value).startsWith(val));
      set({ v, active: longer ? k : nextOf(v) });
      return;
    }
    if (val === want[k]) {
      const v = { ...st.v, [k]: val };
      set({ v, used: { ...st.used, [tokOf(k)]: true }, active: nextOf(v), here: null, nope: null });
      return;
    }
    if (want[k].startsWith(val)) { set({ v: { ...st.v, [k]: val } }); return; }
    const hit = textNums.find(n => String(n.value) === val);
    set({ v: { ...st.v, [k]: val }, wrongK: k, nope: hit && hit.tok !== tokOf(k) ? hit.tok : null, here: tokOf(k) });
    later(() => set(prev => ({ v: { ...prev.v, [k]: "" }, wrongK: null, nope: null })), 700);
  }
  function focusField(k) {
    if (locked || st.wordStage || k === "dir" || k === "x" || (k === "sign" && step === 1)) return;
    set({ active: k, here: null });
  }
  function solve() {
    set({ solved: true });
    setCounting(false);
    if (phase !== "after") playAfter();
    onCorrect?.(task.conceptId, task.cardId);
  }
  function check() {
    if (locked || st.wordStage || !st.v[target]) return;
    const wrong = Object.keys(want).filter(k => st.v[k] !== want[k]);
    if (!wrong.length) {
      if (word) { // the example is right — now the word of the answer
        set({ wordStage: true, active: "word" });
        setCounting(false);
        if (phase !== "after") playAfter();
        return;
      }
      solve();
      return;
    }
    onStreakReset?.(task.conceptId, task.cardId);
    const v = { ...st.v }, used = { ...st.used };
    wrong.forEach(k => { v[k] = ""; if (k !== target && NUMS.includes(k)) delete used[tokOf(k)]; });
    set({ v, used, active: wrong[0] });
    if (wrong.length === 1 && wrong[0] === target) { // the screen shows how: the change plays, the items are counted
      setCounting(true);
      if (phase !== "after") playAfter();
    }
  }
  const words = [...new Set(I.unit)];
  const rightWord = plural(answer, I.unit);
  function pickWord(w) {
    if (interactionDisabled || st.solved || st.active !== "word") return;
    if (w !== rightWord) {
      const miss = st.wordMiss + 1;
      set({ wordMiss: miss, nopeWord: w, wordHint: miss >= 2 ? rightWord : st.wordHint });
      later(() => set({ nopeWord: null }), 700);
      return;
    }
    set({ v: { ...st.v, word: w } });
    solve();
  }
  function pickWhat(w) {
    if (locked || st.active !== "what") return;
    if (w !== whatRight) { // greys for a moment; on steps 1–3 the right word is outlined
      set({ nopeWhat: w, whatHint: step <= 3 ? whatRight : null });
      later(() => set({ nopeWhat: null }), 700);
      return;
    }
    const v = { ...st.v, what: w };
    set({ v, whatHint: null, active: nextOf(v) });
  }
  function again() {
    setCounting(false);
    setPhase("before");
    playAfter();
  }

  const fld = k => {
    const v = st.v[k] || "";
    const on = !st.solved && !st.wordStage && (st.active === k || (k === "sign" && st.active === "dir"));
    return (
      <button type="button" key={k} data-k={k} aria-label={k}
        className={cx("fld", on && "on", !!v && "set", k === "sign" && st.arrive && "arrive", st.wrongK === k && "nope")}
        onClick={() => focusField(k)}><span>{v}</span></button>
    );
  };
  // One example in the grid's cells (2 × 3 each, 3 wide for a two-digit number of this task — known before the input, so
  // nothing moves): a dashed slot for each number and the sign, «=» in its own cell, a typed number stands like a written one.
  // A bubble with the question hangs over the cell being filled and moves on with the input. Step 4: no bubble.
  const bubbleText = !demo && step <= 3 && !st.solved && !st.wordStage && bubblesOf({ ...task, kind })[st.active];
  const bubbleAt = st.active === "dir" ? "sign" : st.active;
  const exRef = useRef(null), bubRef = useRef(null);
  // the bubble over its cell; it never leaves the screen (half a cell from the edge) — the tail stays over the cell
  useLayoutEffect(() => {
    const ex = exRef.current, b = bubRef.current, R = root.current;
    if (!ex || !b || !R) return;
    const cell = ex.querySelector(`[data-cell="${bubbleAt}"]`);
    if (!cell) return;
    const k = ex.offsetWidth ? ex.getBoundingClientRect().width / ex.offsetWidth : 1; // the setup preview is scaled
    const exLeft = (ex.getBoundingClientRect().left - R.getBoundingClientRect().left) / k;
    const cxm = cell.offsetLeft + cell.offsetWidth / 2, w = b.offsetWidth, m = grid.c / 2;
    const left = Math.max(m - exLeft, Math.min(cxm - w / 2, R.clientWidth - m - exLeft - w));
    b.style.left = `${left}px`;
    b.style.setProperty("--wq-tail", `${cxm - left}px`);
  }, [bubbleText, bubbleAt, layout, grid.c, type]);

  const wideCell = k => NUMS.includes(k) && want[k].length > 1;
  // a fixed sign of the line («=», x) stands like a written one
  const fixed = text => <span className={cx("eqs")}><span>{text}</span></span>;
  const line = LINES.map((keys, n) => {
    const here = keys.includes(bubbleAt);
    return (
      <div key={n} ref={here ? exRef : undefined} className={cx("ex")}>
        {keys.map((k, i) => <span key={i} className={cx("c", k !== "eq" && k !== "x" && "slot", wideCell(k) && "c3")} data-cell={k}>
          {k === "eq" ? fixed("=") : k === "x" ? fixed("?") : fld(k)}</span>)}
        {here && bubbleText && <div ref={bubRef} className={cx("bub")}>{bubbleText}</div>}
      </div>
    );
  });

  const sceneEl = (
    <div className={cx("sticker")}>
      <div className={cx("wp-scene", phase === "after" && "after", counting && "count")}>
        <div ref={sceneRef} dangerouslySetInnerHTML={svg} />
        {kind !== "total" && kind !== "start" && <button type="button" className={cx("again")} onClick={again}>↻ ещё раз</button>}
      </div>
    </div>
  );
  // «Задача», the text running on (one paragraph, the sentences are spans) and the question on its own line
  const textEl = (
    <div ref={textBox} className={cx("txt", "wp-text")}>
      <p className={cx("wp-h")}>Задача</p>
      <p>{lines.map((parts, i) => (
        <span key={i} className={cx("ln")}>{i ? " " : ""}{glue(parts).map((part, j, all) => typeof part === "string" ? nbsp(j + 1 < all.length ? part.replace(/\s+$/, "\u00a0") : part) : (
          <span key={j} className={cx("nw")}><b data-tok={part.tok}
            className={cx("tok", st.used[part.tok] && "used", st.here === part.tok && "here", st.nope === part.tok && "nope")}>{part.value}</b>{part.after && nbsp(part.after)}</span>
        ))}</span>
      ))}</p>
      <p className={cx("wp-q")}>{nbsp(questionOf({ ...task, kind }))}</p>
    </div>
  );
  const sol = (
    <div className={cx("wp-sol", st.solved && "win", st.wordStage && !st.solved && "word")}>
      <div className={cx("txt", "sol-h")}><p className={cx("wp-h")}>Решение:</p></div>
      {two && <div className={cx("txt", "what")}><p>? — сколько <span className={cx("wslot", st.active === "what" && "on")}>{st.v.what ?? ""}</span></p></div>}
      {line}
      <div className={cx("txt", "ans")}>
        <p><span className={cx("wp-h")}>Ответ:</span> <span className={cx("ans-v")}>{answer}{" "}{word
          ? <span className={cx("wslot", st.active === "word" && !st.solved && "on")}>{st.v.word ? `${st.v.word}.` : ""}</span>
          : `${rightWord}.`}</span></p>
      </div>
    </div>
  );
  const a = st.active;
  const pad = (
    <div className={cx("wp-pad")} onClick={e => e.stopPropagation()}>
      {!st.solved && a === "dir" ? (
        <div className={cx("ask")}>
          <div className={cx("txt", "ask-t")}><p>Стало больше или меньше?</p></div>
          <Pill pos={st.pos} hint={st.hint} onChoose={chooseDir} />
        </div>
      ) : st.solved ? <button type="button" className={cx("go")} disabled={interactionDisabled} onClick={() => onAdvance?.()}>Дальше</button>
        : a === "what" ? <div className={cx("ask")}>
          <div className={cx("txt", "ask-t")}><p>Что ищем?</p></div>
          <div className={cx("words")}>{whatWords.map(w => (
            <button type="button" key={w} data-what={w} onClick={() => pickWhat(w)}
              className={cx("key", "word", st.nopeWhat === w && "nope", st.whatHint === w && "hint")}>{w}</button>))}</div>
        </div>
        : a === "word" ? <div className={cx("words")}>{words.map(w => (
          <button type="button" key={w} data-word={w} onClick={() => pickWord(w)}
            className={cx("key", "word", st.nopeWord === w && "nope", st.wordHint === w && "hint")}>{w}</button>))}</div>
        : a?.startsWith("sign") ? <div className={cx("signs")}>{["+", "−"].map(s => (
          <button type="button" key={s} data-sign={s} onClick={() => pressSign(s)} className={cx("key", "sign", st.signHint === s && "hint")}>{s}</button>))}</div>
        : <div className={cx("digits", a === "dir" && "wait")}>
          {KEYS.map(d => d === "erase"
            ? <button type="button" key={d} aria-label="Стереть" className={cx("key", "erase")} onClick={() => digit("erase")}>{ERASE}</button>
            : <button type="button" key={d} data-digit={d} className={cx("key")} onClick={() => digit(d)}>{d}</button>)}
          {(a === target || step >= 4) && <button type="button" className={cx("go")} disabled={!st.v[target] || interactionDisabled} onClick={check}>Проверить</button>}
        </div>}
    </div>
  );
  // The picture and the problem are the same nodes in both states (nothing moves, the scene is not redrawn);
  // the right part / the part below holds «Решить задачу» first, then the solution and the keys.
  const vars = { "--c": `${grid.c}px`, "--rows": grid.rows, "--x0": grid.x0, ...type };
  return (
    <div ref={root} style={vars} data-step={step} aria-hidden={demo || undefined}
      className={cx("wp", layout, demo && "demo", reading && "reading", !type && "unset")}>
      <div className={cx("paper")}>
        <div className={cx("sheet")}>
          <div className={cx("left")}>{sceneEl}{textEl}</div>
          <div className={cx("right")}>
            {reading
              ? <button type="button" className={cx("go", "read-go")} disabled={interactionDisabled} onClick={() => setReading(false)}>Решить задачу</button>
              : <div className={cx("solving")}>{sol}{pad}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
