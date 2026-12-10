const AXES = [
  { k: "numbers", label: "Числа", opts: [["5", "до 5"], ["10", "до 10"]] },
  { k: "support", label: "Подсказки", opts: [["s1", "Кружок, знак сам"], ["s2", "Кружок, знак ставит ребёнок"], ["s3", "Только знак"], ["s4", "Без подсказок"]] },
  { k: "extra", label: "Лишнее число в тексте", opts: [["off", "Нет"], ["on", "Есть"]] },
  { k: "answer", label: "Ответ", opts: [["number", "Числом"], ["word", "Числом и словом"]] },
];
const LEVELS = [
  { numbers: "5", support: "s1", extra: "off", answer: "number" },
  { numbers: "10", support: "s1", extra: "off", answer: "number" },
  { numbers: "10", support: "s2", extra: "off", answer: "number" },
  { numbers: "10", support: "s3", extra: "on", answer: "number" },
  { numbers: "10", support: "s4", extra: "on", answer: "word" },
];
const NAMES = ["Самый лёгкий", "Лёгкий", "Средний", "Трудный", "Самый трудный"];
const SHORT = { numbers: { 5: "числа до 5", 10: "числа до 10" }, support: { s1: "кружок, знак сам", s2: "знак ставит ребёнок", s3: "только знак", s4: "без подсказок" },
  extra: { off: "без лишнего числа", on: "лишнее число" }, answer: { number: "ответ числом", word: "ответ словом" } };
const root = document.getElementById("lvl"), bars = root.querySelector(".lvl-bars"), fine = root.querySelector(".lvl-fine");
let v = { ...LEVELS[(+new URLSearchParams(location.search).get("level") || 3) - 1] };
const same = (a, b) => AXES.every(x => a[x.k] === b[x.k]);
const levelOf = s => LEVELS.findIndex(l => same(l, s));
const nearest = s => LEVELS.map((l, i) => [AXES.filter(x => l[x.k] === s[x.k]).length, i]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0][1];
LEVELS.forEach((_, i) => { const b = document.createElement("button"); b.type = "button"; b.className = "lvl-bar"; b.setAttribute("role", "radio");
  b.innerHTML = `<i style="height:${22 + i * 14}px"></i><b>${i + 1}</b>`; b.onclick = () => { v = { ...LEVELS[i] }; draw(); }; bars.append(b); });
AXES.forEach(x => { const d = document.createElement("div"); d.innerHTML = `<div class="lvl-f-label">${x.label}<em></em></div><div class="param-enum-group">${x.opts.map(([k, t]) => `<button class="enum-btn" data-k="${x.k}" data-v="${k}">${t}</button>`).join("")}</div>`; fine.append(d); });
fine.onclick = e => { const b = e.target.closest("[data-k]"); if (b) { v[b.dataset.k] = b.dataset.v; draw(); } };
root.querySelector(".lvl-fine-toggle").onclick = e => { const o = fine.hidden; fine.hidden = !o; e.currentTarget.setAttribute("aria-expanded", o); };
document.querySelectorAll("[data-enum] .enum-btn").forEach(b => b.onclick = () => { b.parentNode.querySelectorAll(".enum-btn").forEach(x => x.classList.toggle("enum-btn--active", x === b)); });
function draw() {
  const lv = levelOf(v), custom = lv < 0, n = custom ? nearest(v) : lv, prev = LEVELS[n - 1];
  root.classList.toggle("custom", custom);
  [...bars.children].forEach((b, i) => { b.classList.toggle("on", i <= n); b.classList.toggle("cur", i === n); b.setAttribute("aria-checked", i === lv); });
  root.querySelector(".lvl-now").innerHTML = custom ? `Своя настройка<small>ближе всего к уровню ${n + 1} · нажмите на деление, чтобы вернуть уровень</small>`
    : `Уровень ${n + 1} из 5 · ${NAMES[n]}${prev ? `<small>Добавилось: ${AXES.filter(x => prev[x.k] !== v[x.k]).map(x => SHORT[x.k][v[x.k]]).join(", ")}</small>` : "<small>Начните отсюда</small>"}`;
  root.querySelector(".lvl-has").innerHTML = AXES.map(x => `<span class="${!custom && prev && prev[x.k] !== v[x.k] ? "new" : ""}">${SHORT[x.k][v[x.k]]}</span>`).join("");
  fine.querySelectorAll("[data-k]").forEach(b => b.classList.toggle("enum-btn--active", v[b.dataset.k] === b.dataset.v));
  fine.querySelectorAll(".lvl-f-label em").forEach((em, i) => { const x = AXES[i]; em.textContent = custom || v[x.k] === LEVELS[n][x.k] ? "" : ""; });
}
draw();
