// «Задачи» (word_problems): the solving screen. Mechanics agreed with the owner — docs/word-problems-review.md.
// Deck 0.6.0 (2026-12-11): picture (2 : 1) → text → «Решение:» → one big example on an even grid → «Ответ:» a line below;
// the question hangs in a bubble over the cell being filled («Сколько было?», «Стало больше или меньше?» with the pill,
// «Сколько взяла?», «Сколько осталось?»), the cell blinks violet 4 times. Mockup docs/mockups/word-problems-hints-2026-12-11/.
// Before solving the child only reads: «Задача», the text with the picture and «Решить задачу» (0.7.0, owner 2026-12-14);
// «Стало больше или меньше?» with the pill stands on the keypad's place, the sign's cell is lit without a bubble.
// Numbers are typed on the keypad. No red, no shaking: a wrong number greys for a moment, a wrong half of the pill greys,
// a wrong answer plays «стало» and numbers the items one by one.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { stepOf } from "./engine.js";
import { ITEMS, SCENES, plural, storyLines } from "./scenes.js";
import { playScene, scenePictures, sceneSVG } from "./sceneSvg.js";
import "./wordProblems.css";

const cx = (...names) => names.filter(Boolean).map(n => `wq-${n}`).join(" ");
const ERASE = <svg viewBox="0 0 32 32"><path d="M11 7 H27 a2 2 0 0 1 2 2 V23 a2 2 0 0 1 -2 2 H11 L3 16Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /><path d="M15 12 L22 20 M22 12 L15 20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>;
const KEYS = ["1", "2", "3", "4", "5", "erase", "6", "7", "8", "9", "0"];
const WIDE = 820; // px of the renderer's own width: two columns (tablet) from here
const PORT = 600; // narrower than WIDE but from here: a portrait tablet — tablet sizes, one column, text beside the picture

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
  solved: false, wrongK: null, wordStage: false, wordMiss: 0, nopeWord: null, wordHint: null });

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
const dirOf = op => op === "+" ? "up" : "down";
const demoState = (task, step) => step === 1
  ? { ...fresh(), v: { a: String(task.a), dir: dirOf(task.op), sign: task.op }, used: { a: true }, active: "b" }
  : { ...fresh(), v: { a: String(task.a), ...(step === 2 && { dir: dirOf(task.op) }) }, used: { a: true }, active: "sign" };

