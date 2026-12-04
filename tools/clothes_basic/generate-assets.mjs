// New pictures and voice for «Одежда» (clothes_basic), after the speech-therapy
// review of 2026-12-03 (docs/clothes-review-2026-12-03.md):
//   A. two new words, mittens and gloves, 5 pictures each like every word of the
//      deck (1–3 photo, 4 watercolour, 5 silhouette);
//   B. photo replacements for five pictures removed from the deck;
//   C. white items on a flat blue background (white on white can't be cut out).
// Plus the two words in the owner's ElevenLabs voice.
//
// Style prompts are copied from the deck's generation-report.json (hat_1 photo,
// hat_4 watercolour, hat_5 silhouette), same model.
// Output goes to tools/clothes_basic/generated/ (webp is gitignored: git add -f).
// Only files, the deck itself is not touched.
//
// Auth: GEMINI_API_KEY / ELEVENLABS_API_KEY, or a network secret injects them
// (then any dummy value works).
// Usage: NODE_USE_ENV_PROXY=1 node tools/clothes_basic/generate-assets.mjs [--only=mittens_1,gloves,audio] [--force]
//   --only takes file names without extension (white-bg/socks_1), a word prefix
//   (mittens) or "audio" for both voice clips.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT = join(DIR, "generated");
const GEMINI_KEY = process.env.GEMINI_API_KEY || "dummy";
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || "dummy";
const MODELS = [process.env.GEMINI_MODEL || "gemini-3.1-flash-image-preview", "gemini-2.5-flash-image"];
const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith("--only="));
const ONLY = onlyArg ? onlyArg.slice(7).split(",").filter(Boolean) : null;
const FORCE = args.includes("--force");
const PAD_ONLY = args.includes("--pad"); // only re-apply ensureMargin() to existing scarves files

const TAIL = "single centered subject, square 1:1 composition, clean light background, no text, no watermark, child-friendly, consistent style across the whole deck";
const RULES = "no people, no hands, no body parts, no mannequin, no logos, no brand names, no letters or labels, "
  + "the whole item fully inside the frame with margin on all sides, children's size clothing, only this one item";
const photo = (subject) => "high-quality photorealistic educational flashcard photo, natural soft lighting, sharp focus on subject, "
  + "shallow depth of field with clean blurred background, true-to-life colors, no filters, no illustration effects, "
  + "realistic proportions and textures, subject clearly and fully visible, professional educational photography style, "
  + `consistent lighting and color temperature across the entire deck, ${subject}, isolated, plain white background, `
  + `maximum focus on subject, ${TAIL}, ${RULES}`;
const watercolor = (subject) => "soft watercolor children's book illustration, gentle outlines, warm pastel colors, simple and clear, "
  + `${subject}, hand-drawn children book illustration style, soft cream paper background, ${TAIL}, ${RULES}`;
const silhouette = (subject) => "flat black silhouette icon, minimal, clean white background, no gradients, no texture, "
  + `clean black silhouette of ${subject} on white background, simple recognizable shape, no details, ${TAIL}, ${RULES}`;
const blueBg = (subject) => "high-quality photorealistic product photo, flat lay seen from directly above, "
  + `${subject}, lying on a perfectly flat uniform solid medium blue background of exactly one color (hex #8fb3c8), `
  + "even shadowless studio lighting, no shadows, no gradient, no vignette, no texture on the background, "
  + "the item is well away from every edge of the frame, true-to-life colors, sharp focus, "
  + `square 1:1 composition, no text, no watermark, ${RULES}`;

const MITTEN = "a pair of children's mittens: each mitten has one thumb and one single rounded pocket for all other fingers, no separate fingers";
const GLOVE = "a pair of children's gloves with five clearly separate fingers on each glove, fingers spread so all five are visible";

