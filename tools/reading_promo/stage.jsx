// Full-screen promo stage: the app's own story reader at phone size.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "@/styles.css";
import Renderer from "@/topics/renderers/reading/index.jsx";
import { generateTasks } from "@/topics/renderers/reading/engine.js";
import { StoryReviewContext } from "@/features/reading/StoryReviewContext";
const topic = await (await fetch("/deck/topic.json")).json();
const id = "micro_cat";
const params = { storyStage: "micro", selectedMicroStories: [id] };
const quiz = generateTasks({ type: "story_quiz" }, topic, id, params).map(({ question, expectedAnswer }) => ({ ...question, expectedAnswer }));
const base = generateTasks({ type: "read_text" }, topic, id, params)[0];
// The app's own voice: every clip it plays is logged and laid over the film.
window.__sounds = []; window.__t0 = performance.now();
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () { window.__sounds.push({ t: (performance.now() - window.__t0) / 1000, f: this.src }); return play.call(this); };
function App() {
  const [progress, setProgress] = useState({});
  const [order, setOrder] = useState(null);
  window.start = (prompts) => { setProgress({}); setOrder({ n: (order?.n ?? 0) + 1, questions: prompts.map((p) => quiz.find((q) => q.prompt.startsWith(p))) }); };
  if (!order) return null;
  const review = { student: { id: "promo", rewardVideos: [] }, approved: false, bar: 75, progress, record: (_id, update) => setProgress(update), finish() {} };
  return <StoryReviewContext.Provider value={review}><div className="session-screen session-screen--micro-reading" style={{ height: "100vh" }}>
    <div className="session-renderer-wrap"><Renderer key={order.n} task={{ ...base, storyQuestions: order.questions, storyIndex: 10, storyCount: 16 }} topicId="reading_short_stories" sessionParams={{}} soundEnabled
      onCorrect={() => {}} onIncorrect={() => {}} onAdvance={() => {}} onPrevious={() => {}} /></div></div></StoryReviewContext.Provider>;
}
createRoot(document.getElementById("root")).render(<App />);
