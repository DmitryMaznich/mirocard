// Picture check for «Буквы и звуки» (owner, 2026-12-21: «графика хорошего качества»).
// Catches what slipped through once: a photo pasted as a small square / framed inside the
// card (трамвай, ворота, кит…) and a subject too small for the card (самолёт, кольцо…).
// It cannot judge whether a child recognises the thing — that stays a look on the contact sheet.
// Usage: node tools/phonetic_analysis/check-pictures.mjs [--words=кот,дом]   (exit 1 on a problem)
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "media");
const S = 256; // analysed at 256×256
const only = process.argv.find((a) => a.startsWith("--words="))?.slice(8).split(",");

// A pasted photo or a frame leaves a straight sharp edge near three or four sides at once;
// a floor line or a table edge leaves one.
function frameEdge(px, { depth = 0.3, contrast = 45, need = 3 } = {}) {
  const at = (x, y) => (y * S + x) * 3;
  const step = (a, b) => Math.abs(px[a] - px[b]) + Math.abs(px[a + 1] - px[b + 1]) + Math.abs(px[a + 2] - px[b + 2]);
  const lim = Math.max(2, Math.round(S * depth));
  const sides = [];
  for (const [name, horiz, from] of [["сверху", true, 0], ["снизу", true, S - 2], ["слева", false, 0], ["справа", false, S - 2]]) {
    for (let k = 0; k < lim; k++) {
      const i = from === 0 ? k : from - k;
      let sharp = 0;
      for (let t = 0; t < S; t++) {
        const a = horiz ? at(t, i) : at(i, t);
        const b = horiz ? at(t, i + 1) : at(i + 1, t);
        if (step(a, b) > contrast) sharp++;
      }
      if (sharp > S * 0.4) {
        // the strip outside the edge has to be plain (a frame / the card background), not a texture
        if (k >= 1 && plainStrip(px, horiz, from === 0 ? 0 : i + 1, from === 0 ? i : S - 1)) sides.push(name);
        break;
      }
    }
  }
  return sides.length >= need ? sides.join(", ") : null;
}

function plainStrip(px, horiz, lo, hi) {
  const sum = [0, 0, 0], sq = [0, 0, 0];
  let n = 0;
  for (let i = lo; i <= hi; i++) for (let t = 0; t < S; t++) {
    const p = horiz ? (i * S + t) * 3 : (t * S + i) * 3;
    for (let c = 0; c < 3; c++) { sum[c] += px[p + c]; sq[c] += px[p + c] ** 2; }
    n++;
  }
  const sd = Math.max(...[0, 1, 2].map((c) => Math.sqrt(sq[c] / n - (sum[c] / n) ** 2)));
  return sd < 12;
}

// Share of the frame the subject spans: pixels unlike the corner background.
function subjectSide(px) {
  const bg = [0, 1, 2].map((c) => (px[c] + px[(S - 1) * 3 + c] + px[(S * (S - 1)) * 3 + c] + px[(S * S - 1) * 3 + c]) / 4);
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 3;
    if (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 60) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? 0 : Math.max(x1 - x0 + 1, y1 - y0 + 1) / S;
}

// Rectangular things on a plain wall look like a pasted photo to the check; seen, they are fine.
const OK_SHAPES = new Set(["окно", "тетрадь"]);

// Waiting for a reshoot (2026-12-21: the Gemini credits ran out; some are unclear, not caught
// by the check — нос, лапа, хвост, дождь, плащ, мох, щётка with text, a 5-pointed снежинка).
// Take a word out of here once its new picture is in media/.
const PENDING = new Set(["ворота", "лифт", "оса", "нос", "лапа", "хвост", "дождь", "плащ", "мох", "щётка", "снежинка"]);

const files = readdirSync(DIR).filter((f) => f.endsWith(".webp") && (!only || only.includes(f.slice(0, -5))));
let bad = 0;
for (const f of files.sort()) {
  const px = await sharp(join(DIR, f)).removeAlpha().resize(S, S, { fit: "fill" }).raw().toBuffer();
  const problems = [];
  // a pasted photo, or a thin light border round the whole picture (птица, 2026-12-21)
  const edge = frameEdge(px) || frameEdge(px, { depth: 0.03, contrast: 10, need: 4 });
  if (edge && !OK_SHAPES.has(f.slice(0, -5))) problems.push(`рамка или вклеенное фото (${edge})`);
  const side = subjectSide(px);
  if (side < 0.5) problems.push(`предмет мелкий: ${Math.round(side * 100)} % стороны`);
  if (!problems.length) continue;
  const pending = PENDING.has(f.slice(0, -5));
  if (!pending) bad++;
  console.log(`${f.slice(0, -5)}: ${problems.join("; ")}${pending ? " — ждёт пересъёмки" : ""}`);
}
console.log(`${files.length} pictures, ${bad} with problems`);
process.exitCode = bad ? 1 : 0;
