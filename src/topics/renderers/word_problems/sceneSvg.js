// «Задачи»: the scene as SVG markup (400×200 units). Background and item are the deck's pictures
// (blob URLs from loadTopicFileUrl); the shadow, the dashed silhouette of a gone item and the count badges are vector.
// Items carry their «было» and «стало» places; playScene() moves them (CSS transitions, wordProblems.css).
import { ITEMS, SCENES } from "./scenes.js";

const T = (x, y, r = 0) => `transform:translate(${x}px,${y}px)${r ? ` rotate(${r}deg)` : ""}`;
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

function itemMarkup(id, url) {
  const I = ITEMS[id], h = I.h, w = h * I.aspect, sh = I.shadow;
  return (sh ? `<ellipse cx="0" cy="-1" rx="${(w * sh[0]).toFixed(1)}" ry="${(h * sh[1]).toFixed(1)}" fill="${sh[2]}"/>` : "")
    + (url ? `<image href="${esc(url)}" x="${(-w / 2).toFixed(1)}" y="${-h}" width="${w.toFixed(1)}" height="${h}"/>` : "");
}
const silhouette = id => ITEMS[id].sil.replace(/-?\d*\.?\d+/g, n => (n * ITEMS[id].h).toFixed(1));

/* urls: { [pictureName]: url } — names as in scenes.js (bg_branch, bird …) */
export function sceneSVG({ scene, op, a, b, kind = "result" }, urls) {
  const S = SCENES[scene], I = ITEMS[S.item], P = S.slots, k = S.k || 1;
  const draw = itemMarkup(S.item, urls[S.item]), sil = silhouette(S.item);
  const its = [], ghs = [], finals = [];
  const it = (from, to, n) => {
    const [bx, by, bo = 1, br = 0] = from, [ax, ay, ao = 1, ar = 0] = to;
    its.push(`<g class="wq-it" data-a="${ax},${ay},${ao},${ar}" data-b="${bx},${by},${bo},${br}" style="${T(bx, by, br)};opacity:${bo};transition-delay:${n * 0.09}s"><g transform="scale(${k})">${draw}</g></g>`);
  };
  // «сколько было»: the outlines of the items that left would let the child count the answer — they show only after a wrong
  // answer, with the numbers (class wq-ghc)
  const gh = ([x, y]) => ghs.push(`<g class="wq-gh${kind === "start" ? " wq-ghc" : ""}" style="${T(x, y)}"><path transform="scale(${k})" d="${sil}" fill="rgba(255,255,255,.45)" stroke="#73807d" stroke-width="1.7" stroke-dasharray="4 3.2" stroke-linejoin="round"/></g>`);
  const moved = []; // «как изменилось»: the items that came or went — numbered after a wrong answer
  if (kind === "total") { // two groups at once, nothing moves; a wrong answer numbers them all, the first group first
    const all = S.total.slots ?? (S.transfer ? [...P, ...S.slotsR] : P), [[a0], [b0]] = S.total.zones;
    for (let i = 0; i < a; i++) { it(all[a0 + i], all[a0 + i], 0); finals.push(all[a0 + i]); }
    for (let j = 0; j < b; j++) { it(all[b0 + j], all[b0 + j], 0); finals.push(all[b0 + j]); }
  } else if (S.transfer) {
    const L = P, R = S.slotsR;
    // «как изменилось»: Dima's pile is the unknown — before the answer his mat is empty, the stickers appear as they fly
    if (op === "+") { for (let i = 0; i < a; i++) { it(L[i], L[i], 0); finals.push(L[i]); } for (let j = 0; j < b; j++) { it(kind === "delta" ? [R[j][0], R[j][1], 0] : R[j], L[a + j], j); gh(R[j]); finals.push(L[a + j]); moved.push(L[a + j]); } }
    else { for (let i = 0; i < a - b; i++) { it(L[i], L[i], 0); finals.push(L[i]); } for (let j = 0; j < b; j++) { it(L[a - b + j], R[j], j); gh(L[a - b + j]); moved.push(R[j]); } }
  } else if (op === "+") {
    for (let i = 0; i < a; i++) { it(P[i], P[i], 0); finals.push(P[i]); }
    for (let j = 0; j < b; j++) { const [x, y] = P[a + j]; it([x + S.enter[0], y + S.enter[1], 0, S.enter[2]], [x, y, 1, 0], j); finals.push(P[a + j]); moved.push(P[a + j]); }
  } else {
    for (let i = 0; i < a - b; i++) { it(P[i], P[i], 0); finals.push(P[i]); }
    for (let j = 0; j < b; j++) { const [x, y] = P[a - b + j]; it([x, y, 1, 0], [x + S.exit[0], y + S.exit[1], 0, S.exit[2]], j); gh(P[a - b + j]); moved.push(P[a - b + j]); }
  }
  // «сколько было»: the items there were at first (the places 0…a; those that left stand as outlines)
  const badges = (kind === "delta" ? moved : kind === "start" ? P.slice(0, a) : finals).map(([x, y], i) => `<g class="wq-bd" style="${T(x, y - I.h * k / 2)};transition-delay:${0.9 + i * 0.35}s"><circle r="10.5" fill="#fff" stroke="#2f7d72" stroke-width="2"/><text y="4.6" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="13" fill="#1d2a3a">${i + 1}</text></g>`).join("");
  const img = name => urls[name] ? `<image href="${esc(urls[name])}" width="400" height="200" preserveAspectRatio="none"/>` : "";
  // name plaques on the table's front edge, under the mats: regular weight, small (deck 0.9.0 — the picture is quiet)
  const names = (S.names ?? []).map(([x, y, t]) => `<rect x="${x - 27}" y="${y - 9}" width="54" height="17" rx="4" fill="#fffdf8" stroke="#d8c8ae" stroke-width="1"/>`
    + `<text x="${x}" y="${y + 4}" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="400" font-size="12" fill="#3b3024">${esc(t)}</text>`).join("");
  return `<svg viewBox="0 0 400 200" aria-hidden="true"><rect width="400" height="200" fill="#efe9dd"/>${img(S.bg)}${names}${ghs.join("")}${its.join("")}${S.front ? img(S.front) : ""}${badges}</svg>`;
}

/* Puts the items to their «было» or «стало» places (animated by CSS); the classes of the scene box are the caller's. */
export function playScene(el, phase) {
  if (!el) return;
  el.querySelectorAll(".wq-it").forEach(g => {
    const [x, y, o, r] = g.dataset[phase === "after" ? "a" : "b"].split(",").map(Number);
    g.style.transform = `translate(${x}px,${y}px)${r ? ` rotate(${r}deg)` : ""}`;
    g.style.opacity = o;
  });
}

export const scenePictures = scene => { const S = SCENES[scene]; return [S.bg, S.front, S.item].filter(Boolean); };
