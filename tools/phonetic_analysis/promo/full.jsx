// Full-screen promo stage: the app's own screens at phone size; window.show(...) switches the scene.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "@/styles.css";
import "@/features/topics/topicUiPreview.css";
import SessionHeader from "@/features/session/SessionHeader.jsx";
import { ModePickerPreviewHeader, ModePickerPreviewRow } from "@/features/home/ModePickerPreview.jsx";
import Renderer from "@/topics/renderers/phonetic_analysis/index.jsx";
import { generateTasks } from "@/topics/renderers/phonetic_analysis/engine.js";
import TOPIC from "../topic.json";
const LEARNED = "А О У И Ы М С Т К Л Р Н П Д Ш Г Б З В Ф Ж Х Е Я Ч Й Ь".split(" ");
const cards = LEARNED.map((L) => ({ id: `letter_${L}`, conceptId: L, letter: L }));
const base = "/@fs/home/user/mirocard/tools/phonetic_analysis/";
async function playTopicFile(_t, file) {
  window.__sounds?.push({ t: (performance.now() - window.__t0) / 1000, f: file });
  const a = new Audio(base + file);
  await new Promise((r) => { a.onended = r; a.onerror = r; a.play().catch(r); setTimeout(r, 2500); });
}
let setView;
function Menu() {
  return <div className="screen topic-ui-modes" style={{ height: "100vh", overflow: "auto" }} id="menu">
    <ModePickerPreviewHeader title="Буквы и звуки" onBack={() => {}} onAbout={() => {}} />
    <ul className="mode-list topic-ui-modes-body">
      {TOPIC.modes.map((m, i) => <li key={m.id} className="mode-item-row">
        <ModePickerPreviewRow topicId="phonetic_analysis" mode={m} title={m.ui.title} index={i} numbered
          lastTime={["сегодня", "вчера", "вчера", "2 дня назад", "3 дня назад", null, null][i]} onSelect={() => {}} onInfo={() => {}} />
      </li>)}
    </ul></div>;
}
function App() {
  const [v, set] = useState({ menu: true }); setView = set;
  if (v.menu) return <Menu />;
  return <div className="session-screen" style={{ height: "100vh" }}>
    <div className="session-header-wrap session-header-wrap--compact"><SessionHeader topicTitle="Буквы и звуки" modeTitle={v.title} showProgress={false} evaluation="instant" onClose={() => {}} onOpenModeSettings={() => {}} /></div>
    <div className="session-renderer-wrap"><Renderer key={v.task.taskId} task={v.task} topicId="phonetic_analysis" playTopicFile={playTopicFile}
      onCorrect={() => {}} onStreakReset={() => {}} onAdvance={() => {}} /></div></div>;
}
createRoot(document.getElementById("root")).render(<App />);
window.__sounds = []; window.__t0 = performance.now();
window.menu = () => setView({ menu: true });
window.start = (modeId, params = {}, pickSrc) => {
  const pick = pickSrc ? new Function("t", `return (${pickSrc})`) : null;
  const mode = TOPIC.modes.find((m) => m.id === modeId);
  let tasks, task; // the queue is random: draw again until it holds the wanted task
  for (let i = 0; i < 80 && !task; i++) {
    tasks = generateTasks(mode, cards, 0, params).filter((t) => t.type !== "pa_need_more");
    task = pick ? tasks.find(pick) : tasks[0];
  }
  task ||= tasks[0];
  setView({ task, title: mode.ui.title });
  return task;
};
// caption: where = "top" | "bottom" | number (px from top)
const esc = (x) => String(x || "").replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
// *word* in a title is the highlighted word; n is the badge (the number of the kind of lesson)
window.caption = (title, sub, where = "bottom", n = "") => {
  const c = document.getElementById("cap");
  c.classList.remove("on");
  c.className = window.capStyle ? "st-" + window.capStyle : "";
  c.querySelector(".t").innerHTML = esc(title).replace(/\*([^*]+)\*/g, "<mark>$1</mark>").replace(/\n/g, "<br>");
  c.querySelector(".s").textContent = sub || ""; c.querySelector(".n").textContent = n || "";
  if (window.capStyle === "insta") { // lines of one colour are one plate; «#» — the big mint line in capitals
    const plates = []; for (const l of title.split("\n")) { const big = l[0] === "#"; if (big || !plates.length || plates.at(-1).big) plates.push({ big, lines: [] }); plates.at(-1).lines.push(big ? l.slice(1).toUpperCase() : l); }
    const hook = plates.some((x) => x.big);
    c.querySelector(".t").innerHTML = plates.map((x) => { const rows = x.lines.map((l) => `<div><span>${esc(l)}</span></div>`).join(""); return `<div class="pl${x.big ? " big" : hook ? " hook" : ""}"><div class="bg" aria-hidden="true">${rows}</div><div class="tx">${rows}</div></div>`; }).join("");
  }
  if (where && where.kinetic) { // words pop in one after another; *word* lights up
    c.classList.add("kin"); let i = 0;
    const words = (el, txt, delay0) => { el.innerHTML = String(txt || "").replace(/\*[^*]+\*/g, (m) => m.replace(/ /g, "\u0001")).split(/\s+/).filter(Boolean).map((w) => {
      const hl = /^\*.*\*[.,!?»]*$/.test(w); const clean = esc(w.replace(/\*/g, "")).replace(/\u0001/g, "\u00a0");
      return `<span class="w${hl ? " hl" : ""}" style="animation-delay:${delay0 + 120 * i++}ms">${clean}</span>`; }).join(" "); };
    words(c.querySelector(".t"), title, 0); words(c.querySelector(".s"), sub, 250);
  }
  c.style.top = c.style.bottom = "";
  c.querySelector(".b").style.width = where && where.wide ? "100%" : "";
  if (where === "bottom") c.style.bottom = "130px"; else if (where === "top") c.style.top = "104px";
  else if (typeof where === "object") { // { over: selector, at: 0..1 } — the caption's centre at that height of the element
    const r = document.querySelector(where.over).getBoundingClientRect();
    c.style.top = "0px"; const h = c.offsetHeight; c.style.top = Math.round(r.top + r.height * where.at - h / 2) + "px";
  } else c.style.top = where + "px";
  requestAnimationFrame(() => c.classList.add("on"));
};
window.hideCaption = () => document.getElementById("cap").classList.remove("on");
window.tap = (x, y) => { const d = document.createElement("div"); d.className = "tap"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 600); };
window.dot = (x, y) => { const d = document.getElementById("dot"); if (x == null) { d.style.display = "none"; return; } d.style.display = "block"; d.style.left = x + "px"; d.style.top = y + "px"; };
window.end = (on) => document.getElementById("end").classList.toggle("on", on);

