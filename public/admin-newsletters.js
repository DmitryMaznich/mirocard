const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => Number(v ?? 0).toLocaleString("ru-RU");
const when = (v) => (v ? new Date(v).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : "");
const GROUPS = [
  ["loyal", "Постоянные", "Возвращались и заходили за 30 дней"],
  ["recent", "Новички", "Заходили за 30 дней, ещё не закрепились"],
  ["away", "Давно не были", "Не заходили больше 30 дней"],
  ["all", "Все согласившиеся", "Все три группы вместе"],
];
const STATES = { draft: "Черновик", sending: "Отправляется", paused: "Остановлено", done: "Отправлено" };
const TEMPLATES = [
  { title: "Личный вопрос", note: "Короткое письмо от вас. Ответ придёт в Telegram-бот", audience: "loyal", subject: "{имя}, можно один вопрос?", preview: "Хватит одного предложения в ответ",
    body: "Здравствуйте, {имя}!\n\nМеня зовут Дмитрий, я автор Mironium. Вы занимаетесь в приложении не первую неделю, и ваше мнение для меня очень важно.\n\n**Чего вам больше всего не хватает в Mironium?**\n\nПросто ответьте на это письмо, хватит одного предложения. Я читаю каждый ответ сам, и от них зависит, что я сделаю следующим.\n\nСпасибо, что вы с нами!\nДмитрий" },
  { title: "Новая тема", note: "Картинка, что внутри, одна кнопка", audience: "all", subject: "Новая тема: печатные буквы", preview: "Листы для печати и письмо пальцем на экране",
    body: "Здравствуйте, {имя}!\n\nВ Mironium есть тема **«Печатные буквы»** – для тех, кто только начинает писать.\n\n![Буква А в теме «Печатные буквы»](https://app.mironium.com/email/print-letters.jpg)\n\nЧто внутри:\n\n- готовые тетради и свои листы для печати\n- письмо пальцем прямо на экране\n- игра «Почини букву»\n\n[Открыть Mironium](https://app.mironium.com/)\n\nЕсли что-то не получится, ответьте на это письмо, я помогу.\n\nДмитрий, автор Mironium" },
  { title: "Важное изменение", note: "Что меняется, с какого дня и что делать", audience: "all", subject: "Что изменится в Mironium", preview: "Коротко: что, с какого дня и что делать",
    body: "Здравствуйте, {имя}!\n\nС [дата] в Mironium изменится [что именно].\n\nЧто это значит для вас:\n\n- [что меняется]\n- [что остаётся как было]\n- [что нужно сделать и до какого дня]\n\n[Открыть Mironium](https://app.mironium.com/)\n\nЕсли есть вопросы, просто ответьте на это письмо.\n\nДмитрий, автор Mironium" },
];

