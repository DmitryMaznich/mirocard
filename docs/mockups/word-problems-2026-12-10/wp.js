/* «Задачи» — design prototype 2026-12-10: scenes as layers + the solving screen.
   Scene = calm background + one item drawn once + 10 fixed places. Items never overlap. */

const plural = (n, f) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? f[0] : m >= 2 && m <= 4 && (h < 12 || h > 14) ? f[1] : f[2]; };
const YEARS = ["год", "года", "лет"];

/* ---------- items: drawn around (0,0) = bottom centre ---------- */
const ITEMS = {
  bird: {
    h: 30, unit: ["птичка", "птички", "птичек"],
    draw: `<path d="M-15 -14 L-24 -19 L-21 -10 Z" fill="#7d5838"/><ellipse cx="-2" cy="-13" rx="14" ry="10" fill="#a9794e"/><ellipse cx="1" cy="-9" rx="9" ry="6" fill="#f2e5cc"/>
      <path d="M-12 -16 Q-2 -25 8 -15 Q-2 -11 -12 -16Z" fill="#87603c"/><circle cx="10" cy="-22" r="7.5" fill="#9a6c45"/><path d="M16.5 -23.5 L22.5 -21.5 L16.5 -19.3Z" fill="#e2a03a"/>
      <circle cx="12.2" cy="-23.6" r="1.7" fill="#1d1d1d"/><path d="M-3 -3.5 L-4 0 M3 -3.5 L3 0" stroke="#6b4a2a" stroke-width="1.6" stroke-linecap="round"/>`,
    sil: `M-24 -19 L-15 -14 Q-17 -24 -3 -24 Q3 -30 10 -29.5 Q17 -29 18 -24 L22.5 -21.5 L17 -18 Q15 -5 2 -3.5 L-10 -4 Q-16 -7 -16 -11 L-21 -10 Z`,
  },
  pear: {
    h: 40, unit: ["груша", "груши", "груш"], acc: ["грушу", "груши", "груш"],
    draw: `<ellipse cx="0" cy="0" rx="11" ry="2.6" fill="rgba(60,40,20,.16)"/>
      <path d="M0 -34 C5 -34 6 -27 6 -24 C6 -20 13 -16 13 -9 C13 -2 7 1 0 1 C-7 1 -13 -2 -13 -9 C-13 -16 -6 -20 -6 -24 C-6 -27 -5 -34 0 -34Z" fill="#cdd55b"/>
      <path d="M6 -24 C6 -20 13 -16 13 -9 C13 -2 7 1 0 1 C6 -4 9 -14 6 -24Z" fill="#b5bf43"/><ellipse cx="-5" cy="-11" rx="3" ry="5.5" fill="rgba(255,255,255,.35)"/>
      <path d="M0 -33.5 L2 -39.5" stroke="#6b4a2a" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="6.5" cy="-38.5" rx="5" ry="2.3" transform="rotate(-25 6.5 -38.5)" fill="#71a85a"/>`,
    sil: `M0 -34 C5 -34 6 -27 6 -24 C6 -20 13 -16 13 -9 C13 -2 7 1 0 1 C-7 1 -13 -2 -13 -9 C-13 -16 -6 -20 -6 -24 C-6 -27 -5 -34 0 -34Z`,
  },
  cube: {
    h: 32, unit: ["кубик", "кубика", "кубиков"],
    draw: `<path d="M-13 -26 L-7 -32 L15 -32 L9 -26Z" fill="#efcf9b"/><path d="M9 -26 L15 -32 L15 -6 L9 0Z" fill="#c89a5c"/><rect x="-13" y="-26" width="22" height="26" rx="1.5" fill="#e2b779"/>
      <rect x="-9" y="-22" width="14" height="18" rx="2" fill="none" stroke="#c89a5c" stroke-width="1.6"/>`,
    sil: `M-13 0 L-13 -26 L-7 -32 L15 -32 L15 -6 L9 0Z`,
  },
  pencil: {
    h: 76, unit: ["карандаш", "карандаша", "карандашей"],
    draw: `<rect x="-4.6" y="-62" width="9.2" height="62" fill="#f2c037"/><rect x="-1.4" y="-62" width="2.8" height="62" fill="#e3ae27"/>
      <path d="M-4.6 -62 L0 -74.5 L4.6 -62Z" fill="#f0d6a8"/><path d="M-1.5 -70.4 L0 -74.5 L1.5 -70.4Z" fill="#3b3b3b"/>`,
    sil: `M-4.6 0 L-4.6 -62 L0 -74.5 L4.6 -62 L4.6 0Z`,
  },
  cookie: {
    h: 16, unit: ["печенье", "печенья", "печений"],
    draw: `<ellipse cx="0" cy="-5" rx="15.5" ry="7.5" fill="#bf8746"/><ellipse cx="0" cy="-8" rx="15.5" ry="7.2" fill="#dba762"/>
      <ellipse cx="0" cy="-8.6" rx="12.5" ry="5.2" fill="#e4b46f"/><circle cx="-6" cy="-9" r="1.6" fill="#6b3f22"/><circle cx="3" cy="-6.6" r="1.6" fill="#6b3f22"/>
      <circle cx="7" cy="-10.4" r="1.5" fill="#6b3f22"/><circle cx="-1" cy="-11.6" r="1.4" fill="#6b3f22"/>`,
    sil: `M-15.5 -8 A15.5 7.5 0 0 1 15.5 -8 L15.5 -5 A15.5 7.5 0 0 1 -15.5 -5 Z`,
  },
  duck: {
    h: 30, unit: ["утка", "утки", "уток"],
    draw: `<ellipse cx="-1" cy="0" rx="20" ry="3" fill="rgba(40,90,120,.18)"/>
      <path d="M-17 -10 L-24 -18 L-13 -14Z" fill="#f4f3ec"/><path d="M-19 -8 Q-21 -17 -8 -15.5 Q3 -14 10 -14 Q17 -14 17 -8 Q15 0 0 0 L-12 0 Q-19 -1.5 -19 -8Z" fill="#fbfaf5" stroke="#d9d7cb" stroke-width=".9"/>
      <path d="M-9 -12 Q2 -17 8 -9 Q-1 -6 -9 -12Z" fill="#e7e5da"/><circle cx="12" cy="-21" r="7.2" fill="#fbfaf5" stroke="#d9d7cb" stroke-width=".9"/>
      <path d="M18.5 -22.5 L26 -20.5 L18.5 -18Z" fill="#ee9b35"/><circle cx="14" cy="-22.6" r="1.6" fill="#1d1d1d"/>`,
    sil: `M-24 -18 L-17 -13 Q-16 -16 -8 -15.5 Q3 -14 6 -15 Q6 -28 12 -28.2 Q18 -28 19 -22.5 L26 -20.5 L18 -18 Q17 -12 17 -8 Q15 0 0 0 L-12 0 Q-19 -1.5 -19 -8 L-13 -14Z`,
  },
  sticker: {
    h: 28, unit: ["наклейка", "наклейки", "наклеек"], acc: ["наклейку", "наклейки", "наклеек"],
    draw: `<rect x="-13" y="-27" width="26" height="26" rx="5.5" fill="#fff" stroke="#e1d8c8" stroke-width="1.5"/>
      <path d="M0 -22 L2.9 -16.1 L9.4 -15.2 L4.7 -10.6 L5.8 -4.1 L0 -7.2 L-5.8 -4.1 L-4.7 -10.6 L-9.4 -15.2 L-2.9 -16.1Z" fill="#8e6fcc" stroke="#8e6fcc" stroke-width="1.2" stroke-linejoin="round"/>`,
    sil: `M-13 -21.5 A5.5 5.5 0 0 1 -7.5 -27 L7.5 -27 A5.5 5.5 0 0 1 13 -21.5 L13 -6.5 A5.5 5.5 0 0 1 7.5 -1 L-7.5 -1 A5.5 5.5 0 0 1 -13 -6.5Z`,
  },
};

