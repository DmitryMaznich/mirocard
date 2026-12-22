// Форма проверки фраз «Выбери слово» ×2 и «Да / Нет» на слух (docs/verbs-choice-modes.md).
// Один HTML-файл со звуком внутри: node tools/verbs_v2/choice-review.mjs [out.html]
// Отметки хранятся в браузере; «Скопировать итог» даёт список плохих фраз для перезаписи.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(dir, "../../docs/mockups/verbs-choice-2026-12-21/voice-review.html");
const deck = JSON.parse(readFileSync(join(dir, "deck.json"), "utf8"));
const voice = JSON.parse(readFileSync(join(dir, "choice-voice.json"), "utf8"));
const verbs = deck.cards.filter((c) => c.primary).map((c) => ({ id: c.conceptId, label: c.label }));
const b64 = (p) => readFileSync(join(dir, p)).toString("base64");
const audio = {};
for (const v of verbs) {
  for (const k of ["orh", "ort", "q", "yes", "no"]) audio[`${k}_${v.id}`] = b64(`audio/${k}_${v.id}.mp3`);
  audio[`w_${v.id}`] = b64(`audio/${v.id}.mp3`);
}
// the verb whose tail was recorded right after this head («Ест или… пьёт?»)
const nextOf = Object.fromEntries(Object.entries(voice).map(([id, v]) => [v.tail?.from, id]).filter(([k]) => k));
const data = verbs.map((v) => ({ ...v, next: nextOf[v.id] }));

