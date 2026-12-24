// One app screen inside the phone: window.start(modeId, params, pick) renders a real task of «Буквы и звуки».
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "@/styles.css";
import SessionHeader from "@/features/session/SessionHeader.jsx";
import Renderer from "@/topics/renderers/phonetic_analysis/index.jsx";
import { generateTasks } from "@/topics/renderers/phonetic_analysis/engine.js";
import TOPIC from "../topic.json";
const LEARNED = "А О У И Ы М С Т К Л Р Н П Д Ш Г Б З В Ф Ж Х Е Я Ч Й Ь".split(" ");
const cards = LEARNED.map((L) => ({ id: `letter_${L}`, conceptId: L, letter: L }));
const base = "/@fs/home/user/mirocard/tools/phonetic_analysis/";
async function playTopicFile(_t, file) {
  window.parent.__sound?.(file);
  const a = new Audio(base + file);
  await new Promise((r) => { a.onended = r; a.onerror = r; a.play().catch(r); setTimeout(r, 2500); });
}
let setView;
function App() {
  const [v, set] = useState(null); setView = set;
  if (!v) return null;
  return <div className="session-screen" style={{ height: "100vh" }}>
    <div className="session-header-wrap session-header-wrap--compact"><SessionHeader topicTitle="Буквы и звуки" modeTitle={v.title} showProgress={false} evaluation="instant" onClose={() => {}} onOpenModeSettings={() => {}} /></div>
    <div className="session-renderer-wrap"><Renderer key={v.task.taskId} task={v.task} topicId="phonetic_analysis" playTopicFile={playTopicFile}
      onCorrect={() => {}} onStreakReset={() => {}} onAdvance={() => {}} /></div></div>;
}
createRoot(document.getElementById("root")).render(<App />);
window.start = (modeId, params = {}, pickSrc) => {
  const pick = pickSrc ? new Function("t", `return (${pickSrc})`) : null;
  const mode = TOPIC.modes.find((m) => m.id === modeId);
  let tasks = generateTasks(mode, cards, 0, params).filter((t) => t.type !== "pa_need_more");
  const task = (pick && tasks.find(pick)) || tasks[0];
  window.__task = task;
  setView({ task, title: mode.ui.title });
  return task;
};