export function createAdminNewsletters({ api, confirmAction, toast }) {
  let epoch = 0, data = null, id = null, audience = "loyal", saved = "", busy = false, previewTimer, pollTimer, previewRun = 0;
  const post = (path, body) => api(`/newsletters${path}`, { method: "POST", body: JSON.stringify(body ?? {}) });
  const form = () => ({ subject: $("nl-subject").value, preview: $("nl-preview").value, body: $("nl-body").value, audience, skipFreeAccess: $("nl-skip").checked });
  const dirty = () => JSON.stringify(form()) !== saved;
  const current = () => data?.letters.find((n) => n.id === id);
  const group = () => data?.groups[$("nl-skip").checked ? "withoutFreeAccess" : "everyone"] ?? {};
  const say = (text) => { $("nl-message").textContent = text; };

  function renderGroups() {
    $("nl-groups").innerHTML = GROUPS.map(([key, title, note]) =>
      `<button type="button" class="nl-option" role="radio" data-group="${key}" aria-checked="${key === audience}"><span><b>${title}</b><small>${note}</small></span><i>${num(group()[key])}</i></button>`).join("");
    $("nl-tired").textContent = data?.tired ? `Не войдут ${num(data.tired)}: уже получили два письма за 30 дней.` : "";
  }
  function renderSend() {
    const count = group()[audience] ?? 0;
    const tested = !dirty() && current()?.tested;
    $("nl-send").textContent = `Отправить: ${num(count)}`;
    $("nl-send").disabled = busy || !tested || !count;
    $("nl-save").disabled = $("nl-test").disabled = busy;
    const days = data?.perDay ? Math.ceil(count / data.perDay) : 0;
    $("nl-check").textContent = !data ? "" : `${tested ? "Проба отправлена, можно отправлять всем." : `Сначала отправьте пробу себе (${data.testTo}).`} Лимит – ${num(data.perDay)} писем в сутки, рассылка займёт ${days <= 1 ? "до суток" : `примерно столько суток: ${days}`}.`;
  }
  function renderList() {
    $("nl-list").innerHTML = data.letters.map((n) => {
      const s = n.stats;
      const line = s ? `Отправлено ${num(s.sent)} из ${num(s.total)}${s.failed ? `, не дошло ${num(s.failed)}` : ""}${s.skipped ? `, пропущено ${num(s.skipped)}` : ""}. Зашли ${num(s.came)}, отписались ${num(s.left)}.` : `Изменён ${when(n.updatedAt ?? n.createdAt)}`;
      const actions = n.state === "draft" ? [["open", "Открыть"], ["delete", "Удалить"]] : n.state === "sending" ? [["pause", "Остановить"]] : n.state === "paused" ? [["resume", "Продолжить"], ["copy", "Копия"]] : [["copy", "Копия"]];
      return `<div class="nl-row"><div><b>${esc(n.subject || "Без темы")}</b><p class="muted">${STATES[n.state] ?? esc(n.state)}${n.startedAt ? ` · ${when(n.startedAt)}` : ""} · ${GROUPS.find((g) => g[0] === n.audience)?.[1] ?? ""}<br>${line}${n.pauseReason ? `<br>${esc(n.pauseReason)}` : ""}</p></div><div class="nl-actions">${actions.map(([a, t]) => `<button class="btn" data-act="${a}" data-id="${esc(n.id)}">${t}</button>`).join("")}</div></div>`;
    }).join("") || '<p class="empty-note">Писем пока не было.</p>';
    clearTimeout(pollTimer);
    if (data.letters.some((n) => n.state === "sending")) pollTimer = setTimeout(() => { if (!$("newsletters-view").hidden) load(); }, 15000);
  }
  const render = () => { renderGroups(); renderSend(); renderList(); };

  async function preview() {
    const run = ++previewRun;
    let r;
    try { r = await post("/preview", form()); } catch (e) { say(e.message); return; }
    if (run !== previewRun) return;
    $("nl-subject-shown").textContent = r.subject;
    $("nl-preview-shown").textContent = $("nl-preview").value;
    $("nl-frame").srcdoc = r.html;
    $("nl-problems").hidden = !r.problems.length;
    $("nl-problems").innerHTML = r.problems.map((p) => `<li>${esc(p)}</li>`).join("");
  }
  const changed = () => { renderSend(); clearTimeout(previewTimer); previewTimer = setTimeout(preview, 300); };
  function fill(n, nextId) {
    id = nextId;
    audience = n.audience;
    $("nl-subject").value = n.subject; $("nl-preview").value = n.preview; $("nl-body").value = n.body; $("nl-skip").checked = !!n.skipFreeAccess;
    saved = nextId ? JSON.stringify(form()) : "";
    renderGroups(); renderSend(); preview();
  }
  const mayReplace = async () => !$("nl-body").value.trim() || !dirty() || TEMPLATES.some((t) => t.body === $("nl-body").value) || confirmAction("Заменить текст?", "Несохранённые изменения в письме пропадут.", "Заменить");

  async function save() {
    const body = form();
    const r = await post("", { ...body, id });
    id = r.id;
    saved = JSON.stringify(body);
  }
  async function run(work) {
    if (busy) return;
    busy = true;
    renderSend();
    try { say(""); await work(); } catch (e) { say(e.message); toast(e.message); }
    busy = false;
    if (data) render();
  }
  async function load() {
    const own = ++epoch;
    try {
      const r = await api("/newsletters");
      if (own !== epoch) return;
      data = r;
      if (!$("nl-body").value) fill(TEMPLATES[0], null);
      render();
    } catch (e) { if (own === epoch) say(e.message); }
  }

  $("nl-kinds").innerHTML = TEMPLATES.map((t, i) => `<button type="button" class="nl-option" data-kind="${i}"><span><b>${t.title}</b><small>${t.note}</small></span></button>`).join("");
  $("nl-kinds").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-kind]");
    // A template replaces the text of the open draft; the group and the draft itself stay unless it is a new letter.
    if (b && await mayReplace()) { const t = TEMPLATES[b.dataset.kind], keep = id; fill({ ...t, skipFreeAccess: $("nl-skip").checked }, null); id = keep; }
  });
  $("nl-new").addEventListener("click", async () => { if (await mayReplace()) fill(TEMPLATES[0], null); });
  $("nl-groups").addEventListener("click", (e) => { const b = e.target.closest("[data-group]"); if (b) { audience = b.dataset.group; renderGroups(); renderSend(); } });
  $("nl-skip").addEventListener("change", () => { renderGroups(); renderSend(); });
  for (const field of ["nl-subject", "nl-preview", "nl-body"]) $(field).addEventListener("input", changed);
  $("nl-save").addEventListener("click", () => run(async () => { await save(); await load(); toast("Черновик сохранён."); }));
  $("nl-test").addEventListener("click", () => run(async () => { await save(); data = await post(`/${id}/test`); toast(`Проба ушла на ${data.testTo}.`); }));
  $("nl-send").addEventListener("click", async () => {
    const count = group()[audience];
    if (!await confirmAction("Отправить письмо?", `«${$("nl-subject").value}». Группа: ${GROUPS.find((g) => g[0] === audience)[1]}, получателей: ${num(count)}. Отправку можно остановить, но ушедшие письма вернуть нельзя.`, "Отправить")) return;
    await run(async () => {
      data = await post(`/${id}/send`, { confirmed: true, expected: count });
      fill(TEMPLATES[0], null);
      toast("Отправка началась.");
    });
    await load();
  });
  $("nl-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    const n = b && data.letters.find((x) => x.id === b.dataset.id);
    if (!n) return;
    const act = b.dataset.act;
    if (act === "open" || act === "copy") {
      if (await mayReplace()) { fill(n, act === "open" ? n.id : null); $("newsletters-heading").scrollIntoView(); }
      return;
    }
    if (act === "delete" && !await confirmAction("Удалить черновик?", `«${n.subject || "Без темы"}» пропадёт.`, "Удалить")) return;
    await run(async () => { data = await post(`/${n.id}/${act}`); if (act === "delete" && id === n.id) fill(TEMPLATES[0], null); });
  });
  $("newsletters-view").addEventListener("click", (e) => {
    const b = e.target.closest("[data-width]");
    if (!b) return;
    $("nl-frame").classList.toggle("nl-phone", b.dataset.width === "phone");
    document.querySelectorAll("[data-width]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  });

  return {
    load,
    clear() {
      epoch++; previewRun++; data = null; id = null; saved = "";
      clearTimeout(pollTimer); clearTimeout(previewTimer);
      for (const f of ["nl-subject", "nl-preview", "nl-body"]) $(f).value = "";
      $("nl-skip").checked = false;
      for (const f of ["nl-groups", "nl-list", "nl-message", "nl-tired", "nl-check", "nl-problems", "nl-subject-shown", "nl-preview-shown"]) $(f).replaceChildren();
      $("nl-frame").srcdoc = "";
    },
  };
}