const PICTURES = {
  mittens_1: photo(`${MITTEN}, red knitted wool mittens with a white Nordic snowflake pattern`),
  mittens_2: photo(`${MITTEN}, dark navy blue fleece mittens, plain soft fleece`),
  mittens_3: photo(`${MITTEN}, bright yellow and turquoise knitted mittens with a colorful striped zigzag pattern`),
  mittens_4: watercolor(`варежки item, ${MITTEN}, red with a simple pattern`),
  mittens_5: silhouette(`${MITTEN}, the two mittens side by side, separate, not connected, no string, no cord, the thumb clearly separate, the rest one rounded shape`),
  gloves_1: photo(`${GLOVE}, plain grey knitted wool gloves`),
  gloves_2: photo(`${GLOVE}, children's knitted gloves where every finger is a different bright color, rainbow fingers`),
  gloves_3: photo(`${GLOVE}, brown smooth leather gloves`),
  gloves_4: watercolor(`перчатки item, ${GLOVE}, blue`),
  gloves_5: silhouette(`${GLOVE}, five separate fingers clearly visible on each glove`),
  scarf_3: photo("one plain mustard yellow knitted wool scarf, long and narrow, neatly loosely folded so both fringed ends show, clearly a long winter scarf, not a kerchief, not a bandana, not a triangle"),
  pajamas_3: photo("a children's pajama set laid out flat from above: a long-sleeve pajama top with buttons and matching long pajama trousers below it, soft light blue cotton with small white stars, clearly sleepwear pajamas"),
  shorts_2: photo("plain blue children's sports shorts with an elastic waistband, laid flat, completely plain fabric, no logo, no stripes with text, no print"),
  dress_2: photo("a light summer children's dress, sleeveless, pale yellow cotton with small flowers, laid out flat seen from above, the whole dress visible"),
  sweater_2: photo("a green knitted children's pullover sweater with a round crew neck, no buttons, no zipper, not a cardigan, solid closed front, laid out flat seen from above, sleeves spread to the sides, the whole sweater visible"),
  "white-bg/socks_1": blueBg("a pair of plain white children's ankle socks lying side by side"),
  "white-bg/underwear_1": blueBg("plain white children's briefs underwear, laid flat, front view"),
  "white-bg/underwear_3": blueBg("plain white children's boxer briefs underwear with a wide white elastic waistband, laid flat, front view"),
  "white-bg/sneakers_1": blueBg("a pair of plain white children's canvas sneakers with white laces and white rubber soles, side by side, no brand"),
};

// Scarves, second pass (owner, 2026-12-04): every deck scarf was coiled or
// knotted and read as a hat or a lump at drawer size (~70 px); shadows and a
// card frame made the cut-out ragged. Now: one scarf laid out flat, full length,
// both ends visible, flat background, no shadow, wide margins.
const SCARF = "one single children's knitted scarf laid out completely flat and unrolled, seen from directly above, "
  + "a long narrow strip running diagonally from corner to corner in one gentle S-curve, the full length and both ends clearly visible, "
  + "no ring, no loop, no knot, no twist, no crossing over itself, not wrapped, not coiled, not folded in a bundle";
const FLAT_BG = (hex, name) => `perfectly flat uniform solid ${name} background of exactly one color (hex ${hex}), `
  + "even shadowless lighting, absolutely no shadow under the item, no gradient, no vignette, no frame, no border, no card, no rounded corners, "
  + "the background is one flat digital color fill, identical in every corner and at the centre, like a studio backdrop lit perfectly evenly, "
  + "the item occupies only the central 75 percent of the frame, wide empty margins on all sides";
const scarfPhoto = (subject, hex = "#eeeeee", name = "light grey") => "high-quality photorealistic product photo, flat lay, "
  + `${SCARF}, ${subject}, lying on a ${FLAT_BG(hex, name)}, true-to-life colors, sharp focus, realistic knit texture, `
  + `square 1:1 composition, no text, no watermark, ${RULES}`;
