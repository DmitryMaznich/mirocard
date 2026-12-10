// Макет экрана настройки: таблица сложности + живой предпросмотр настоящего экрана задачи.
//   node docs/mockups/difficulty-scale-2026-12-10/build-preview.mjs   → preview.html
import fs from "node:fs/promises"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { build } from "vite"; import react from "@vitejs/plugin-react"; import { viteSingleFile } from "vite-plugin-singlefile";
const dir = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(dir, "../../..");
const scratch = await fs.mkdtemp(path.join(repo, ".mx-preview-"));
const r = f => fs.readFile(path.join(dir, f), "utf8");
await fs.writeFile(path.join(scratch, "index.html"), `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Сложность + предпросмотр — макет</title>
<body>${await r("body3.html")}<script type="module" src="./entry.jsx"></script></body></html>`);
await fs.writeFile(path.join(scratch, "scale2.js"), await r("scale2.js"));
await fs.writeFile(path.join(scratch, "entry.jsx"), `
import "@fontsource/nunito/400.css"; import "@fontsource/nunito/600.css"; import "@fontsource/nunito/700.css"; import "@fontsource/nunito/800.css"; import "@fontsource/nunito/900.css";
import "@/styles.css"; import "${path.join(dir, "scale2.css")}"; import "${path.join(dir, "preview.css")}";
import React from "react"; import { createRoot } from "react-dom/client";
import WordProblems from "@/topics/renderers/word_problems/index.jsx";
const pics = import.meta.glob("../tools/word_problems/media/scenes/*.webp", { eager: true, query: "?url", import: "default" });
const url = p => Object.entries(pics).find(([k]) => k.endsWith("/" + p.split("/").pop()))?.[1];
const load = async (_id, p) => url(p);
const roots = [...document.querySelectorAll("[data-pv]")].map(box => ({ box, root: createRoot(box.querySelector(".pv-inner")) }));
function fit() { roots.forEach(({ box }) => { const f = box.querySelector(".pv-frame"), k = f.clientWidth / 390; box.querySelector(".pv-inner").style.transform = "scale(" + k + ")"; f.style.height = Math.ceil(box.querySelector(".pv-inner").offsetHeight * k) + "px"; }); }
function show(v) {
  const step = v.bare ? 4 : v.nocircle ? 3 : v.sign ? 2 : 1;
  const task = { type: "word_problem_change", step, word: !!v.word, extra: !!v.extra, scene: "basket", op: "−", a: v.five ? 5 : 7, b: 2, x: 6, conceptId: "basket", cardId: "basket" };
  const key = JSON.stringify(task);
  roots.forEach(({ root }) => root.render(<WordProblems key={key} task={task} topicId="word_problems" loadTopicFileUrl={load} demo />));
  requestAnimationFrame(fit); setTimeout(fit, 300);
}
addEventListener("mx-change", e => show(e.detail)); addEventListener("resize", fit);
document.querySelector(".pv-phone")?.addEventListener("toggle", () => requestAnimationFrame(fit));
await import("./scale2.js");
`);
await build({ configFile: false, root: scratch, plugins: [react(), viteSingleFile()], publicDir: false, logLevel: "warn",
  resolve: { alias: { "@": path.join(repo, "src") } }, server: { fs: { allow: [repo, scratch] } },
  build: { outDir: path.join(scratch, "out"), emptyOutDir: true, assetsInlineLimit: 10_000_000, target: "es2022" } });
await fs.copyFile(path.join(scratch, "out", "index.html"), path.join(dir, "preview.html"));
console.log(path.join(dir, "preview.html"));
await fs.rm(scratch, { recursive: true, force: true });
