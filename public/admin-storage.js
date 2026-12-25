const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mb = (v) => (v === null || v === undefined ? "нет данных" : v >= 1000 ? `${(v / 1000).toFixed(1).replace(".", ",")} ГБ` : `${v} МБ`);
const KINDS = { wiped: "Данные стёрты, вход восстановлен", empty_login: "Возможный сброс", topics_restored: "Загрузка тем" };

function before(s) {
  if (!s) return "состояние до сброса неизвестно";
  return `до сброса: занято ${mb(s.usedMB)} из ${mb(s.quotaMB)}, тем ${s.topics ?? "?"}, ${s.persistence === "granted" ? "хранилище защищено" : "без защиты"}, ${s.standalone ? "с домашнего экрана" : "в браузере"}`;
}
function details({ kind, data }) {
  if (kind === "topics_restored") return `вернулось ${data.done} из ${data.total} за ${data.seconds} с${data.noSpace ? ", не хватило места" : data.failed ? `, ошибок: ${data.failed}` : ""}`;
  return `${kind === "wiped" && !data.ok ? "данные аккаунта не загрузились; " : ""}${before(data.before)}`;
}

export function createAdminStorage({ api }) {
  let epoch = 0;
  async function load() {
    const own = ++epoch;
    $("storage-message").textContent = "Загрузка…";
    let r;
    try {
      r = await api(`/storage?days=${$("storage-days").value}`);
    } catch (e) {
      if (own === epoch) $("storage-message").textContent = e.message;
      return;
    }
    if (own !== epoch) return;
    $("storage-stats").innerHTML = [
      ["Устройств сообщили о себе", r.devices.reduce((n, d) => n + d.count, 0)],
      ["Сбросов", r.counts.wiped ?? 0],
      ["Возможных сбросов", r.counts.empty_login ?? 0],
      ["Загрузок тем кнопкой", r.counts.topics_restored ?? 0],
    ].map(([label, n]) => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${esc(n)}</div></div>`).join("");
    $("storage-devices").innerHTML = r.devices.map((d) =>
      `<tr><td>${esc(d.device ?? "Неизвестно")}</td><td data-label="Всего">${esc(d.count)}</td><td data-label="Защищено">${esc(d.protected)}</td><td data-label="На домашнем экране">${esc(d.standalone)}</td><td data-label="Занято">${esc(mb(d.usedMB))}</td><td data-label="Доступно">${esc(mb(d.quotaMB))}</td></tr>`).join("");
    $("storage-events").innerHTML = r.events.map((e) =>
      `<tr><td>${esc(new Date(e.at).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }))}</td><td>${esc(e.email)}</td><td>${esc(e.device ?? "Неизвестно")}</td><td>${esc(KINDS[e.kind] ?? e.kind)}</td><td>${esc(details(e))}</td></tr>`).join("");
    $("storage-message").textContent = r.events.length
      ? "«Возможный сброс»: вошли с паролем на пустом устройстве, хотя за месяц аккаунт уже открывали на таком же. Это может быть и второе устройство."
      : "Сбросов за это время не было.";
  }
  $("storage-days").addEventListener("change", load);
  return {
    load,
    clear() {
      epoch++;
      for (const id of ["storage-stats", "storage-devices", "storage-events", "storage-message"]) $(id).replaceChildren();
    },
  };
}
