// rows: difficulties, each switched on from a level; the hint chain: «без кружка» ⇒ «знак ставит ребёнок», «без подписей» ⇒ both
// «до 5» / «до 10»: one of the two, always (a radio pair, owner 2026-12-10)
const ROWS = [
  { k: "five", t: "до 5", from: 1, to: 1, pair: "ten", i: "Все числа задачи и ответ — не больше 5." },
  { k: "ten", t: "до 10", from: 2, pair: "five", i: "Числа задачи и ответ — до 10." },
  { k: "sign", t: "Знак ставит ребёнок", from: 3, i: "Без галочки знак «+» или «−» встаёт в пример сам, как только ребёнок сдвинул кружок «меньше — больше». С галочкой — ребёнок ставит его на клавишах." },
  { k: "nocircle", t: "Без кружка", from: 4, needs: ["sign"], i: "Строки «Стало больше / меньше» с кружком нет: ребёнок сразу выбирает знак. Включает «Знак ставит ребёнок»." },
  { k: "extra", t: "Лишнее число", from: 4, i: "Первой строкой в задаче — число, которое для решения не нужно (например, возраст героя). Нажатое, оно на миг сереет и не уходит в решение." },
  { k: "bare", t: "Без подписей", from: 5, needs: ["sign", "nocircle"], i: "В решении нет строк «Было», «Сколько взяла?»: числа встают прямо в пример. Проверка одна, в конце. Включает две строки выше." },
  { k: "word", t: "Ответ словом", from: 5, i: "После верного примера ребёнок выбирает слово ответа: «груша · груши · груш» — согласует слово с числом. Чаще ответы 1–4, где слово отличается от слова в вопросе. Это речевая задача, не математическая." },
];
const NAMES = ["самый лёгкий", "лёгкий", "средний", "трудный", "самый трудный"];
const root = document.getElementById("mx"), head = root.querySelector("thead tr"), body = root.querySelector("tbody");
const inLevel = (r, n) => r.from <= n && (r.to ?? 9) >= n;
const preset = n => Object.fromEntries(ROWS.map(r => [r.k, inLevel(r, n)]));
let level = +new URLSearchParams(location.search).get("level") || 3, v = preset(level);
for (let n = 1; n <= 5; n++) { const th = document.createElement("th"); th.innerHTML = `<button type="button" class="mx-col" data-n="${n}"><i style="height:${14 + (n - 1) * 12}px"></i><b>${n}</b></button>`; head.append(th); }
let open = null;
ROWS.forEach(r => { const tr = document.createElement("tr"); tr.innerHTML = `<td><button type="button" class="mx-name" data-info="${r.k}">${r.t}<span class="mx-i">i</span></button></td>` + [1, 2, 3, 4, 5].map(n => `<td data-n="${n}"><button type="button" class="mx-cell" data-k="${r.k}" data-n="${n}">✓</button></td>`).join(""); body.append(tr); });
const mini = root.querySelector(".mx-mini");
for (let n = 1; n <= 5; n++) { const b = document.createElement("button"); b.type = "button"; b.className = "mx-col mx-col--mini"; b.dataset.n = n; b.innerHTML = `<i style="height:${8 + (n - 1) * 6}px"></i>`; mini.append(b); }
root.querySelector(".mx-more").onclick = e => { const body = root.querySelector(".mx-body"); body.hidden = !body.hidden; e.currentTarget.setAttribute("aria-expanded", !body.hidden); root.classList.toggle("open", !body.hidden); };
root.addEventListener("click", e => {
  const col = e.target.closest(".mx-col"); if (col) { level = +col.dataset.n; v = preset(level); return draw(); }
  const inf = e.target.closest("[data-info]"); if (inf) { open = open === inf.dataset.info ? null : inf.dataset.info; return draw(); }
  const c = e.target.closest(".mx-cell"); if (!c || +c.dataset.n !== level) return;
  const k = c.dataset.k, row = ROWS.find(r => r.k === k);
  if (row.pair) { if (v[k]) return; v[k] = true; v[row.pair] = false; return draw(); }
  const on = !v[k]; v[k] = on;
  if (on) (ROWS.find(r => r.k === k).needs ?? []).forEach(x => v[x] = true);
  else ROWS.filter(r => r.needs?.includes(k)).forEach(r => v[r.k] = false);
  draw();
});
document.querySelectorAll("[data-enum] .enum-btn").forEach(b => b.onclick = () => b.parentNode.querySelectorAll(".enum-btn").forEach(x => x.classList.toggle("enum-btn--active", x === b)));
function draw() {
  const p = preset(level), diffs = ROWS.filter(r => v[r.k] !== p[r.k]);
  root.querySelectorAll(".mx-col").forEach(b => { const n = +b.dataset.n; b.classList.toggle("on", n <= level); b.classList.toggle("cur", n === level); if (!b.classList.contains("mx-col--mini")) b.parentNode.classList.toggle("cur", n === level); });
  root.querySelectorAll("tbody td[data-n]").forEach(td => td.classList.toggle("cur", +td.dataset.n === level));
  root.querySelectorAll(".mx-cell").forEach(c => { const n = +c.dataset.n, r = ROWS.find(x => x.k === c.dataset.k), mine = n === level;
    c.classList.toggle("box", mine); c.classList.toggle("has", mine ? v[r.k] : inLevel(r, n)); c.classList.toggle("radio", !!r.pair); c.classList.toggle("diff", mine && v[r.k] !== p[r.k]);
    c.setAttribute("aria-pressed", mine ? v[r.k] : ""); });
  body.querySelectorAll(".mx-info").forEach(x => x.remove());
  root.querySelectorAll(".mx-name").forEach(b => b.classList.toggle("open", b.dataset.info === open));
  if (open) { const r = ROWS.find(x => x.k === open), tr = body.querySelector(`[data-info="${open}"]`).closest("tr"), info = document.createElement("tr");
    info.className = "mx-info"; info.innerHTML = `<td colspan="6"><div>${r.i}</div></td>`; tr.after(info); }
  window.dispatchEvent(new CustomEvent("mx-change", { detail: { ...v } }));
  const list = root.querySelector(".mx-list"); if (list) list.textContent = ROWS.filter(r => v[r.k]).map(r => r.pair ? r.t : r.t.toLowerCase()).join(" · ") || "без усложнений";
  const now = root.querySelector(".mx-now"); now.classList.toggle("custom", diffs.length > 0);
  now.textContent = `Уровень ${level} · ${NAMES[level - 1]}${diffs.length ? " · изменён" : ""}`;
  root.querySelector(".mx-note").innerHTML = diffs.length
    ? `Изменено вручную: <b>${diffs.map(r => (v[r.k] ? "+ " : "− ") + (r.pair ? r.t : r.t.toLowerCase())).join(", ")}</b>. Нажмите на столбик, чтобы вернуть уровень.`
    : "Нажмите на столбик — галочки выставятся по уровню. Галочки в выбранном столбике можно снять или поставить.";
}
draw();