const SCARF_1 = "classic knitted striped scarf with stripes of blue, white, orange and grey, short tassels on both ends";
const SCARF_3 = "warm mustard yellow cable-knit scarf with tassels on both ends";
Object.assign(PICTURES, {
  "scarves/scarf_1": scarfPhoto(SCARF_1),
  // A plain red fleece strip read as a ribbon (owner): a warm chunky rib knit
  // with fringe on both ends reads as a scarf.
  "scarves/scarf_2": scarfPhoto("solid plain red warm chunky rib-knit scarf, thick clearly visible vertical ribbing along its whole length, "
    + "red fringe tassels on BOTH ends, one single color, no stripes, no cables, no pattern"),
  "scarves/scarf_3": scarfPhoto(SCARF_3),
  "scarves/scarf_4": "soft watercolor children's book illustration, gentle outlines, warm pastel colors, simple and clear, "
    + `шарф item, ${SCARF}, pastel striped scarf with fringe on both ends, hand-drawn children book illustration style, `
    + `the painting fills the whole square edge to edge on plain soft cream background, no visible paper edge, no card, no frame, no border, no drop shadow, `
    + `the scarf never crosses or overlaps itself, the scarf occupies only the central 75 percent of the frame, ${TAIL}, ${RULES}`,
  "scarves/scarf_5": "flat black silhouette icon, minimal, clean white background, no gradients, no texture, "
    + "clean black silhouette of one long scarf laid out flat as a long narrow strip in one gentle S-curve running diagonally, "
    + "with clearly visible fringe tassels on BOTH ends, the strip never crosses, twists or overlaps itself, its two ends far apart, "
    + "no ring, no loop, no knot, simple recognizable shape, no details, "
    + `the scarf occupies only the central 75 percent of the frame, ${TAIL}, ${RULES}`,
  "scarves/blue-bg/scarf_1": scarfPhoto(SCARF_1, "#8fb3c8", "medium blue"),
  "scarves/blue-bg/scarf_3": scarfPhoto(SCARF_3, "#8fb3c8", "medium blue"),
  // The same striped scarf folded away, for a small icon in a wardrobe drawer.
  "scarves/blue-bg/scarf_1-rolled": "high-quality photorealistic product photo, "
    + `one single ${SCARF_1}, neatly folded for storage into a compact flat rectangle several layers thick, `
    + "the tassels of one end hanging out at the front so it is clearly recognisable as a scarf, "
    + "seen from the front and slightly above, almost square overall proportions, "
    + `lying on a ${FLAT_BG("#8fb3c8", "medium blue")}, true-to-life colors, sharp focus, realistic knit texture, `
    + `square 1:1 composition, no text, no watermark, ${RULES}`,
});

const VOICE_ID = "R2G2Gb9OjCtLhIBQErXd";
const VOICE_MODEL = "eleven_v4";
const WORD_TAG = "[calm, clear, like a teacher dictating to a class]";
const CLIPS = { mittens: "Варежки.", gloves: "Перчатки." };

const selected = (name) => !ONLY || ONLY.some((o) => o === name || name.startsWith(`${o}_`) || name.startsWith(`${o}/`) || (o === "audio" && name.startsWith("audio/")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generateImage(prompt) {
  let lastErr;
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { lastErr = new Error(`${model}: ${body?.error?.message || `HTTP ${res.status}`}`); if (res.status === 404) continue; throw lastErr; }
    const part = (body.candidates?.[0]?.content?.parts ?? []).find((p) => p?.inlineData || p?.inline_data);
    const data = (part?.inlineData ?? part?.inline_data)?.data;
    if (!data) throw new Error(`${model}: no image returned`);
    return { buffer: Buffer.from(data, "base64"), model };
  }
  throw lastErr;
}

async function eleven(url, init) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, headers: { ...init.headers, "xi-api-key": ELEVEN_KEY } });
    if (res.ok) return res;
    const body = await res.text();
    if (attempt >= 4 || ![429, 500, 502, 503, 504].includes(res.status)) throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
    await sleep(2000 * 2 ** attempt);
  }
}

// Same post-processing as tools/verbs_v2/generate-audio-elevenlabs.mjs: trim the
// silence (50 ms kept before, 180 ms + fade after), one mean level, peak < -1 dB.
function ff(file, filterArgs) {
  const tmp = `${file}.tmp.mp3`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", file, ...filterArgs, "-c:a", "libmp3lame", "-b:a", "128k", tmp]);
  renameSync(tmp, file);
}
const edge = (keep) => `silenceremove=start_periods=1:start_duration=0.01:start_threshold=-50dB:start_silence=${keep}`;
function level(file) {
  const log = spawnSync("ffmpeg", ["-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const mean = Number(log.match(/mean_volume: (-?[\d.]+)/)[1]);
  const peak = Number(log.match(/max_volume: (-?[\d.]+)/)[1]);
  const gain = Math.min(-15 - mean, -1 - peak);
  if (Math.abs(gain) >= 0.5) ff(file, ["-af", `volume=${gain.toFixed(1)}dB`]);
}
const innerPauses = (file) => (spawnSync("ffmpeg", ["-v", "info", "-i", file, "-af", "silencedetect=noise=-40dB:d=0.25", "-f", "null", "-"], { encoding: "utf8" }).stderr.match(/silence_end/g) ?? []).length;
const normalize = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^а-я ]/g, " ").replace(/\s+/g, " ").trim();

