// «Задачи» (word_problems) 0.2.0: the solving screen. Mechanics agreed with the owner — docs/word-problems-review.md;
// design and prototype — docs/mockups/word-problems-2026-12-10/ (this file is its React port).
// Numbers are taken by tapping them in the text; «Стало» is a slider (меньше ◉ больше) joined by an arrow to the sign;
// steps 1–5 (mode type word_problem_step<N>). No red, no shaking: a wrong tap greys for a moment, a wrong direction
// slides back, a wrong answer plays «стало» and numbers the items one by one.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { stepOf } from "./engine.js";
import { ITEMS, SCENES, plural, storyLines } from "./scenes.js";
import { playScene, scenePictures, sceneSVG } from "./sceneSvg.js";
import "./wordProblems.css";

const cx = (...names) => names.filter(Boolean).map(n => `wq-${n}`).join(" ");
const TRI = {
  up: <svg viewBox="0 0 20 18"><path d="M10 2 L19 16 L1 16Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>,
  down: <svg viewBox="0 0 20 18"><path d="M10 16 L19 2 L1 2Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>,
};
const GRIP = <svg viewBox="0 0 20 14"><path d="M6 2 L1 7 L6 12 M14 2 L19 7 L14 12" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const ERASE = <svg viewBox="0 0 32 32"><path d="M11 7 H27 a2 2 0 0 1 2 2 V23 a2 2 0 0 1 -2 2 H11 L3 16Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /><path d="M15 12 L22 20 M22 12 L15 20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>;
const Conn = ({ on }) => <svg className={cx("conn", on && "on")} viewBox="0 0 54 24"><rect x="1" y="9" width="36" height="6" rx="3" /><path d="M33 1.5 L53 12 L33 22.5Z" strokeLinejoin="round" /></svg>;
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

