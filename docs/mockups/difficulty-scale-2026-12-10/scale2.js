// rows: difficulties, each switched on from a level; the hint chain: «без кружка» ⇒ «знак ставит ребёнок», «без подписей» ⇒ both
const ROWS = [
  { k: "ten", t: "Числа до 10", off: "иначе до 5", from: 2 },
  { k: "sign", t: "Знак ставит ребёнок", off: "иначе встаёт сам", from: 3 },
  { k: "nocircle", t: "Без кружка «больше — меньше»", from: 4, needs: ["sign"] },
  { k: "extra", t: "Лишнее число в тексте", from: 4 },
  { k: "bare", t: "Без подписей в решении", from: 5, needs: ["sign", "nocircle"] },
  { k: "word", t: "Ответ словом", off: "груша · груши · груш", from: 5 },
];
const NAMES = ["самый лёгкий", "лёгкий", "средний", "трудный", "самый трудный"];
const root = document.getElementById("mx"), head = root.querySelector("thead tr"), body = root.querySelector("tbody");
const preset = n => Object.fromEntries(ROWS.map(r => [r.k, r.from <= n]));
let level = +new URLSearchParams(location.search).get("level") || 3, v = preset(level);
for (let n = 1; n <= 5; n++) { const th = document.createElement("th"); th.innerHTML = `<button type="button" class="mx-col" data-n="${n}"><i style="height:${14 + (n - 1) * 12}px"></i><b>${n}</b></button>`; head.append(th); }
ROWS.forEach(r => { const tr = document.createElement("tr"); tr.innerHTML = `<td>${r.t}${r.off ? `<small>${r.off}</small>` : ""}</td>` + [1, 2, 3, 4, 5].map(n => `<td data-n="${n}"><button type="button" class="mx-cell" data-k="${r.k}" data-n="${n}">✓</button></td>`).join(""); body.append(tr); });
root.addEventListener("click", e => {
  const col = e.target.closest(".mx-col"); if (col) { level = +col.dataset.n; v = preset(level); return draw(); }
  const c = e.target.closest(".mx-cell"); if (!c || +c.dataset.n !== level) return;
  const k = c.dataset.k, on = !v[k]; v[k] = on;
  if (on) (ROWS.find(r => r.k === k).needs ?? []).forEach(x => v[x] = true);
  else ROWS.filter(r => r.needs?.includes(k)).forEach(r => v[r.k] = false);
  draw();
});
document.querySelectorAll("[data-enum] .enum-btn").forEach(b => b.onclick = () => b.parentNode.querySelectorAll(".enum-btn").forEach(x => x.classList.toggle("enum-btn--active", x === b)));
function draw() {
  const p = preset(level), diffs = ROWS.filter(r => v[r.k] !== p[r.k]);
  root.querySelectorAll(".mx-col").forEach(b => { const n = +b.dataset.n; b.classList.toggle("on", n <= level); b.classList.toggle("cur", n === level); b.parentNode.classList.toggle("cur", n === level); });
  root.querySelectorAll("tbody td[data-n]").forEach(td => td.classList.toggle("cur", +td.dataset.n === level));
  root.querySelectorAll(".mx-cell").forEach(c => { const n = +c.dataset.n, r = ROWS.find(x => x.k === c.dataset.k), mine = n === level;
    c.classList.toggle("box", mine); c.classList.toggle("has", mine ? v[r.k] : r.from <= n); c.classList.toggle("diff", mine && v[r.k] !== p[r.k]);
    c.setAttribute("aria-pressed", mine ? v[r.k] : ""); });
  const now = root.querySelector(".mx-now"); now.classList.toggle("custom", diffs.length > 0);
  now.textContent = `Уровень ${level} · ${NAMES[level - 1]}${diffs.length ? " · изменён" : ""}`;
  root.querySelector(".mx-note").innerHTML = diffs.length
    ? `Изменено вручную: <b>${diffs.map(r => (v[r.k] ? "+ " : "− ") + r.t.toLowerCase()).join(", ")}</b>. Нажмите на столбик, чтобы вернуть уровень.`
    : "Нажмите на столбик — галочки выставятся по уровню. Галочки в выбранном столбике можно снять или поставить.";
}
draw();