// Camera: zoom the app onto the union of the given elements (null = back to the whole screen).
window.zoom = (sels, opts = {}) => {
  const root = document.getElementById("root");
  if (!sels) { root.style.transform = ""; return; }
  root.style.transition = "none"; const prev = root.style.transform; root.style.transform = "";
  const rs = sels.map((q) => document.querySelector(q).getBoundingClientRect());
  root.style.transform = prev; void root.offsetWidth; root.style.transition = "";
  const x1 = Math.min(...rs.map((r) => r.left)), x2 = Math.max(...rs.map((r) => r.right));
  const y1 = Math.min(...rs.map((r) => r.top)), y2 = Math.max(...rs.map((r) => r.bottom));
  const W = innerWidth, k = Math.min((W * 0.92) / (x2 - x1), opts.max || 1.8);
  const cy = opts.cy || innerHeight * 0.6;
  const H = innerHeight, clamp = (v, lo) => Math.min(0, Math.max(lo, v)); // never show anything past the app's own edges
  const tx = clamp(W / 2 - k * (x1 + x2) / 2, W - k * W), ty = clamp(cy - k * (y1 + y2) / 2, H - k * H);
  root.style.transform = `translate(${tx}px,${ty}px) scale(${k})`;
};
// Hand-drawn ink: a wobbly ring round an element, an arrow from a note to it, the note itself.
const NS = "http://www.w3.org/2000/svg";
function inkPath(d, ms, delay) {
  const ink = document.getElementById("ink"); const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); ink.appendChild(p);
  const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
  p.style.transition = `stroke-dashoffset ${ms}ms cubic-bezier(.4,0,.2,1) ${delay}ms`; requestAnimationFrame(() => requestAnimationFrame(() => { p.style.strokeDashoffset = 0; }));
}
window.ink = { clear() { document.getElementById("ink").innerHTML = ""; },
  ring(sel, delay = 0, pad = 10) {
    const r = document.querySelector(sel).getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const rx = r.width / 2 + pad, ry = r.height / 2 + pad; let d = "";
    for (let i = 0; i <= 64; i++) { const a = -2.2 + (i / 64) * (Math.PI * 2 + 0.5); const j = 1 + 0.035 * Math.sin(i * 1.7) + (i / 64) * 0.06;
      d += `${i ? "L" : "M"}${(cx + Math.cos(a) * rx * j).toFixed(1)} ${(cy + Math.sin(a) * ry * j).toFixed(1)} `; }
    inkPath(d, 650, delay); return { cx, cy, rx, ry };
  },
  underline(sel, delay = 0) { const r = document.querySelector(sel).getBoundingClientRect(); const y = r.bottom + 6;
    inkPath(`M${r.left + 4} ${y + 2} Q${r.left + r.width / 2} ${y - 3} ${r.right - 2} ${y + 1}`, 350, delay); },
  note(text, x, y, size = 30, rot = -5, delay = 0) { const t = document.createElementNS(NS, "text"); t.textContent = text;
    t.setAttribute("x", x); t.setAttribute("y", y); if (x > innerWidth / 2) t.setAttribute("text-anchor", "end"); t.setAttribute("font-size", size); t.setAttribute("transform", `rotate(${rot} ${x} ${y})`);
    document.getElementById("ink").appendChild(t); setTimeout(() => { t.style.opacity = 1; }, delay); },
  arrow(x1, y1, x2, y2, delay = 0) { const mx = (x1 + x2) / 2 + (y2 - y1) * 0.25, my = (y1 + y2) / 2 - (x2 - x1) * 0.25;
    inkPath(`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`, 420, delay);
    const a = Math.atan2(y2 - my, x2 - mx), h = 13;
    inkPath(`M${x2 - h * Math.cos(a - 0.5)} ${y2 - h * Math.sin(a - 0.5)} L${x2} ${y2} L${x2 - h * Math.cos(a + 0.5)} ${y2 - h * Math.sin(a + 0.5)}`, 160, delay + 420); },
};
