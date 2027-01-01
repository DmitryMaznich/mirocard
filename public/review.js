// Proofreading by link (docs/localization/proofreading.md). The page speaks the language being checked.
const UI = {
  sl: {
    h: (t) => `Pregled prevoda: ${t}`, intro: ["To so besede iz aplikacije za otroke. Otrok jih bere in posluša ob slikah.", "Če je vse prav, pritisnite »Prav«. Če ni, besedo kar popravite.", "Poslušajte posnetke. Če se kateri sliši narobe, ob njem pritisnite »Slabo zveni«.", "Če beseda ne ustreza kateri od slik, se dotaknite te slike.", "Vse se shrani samo. Lahko prekinete in nadaljujete kadar koli z isto povezavo."],
    count: (a, b) => `Pregledano ${a} od ${b}`, next: "Naslednja", all: "Vse je pregledano. Hvala!", saving: "Shranjevanje …", saved: "Shranjeno", bad: "Ni shranjeno, poskušam znova …",
    sounds: "Posnetki", playAll: "Poslušaj vse", badSound: "Slabo zveni", noSound: "Posnetka ni mogoče predvajati.",
    label: "Beseda", command: "Navodilo otroku", line: "Besedilo na zaslonu", phrases: "Povedi s to besedo", comment: "Opomba (če je potrebna)", ok: "Prav", fix: "Popravek shranjen", out: "Že izločena", wrong: "Ne ustreza", original: "rusko", gone: "Povezava ne deluje več.", fail: "Strani ni mogoče naložiti. Preverite povezavo in poskusite znova.", changed: "Besedilo se je spremenilo. Osvežite stran.",
  },
  uk: {
    h: (t) => `Перевірка перекладу: ${t}`, intro: ["Це слова із застосунку для дітей. Дитина читає й чує їх разом із картинками.", "Якщо все правильно, натисніть «Правильно». Якщо ні, просто виправте слово.", "Послухайте записи. Якщо якийсь звучить неправильно, натисніть біля нього «Погано звучить».", "Якщо слово не підходить до якоїсь картинки, торкніться цієї картинки.", "Усе зберігається само. Можна перерватися й продовжити будь-коли за тим самим посиланням."],
    count: (a, b) => `Перевірено ${a} з ${b}`, next: "Наступне", all: "Усе перевірено. Дякуємо!", saving: "Зберігаю…", saved: "Збережено", bad: "Не збережено, пробую ще раз…",
    sounds: "Записи", playAll: "Послухати все", badSound: "Погано звучить", noSound: "Не вдалося відтворити запис.",
    label: "Слово", command: "Прохання до дитини", line: "Текст на екрані", phrases: "Фрази з цим словом", comment: "Коментар (якщо потрібно)", ok: "Правильно", fix: "Виправлення збережено", out: "Уже прибрано", wrong: "Не підходить", original: "російською", gone: "Посилання більше не працює.", fail: "Не вдалося завантажити сторінку. Перевірте з'єднання й спробуйте ще раз.", changed: "Текст змінився. Оновіть сторінку.",
  },
  en: {
    h: (t) => `Checking the translation: ${t}`, intro: ["These are words from an app for children. The child reads and hears them with the pictures.", "If everything is right, press “Correct”. If not, just change the word.", "Listen to the recordings. If one sounds wrong, tap “Sounds wrong” next to it.", "If the word does not fit one of the pictures, tap that picture.", "Everything is saved for you. You can stop and carry on at any time with the same link."],
    count: (a, b) => `${a} of ${b} checked`, next: "Next", all: "All checked. Thank you!", saving: "Saving…", saved: "Saved", bad: "Not saved, trying again…",
    sounds: "Recordings", playAll: "Play all", badSound: "Sounds wrong", noSound: "The recording could not be played.",
    label: "Word", command: "What we ask the child to do", line: "Text on the screen", phrases: "Sentences with this word", comment: "Comment (if needed)", ok: "Correct", fix: "Change saved", out: "Already left out", wrong: "Does not fit", original: "Russian", gone: "This link no longer works.", fail: "The page could not be loaded. Check your connection and try again.", changed: "The text has changed. Reload the page.",
  },
};
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };
const code = location.hash.slice(1);
const guess = UI[(navigator.language || "").slice(0, 2)]?.h ? navigator.language.slice(0, 2) : "en";

