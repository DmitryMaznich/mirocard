// «Вычитка»: links for the people who check translations, and what they corrected.
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LANGUAGES = { sl: "словенский", uk: "украинский", en: "английский" };
const urlOf = (code) => `${location.origin}/review.html#${code}`;

function fixRow(f) {
  const edits = Object.entries(f.fields).map(([k, v]) => `<s>${esc(f.shown[k])}</s> → <strong>${esc(v)}</strong>`);
  if (f.wrongPictures.length) edits.push(`не подходят картинки: ${esc(f.wrongPictures.join(", "))}`);
  if (f.badSounds.length) edits.push(`перезаписать: ${esc(f.badSounds.join(" / "))}`);
  if (f.comment) edits.push(`«${esc(f.comment)}»`);
  return `<tr><td>${esc(f.source.label)}</td><td>${edits.join("<br>")}</td></tr>`;
}

export function createAdminReviews({ api }) {
  let epoch = 0;
  async function load(message = "") {
    const own = ++epoch;
    let r;
    try { r = await api("/reviews"); } catch (e) { if (own === epoch) $("reviews-message").textContent = e.message; return; }
    if (own !== epoch) return;
    const chosen = $("reviews-pack").value;
    $("reviews-pack").innerHTML = r.packs.map((p) => `<option value="${esc(p.topic)}.${esc(p.language)}">${esc(p.title)}, ${esc(LANGUAGES[p.language] ?? p.language)}</option>`).join("");
    if (chosen) $("reviews-pack").value = chosen;
    $("reviews-message").textContent = message;
    $("reviews-list").innerHTML = r.links.map((l) => `<section class="directory review-link"><div class="review-head"><div><strong>${esc(l.title)}, ${esc(LANGUAGES[l.language] ?? l.language)}: ${esc(l.person)}</strong><p class="muted">Проверено ${esc(l.done)} из ${esc(l.total)}, с правками ${esc(l.fixes.length)}</p></div><button class="btn" data-revoke="${esc(l.code)}">Закрыть ссылку</button></div><input readonly aria-label="Ссылка" value="${esc(urlOf(l.code))}">${l.fixes.length ? `<div class="table-scroll"><table class="users-table"><thead><tr><th>Русский</th><th>Правка</th></tr></thead><tbody>${l.fixes.map(fixRow).join("")}</tbody></table></div>` : ""}</section>`).join("");
  }
  $("reviews-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const [topic, language] = $("reviews-pack").value.split(".");
    try {
      await api("/reviews", { method: "POST", body: JSON.stringify({ topic, language, person: $("reviews-person").value }) });
      $("reviews-person").value = "";
      await load("Ссылка создана, скопируйте её ниже.");
    } catch (err) { $("reviews-message").textContent = err.message; }
  });
  $("reviews-list").addEventListener("focusin", (e) => { if (e.target.matches("input[readonly]")) e.target.select(); });
  $("reviews-list").addEventListener("click", async (e) => {
    const code = e.target.dataset?.revoke;
    if (!code) return;
    // Two presses instead of a dialog: the link stops working for the reader at once
    if (!e.target.dataset.armed) { e.target.dataset.armed = "1"; e.target.textContent = "Точно закрыть?"; return; }
    try { await api(`/reviews/${code}`, { method: "DELETE" }); await load("Ссылка закрыта. Ответы сохранены в базе."); } catch (err) { $("reviews-message").textContent = err.message; }
  });
  return { load: () => load(), clear() { epoch++; $("reviews-list").replaceChildren(); $("reviews-pack").replaceChildren(); $("reviews-message").textContent = ""; } };
}
