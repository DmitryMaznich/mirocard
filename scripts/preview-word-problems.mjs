// «Задачи» (word_problems): standalone page with the real renderer inside the app's session chrome and global CSS,
// without account bootstrap — for screenshots and review. Pictures come from tools/word_problems/media/scenes.
//   node scripts/preview-word-problems.mjs [out.html]      (default docs/design/word-problems-preview.html)
// URL parameters of the page: ?step=1..5&scene=basket&op=−&a=7&b=2&x=6 (missing ones are generated); &kind=delta|total — the
// «Как изменилось?» / «Сколько всего?» problems; &demo=1 — the setup preview frame.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = path.resolve(process.argv[2] ?? path.join(repo, "docs", "design", "word-problems-preview.html"));
const scratch = await fs.mkdtemp(path.join(repo, ".wq-preview-"));
try {
  await fs.writeFile(path.join(scratch, "index.html"), `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Задачи — просмотр</title><div id="root"></div><script type="module" src="./entry.jsx"></script></html>`);
  await fs.writeFile(path.join(scratch, "entry.jsx"), `
import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "@/styles.css";
import SessionHeader from "@/features/session/SessionHeader.jsx";
import WordProblems from "@/topics/renderers/word_problems/index.jsx";
import { makeProblem } from "@/topics/renderers/word_problems/engine.js";
import { SCENE_IDS, TOTAL_SCENE_IDS } from "@/topics/renderers/word_problems/scenes.js";
const pics = import.meta.glob("../tools/word_problems/media/scenes/*.webp", { eager: true, query: "?url", import: "default" });
const url = p => Object.entries(pics).find(([k]) => k.endsWith("/" + p.split("/").pop()))?.[1];
// ?support=s1..s4&answer=word&extra=on&numbers=5 (the mode's settings); ?step=1..5 still works (5 = s4 + word)
function task(n, q) {
  const step = Number(q.get("step") ?? 0);
  const opts = step ? { step: Math.min(step, 4), word: step === 5, extra: step >= 3 }
    : { step: Number((q.get("support") ?? "s1").slice(1)), word: q.get("answer") === "word", extra: q.get("extra") === "on", max: Number(q.get("numbers") ?? 10) };
  const kind = q.get("kind") ?? "result"; // result | delta («Как изменилось?») | total («Сколько всего?») | start («Сколько было?»)
  const ids = kind === "total" ? TOTAL_SCENE_IDS : SCENE_IDS;
  const scene = q.get("scene") ?? ids[n % ids.length], op = q.get("op") ?? (n % 2 ? "+" : "−");
  const t = makeProblem(scene, op, { ...opts, kind });
  for (const k of ["a", "b", "x"]) if (q.get(k)) t[k] = Number(q.get(k));
  t.answer = kind === "delta" ? t.b : kind === "start" ? t.a : t.op === "+" ? t.a + t.b : t.a - t.b;
  return { ...t, type: "word_problem_change", conceptId: scene, cardId: scene };
}
function Preview() {
  const q = new URLSearchParams(location.search);
  const [n, setN] = useState(0), [done, setDone] = useState(false);
  const t = useMemo(() => task(n, q), [n]);
  window.__wq = { task: t, done };
  // ?demo=1: the setup screen's still frame (TaskPreview draws it at 390px)
  if (q.get("demo")) return <div style={{ width: 390, background: "#f6f3ec" }}><WordProblems task={t} topicId="word_problems" loadTopicFileUrl={async (_id, p) => url(p)} interactionDisabled demo sessionStatus="idle" /></div>;
  return <div className="session-screen"><div className="session-header-wrap session-header-wrap--compact">
    <SessionHeader topicTitle="Задачи" modeTitle="Было — изменилось — стало" showProgress={false} evaluation="auto" answerStatus={undefined} onClose={() => {}} onOpenModeSettings={() => {}} />
  </div><div className="session-renderer-wrap">
    <WordProblems key={n} task={t} topicId="word_problems" loadTopicFileUrl={async (_id, p) => url(p)}
      sessionStatus={done ? "answer_correct" : "idle"} onCorrect={() => setDone(true)} onStreakReset={() => {}}
      onAdvance={() => { setDone(false); setN(v => v + 1); }} />
  </div></div>;
}
createRoot(document.getElementById("root")).render(<Preview />);
`);
  await build({ configFile: false, root: scratch, plugins: [react(), viteSingleFile()], publicDir: false, logLevel: "warn",
    resolve: { alias: { "@": path.join(repo, "src") } },
    build: { outDir: path.join(scratch, "compiled"), emptyOutDir: true, assetsInlineLimit: 10_000_000 } });
  await fs.mkdir(path.dirname(result), { recursive: true });
  // the inlined styles go before <meta charset> and push it past the first 1024 bytes — a file:// page then reads as Latin-1
  const page = await fs.readFile(path.join(scratch, "compiled", "index.html"), "utf8");
  await fs.writeFile(result, page.replace('<html lang="ru">', '<html lang="ru"><meta charset="utf-8">'));
  console.log(result);
} finally {
  const resolved = path.resolve(scratch);
  if (path.dirname(resolved) === repo && path.basename(resolved).startsWith(".wq-preview-")) await fs.rm(resolved, { recursive: true, force: true });
}
