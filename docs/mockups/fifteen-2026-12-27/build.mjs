// Собирает index.html (один файл) из fifteen.src.html и engine.js: node build.mjs <nunito-latin.woff2> <nunito-cyrillic.woff2>
import fs from "node:fs";
import path from "node:path";
const dir = import.meta.dirname, root = path.join(dir, "../../..");
const engine = fs.readFileSync(path.join(dir, "engine.js"), "utf8");
const { neighbors, planOf, slide, goalOf, lockedRows } = new Function(engine + "return {neighbors,planOf,slide,goalOf,lockedRows}")();
function distances(C, R) {
  const k = a => a.join(), g = goalOf(C * R), D = new Map([[k(g), 0]]), q = [g];
  for (let i = 0; i < q.length; i++) for (const n of neighbors(q[i].indexOf(0), C, R)) {
    const t = slide(q[i], n), s = k(t); if (!D.has(s)) { D.set(s, D.get(k(q[i])) + 1); q.push(t); }
  }
  return { D, list: q };
}
const rowLen = (a, C, R) => { let n = 0, p; while ((p = planOf(a, C, R))) { for (const i of p.path) { a = slide(a, i); n++; } } return n; };
// Кратчайший путь, который ни разу не трогает стоящую на месте фишку.
const calm = (a, D, C, R) => D.get(a.join()) === 0 || neighbors(a.indexOf(0), C, R).some(i => a[i] !== i + 1 && D.get(slide(a, i).join()) === D.get(a.join()) - 1 && calm(slide(a, i), D, C, R));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (l, n) => { l = [...l]; const r = []; while (l.length && r.length < n) r.push(l.splice(Math.floor(rnd() * l.length), 1)[0]); return r; };
const starts = {};
{ const { D, list } = distances(2, 2); starts[1] = [1, 2, 3].map(d => list.filter(a => D.get(a.join()) === d && rowLen(a, 2, 2) === d)); }
{ const { D, list } = distances(3, 2); starts[2] = [3, 6, 9].map(d => list.filter(a => D.get(a.join()) === d && rowLen(a, 3, 2) === d)); }
{ const { D, list } = distances(3, 3);
  const easy = list.filter(a => { const d = D.get(a.join()); return d >= 4 && d <= 8 && lockedRows(a, 3, 3) === 0 && calm(a, D, 3, 3) && rowLen(a, 3, 3) === d; });
  starts[3] = [easy.filter(a => D.get(a.join()) <= 6), easy.filter(a => D.get(a.join()) > 6)];
  starts[4] = [pick(list.filter(a => { const d = D.get(a.join()); return d >= 18 && d <= 24 && lockedRows(a, 3, 3) === 0; }), 40)]; }
{ const { D, list } = distances(4, 2);
  starts[5] = [pick(list.filter(a => { const d = D.get(a.join()); return d >= 16 && d <= 24; }), 40).map(a => [1, 2, 3, 4, 5, 6, 7, 8, ...a.map(v => v && v + 8)])]; }
for (const s in starts) console.log("ступень", s, "раскладок:", starts[s].map(x => x.length).join(" / "));
const b64 = f => fs.readFileSync(f).toString("base64");
const art = path.join(root, "public/game-art/parking-v1/");
const out = fs.readFileSync(path.join(dir, "fifteen.src.html"), "utf8")
  .replace("/*ENGINE*/", () => engine).replace("/*STARTS*/", () => JSON.stringify(starts))
  .replaceAll("BELL_IMG", "data:image/webp;base64," + b64(art + "bell.webp")).replace("BELL_MP3", "data:audio/mpeg;base64," + b64(art + "bell.mp3"))
  .replace("FONT_LATIN", "data:font/woff2;base64," + b64(process.argv[2])).replace("FONT_CYR", "data:font/woff2;base64," + b64(process.argv[3]));
fs.writeFileSync(path.join(dir, "index.html"), out);
console.log("index.html", Math.round(out.length / 1024), "КБ");
