// Mockup «5. Набери слово ★» (owner, 2026-11-29): the word is typed on a full ЙЦУКЕН keyboard,
// letters go into the sound-scheme cells left to right; option «Картинка: Есть / Нет».
// Reads the topic's real CSS and picture; writes keyboard-v01.html next to this file.
//   node docs/mockups/letters-and-sounds/build-keyboard-v01.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const topicCss = readFileSync(path.join(root, "src/topics/renderers/phonetic_analysis/phonetic_analysis.css"), "utf8");
const pic = readFileSync(path.join(root, "tools/phonetic_analysis/media/сова.webp")).toString("base64");

// New in this mode (would go into phonetic_analysis.css).
const keyboardCss = `
.pa-kbd { flex: 0 0 auto; width: 100%; display: flex; flex-direction: column; align-items: center; gap: var(--kgap); container-type: inline-size;
  --kgap: clamp(3px, 0.9vw, 8px);
  --key: min(calc((100cqi - 11 * var(--kgap)) / 12), 78px, 8.4vh); }
.pa-kbd__row { display: flex; gap: var(--kgap); }
.pa-key {
  width: var(--key);
  /* phones: 12 keys can't be wide enough for a child's finger — make them taller instead */
  height: max(calc(var(--key) * 1.12), min(54px, 7vh));
  border-radius: calc(var(--key) * 0.2); border: 2.5px solid #cbd5e1; background: #fff;
  box-shadow: 0 4px 0 #cbd5e1; display: grid; place-items: center;
  font-family: inherit; font-size: max(calc(var(--key) * 0.56), 19px); font-weight: 800; color: #1f2937; line-height: 1;
  cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; padding: 0;
}
.pa-key:active { transform: translateY(4px); box-shadow: none; }
.pa-key--bad { border-color: #ef4444; background: #fef2f2; color: #b91c1c; box-shadow: 0 4px 0 #fca5a5; animation: pa-shake 0.4s ease; }
/* prompt after 2 mistakes on one cell: the right key glows (teal = help, not «correct») */
.pa-key--hint { border: 3.5px solid #4a9b8f; background: #d5efe9; color: #134e48; box-shadow: 0 4px 0 #2a6b60, 0 0 0 5px rgba(74, 155, 143, 0.45); animation: pa-hint 1.2s ease-in-out infinite; position: relative; z-index: 1; }
@keyframes pa-hint { 50% { box-shadow: 0 4px 0 #2a6b60, 0 0 0 10px rgba(74, 155, 143, 0.22); } }
/* «Картинка: Нет» — a big speaker in the picture's place */
.pa-listen {
  width: min(70cqmin, 260px); height: min(70cqmin, 260px); border-radius: 50%;
  border: none; background: #4a9b8f; box-shadow: 0 7px 0 #2a6b60; display: grid; place-items: center;
  cursor: pointer; -webkit-tap-highlight-color: transparent; padding: 0;
}
.pa-listen:active { transform: translateY(7px); box-shadow: none; }
.pa-listen svg { width: 52%; height: 52%; fill: none; stroke: #fff; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.pa-listen--playing { box-shadow: 0 7px 0 #2a6b60, 0 0 0 12px rgba(74, 155, 143, 0.22), 0 0 0 26px rgba(74, 155, 143, 0.1); }
`;

// Stand-in for the shared session header (stars, counter, finish) — not part of the mode.
const chromeCss = `
html, body { margin: 0; height: 100%; font-family: "Nunito", system-ui, sans-serif; }
.session-screen { height: 100vh; display: flex; flex-direction: column; background: #fdfcf9; }
.fake-topbar { flex: 0 0 56px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px;
  border-bottom: 1px solid #eee7da; color: #94a3b8; font-weight: 700; font-size: 15px; background: #fffdf8; }
.fake-topbar b { color: #f59e0b; letter-spacing: 2px; }
.session-body { flex: 1 1 auto; min-height: 0; }
`;

const ROWS = ["ЙЦУКЕНГШЩЗХЪ", "ФЫВАПРОЛДЖЭ", "ЯЧСМИТЬБЮЁ"];
const speaker = `<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#fff"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>`;

const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Набери слово ★ — макет v01</title>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;700;800;900&display=swap" rel="stylesheet">
<style>${chromeCss}\n${topicCss}\n${keyboardCss}</style>
</head><body>
<div class="session-screen">
  <div class="fake-topbar"><span>✕</span><b>★★★☆☆</b><span>7</span></div>
  <div id="stage" class="session-body pa-stage"></div>
</div>
<script>
const ROWS = ${JSON.stringify(ROWS)};
const WORD = "СОВА";
// ?v=pic (default) | nopic | hint
const v = new URLSearchParams(location.search).get("v") || "pic";
const filled = v === "hint" ? 2 : 2;           // С О are in, the 3rd cell is next
const hintKey = v === "hint" ? "В" : null;     // two mistakes on cell 3 → В glows
const badKey = v === "hint" ? "Ф" : null;      // the last wrong press (paired Ф for В)
const cells = [...WORD].map((c, i) => {
  if (i < filled) return '<div class="pa-cell pa-cell--ok"><span class="pa-cell__letter">' + c + '</span></div>';
  if (i === filled) return '<div class="pa-cell pa-cell--slot"></div>';
  return '<div class="pa-cell"></div>';
}).join("");
const hero = v === "nopic"
  ? '<button class="pa-listen pa-listen--playing" aria-label="Послушать слово">${speaker.replace(/"/g, '\\"')}</button>'
  : '<button class="pa-pic pa-pic--hero"><img src="data:image/webp;base64,${pic}" alt=""><svg class="pa-wave" viewBox="0 0 24 24"><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.8 7.8 0 0 1 0 11"/></svg></button>';
const kbd = ROWS.map((r) => '<div class="pa-kbd__row">' + [...r].map((k) =>
  '<button class="pa-key' + (k === hintKey ? " pa-key--hint" : "") + (k === badKey ? " pa-key--bad" : "") + '">' + k + '</button>').join("") + '</div>').join("");
document.getElementById("stage").innerHTML =
  '<div class="pa-prompt pa-prompt--ask">Набери слово</div>' +
  '<div class="pa-hero">' + hero + '</div>' +
  '<div class="pa-scheme-wrap"><div class="pa-scheme" style="--n:' + WORD.length + '">' + cells + '</div></div>' +
  '<div class="pa-kbd">' + kbd + '</div>';
</script>
</body></html>`;

writeFileSync(path.join(here, "keyboard-v01.html"), html);
console.log("wrote keyboard-v01.html", Math.round(html.length / 1024), "KB");
