const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => Number(v).toLocaleString("ru-RU");
const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)} %` : "—");
const day = (d) => `${d.slice(8)}.${d.slice(5, 7)}`;
const SOURCES = { instagram: "Instagram", friend: "От знакомых", developer: "От разработчика", other: "Другое" };
const languageNames = new Intl.DisplayNames(["ru"], { type: "language" });
const languageName = (code) => { try { return languageNames.of(code); } catch { return code; } };
// Short lists where one row can be 50 times another: the number is always written, the bar only helps the eye.
const bar = (value, max, text) =>
  `<span class="bar-cell"><b>${esc(text)}</b><span class="bar" aria-hidden="true"><span style="width:${max ? Math.max(value ? 1 : 0, (value / max) * 100).toFixed(1) : 0}%"></span></span></span>`;

export function createAdminAudience({ api }) {
  let epoch = 0;
  async function load() {
    const own = ++epoch;
    $("audience-message").textContent = "Считаю…";
    let r;
    try {
      r = await api("/audience");
    } catch (e) {
      if (own === epoch) $("audience-message").textContent = e.message;
      return;
    }
    if (own !== epoch) return;
    const t = r.totals;
    $("audience-stats").innerHTML = [
      ["Подтверждённые аккаунты", num(t.active), `${num(t.specialists)} специалистов, ${num(t.parents)} родителей`],
      ["Заходили за 7 дней", num(t.seen7), `за 30 дней: ${num(t.seen30)}`],
      ["Постоянные", num(t.core), `${r.coreDays} дня и больше за ${r.periodDays} дней`],
      ["Вернулись через неделю", pct(t.returned, t.old), `${num(t.returned)} из ${num(t.old)}`],
      ["Без единой темы", num(t.withoutTopics), `${pct(t.withoutTopics, t.active)} подтверждённых`],
      ["Не подтвердили почту", num(t.pending), "зарегистрировались, но не вошли"],
      ["Удалили аккаунт", num(t.removed), "за всё время"],
      ["Платят", num(t.paying), "без пробного периода"],
    ].map(([label, value, note]) => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div><small>${note}</small></div>`).join("");

    const maxWeek = Math.max(...r.weeks.map((w) => w.joined), 0);
    $("audience-weeks").innerHTML = r.weeks.map((w) =>
      `<tr><td>${day(w.from)} – ${day(w.to)}</td><td>${bar(w.joined, maxWeek, num(w.joined))}</td><td>${!w.joined ? "—" : w.complete ? `${pct(w.returned, w.old)} <small>(${num(w.returned)})</small>` : "ещё рано"}</td></tr>`).join("");
    $("audience-sources").innerHTML = r.sources.map((s) =>
      `<tr><td>${esc(SOURCES[s.source] ?? s.source)}</td><td>${bar(s.joined, r.sources[0].joined, num(s.joined))}</td><td>${pct(s.returned, s.old)}</td></tr>`).join("");
    const languages = r.languages ?? [];
    const maxLanguage = Math.max(...languages.map((x) => x.people), 0);
    $("audience-languages").innerHTML = languages.map((x) =>
      `<tr><td>${esc(x.language ? languageName(x.language) : "ещё не знаем")}</td><td>${bar(x.people, maxLanguage, num(x.people))}</td><td>${num(x.seen30)}</td><td>${esc(Object.entries(x.chosen).sort((a, b) => b[1] - a[1]).map(([code, n]) => `${languageName(code)} ${num(n)}`).join(", ") || "—")}</td></tr>`).join("");
    const maxHours = Math.max(...r.topics.map((x) => x.hours), 0);
    $("audience-topics").innerHTML = r.topics.map((x) =>
      `<tr><td>${esc(x.title)}</td><td>${bar(x.hours, maxHours, `${num(x.hours)} ч`)}</td><td>${num(x.people)}</td></tr>`).join("")
      || '<tr><td colspan="3">За это время занятий не было.</td></tr>';
    $("audience-letters").innerHTML = [
      ["Возвращались и заходили за 30 дней", r.letters.loyal],
      ["Заходили за 30 дней, ещё не закрепились", r.letters.recent],
      ["Не заходили больше 30 дней", r.letters.away],
      ["Всего", r.letters.total],
    ].map(([label, n]) => `<tr><td>${label}</td><td>${num(n)}</td></tr>`).join("");
    $("audience-message").textContent = `Посчитано ${new Date(r.generatedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}, обновляется раз в 10 минут. Без служебных аккаунтов (${num(r.internal)}).`;
  }
  return {
    load,
    clear() {
      epoch++;
      for (const id of ["audience-stats", "audience-weeks", "audience-sources", "audience-languages", "audience-topics", "audience-letters", "audience-message"]) $(id).replaceChildren();
    },
  };
}