const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Глаголы — проверка фраз</title>
<style>
body{font:16px/1.4 system-ui,sans-serif;margin:0;background:#f6f3ec;color:#1f2937}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #e5e2da;padding:10px 14px;z-index:2;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
h1{font-size:18px;margin:0 auto 0 0}
.wrap{max-width:900px;margin:0 auto;padding:12px}
.help{background:#fff;border-radius:12px;padding:10px 14px;margin-bottom:12px;font-size:14px;color:#4b5563}
.verb{background:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px}
.verb h2{font-size:17px;margin:0 0 8px}
.row{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #f0ede6;flex-wrap:wrap}
.row:first-of-type{border-top:0}
.play{border:0;background:#e8f1ef;color:#2f6f65;border-radius:10px;padding:8px 12px;font-size:15px;cursor:pointer;min-width:250px;text-align:left}
.play.on{background:#2f6f65;color:#fff}
.mark{border:1px solid #d6d6d1;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:14px}
.mark.ok.sel{background:#dcfce7;border-color:#16a34a}
.mark.bad.sel{background:#fee2e2;border-color:#dc2626}
.note{flex:1;min-width:140px;border:1px solid #d6d6d1;border-radius:8px;padding:6px 8px;font-size:14px}
.btn{border:0;background:#2f6f65;color:#fff;border-radius:10px;padding:8px 14px;font-size:15px;cursor:pointer}
.btn.ghost{background:#eee;color:#1f2937}
#stat{font-size:14px;color:#4b5563}
textarea{width:100%;height:160px;margin-top:8px;font:13px monospace}
</style>
<header><h1>Глаголы — проверка фраз</h1><span id="stat"></span>
<button class="btn ghost" id="random">Случайная пара «или»</button>
<button class="btn" id="copy">Скопировать итог</button></header>
<div class="wrap">
<div class="help">В каждой строке — что услышит ребёнок. «X или… Y?» склеен из двух записей (пауза 120 мс, как в приложении).
В игре пары любые — проверяйте и «Случайную пару». Отметьте <b>✓</b> или <b>✗</b>, при ✗ напишите, что не так
(обрезано, лишний звук, ударение, интонация). Отметки сохраняются в этом браузере. В конце — «Скопировать итог» и пришлите текст.</div>
<div id="list"></div><textarea id="out" readonly hidden></textarea></div>
<script>
const AUDIO = ${JSON.stringify(audio)};
const VERBS = ${JSON.stringify(data)};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const KEY = "verbs-choice-review";
const marks = JSON.parse(localStorage.getItem(KEY) || "{}");
const save = () => { localStorage.setItem(KEY, JSON.stringify(marks)); stat(); };
const label = Object.fromEntries(VERBS.map((v) => [v.id, v.label]));
let current = null;
function playSeq(keys, btn) {
  if (current) { current.stop = true; current.audio?.pause(); current.btn?.classList.remove("on"); }
  const job = { btn }; current = job; btn?.classList.add("on");
  let i = 0;
  const next = () => {
    if (job.stop) return;
    if (i >= keys.length) { btn?.classList.remove("on"); return; }
    const a = new Audio("data:audio/mpeg;base64," + AUDIO[keys[i++]]);
    job.audio = a; a.onended = () => setTimeout(next, 120); a.play();
  };
  next();
}
function rows(v) {
  const n = v.next;
  return [
    ["or", cap(v.label) + " или… " + label[n] + "?", ["orh_" + v.id, "ort_" + n]],
    ["q", cap(v.label) + "?", ["q_" + v.id]],
    ["yes", "Да, " + v.label + "!", ["yes_" + v.id]],
    ["no", "Нет, не " + v.label + ". (+ слово " + label[n] + ")", ["no_" + v.id, "w_" + n]],
  ];
}
const list = document.getElementById("list");
for (const v of VERBS) {
  const box = document.createElement("div"); box.className = "verb";
  box.innerHTML = "<h2>" + cap(v.label) + "</h2>";
  for (const [kind, text, keys] of rows(v)) {
    const id = v.id + ":" + kind;
    const r = document.createElement("div"); r.className = "row";
    const p = document.createElement("button"); p.className = "play"; p.textContent = "▶ " + text;
    p.onclick = () => playSeq(keys, p);
    const ok = document.createElement("button"); ok.className = "mark ok"; ok.textContent = "✓";
    const bad = document.createElement("button"); bad.className = "mark bad"; bad.textContent = "✗";
    const note = document.createElement("input"); note.className = "note"; note.placeholder = "что не так";
    const m = marks[id] || {};
    const paint = () => { ok.classList.toggle("sel", m.v === "ok"); bad.classList.toggle("sel", m.v === "bad"); };
    note.value = m.note || ""; paint();
    ok.onclick = () => { m.v = m.v === "ok" ? undefined : "ok"; marks[id] = m; paint(); save(); };
    bad.onclick = () => { m.v = m.v === "bad" ? undefined : "bad"; marks[id] = m; paint(); save(); };
    note.oninput = () => { m.note = note.value; if (note.value && !m.v) { m.v = "bad"; paint(); } marks[id] = m; save(); };
    r.append(p, ok, bad, note); box.append(r);
  }
  list.append(box);
}
function stat() {
  const all = VERBS.length * 4, vals = Object.values(marks);
  const done = vals.filter((m) => m.v).length, bad = vals.filter((m) => m.v === "bad").length;
  document.getElementById("stat").textContent = "Проверено " + done + " из " + all + ", плохих " + bad;
}
stat();
document.getElementById("random").onclick = (e) => {
  const a = VERBS[Math.floor(Math.random() * VERBS.length)];
  let b; do { b = VERBS[Math.floor(Math.random() * VERBS.length)]; } while (b === a);
  e.target.textContent = "▶ " + cap(a.label) + " или… " + b.label + "?";
  playSeq(["orh_" + a.id, "ort_" + b.id], null);
};
document.getElementById("copy").onclick = async () => {
  const lines = ["Проверка фраз verbs_v2: " + document.getElementById("stat").textContent];
  for (const [id, m] of Object.entries(marks)) if (m.v === "bad") lines.push("✗ " + id + (m.note ? " — " + m.note : ""));
  const text = lines.join("\\n");
  const out = document.getElementById("out"); out.hidden = false; out.value = text;
  try { await navigator.clipboard.writeText(text); } catch { out.select(); }
};
</script></html>`;
writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(1) + " MB");