const V = (n, f) => plural(n, f);
const row = (xs, y) => xs.map(x => [x, y]);
const range = (n, x0, dx) => Array.from({ length: n }, (_, i) => x0 + i * dx);

/* ---------- scenes: viewBox 400×200 ---------- */
const SCENES = {
  branch: {
    title: "Ветка", item: "bird", k: 1.2, slots: [...row(range(5, 92, 60), 86), ...row(range(5, 92, 60), 167)],
    exit: [250, -170, -12], enter: [250, -150, 0],
    bg: `<defs><linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2eff6"/><stop offset="1" stop-color="#f4f8f6"/></linearGradient></defs>
      <rect width="400" height="200" fill="url(#g-sky)"/><path d="M0 178 Q110 156 210 172 T400 166 V200 H0Z" fill="#dfe9d6"/>
      <path d="M10 200 C20 150 16 100 24 0 L44 0 C38 90 42 150 38 200Z" fill="#8f6a4a"/>
      <path d="M38 84 Q200 80 396 84 L396 91 Q200 88 38 94Z" fill="#8f6a4a"/><path d="M36 165 Q200 161 396 165 L396 172 Q200 169 36 176Z" fill="#8f6a4a"/>
      <g fill="#a9c99a"><ellipse cx="392" cy="80" rx="8" ry="4"/><ellipse cx="392" cy="161" rx="8" ry="4"/><ellipse cx="52" cy="78" rx="8" ry="4"/></g>`,
    extra: x => `Мише ${x} ${plural(x, YEARS)}. Он смотрит в окно.`,
    text: (a, b, op, N) => [`На ветках ${V(a, ["сидела", "сидели", "сидели"])} {a} ${N(a)}.`,
      op === "+" ? `${V(b, ["Прилетела", "Прилетели", "Прилетели"])} ещё {b} ${N(b)}.` : `${V(b, ["Улетела", "Улетели", "Улетели"])} {b} ${N(b)}.`],
    q: op => `Сколько птичек ${op === "+" ? "стало" : "осталось"} на ветках?`, lbl: op => op === "+" ? "Сколько прилетело?" : "Сколько улетело?",
  },
  basket: {
    title: "Корзина", item: "pear", k: 1.3, slots: row(range(10, 34, 37), 154),
    exit: [0, -210, 0], enter: [0, -200, 0],
    bg: `<rect width="400" height="200" fill="#f5eee2"/><rect y="0" width="400" height="18" fill="#efe6d6"/><rect y="160" width="400" height="40" fill="#d8b285"/><rect y="160" width="400" height="4" fill="#c79f71"/>
      <ellipse cx="200" cy="138" rx="190" ry="13" fill="#9e7444"/>`,
    front: `<path d="M10 138 Q14 182 46 186 L354 186 Q386 182 390 138 Q200 154 10 138Z" fill="#c99a5e"/>
      <path d="M24 158 Q200 172 376 158 M32 172 Q200 184 368 172" stroke="#b3864d" stroke-width="2" fill="none"/>
      <path d="M10 138 Q200 154 390 138" stroke="#ad7f47" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    extra: x => `Маше ${x} ${plural(x, YEARS)}.`,
    text: (a, b, op, N, A) => [`В корзине ${V(a, ["была", "было", "было"])} {a} ${N(a)}.`, op === "+" ? `Мама положила ещё {b} ${A(b)}.` : `Маша взяла {b} ${A(b)}.`],
    q: op => `Сколько груш ${op === "+" ? "стало" : "осталось"} в корзине?`, lbl: op => op === "+" ? "Сколько положила?" : "Сколько взяла?",
  },
  shelf: {
    title: "Полка", item: "cube", k: 1.15, slots: row(range(10, 38, 36), 150),
    exit: [0, -220, 0], enter: [0, -210, 0],
    bg: `<rect width="400" height="200" fill="#efeae1"/><rect x="0" y="150" width="400" height="12" fill="#c9a06f"/><rect x="0" y="162" width="400" height="5" fill="#ad8455"/>
      <path d="M40 167 L40 190 L60 167Z M340 167 L360 167 L360 190Z" fill="#b99063"/>`,
    extra: x => `Мише ${x} ${plural(x, YEARS)}.`,
    text: (a, b, op, N) => [`На полке ${V(a, ["стоял", "стояли", "стояли"])} {a} ${N(a)}.`, op === "+" ? `Миша поставил ещё {b} ${N(b)}.` : `Миша взял {b} ${N(b)}.`],
    q: op => `Сколько кубиков ${op === "+" ? "стало" : "осталось"} на полке?`, lbl: op => op === "+" ? "Сколько поставил?" : "Сколько взял?",
  },
  plate: {
    title: "Тарелка", item: "cookie", k: 1.35, slots: [...row(range(5, 104, 48), 145), ...row(range(5, 104, 48), 168)],
    exit: [0, -210, 0], enter: [0, -200, 0],
    bg: `<rect width="400" height="200" fill="#f3ece4"/><rect y="110" width="400" height="90" fill="#e5d3c0"/><path d="M0 110 H400" stroke="#d6c1aa" stroke-width="3"/>
      <ellipse cx="200" cy="160" rx="176" ry="38" fill="#dcd6cd"/><ellipse cx="200" cy="156" rx="176" ry="36" fill="#fbfaf7"/><ellipse cx="200" cy="156" rx="146" ry="27" fill="#f1eee8"/>`,
    extra: x => `Оле ${x} ${plural(x, YEARS)}.`,
    text: (a, b, op, N) => [`На тарелке было {a} ${N(a)}.`, op === "+" ? `Бабушка положила ещё {b} ${N(b)}.` : `Оля съела {b} ${N(b)}.`],
    q: op => `Сколько печений ${op === "+" ? "стало" : "осталось"} на тарелке?`, lbl: op => op === "+" ? "Сколько положила?" : "Сколько съела?",
  },
  pond: {
    title: "Пруд", item: "duck", k: 1.3, slots: [...row(range(5, 72, 64), 128), ...row(range(5, 72, 64), 180)],
    exit: [330, 0, 0], enter: [-330, 0, 0],
    bg: `<rect width="400" height="200" fill="#e6efe2"/><path d="M0 70 Q200 60 400 70 V200 H0Z" fill="#dbe8d2"/><path d="M0 94 Q200 84 400 94 V200 H0Z" fill="#c4dfe9"/>
      <g stroke="#b1d3df" stroke-width="2" fill="none" stroke-linecap="round"><path d="M40 150 q12 -5 24 0"/><path d="M300 112 q12 -5 24 0"/><path d="M190 194 q12 -5 24 0"/></g>
      <g stroke="#8fae7a" stroke-width="3" stroke-linecap="round"><path d="M14 94 L10 64"/><path d="M22 94 L24 58"/><path d="M386 92 L390 66"/></g>`,
    extra: x => `Пете ${x} ${plural(x, YEARS)}.`,
    text: (a, b, op, N) => [`В пруду ${V(a, ["плавала", "плавали", "плавали"])} {a} ${N(a)}.`,
      op === "+" ? `${V(b, ["Приплыла", "Приплыли", "Приплыли"])} ещё {b} ${N(b)}.` : `${V(b, ["Уплыла", "Уплыли", "Уплыли"])} {b} ${N(b)}.`],
    q: op => `Сколько уток ${op === "+" ? "стало" : "осталось"} в пруду?`, lbl: op => op === "+" ? "Сколько приплыло?" : "Сколько уплыло?",
  },
  stickers: {
    title: "Стол двух детей", item: "sticker", k: 1.15, transfer: true,
    slots: [...row(range(5, 39, 33.5), 148), ...row(range(5, 39, 33.5), 184)],
    slotsR: [...row(range(5, 227, 33.5), 148), ...row(range(5, 227, 33.5), 184)],
    bg: `<rect width="400" height="200" fill="#f3ede3"/>
      <g><path d="M70 100 Q70 72 105 72 Q140 72 140 100Z" fill="#e7a27c"/><circle cx="105" cy="50" r="19" fill="#efc4a2"/><path d="M86 50 Q86 28 105 28 Q124 28 124 50 Q118 38 105 38 Q92 38 86 50Z" fill="#6e4a33"/>
        <path d="M260 100 Q260 72 295 72 Q330 72 330 100Z" fill="#8fb6d9"/><circle cx="295" cy="50" r="19" fill="#f2cfb0"/><path d="M276 52 Q274 28 295 28 Q316 28 314 52 Q312 40 295 40 Q280 40 276 52Z" fill="#c8913f"/></g>
      <rect y="96" width="400" height="104" fill="#d6b48c"/><rect y="96" width="400" height="4" fill="#c39f76"/>
      <rect x="18" y="114" width="178" height="80" rx="9" fill="#efe0c6"/><rect x="204" y="114" width="178" height="80" rx="9" fill="#e9e2d2"/>
      <text x="168" y="54" font-family="Nunito, sans-serif" font-weight="900" font-size="15" fill="#6d5a45">Ира</text>
      <text x="350" y="54" font-family="Nunito, sans-serif" font-weight="900" font-size="15" fill="#6d5a45" text-anchor="middle">подруга</text>`,
    extra: x => `Ире ${x} ${plural(x, YEARS)}.`,
    text: (a, b, op, N, A) => [`У Иры ${V(a, ["была", "было", "было"])} {a} ${N(a)}.`, op === "+" ? `Подруга дала ей ещё {b} ${A(b)}.` : `Ира дала подруге {b} ${A(b)}.`],
    q: op => `Сколько наклеек ${op === "+" ? "стало" : "осталось"} у Иры?`, lbl: op => op === "+" ? "Сколько дала подруга?" : "Сколько дала Ира?",
  },
};

/* ---------- raster layers (art/, built by tools/word_problems/build-scene-art.py) ----------
   Background = one painted picture 400×200; item = one cut-out sprite; the shadow, the dashed
   silhouette of a gone item, the count badges and every control stay vector. Without art/art.js
   the vector drawings above are used. */
const ART = window.WP_ART;
const SHADOW = { cube: [0.62, 0.09, "rgba(70,45,20,.22)"], cookie: [0.52, 0.08, "rgba(80,60,40,.16)"], duck: [0.62, 0.1, "rgba(30,80,110,.20)"],
  sticker: [0.5, 0.06, "rgba(90,70,30,.12)"] };
if (ART) {
  ITEMS.cookie.h = 34; // seen from above in the painted plate, not edge-on
  ITEMS.pear.h = 34;  // ten pears must fit the basket without touching
  for (const [id, a] of Object.entries(ART.sprites)) {
    const I = ITEMS[id]; if (!I) continue;
    const h = I.h, w = h * a.aspect, sh = SHADOW[id];
    I.draw = (sh ? `<ellipse cx="0" cy="-1" rx="${(w * sh[0]).toFixed(1)}" ry="${(h * sh[1]).toFixed(1)}" fill="${sh[2]}"/>` : "")
      + `<image href="art/${id}.webp" x="${(-w / 2).toFixed(1)}" y="${-h}" width="${w.toFixed(1)}" height="${h}"/>`;
    I.sil = a.sil.replace(/-?\d*\.?\d+/g, n => (n * h).toFixed(1));
  }
  const img = (f, extra = "") => `<image href="art/${f}.webp" width="400" height="200" preserveAspectRatio="none"${extra}/>`;
  // the painted name cards are too small to read: a vector plate with the name goes over each
  const card = (x, y, t) => `<rect x="${x - 34}" y="${y - 13}" width="68" height="20" rx="5" fill="#fffdf8" stroke="#d8c8ae" stroke-width="1.2"/>`
    + `<text x="${x}" y="${y + 2}" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="13" fill="#3b3024">${t}</text>`;
  const on = (xs, f) => xs.map(x => [x, f(x)]);
  const branchUp = x => x < 200 ? 46 : 46 - (x - 200) * 0.045, branchLo = x => x < 120 ? 165 : 168;
  const rimArc = x => 111 + 16 * Math.sqrt(Math.max(0, 1 - ((x - 199) / 138) ** 2));
  Object.assign(SCENES.branch, { k: 1.15, bg: img("bg_branch"), slots: [...on(range(5, 34, 58), branchUp), ...on(range(5, 40, 58), branchLo)] });
  Object.assign(SCENES.basket, { k: 1.1, bg: img("bg_basket"), front: img("bg_basket_front"), slots: on(range(10, 75, 27.6), x => rimArc(x) + 4) });
  Object.assign(SCENES.shelf, { k: 0.9, bg: img("bg_shelf"), slots: row(range(10, 48, 34), 147) });
  Object.assign(SCENES.plate, { k: 1, bg: img("bg_plate"), slots: [...row(range(5, 120, 40), 80), ...row(range(5, 120, 40), 114)] });
  Object.assign(SCENES.pond, { k: 1.15, bg: img("bg_pond"), slots: [...row(range(5, 64, 68), 100), ...row(range(5, 64, 68), 162)] });
  Object.assign(SCENES.stickers, { k: 1.1, bg: img("bg_stickers") + card(118, 28, "Ира") + card(282, 28, "подруга"),
    slots: [...row(range(5, 30, 35), 88), ...row(range(5, 30, 35), 140)], slotsR: [...row(range(5, 232, 35), 88), ...row(range(5, 232, 35), 140)] });
}

const T = (x, y, r = 0) => `transform:translate(${x}px,${y}px)${r ? ` rotate(${r}deg)` : ""}`;

/* Scene with items in their "before" places; data-after holds where they go. phase "after" applies it now. */
function sceneSVG(id, op, a, b, phase = "before", { badges = true } = {}) {
  const S = SCENES[id], I = ITEMS[S.item], P = S.slots;
  const its = [], ghs = [], finals = [];
  const it = (from, to, k) => { const [bx, by, bo = 1, br = 0] = from, [ax, ay, ao = 1, ar = 0] = to; const cur = phase === "after" ? [ax, ay, ao, ar] : [bx, by, bo, br];
    its.push(`<g class="it" data-a="${ax},${ay},${ao},${ar}" data-b="${bx},${by},${bo},${br}" style="${T(cur[0], cur[1], cur[3])};opacity:${cur[2]};transition-delay:${k * 0.09}s"><g transform="scale(${S.k || 1})">${I.draw}</g></g>`); };
  const gh = ([x, y]) => ghs.push(`<g class="gh" style="${T(x, y)}"><path transform="scale(${S.k || 1})" d="${I.sil}" fill="rgba(255,255,255,.45)" stroke="#73807d" stroke-width="1.7" stroke-dasharray="4 3.2" stroke-linejoin="round"/></g>`);
  if (S.transfer) {
    const L = P, R = S.slotsR;
    if (op === "+") { for (let i = 0; i < a; i++) { it(L[i], L[i], 0); finals.push(L[i]); } for (let j = 0; j < b; j++) { it(R[j], L[a + j], j); gh(R[j]); finals.push(L[a + j]); } }
    else { for (let i = 0; i < a - b; i++) { it(L[i], L[i], 0); finals.push(L[i]); } for (let j = 0; j < b; j++) { it(L[a - b + j], R[j], j); gh(L[a - b + j]); } }
  } else if (op === "+") {
    for (let i = 0; i < a; i++) { it(P[i], P[i], 0); finals.push(P[i]); }
    for (let j = 0; j < b; j++) { const [x, y] = P[a + j]; it([x + S.enter[0], y + S.enter[1], 0, S.enter[2]], [x, y, 1, 0], j); finals.push(P[a + j]); }
  } else {
    for (let i = 0; i < a - b; i++) { it(P[i], P[i], 0); finals.push(P[i]); }
    for (let j = 0; j < b; j++) { const [x, y] = P[a - b + j]; it([x, y, 1, 0], [x + S.exit[0], y + S.exit[1], 0, S.exit[2]], j); gh(P[a - b + j]); }
  }
  const bds = badges ? finals.map(([x, y], i) => `<g class="bd" style="${T(x, y - I.h * (S.k || 1) / 2)};transition-delay:${0.9 + i * 0.35}s"><circle r="10.5" fill="#fff" stroke="#2f7d72" stroke-width="2"/><text y="4.6" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="13" fill="#1d2a3a">${i + 1}</text></g>`).join("") : "";
  return `<svg viewBox="0 0 400 200" aria-hidden="true">${S.bg}${ghs.join("")}${its.join("")}${S.front || ""}${bds}</svg>`;
}
function playScene(sceneEl, phase) {
  sceneEl.classList.toggle("after", phase === "after");
  sceneEl.querySelectorAll(".it").forEach(g => { const [x, y, o, r] = g.dataset[phase === "after" ? "a" : "b"].split(",").map(Number); g.style.transform = `translate(${x}px,${y}px)${r ? ` rotate(${r}deg)` : ""}`; g.style.opacity = o; });
  const chip = sceneEl.querySelector(".chip"); if (chip) chip.textContent = phase === "after" ? "Стало" : "Было";
}

/* ---------- small pieces shared with the spec sheet ---------- */
const TRI = { up: `<svg viewBox="0 0 20 18"><path d="M10 2 L19 16 L1 16Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  down: `<svg viewBox="0 0 20 18"><path d="M10 16 L19 2 L1 2Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>` };
const GRIP = `<svg viewBox="0 0 20 14"><path d="M6 2 L1 7 L6 12 M14 2 L19 7 L14 12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CONN = `<svg class="conn" viewBox="0 0 54 24"><rect x="1" y="9" width="36" height="6" rx="3"/><path d="M33 1.5 L53 12 L33 22.5Z" stroke-linejoin="round"/></svg>`;
const ERASE = `<svg viewBox="0 0 32 32"><path d="M11 7 H27 a2 2 0 0 1 2 2 V23 a2 2 0 0 1 -2 2 H11 L3 16Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 12 L22 20 M22 12 L15 20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const sliderHTML = () => `<span class="sld" data-pos=""><span class="bar"><span class="z l"></span><span class="z r"></span></span><span class="w l">меньше</span><span class="w r">больше</span><span class="knob">${GRIP}</span></span>`;

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function makeTask(scene, op) {
  const a = op === "+" ? rnd(2, 7) : rnd(4, 10), b = op === "+" ? rnd(1, Math.min(4, 10 - a)) : rnd(1, Math.min(5, a - 1));
  let x; do { x = rnd(5, 9); } while (x === a || x === b);
  return { scene, op, a, b, x };
}

/* ---------- the solving screen ---------- */
class Problem {
  constructor(host, o) { this.host = host; this.o = { device: "tab", step: 1, ...o }; this.timers = []; this.build(); }
  later(fn, ms) { if (this.o.freeze) return; this.timers.push(setTimeout(fn, ms)); }
  get order() { return this.o.step <= 2 ? ["a", "dir", "sign", "b", "ans"] : ["a", "sign", "b", "ans"]; }

  build() {
    const { device, step, scene, op, a, b, x } = this.o, S = SCENES[scene], I = ITEMS[S.item];
    this.timers.forEach(clearTimeout); this.timers = [];
    this.st = { v: {}, active: "a", used: {}, here: null, nope: null, hint: null, solved: false };
    const N = n => plural(n, I.unit), A = n => plural(n, I.acc || I.unit);
    const tok = (role, val) => `<button class="tok" data-tok="${role}">${val}</button>`;
    const lines = S.text(a, b, op, N, A).map(l => l.replace("{a}", tok("a", a)).replace("{b}", tok("b", b)));
    if (step >= 3) lines.unshift(S.extra(x).replace(String(x), tok("x", x)));
    this.answer = op === "+" ? a + b : a - b;
    const fld = k => `<span class="fld" data-k="${k}"></span>`;
    const rowsHTML = step <= 2
      ? `<div class="row" data-row="a"><span class="lbl">Было</span>${fld("a")}</div>
         <div class="row st" data-row="dir"><span class="lbl">Стало</span><span class="ctl">${sliderHTML()}${CONN}${fld("sign")}</span></div>
         <div class="row" data-row="b"><span class="lbl">${S.lbl(op)}</span>${fld("b")}</div>`
      : step === 3
      ? `<div class="row" data-row="a"><span class="lbl">Было</span>${fld("a")}</div>
         <div class="row" data-row="sign"><span class="lbl">Какой знак?</span>${fld("sign")}</div>
         <div class="row" data-row="b"><span class="lbl">${S.lbl(op)}</span>${fld("b")}</div>` : "";
    const eqCell = k => step >= 4 ? `<span class="fld" data-k="${k}"></span>` : `<span class="v" data-v="${k}"></span>`;
    const story = `<div class="wp-story"><div class="wp-h">Задача</div><div class="wp-text">${lines.map(l => `<p>${l}</p>`).join("")}</div>
      <div class="wp-scene"><span class="chip">Было</span><button class="again" data-act="again">↻ ещё раз</button>${sceneSVG(scene, op, a, b)}</div>
      <div class="wp-q">${S.q(op)}</div></div>`;
    const sol = `<div class="wp-sol"><div class="wp-h">Решение</div>${rowsHTML}<div class="eq">${eqCell("a")}${eqCell("sign")}${eqCell("b")}<span>=</span><span class="fld" data-k="ans"></span></div>
      <div class="ans"><span class="wp-h">Ответ:</span><span class="ans-v"><span><b>${this.answer}</b> ${step === 5 ? `<span class="wslot"></span>` : `${plural(this.answer, I.unit)}.`}</span></span></div></div>`;
    const top = `<div class="wp-top"><span class="cells">${[1, 1, 1, 0, 0, 0, 0, 0].map(f => `<i class="${f ? "f" : ""}"></i>`).join("")}</span><span class="x">✕</span></div>`;
    this.host.innerHTML = `<div class="wp ${device} ${this.o.freeze ? "static" : ""}">${top}<div class="wp-body">${device === "tab"
      ? `<div class="wp-left">${story}</div><div class="wp-right">${sol}<div class="wp-pad"></div></div>`
      : `<div class="wp-scroll">${story}${sol}</div><div class="wp-pad"></div>`}</div></div>`;
    this.root = this.host.firstElementChild; this.scene = this.root.querySelector(".wp-scene");
    if (!this.bound) { this.bind(); this.bound = true; }
    this.update();
  }

  bind() {
    this.host.addEventListener("click", e => {
      const el = e.target.closest("[data-tok],[data-k],[data-sign],[data-digit],[data-erase],[data-act],[data-word]"); if (!el) return;
      const d = el.dataset;
      if (d.act === "again") { playScene(this.scene, "before"); requestAnimationFrame(() => requestAnimationFrame(() => playScene(this.scene, "after"))); return; }
      if (d.act === "next") return this.o.onNext ? this.o.onNext() : this.build();
      if (d.act === "check") return this.check();
      if (this.st.solved) return;
      if (d.tok) return this.tapToken(d.tok);
      if (d.sign) return this.pressSign(d.sign);
      if (d.digit) return this.digit(d.digit);
      if (d.word) return this.pickWord(d.word);
      if (d.erase !== undefined) { this.st.v.ans = ""; return this.update(); }
      if (d.k && d.k !== "dir") { if (d.k === "sign" && this.o.step === 1) return; this.st.active = d.k; this.st.here = null; this.update(); }
    });
    let drag = null;
    this.host.addEventListener("pointerdown", e => {
      const s = e.target.closest(".sld"); if (!s || this.st.v.dir || this.st.solved) return;
      drag = { s, x0: e.clientX, r: s.getBoundingClientRect(), k: s.querySelector(".knob"), moved: false, scale: s.getBoundingClientRect().width / s.offsetWidth };
      s.setPointerCapture(e.pointerId); drag.k.style.transition = "none"; e.preventDefault();
    });
    this.host.addEventListener("pointermove", e => {
      if (!drag) return; const lim = drag.s.offsetWidth / 2 - drag.k.offsetWidth / 2, dx = Math.max(-lim, Math.min(lim, (e.clientX - drag.x0) / drag.scale));
      if (Math.abs(dx) > 4) drag.moved = true; drag.k.style.left = `calc(50% + ${dx}px)`;
    });
    this.host.addEventListener("pointerup", e => {
      if (!drag) return; const { r, moved, x0, k } = drag; drag = null; k.style.transition = ""; k.style.left = "";
      const dx = e.clientX - x0, off = e.clientX - (r.left + r.width / 2);
      if (moved && Math.abs(dx) > r.width * 0.16) return this.chooseDir(dx > 0 ? "up" : "down");
      if (!moved && Math.abs(off) > 8) return this.chooseDir(off > 0 ? "up" : "down");
    });
  }

  next() { const st = this.st; st.active = this.order.find(k => !st.v[k]) || "ans"; st.here = null; }

  tapToken(role) {
    const st = this.st, k = st.active, step = this.o.step;
    if (k !== "a" && k !== "b") return;
    if (step <= 3 && role !== k) {
      st.nope = role; if (step === 1) st.here = k;
      this.update(); this.later(() => { st.nope = null; this.update(); }, 700); return;
    }
    st.v[k] = String(this.o[role]); st.used[role] = true; this.next(); this.update();
  }
  chooseDir(dir) {
    const st = this.st, right = (this.o.op === "+") === (dir === "up");
    if (!right) {
      const sl = this.root.querySelector(".sld"); sl.dataset.pos = dir;
      const back = () => { st.hint = this.o.step === 1 ? (this.o.op === "+" ? "up" : "down") : null; this.update(); };
      if (this.o.freeze) back(); else this.later(back, 520); return;
    }
    st.v.dir = dir; st.hint = null;
    if (this.o.step === 1) { st.v.sign = this.o.op; st.arrive = true; this.later(() => { st.arrive = false; }, 800); }
    this.next(); this.update();
  }
  pressSign(s) {
    const st = this.st;
    if (this.o.step <= 3 && s !== this.o.op) { st.signHint = this.o.op; this.update(); return; }
    st.v.sign = s; st.signHint = null; this.next(); this.update();
  }
  digit(d) { const st = this.st; if (st.active !== "ans") return; st.v.ans = ((st.v.ans || "").length >= 2 ? "" : st.v.ans || "") + d; this.update(); }
  /* Step 5: the three forms of the noun (1 / 2–4 / 5+) in that fixed order; the right one ends the task.
     A wrong form greys for a moment and stays; after two, the right one is outlined (as the sign hint). */
  get words() { return [...new Set(ITEMS[SCENES[this.o.scene].item].unit)]; }
  pickWord(w) {
    const st = this.st, right = plural(this.answer, ITEMS[SCENES[this.o.scene].item].unit);
    if (st.active !== "word") return;
    if (w !== right) {
      st.wordMiss = (st.wordMiss || 0) + 1; st.nopeWord = w; if (st.wordMiss >= 2) st.wordHint = right;
      this.update(); this.later(() => { st.nopeWord = null; this.update(); }, 700); return;
    }
    st.v.word = w; st.solved = true; this.update();
  }
  check() {
    const st = this.st, o = this.o;
    const want = { a: String(o.a), sign: o.op, b: String(o.b), ans: String(this.answer) };
    const wrong = ["a", "sign", "b", "ans"].filter(k => st.v[k] !== want[k]);
    if (!wrong.length && o.step === 5 && !st.wordStage) { // step 5: the example is right — now the word of the answer
      st.wordStage = true; st.active = "word"; this.scene.classList.remove("count"); this.update();
      if (!this.scene.classList.contains("after")) this.afterFrame(() => playScene(this.scene, "after")); return;
    }
    if (!wrong.length) { st.solved = true; this.scene.classList.remove("count"); this.update(); if (!this.scene.classList.contains("after")) this.afterFrame(() => playScene(this.scene, "after")); return; }
    wrong.forEach(k => { st.v[k] = ""; if (k === "a" || k === "b") st.used = Object.fromEntries(Object.entries(st.used).filter(([r]) => String(o[r]) !== want[k] || r !== k)); });
    st.active = wrong[0];
    if (wrong.length === 1 && wrong[0] === "ans") { // the screen shows how: the change plays and the result is counted on the items
      this.scene.classList.add("count"); this.afterFrame(() => playScene(this.scene, "after"));
    }
    this.update();
  }
  afterFrame(fn) { if (this.o.freeze) fn(); else requestAnimationFrame(() => requestAnimationFrame(fn)); }

  update() {
    const st = this.st, o = this.o, R = this.root, step = o.step;
    R.querySelectorAll(".tok").forEach(t => { const r = t.dataset.tok; t.className = `tok${st.used[r] ? " used" : ""}${st.here === r ? " here" : ""}${st.nope === r ? " nope" : ""}`; });
    R.querySelectorAll(".fld").forEach(f => {
      const k = f.dataset.k, v = st.v[k] || "";
      f.textContent = v; f.classList.toggle("on", st.active === k && !st.solved);
      f.classList.toggle("ok", !!v && (st.solved || st.wordStage || (step < 4 && k !== "ans")));
      f.classList.toggle("set", !!v && step >= 4 && !st.solved && !st.wordStage);
      if (k === "sign") f.classList.toggle("arrive", !!st.arrive);
    });
    R.querySelectorAll(".row").forEach(r => r.classList.toggle("on", !st.solved && (r.dataset.row === st.active || (r.dataset.row === "dir" && (st.active === "dir" || (st.active === "sign" && step <= 2))))));
    R.querySelectorAll(".v").forEach(s => { const v = st.v[s.dataset.v]; s.innerHTML = v || `<span class="ph">…</span>`; });
    const sl = R.querySelector(".sld");
    if (sl) {
      if (st.v.dir) { sl.dataset.pos = st.v.dir; sl.dataset.sel = st.v.dir; } else { sl.dataset.pos = ""; delete sl.dataset.sel; }
      if (st.hint && !st.v.dir) sl.dataset.hint = st.hint; else delete sl.dataset.hint;
      sl.querySelector(".knob").innerHTML = st.v.dir ? TRI[st.v.dir] : GRIP;
      R.querySelector(".conn").classList.toggle("on", !!st.v.dir);
    }
    R.querySelector(".wp-sol").classList.toggle("win", st.solved);
    R.querySelector(".wp-sol").classList.toggle("word", !!st.wordStage && !st.solved);
    const ws = R.querySelector(".wslot"); if (ws) { ws.textContent = st.v.word ? `${st.v.word}.` : ""; ws.classList.toggle("on", st.active === "word" && !st.solved); }
    const pad = R.querySelector(".wp-pad"), a = st.active;
    pad.innerHTML = st.solved ? `<button class="go" data-act="next">Дальше</button>`
      : a === "word" ? `<div class="words">${this.words.map(w => `<button class="key word${st.nopeWord === w ? " nope" : ""}${st.wordHint === w ? " hint" : ""}" data-word="${w}">${w}</button>`).join("")}</div>`
      : a === "a" || a === "b" ? `<div class="pad-say">Нажми на число в задаче</div>`
      : a === "dir" ? `<div class="pad-say">Стало больше или меньше?<small>Сдвинь кружок</small></div>`
      : a === "sign" ? `<div class="signs">${["+", "−"].map(s => `<button class="key sign ${st.signHint === s ? "hint" : ""}" data-sign="${s}">${s}</button>`).join("")}</div>`
      : `<div class="digits">${[1, 2, 3, 4, 5].map(d => `<button class="key" data-digit="${d}">${d}</button>`).join("")}<button class="key erase" data-erase>${ERASE}</button>${[6, 7, 8, 9, 0].map(d => `<button class="key" data-digit="${d}">${d}</button>`).join("")}</div>
         <button class="go" data-act="check" ${st.v.ans ? "" : "disabled"}>Проверить</button>`;
    // phone: the solution is below the story — keep the current step (or the answer) in view, without moving the page
    const sc = R.querySelector(".wp-scroll");
    const t = sc && (st.solved ? R.querySelector(".ans") : R.querySelector(".row.on") || R.querySelector(".eq .fld.on"));
    if (t) {
      const sr = sc.getBoundingClientRect(), tr = t.getBoundingClientRect(), k = sr.height / sc.clientHeight || 1;
      const below = (tr.bottom - sr.bottom) / k + 8, above = (sr.top - tr.top) / k + 8;
      const dy = below > 0 ? below : above > 0 ? -above : 0;
      if (dy) sc.scrollBy({ top: dy, behavior: this.o.freeze ? "auto" : "smooth" });
    }
  }
}