async function transcribe(file) {
  const form = new FormData();
  form.append("model_id", "scribe_v1");
  form.append("language_code", "rus");
  form.append("file", new Blob([await import("node:fs").then((fs) => fs.readFileSync(file))], { type: "audio/mpeg" }), "clip.mp3");
  const res = await eleven("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: {}, body: form });
  return (await res.json()).text ?? "";
}


// The scarves need ≥8% empty margin for the cut-out; the model often puts a
// fringe closer. Their background is flat (checked), so shrink the picture and
// fill around it with the corner colour instead of generating again.
const MIN_MARGIN = Math.ceil(512 * 0.09);
async function ensureMargin(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => { const i = (y * info.width + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
  const bg = at(3, 3);
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const p = at(x, y);
    if (Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 45) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  const margin = Math.min(x0, y0, info.width - 1 - x1, info.height - 1 - y1);
  if (margin >= MIN_MARGIN) return margin;
  // Crop to the item plus the wanted margin, centred, then back to 512.
  const side = Math.max(x1 - x0, y1 - y0) + 1;
  const full = Math.round(side / (1 - 2 * MIN_MARGIN / 512));
  const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
  // Extend the picture with the background on every side, then cut the square
  // out around the item (the square may be smaller or larger than 512).
  const background = { r: bg[0], g: bg[1], b: bg[2] };
  const canvas = await sharp(file).removeAlpha()
    .extend({ top: full, bottom: full, left: full, right: full, background })
    .extract({ left: full + cx - Math.round(full / 2), top: full + cy - Math.round(full / 2), width: full, height: full })
    .png().toBuffer();
  writeFileSync(file, await sharp(canvas).resize(512, 512).webp({ quality: 85 }).toBuffer());
  return `${margin} -> padded`;
}

const failures = [];

if (PAD_ONLY) {
  for (const name of Object.keys(PICTURES).filter((n) => n.startsWith("scarves/") && selected(n))) {
    const file = join(OUT, `${name}.webp`);
    if (existsSync(file)) console.log(`pad  ${name}: margin ${await ensureMargin(file)}`);
  }
  process.exit(0);
}

const jobs = Object.entries(PICTURES).filter(([name]) => selected(name) && (FORCE || !existsSync(join(OUT, `${name}.webp`))));
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const [name, prompt] = jobs[next++];
    const file = join(OUT, `${name}.webp`);
    mkdirSync(dirname(file), { recursive: true });
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        const { buffer, model } = await generateImage(prompt);
        writeFileSync(file, await sharp(buffer).resize(512, 512, { fit: "cover" }).webp({ quality: 85 }).toBuffer());
        const pad = name.startsWith("scarves/") ? ` margin ${await ensureMargin(file)}` : "";
        console.log(`ok   ${name} (${model})${pad}`);
        ok = true;
      } catch (err) {
        console.log(`fail ${name} (${attempt}): ${err.message}`);
        if (attempt < 3) await sleep(5000 * attempt);
      }
    }
    if (!ok) failures.push(name);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));

for (const [key, text] of Object.entries(CLIPS)) {
  if (!selected(`audio/${key}`)) continue;
  const file = join(OUT, "audio", `${key}.mp3`);
  if (existsSync(file) && !FORCE) continue;
  mkdirSync(dirname(file), { recursive: true });
  let ok = false;
  for (let attempt = 1; attempt <= 6 && !ok; attempt++) {
    const res = await eleven(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: `${WORD_TAG} ${text}`, model_id: VOICE_MODEL }),
    });
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    ff(file, ["-af", `${edge(0.05)},areverse,${edge(0.18)},afade=t=in:d=0.06,areverse`]);
    level(file);
    const heard = await transcribe(file);
    const pauses = innerPauses(file);
    ok = !heard.includes("[") && normalize(heard) === normalize(text) && pauses === 0;
    console.log(`${ok ? "ok  " : "FAIL"} audio/${key} «${text}» heard «${heard}» pauses=${pauses}`);
  }
  if (!ok) failures.push(`audio/${key}`);
}

if (failures.length) { console.log(`\nFailed: ${failures.join(", ")}`); process.exitCode = 1; }
