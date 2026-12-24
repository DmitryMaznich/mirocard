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
  const tasks = generateTasks(mode, cards, 0, params).filter((t) => t.type !== "pa_need_more");
  const task = (pick && tasks.find(pick)) || tasks[0];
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
  c.querySelector(".t").innerHTML = esc(title).replace(/\*([^*]+)\*/g, "<mark>$1</mark>");
  c.querySelector(".s").textContent = sub || ""; c.querySelector(".n").textContent = n || "";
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