let t = UI[guess];
const answers = new Map(); // item id → { verdict, fields, wrongPictures, comment }
const queue = new Map(); // item id → body not yet on the server
let items = [], busy = false, stale = false;

function progress() {
  const done = items.filter((i) => answers.get(i.id)?.verdict).length;
  $("count").textContent = done === items.length ? t.all : t.count(done, items.length);
  $("track").style.width = `${(done / items.length) * 100}%`;
  $("next").hidden = done === items.length;
}
function state(text, bad = false) { $("state").textContent = text; $("state").className = bad ? "bad" : ""; }

// One request at a time, the newest answer of an item wins; a failed one stays in the queue and is sent again.
async function send() {
  if (busy || stale || !queue.size) return;
  busy = true;
  const [id, body] = queue.entries().next().value;
  state(t.saving);
  let wait = 0;
  try {
    const res = await fetch(`/api/review/${code}/items/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) { if (queue.get(id) === body) queue.delete(id); } else if (res.status === 409) { stale = true; } else if (res.status === 404) { stale = true; state(t.gone, true); } else wait = 4000;
    if (res.status === 409) state(t.changed, true);
  } catch { wait = 4000; }
  busy = false;
  if (stale) return;
  if (wait) { state(t.bad, true); setTimeout(send, wait); } else if (queue.size) send(); else state(t.saved);
}
addEventListener("beforeunload", (e) => { if (queue.size) e.preventDefault(); });

// One player for the whole page: iPhones let a sound start by itself only on an element that was already played by a tap.
const player = new Audio();
let stopLast = () => {};
function playRows(rows, dir) { // rows: [{ files, button }], played one after another
  stopLast();
  const list = rows.flatMap((row) => row.files.map((file) => ({ file, button: row.button })));
  let now = -1;
  const show = (on) => { if (list[now]) list[now].button.classList.toggle("playing", on); };
  const stop = () => { show(false); now = list.length; player.onended = player.onerror = null; player.pause(); };
  const step = () => {
    show(false);
    now += 1;
    if (now >= list.length) return stop();
    show(true);
    player.src = `${dir}${list[now].file}`;
    player.play().catch((e) => { if (e.name !== "AbortError") failed(); });
  };
  const failed = () => { if (now < list.length) { stop(); state(t.noSound, true); } };
  player.onended = () => { if (list[now + 1] && list[now + 1].button !== list[now].button) setTimeout(() => { if (now < list.length) step(); }, 350); else step(); };
  player.onerror = failed;
  stopLast = stop;
  step();
}

function card(item, topic, language) {
  const a = answers.get(item.id) ?? { verdict: null, fields: {}, wrongPictures: [], badSounds: [], comment: "" };
  answers.set(item.id, a);
  const root = el("article", { id: `i-${item.id}` });
  const ok = el("button", { type: "button", className: "ok", textContent: t.ok });
  const mark = el("span", { className: "mark" });
  const inputs = {};
  let timer;
  function paint() {
    ok.setAttribute("aria-pressed", String(a.verdict === "ok"));
    mark.textContent = a.verdict === "fix" ? t.fix : "";
    for (const [k, input] of Object.entries(inputs)) input.classList.toggle("changed", input.value.trim() !== item.fields[k]);
    progress();
  }
  function save(delay = 0) {
    paint();
    clearTimeout(timer);
    const body = { rev: item.rev, soundRev: item.soundRev, badSounds: [...a.badSounds], verdict: a.verdict, fields: { ...a.fields }, wrongPictures: [...a.wrongPictures], comment: a.comment };
    queue.set(item.id, body); // at once, so leaving the page warns even before the pause in typing ends
    timer = setTimeout(send, delay);
  }
  const hasFix = () => a.comment.trim() || a.wrongPictures.length || a.badSounds.length || Object.entries(a.fields).some(([k, v]) => v.trim() && v.trim() !== item.fields[k]);
  // Any change makes it a correction; taking the last change back leaves the card unanswered
  const changed = (delay) => { a.verdict = hasFix() ? "fix" : null; save(delay); };

  if (item.pictures.length) {
    root.append(el("div", { className: "pics" }, ...item.pictures.map((p) => {
      const b = el("button", { type: "button", className: `pic${p.out ? " out" : ""}`, disabled: p.out }, el("img", { src: `/review/${topic}/${p.id}.webp`, alt: "", loading: "lazy", width: 240, height: 240 }));
      const caption = el("span", { textContent: t.out, hidden: !p.out });
      b.append(caption);
      const draw = () => { const on = a.wrongPictures.includes(p.id); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", t.wrong); if (!p.out) { caption.hidden = !on; caption.textContent = t.wrong; } };
      b.onclick = () => { a.wrongPictures = a.wrongPictures.includes(p.id) ? a.wrongPictures.filter((x) => x !== p.id) : [...a.wrongPictures, p.id]; draw(); changed(0); };
      draw();
      return b;
    })));
  }
  const single = !item.pictures.length;
  for (const [k, value] of Object.entries(item.fields)) {
    const input = el("input", { type: "text", value: a.fields[k] ?? value, maxLength: 200, autocomplete: "off", spellcheck: true, id: `f-${item.id}-${k}` });
    input.oninput = () => { a.fields[k] = input.value; changed(700); };
    inputs[k] = input;
    root.append(el("label", {}, el("small", { textContent: `${single ? t.line : t[k]} · ${t.original}: ${item.source[k]}` }), input));
  }
  if (item.sounds) {
    const dir = `/review/${topic}/${language}/`;
    const rows = item.sounds.map((sound) => {
      const play = el("button", { type: "button", className: "play" }, el("i"), el("span", { textContent: sound.text }));
      const bad = el("button", { type: "button", className: "bad-sound", textContent: t.badSound });
      const draw = () => bad.setAttribute("aria-pressed", String(a.badSounds.includes(sound.key)));
      play.onclick = () => playRows([{ files: sound.files, button: play }], dir);
      bad.onclick = () => { a.badSounds = a.badSounds.includes(sound.key) ? a.badSounds.filter((k) => k !== sound.key) : [...a.badSounds, sound.key]; draw(); changed(0); };
      draw();
      return { files: sound.files, button: play, node: el("li", {}, play, bad) };
    });
    const all = el("button", { type: "button", className: "play-all" }, el("i"), t.playAll);
    all.onclick = () => playRows(rows, dir);
    root.append(el("div", { className: "sounds" }, el("div", { className: "sounds-head" }, el("small", { textContent: t.sounds }), all), el("ul", {}, ...rows.map((x) => x.node))));
  } else if (item.phrases.length) root.append(el("div", { className: "phrases" }, el("small", { textContent: t.phrases }), el("p", { textContent: item.phrases.join("  ·  ") })));
  if (item.note) root.append(el("p", { className: "note", textContent: item.note }));
  const comment = el("textarea", { rows: 1, maxLength: 1000, value: a.comment, id: `c-${item.id}` });
  comment.oninput = () => { a.comment = comment.value; changed(700); };
  root.append(el("label", {}, el("small", { textContent: t.comment }), comment));
  ok.onclick = () => { a.verdict = a.verdict === "ok" ? (hasFix() ? "fix" : null) : "ok"; save(); };
  root.append(el("div", { className: "act" }, ok, mark));
  paint();
  return root;
}

async function start() {
  let data;
  try {
    const res = await fetch(`/api/review/${code}`, { cache: "no-store" });
    if (res.status === 404) return void ($("wait").textContent = t.gone);
    if (!res.ok) throw new Error(String(res.status));
    data = await res.json();
  } catch { return void ($("wait").textContent = t.fail); }
  t = UI[data.language];
  document.documentElement.lang = data.language;
  items = data.items;
  for (const a of data.answers) answers.set(a.id, a);
  const title = t.h(data.title[data.language]);
  document.title = title;
  $("main").replaceChildren(el("h1", { textContent: title }), el("ul", { className: "intro" }, ...t.intro.map((x) => el("li", { textContent: x }))), ...items.map((i) => card(i, data.topic, data.language)));
  $("next").textContent = t.next;
  $("next").onclick = () => {
    const item = items.find((i) => !answers.get(i.id).verdict);
    if (item) $(`i-${item.id}`).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  $("bar").hidden = false;
  progress();
}
start();