function Slider({ value, pos, hint, active, onChoose }) {
  const ref = useRef(null), knob = useRef(null), drag = useRef(null);
  const sel = value || undefined;
  function down(e) {
    if (value) return;
    const r = ref.current.getBoundingClientRect();
    drag.current = { x0: e.clientX, r, moved: false, scale: r.width / ref.current.offsetWidth };
    ref.current.setPointerCapture?.(e.pointerId);
    knob.current.style.transition = "none";
    e.preventDefault();
  }
  function move(e) {
    const d = drag.current; if (!d) return;
    const lim = ref.current.offsetWidth / 2 - knob.current.offsetWidth / 2;
    const dx = Math.max(-lim, Math.min(lim, (e.clientX - d.x0) / d.scale));
    if (Math.abs(dx) > 4) d.moved = true;
    knob.current.style.left = `calc(50% + ${dx}px)`;
  }
  function up(e) {
    const d = drag.current; if (!d) return;
    drag.current = null;
    knob.current.style.transition = ""; knob.current.style.left = "";
    const dx = e.clientX - d.x0, off = e.clientX - (d.r.left + d.r.width / 2);
    if (d.moved && Math.abs(dx) > d.r.width * 0.16) onChoose(dx > 0 ? "up" : "down");
    else if (!d.moved && Math.abs(off) > 8) onChoose(off > 0 ? "up" : "down");
  }
  return (
    <span ref={ref} className={cx("sld")} data-pos={value || pos || ""} data-sel={sel} data-hint={!value && hint ? hint : undefined}
      data-active={active || undefined} role="group" aria-label="Стало больше или меньше?"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <span className={cx("bar")}><span className={cx("z", "l")} /><span className={cx("z", "r")} /></span>
      <span className={cx("w", "l")}>меньше</span><span className={cx("w", "r")}>больше</span>
      <span ref={knob} className={cx("knob")}>{value ? TRI[value] : GRIP}</span>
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
    const t = st.solved || st.wordStage ? R.querySelector(".wq-ans") : R.querySelector(".wq-row.wq-on") || R.querySelector(".wq-eq .wq-fld.wq-on");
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
    if ((task.op === "+") !== (dir === "up")) { // slides back; on step 1 the right half is outlined
      set({ pos: dir });
      later(() => set({ pos: null, hint: step === 1 ? (task.op === "+" ? "up" : "down") : null }), 520);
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
    const ok = !!v && (st.solved || st.wordStage || (step < 4 && (k === "sign" || (k !== "ans" && st.used[k]))));
    return (
      <button type="button" key={k} data-k={k} aria-label={k}
        className={cx("fld", st.active === k && !st.solved && !st.wordStage && "on", ok && "ok",
          !!v && step >= 4 && !st.solved && !st.wordStage && "set", k === "sign" && st.arrive && "arrive", st.wrongK === k && "nope")}
        onClick={() => focusField(k)}>{v}</button>
    );
  };
  const rowOn = r => !st.solved && !st.wordStage && (r === st.active || (r === "dir" && (st.active === "dir" || (st.active === "sign" && step <= 2))));
  const rows = step <= 2 ? (
    <>
      <div className={cx("row", rowOn("a") && "on")}><span className={cx("lbl")}>Было</span>{fld("a")}</div>
      <div className={cx("row", "st", rowOn("dir") && "on")}><span className={cx("lbl")}>Стало</span>
        <span className={cx("ctl")}>
          <Slider value={st.v.dir} pos={st.pos} hint={st.hint} active={rowOn("dir")} onChoose={chooseDir} />
          <Conn on={!!st.v.dir} />{fld("sign")}
        </span>
      </div>
      <div className={cx("row", rowOn("b") && "on")}><span className={cx("lbl")}>{S.lbl(task.op)}</span>{fld("b")}</div>
    </>
  ) : step === 3 ? (
    <>
      <div className={cx("row", rowOn("a") && "on")}><span className={cx("lbl")}>Было</span>{fld("a")}</div>
      <div className={cx("row", rowOn("sign") && "on")}><span className={cx("lbl")}>Какой знак?</span>{fld("sign")}</div>
      <div className={cx("row", rowOn("b") && "on")}><span className={cx("lbl")}>{S.lbl(task.op)}</span>{fld("b")}</div>
    </>
  ) : null;
  const eqCell = k => step >= 4 ? fld(k) : <span className={cx("v")}>{(st.wrongK !== k && st.v[k]) || <span className={cx("ph")}>…</span>}</span>;

  const story = (
    <div className={cx("wp-story")}>
      <div className={cx("wp-h")}>Задача</div>
      <div className={cx("wp-tq")}>
      <div className={cx("wp-text")}>
        {lines.map((parts, i) => (
          <p key={i}>{glue(parts).map((part, j) => typeof part === "string" ? part : (
            <span key={j} className={cx("nw")}><b data-tok={part.tok}
              className={cx("tok", st.used[part.tok] && "used", st.here === part.tok && "here", st.nope === part.tok && "nope")}>{part.value}</b>{part.after}</span>
          ))}</p>
        ))}
      </div>
      <div className={cx("wp-q")}>{S.q(task.op)}</div>
      </div>
      <div className={cx("wp-scene", phase === "after" && "after", counting && "count")}>
        <div ref={sceneRef} dangerouslySetInnerHTML={{ __html: svg }} />
        <span className={cx("chip")}>{phase === "after" ? "Стало" : "Было"}</span>
        <button type="button" className={cx("again")} onClick={again}>↻ ещё раз</button>
      </div>
    </div>
  );
  const sol = (
    <div className={cx("wp-sol", st.solved && "win", st.wordStage && !st.solved && "word")}>
      <div className={cx("wp-h")}>Решение</div>
      {rows}
      <div className={cx("eq")}>{eqCell("a")}{eqCell("sign")}{eqCell("b")}<span>=</span>{fld("ans")}</div>
      <div className={cx("ans")}>
        <span className={cx("wp-h")}>Ответ:</span>
        <span className={cx("ans-v")}><span><b>{answer}</b> {word
          ? <span className={cx("wslot", st.active === "word" && !st.solved && "on")}>{st.v.word ? `${st.v.word}.` : ""}</span>
          : `${rightWord}.`}</span></span>
      </div>
    </div>
  );
  const a = st.active;
  const pad = (
    <div className={cx("wp-pad", !st.solved && a === "dir" && "say")} onClick={e => e.stopPropagation()}>
      {st.solved ? <button type="button" className={cx("go")} disabled={interactionDisabled} onClick={() => onAdvance?.()}>Дальше</button>
        : a === "word" ? <div className={cx("words")}>{words.map(w => (
          <button type="button" key={w} data-word={w} onClick={() => pickWord(w)}
            className={cx("key", "word", st.nopeWord === w && "nope", st.wordHint === w && "hint")}>{w}</button>))}</div>
        : a === "dir" ? <div className={cx("pad-say")}>Стало больше или меньше?<small>Сдвинь кружок</small></div>
        : a === "sign" ? <div className={cx("signs")}>{["+", "−"].map(s => (
          <button type="button" key={s} data-sign={s} onClick={() => pressSign(s)} className={cx("key", "sign", st.signHint === s && "hint")}>{s}</button>))}</div>
        : <>
          <div className={cx("digits")}>{KEYS.map(d => d === "erase"
            ? <button type="button" key={d} aria-label="Стереть" className={cx("key", "erase")} onClick={() => digit("erase")}>{ERASE}</button>
            : <button type="button" key={d} data-digit={d} className={cx("key")} onClick={() => digit(d)}>{d}</button>)}</div>
          {(a === "ans" || step >= 4) && <button type="button" className={cx("go")} disabled={!st.v.ans || interactionDisabled} onClick={check}>Проверить</button>}
        </>}
    </div>
  );
  return (
    <div ref={root} className={cx("wp", layout === "ph" ? "ph" : "tab", layout === "port" && "port", demo && "demo")} data-step={step} aria-hidden={demo || undefined}>
      <div className={cx("wp-body")}>
        {wide
          ? <><div className={cx("wp-left")}>{story}</div><div className={cx("wp-right")}>{sol}{pad}</div></>
          : <><div className={cx("wp-scroll")}>{story}{sol}</div>{pad}</>}
      </div>
    </div>
  );
}