export default function WordProblemsRenderer({ task, topicId, loadTopicFileUrl, interactionDisabled, onCorrect, onStreakReset, onAdvance, demo = false }) {
  const legacy = stepOf(task.type);
  const step = Math.min(4, task.step ?? legacy);
  const word = task.word ?? legacy === 5;
  const S = SCENES[task.scene], I = ITEMS[S.item];
  const answer = task.op === "+" ? task.a + task.b : task.a - task.b;
  const order = step <= 2 ? ["a", "dir", "sign", "b", "ans"] : ["a", "sign", "b", "ans"];
  const [st, setSt] = useState(() => demo ? demoState(task, step) : fresh());
  const [phase, setPhase] = useState("before");
  // first the child only reads the problem (owner 2026-12-14): «Задача», the text and the picture, one button «Решить задачу»
  const [reading, setReading] = useState(!demo);
  const [counting, setCounting] = useState(false);
  const [layout, setLayout] = useState("ph"); // "tab" | "port" | "ph"
  const wide = layout === "tab";
  const root = useRef(null), sceneBox = useRef(null), timers = useRef([]);
  const urls = useScenePictures(task.scene, topicId, loadTopicFileUrl);
  const lines = useMemo(() => storyLines({ ...task, step, extra: task.extra ?? legacy >= 3 }), [task, step, legacy]);
  const svg = useMemo(() => urls ? sceneSVG(task, urls) : "", [task, urls]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useLayoutEffect(() => {
    const el = root.current; if (!el) return undefined;
    const measure = () => setLayout(el.clientWidth >= WIDE ? "tab" : el.clientWidth >= PORT ? "port" : "ph");
    measure();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  // items follow the phase; «ещё раз» goes back to «было» and plays again
  useEffect(() => { playScene(sceneBox.current, phase); }, [phase, svg]);
  // the scene node can be re-created (phone ↔ tablet layout, a re-render of the session):
  // a new node starts drawn as «было», so put it straight into the current phase, before paint
  const phaseNow = useRef(phase); phaseNow.current = phase;
  const sceneRef = node => { if (node && node !== sceneBox.current) playScene(node, phaseNow.current); sceneBox.current = node; };
  // phone: keep the current step (or the answer) in view inside the scroll area, without moving the page
  useEffect(() => {
    const R = root.current, sc = R?.querySelector(".wq-wp-scroll");
    if (!sc) return;
    const t = st.solved || st.wordStage ? R.querySelector(".wq-ans") : R.querySelector(".wq-bub") || R.querySelector(".wq-ex .wq-fld.wq-on");
    if (!t) return;
    const sr = sc.getBoundingClientRect(), tr = t.getBoundingClientRect();
    const below = tr.bottom - sr.bottom + 8, above = sr.top - tr.top + 8;
    const dy = below > 0 ? below : above > 0 ? -above : 0;
    if (dy) sc.scrollBy?.({ top: dy, behavior: "smooth" });
  }, [st, layout]);

  const set = patch => setSt(prev => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }));
  const nextOf = v => order.find(k => !v[k]) || "ans";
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
    if (locked || st.active !== "sign") return;
    if (step <= 3 && s !== task.op) { set({ signHint: task.op }); return; }
    const v = { ...st.v, sign: s };
    set({ v, signHint: null, active: nextOf(v) });
  }
  // The numbers of the problem are typed on the keypad, as the answer is (owner 2026-12-10: tapping them in the text
  // confused the child). Steps 1–3 check each digit at once: right — next field; a wrong number greys for a moment,
  // empties, and the right number lights up in the text. Step 4 checks everything on «Проверить».
  const textNums = useMemo(() => lines.flat().filter(part => typeof part !== "string"), [lines]);
  function digit(d) {
    const k = st.active;
    if (locked || st.wrongK || !["a", "b", "ans"].includes(k)) return;
    const cur = st.v[k] || "";
    const val = d === "erase" ? "" : (cur.length >= 2 ? "" : cur) + d;
    if (k === "ans" || d === "erase") { set({ v: { ...st.v, [k]: val } }); return; }
    if (step >= 4) { // advance unless a longer number of the text starts with what is typed («1» → «10»)
      const v = { ...st.v, [k]: val };
      const longer = textNums.some(n => String(n.value).length > val.length && String(n.value).startsWith(val));
      set({ v, active: longer ? k : nextOf(v) });
      return;
    }
    const want = String(task[k]);
    if (val === want) {
      const v = { ...st.v, [k]: val };
      set({ v, used: { ...st.used, [k]: true }, active: nextOf(v), here: null, nope: null });
      return;
    }
    if (want.startsWith(val)) { set({ v: { ...st.v, [k]: val } }); return; }
    const hit = textNums.find(n => String(n.value) === val);
    set({ v: { ...st.v, [k]: val }, wrongK: k, nope: hit ? hit.tok : null, here: k });
    later(() => set(prev => ({ v: { ...prev.v, [k]: "" }, wrongK: null, nope: null })), 700);
  }
  function focusField(k) {
    if (locked || st.wordStage || k === "dir" || (k === "sign" && step === 1)) return;
    set({ active: k, here: null });
  }
  function solve() {
    set({ solved: true });
    setCounting(false);
    if (phase !== "after") playAfter();
    onCorrect?.(task.conceptId, task.cardId);
  }
  function check() {
    if (locked || st.wordStage || !st.v.ans) return;
    const want = { a: String(task.a), sign: task.op, b: String(task.b), ans: String(answer) };
    const wrong = ["a", "sign", "b", "ans"].filter(k => st.v[k] !== want[k]);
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
    wrong.forEach(k => { v[k] = ""; if (k === "a" || k === "b") delete used[k]; });
    set({ v, used, active: wrong[0] });
    if (wrong.length === 1 && wrong[0] === "ans") { // the screen shows how: the change plays and the result is counted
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
        onClick={() => focusField(k)}>{v}</button>
    );
  };
  // Deck 0.6.0 (owner 2026-12-11, docs/mockups/word-problems-hints-2026-12-11/): one big example on an even grid — every
  // position (number, sign, «=») is a cell of the same width, a typed number takes the cell's place, nothing moves.
  // No labels over the cells: a bubble with the question hangs over the cell being filled and moves on with the input;
  // over the sign on steps 1–2 it holds the «меньше | больше» pill. Step 4: no bubble.
  const bubbleText = !demo && step <= 3 && !st.solved && !st.wordStage && ({
    a: "Сколько было?",
    sign: "Какой знак?",
    b: S.lbl(task.op),
    ans: task.op === "+" ? "Сколько стало?" : "Сколько осталось?",
  })[st.active];
  const bubbleAt = st.active === "dir" ? "sign" : st.active;
  const exRef = useRef(null), bubRef = useRef(null), headRef = useRef(null);
  // the bubble over its cell, inside the line's width; off the «Решение:» heading: first moved right (the tail stays
  // over the cell, at least 30px from the bubble's edge), then — if it still would cover it — the line goes down
  useLayoutEffect(() => {
    const ex = exRef.current, b = bubRef.current;
    if (!ex) return;
    ex.style.removeProperty("--wq-push");
    if (!b) return;
    const cell = ex.querySelector(`[data-cell="${bubbleAt}"]`);
    if (!cell) return;
    const cxm = cell.offsetLeft + cell.offsetWidth / 2, w = b.offsetWidth;
    let left = Math.max(0, Math.min(cxm - w / 2, ex.clientWidth - w));
    const head = headRef.current;
    let push = 0;
    if (head) {
      const hr = head.getBoundingClientRect(), er = ex.getBoundingClientRect(), br = b.getBoundingClientRect();
      const k = ex.offsetWidth ? er.width / ex.offsetWidth : 1; // the setup preview is scaled
      const headRight = (hr.right - er.left) / k + 14;
      const overlapY = (hr.bottom - br.top) / k + 4;
      if (overlapY > 0 && left < headRight) {
        left = Math.max(left, Math.min(headRight, cxm - 30));
        if (left < headRight) push = overlapY;
      }
    }
    b.style.left = `${left}px`;
    b.style.setProperty("--wq-tail", `${cxm - left}px`);
    if (push) ex.style.setProperty("--wq-push", `${push}px`);
  }, [bubbleText, bubbleAt, layout, st.pos, st.hint]);

  const cell = (k, child) => <span className={cx("c")} data-cell={k}>{child}</span>;
  const line = (
    <div ref={exRef} className={cx("ex", bubbleText && "has-bub")}>
      {cell("a", fld("a"))}
      {cell("sign", fld("sign"))}
      {cell("b", fld("b"))}
      {cell("eq", <span className={cx("eqs")}>=</span>)}
      {cell("ans", fld("ans"))}
      {bubbleText && (
        <div ref={bubRef} className={cx("bub")}>
          <span className={cx("bub-t")}>{bubbleText}</span>
        </div>
      )}
    </div>
  );

  const sceneEl = (
    <div className={cx("wp-scene", phase === "after" && "after", counting && "count")}>
      <div ref={sceneRef} dangerouslySetInnerHTML={{ __html: svg }} />
      <span className={cx("chip")}>{phase === "after" ? "Стало" : "Было"}</span>
      <button type="button" className={cx("again")} onClick={again}>↻ ещё раз</button>
    </div>
  );
  const textEl = (
    <div className={cx("wp-text")}>
      {lines.map((parts, i) => (
        <p key={i}>{glue(parts).map((part, j) => typeof part === "string" ? part : (
          <span key={j} className={cx("nw")}><b data-tok={part.tok}
            className={cx("tok", st.used[part.tok] && "used", st.here === part.tok && "here", st.nope === part.tok && "nope")}>{part.value}</b>{part.after}</span>
        ))}</p>
      ))}
      <p className={cx("wp-q")}>{S.q(task.op)}</p>
    </div>
  );
  const story = <div className={cx("wp-story")}>{sceneEl}{textEl}</div>;
  const sol = (
    <div className={cx("wp-sol", st.solved && "win", st.wordStage && !st.solved && "word")}>
      <div className={cx("wp-h")}><span ref={headRef}>Решение:</span></div>
      {line}
      <div className={cx("ans")}>
        <span className={cx("wp-h")}>Ответ:</span>
        <span className={cx("ans-v")}><span>{answer} {word
          ? <span className={cx("wslot", st.active === "word" && !st.solved && "on")}>{st.v.word ? `${st.v.word}.` : ""}</span>
          : `${rightWord}.`}</span></span>
      </div>
    </div>
  );
  const a = st.active;
  const pad = (
    <div className={cx("wp-pad")} onClick={e => e.stopPropagation()}>
      {!st.solved && a === "dir" ? (
        <div className={cx("ask")}>
          <div className={cx("ask-t")}>Стало больше или меньше?</div>
          <Pill pos={st.pos} hint={st.hint} onChoose={chooseDir} />
        </div>
      ) : st.solved ? <button type="button" className={cx("go")} disabled={interactionDisabled} onClick={() => onAdvance?.()}>Дальше</button>
        : a === "word" ? <div className={cx("words")}>{words.map(w => (
          <button type="button" key={w} data-word={w} onClick={() => pickWord(w)}
            className={cx("key", "word", st.nopeWord === w && "nope", st.wordHint === w && "hint")}>{w}</button>))}</div>
        : a === "sign" ? <div className={cx("signs")}>{["+", "−"].map(s => (
          <button type="button" key={s} data-sign={s} onClick={() => pressSign(s)} className={cx("key", "sign", st.signHint === s && "hint")}>{s}</button>))}</div>
        : <>
          <div className={cx("digits", a === "dir" && "wait")}>{KEYS.map(d => d === "erase"
            ? <button type="button" key={d} aria-label="Стереть" className={cx("key", "erase")} onClick={() => digit("erase")}>{ERASE}</button>
            : <button type="button" key={d} data-digit={d} className={cx("key")} onClick={() => digit(d)}>{d}</button>)}</div>
          {(a === "ans" || step >= 4) && <button type="button" className={cx("go")} disabled={!st.v.ans || interactionDisabled} onClick={check}>Проверить</button>}
        </>}
    </div>
  );
  const read = (
    <div className={cx("read")}>
      <div className={cx("read-body")}>
        <div className={cx("read-text")}>
          <div className={cx("wp-h")}>Задача</div>
          {textEl}
        </div>
        {sceneEl}
      </div>
      <button type="button" className={cx("go", "read-go")} disabled={interactionDisabled} onClick={() => setReading(false)}>Решить задачу</button>
    </div>
  );
  return (
    <div ref={root} className={cx("wp", layout === "ph" ? "ph" : "tab", layout === "port" && "port", demo && "demo", reading && "reading")} data-step={step} aria-hidden={demo || undefined}>
      {reading ? read : <div className={cx("wp-body", "solving")}>
        {wide
          ? <><div className={cx("wp-left")}>{story}</div><div className={cx("wp-right")}>{sol}{pad}</div></>
          : <><div className={cx("wp-scroll")}>{story}{sol}</div>{pad}</>}
      </div>}
    </div>
  );
}
