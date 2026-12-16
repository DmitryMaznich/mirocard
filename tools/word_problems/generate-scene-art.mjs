/**
 * generate-scene-art.mjs
 * «Задачи» (word_problems): raster layers for the scene redesign
 * (docs/word-problems-design-brief.md §6, prototype docs/mockups/word-problems-2026-12-10/).
 * A scene = a calm painted background (2:1, nothing that takes part in the task drawn on it)
 * + ONE item sprite that the engine repeats in up to 10 fixed places.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/word_problems/generate-scene-art.mjs              # all, 2 drafts each
 *   NODE_USE_ENV_PROXY=1 node tools/word_problems/generate-scene-art.mjs --only=bg_branch,bird
 *   NODE_USE_ENV_PROXY=1 node tools/word_problems/generate-scene-art.mjs --tries=3
 *   NODE_USE_ENV_PROXY=1 node tools/word_problems/generate-scene-art.mjs --ref=bird_1.png   # style reference
 *   NODE_USE_ENV_PROXY=1 node tools/word_problems/generate-scene-art.mjs --only=kids_behind --cartoon  # flat style
 *
 * Drafts go to tools/word_problems/scenes/drafts/raw/<id>_<k>.png|jpg. Sprites are drawn on a flat
 * background and cut out afterwards (alpha), backgrounds are cropped to 2:1.
 * The cloud sandbox's proxy injects the key into x-goog-api-key; elsewhere set GEMINI_API_KEY.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.join(__dirname, "scenes", "drafts", "raw");
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-3-pro-image";
const API_KEY = process.env.GEMINI_API_KEY || "dummy";
const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split("=")[1];
const ONLY = arg("only");
const TRIES = Number(arg("tries") ?? 2);
const REF = arg("ref");
const CARTOON_STYLE = process.argv.includes("--cartoon"); // flat outlined style of «Сравни в жизни» instead of gouache

const STYLE = `Style: a calm children's picture-book illustration, gentle gouache-like painting with soft
texture, muted warm palette, soft daylight from the upper left, very soft shadows, clean simple shapes,
no outlines in black, no text, no letters, no numbers, no watermark, no frame. Made for an educational
app for autistic children: quiet, uncluttered, nothing scary or busy.`;

const BG = `This is a BACKGROUND layer only. Wide landscape composition. Keep it quiet and low in contrast:
soft desaturated colours, few details, no people, no animals, no characters, no faces, no objects other
than those described. The engine will later place up to ten identical small objects in the empty area
described below, so that area must stay plain, evenly lit and free of any clutter.`;

const SPRITE = `This is a SINGLE OBJECT sprite: exactly one object, centred, filling about 75% of the
picture, seen from the front, on a perfectly flat, uniform pure white (#FFFFFF) background with no
shadow, no floor, no gradient, no vignette. The object itself must contain no pure white areas.
It will be repeated up to ten times in a row, so it must be simple, symmetric enough, clearly
readable when small (about 40 pixels), in one calm colour, with no pattern or decoration.`;

// Portraits of the two children of the stickers scene (owner 2026-12-14: «подруга» is too hard a word; two named
// children with a face each). Drawn on flat white, cut into a circle that sits over each mat's name card.
const PORTRAIT = `This is a PORTRAIT sprite: one child, head and shoulders only, facing the viewer, centred, the head
filling about 60% of the picture height, on a perfectly flat, uniform pure white (#FFFFFF) background with no shadow,
no gradient and no other objects. Calm, friendly, neutral face with a slight closed-mouth smile, eyes looking at the
viewer, no exaggerated cartoon features, no big anime eyes, realistic child proportions. Plain one-colour clothes with
no print, no text and no logos. It will be shown small (about 80 pixels) in a circle, so the face must read clearly.`;
// Stickers scene with the two children in the picture itself (owner 2026-12-15: no portrait icons on top —
// real cartoon children standing at the table, like «Сравни в жизни» of the comparison topic).
// The mats stay EMPTY and large: the engine puts the stickers on them; names are drawn by the app.
const KIDS = `This is a BACKGROUND layer with two children. Wide landscape composition, camera in front of the table and
slightly above it, so the table top is clearly visible as a large flat surface. On the table lie two plain pastel
play mats, the left one soft pale yellow, the right one soft pale green, each about a third of the picture wide,
with a clear gap between them. The mats are completely EMPTY and evenly lit (the app will place small stickers on
them later): nothing on them, no hands on them, no shadows of the children across them.
The girl, Ira: about 7 years old, light-brown shoulder-length hair, plain soft-yellow sweater.
The boy, Dima: about 7 years old, short dark-brown hair, plain soft-blue sweater.
Both calm and friendly, a slight closed-mouth smile, looking at their own mat. No other people, no text, no name cards.`;
const CARTOON = `Style: flat vector children's-book illustration, thick clean outlines, warm storybook palette, soft flat
shading, simple friendly character design like a modern European picture book, no text, no letters, no watermark.`;
const PIECES = {
  kids_behind: { aspect: "16:9", text: `${KIDS}
Ira stands BEHIND the table on the left, right behind the yellow mat; Dima stands behind the table on the right,
right behind the green mat. Each child is visible from the waist up above the far edge of the table, hands resting
on the far table edge beyond the mat. The mats are in the foreground half of the table.` },
  kids_sides: { aspect: "16:9", text: `${KIDS}
Ira stands at the LEFT END of the table, next to the yellow mat, seen full height or from the knees up, turned three
quarters towards the table; Dima stands at the RIGHT END of the table, next to the green mat, the same way. The
children take the outer edges of the picture, the table with both mats fills the middle.` },

  bg_branch: { aspect: "16:9", text: `${BG}
A soft pale-blue sky with one or two faint clouds. Two long horizontal tree branches cross the whole
picture from left to right: one at about 45% of the height, one at about 85% of the height, plain
brown bark, a few small leaves only at the very ends. The branches are empty: no birds.` },
  bg_basket: { aspect: "16:9", text: `${BG}
A wooden kitchen table seen from the front, a plain warm cream wall behind. On the table stands one very
wide, low, empty wicker basket that spans almost the whole width of the picture; its rim is at about 65%
of the height. The basket is EMPTY.` },
  bg_shelf: { aspect: "16:9", text: `${BG}
A calm children's room wall in a soft warm beige. At the far left edge a part of a window with a light
curtain is visible (only in the left 15% of the picture, above the shelf). One long, thick, empty light-wood
shelf crosses the whole picture horizontally, perfectly level, its top surface at about 72% of the height,
with a soft shadow under it. Nothing stands on the shelf; the wall above the shelf in the middle stays plain.` },
  bg_plate: { aspect: "16:9", text: `${BG}
A table with a plain linen tablecloth seen slightly from above. In the middle lies one very large, wide,
oval, plain white-cream plate, filling about 80% of the width. The plate is EMPTY.` },
  bg_pond: { aspect: "16:9", text: `${BG}
A calm pond seen from the side: a strip of soft green grass and a few reeds at the very top edge, then
a wide surface of calm blue-green water occupying the lower 70% of the picture, gentle ripples only.
No ducks, no birds, no boats.` },
  bg_table2: { aspect: "16:9", text: `${BG}
A light wooden table seen from above. On it lie two plain pastel play mats side by side, the left one
soft pale yellow, the right one soft pale green, each taking almost half the width, with a clear gap
between them. On the far edge of each mat, a small simple name card without any text. The mats are EMPTY.` },
  bird:    { aspect: "1:1", text: `${SPRITE}
A small round songbird (a sparrow-like bird) sitting, in profile facing right, soft brown with a
lighter belly, small dark eye, tiny beak, feet visible as if perched.` },
  pear:    { aspect: "1:1", text: `${SPRITE}
One ripe yellow-green pear standing upright with a short brown stem and no leaf.` },
  cube:    { aspect: "1:1", text: `${SPRITE}
One wooden toy building cube, painted a calm muted teal-green (like #4f9a8a), matte paint, painted in the
same soft gouache picture-book manner (not glossy, not 3D-rendered), seen slightly from above so the top
face shows clearly, slightly rounded edges, no letters or pictures on it.` },
  cookie:  { aspect: "1:1", text: `${SPRITE}
One round golden-brown shortbread cookie seen from above, a few tiny holes from a fork, no chocolate,
no icing.` },
  duck:    { aspect: "1:1", text: `${SPRITE}
A small yellow duckling floating, in profile facing right, simple rounded shape, orange beak, the lower
edge flat as if it sits on water (no water drawn).` },
  ira:     { aspect: "1:1", text: `${PORTRAIT}
The child: a girl of about 7, light-brown shoulder-length hair, plain soft-yellow sweater.` },
  dima:    { aspect: "1:1", text: `${PORTRAIT}
The child: a boy of about 7, short dark-brown hair, plain soft-blue sweater.` },
  sticker: { aspect: "1:1", text: `${SPRITE}
One flat paper sticker in the shape of a five-pointed star, clear lemon yellow (no orange at all), matte,
painted in the same soft gouache picture-book manner (not glossy, not 3D), with a thin light-grey die-cut
border.` },
};

function refPart(file) {
  const p = [path.join(RAW, file), path.join(RAW, "..", file)].find(f => fs.existsSync(f));
  return { inline_data: { mime_type: p.endsWith(".jpg") ? "image/jpeg" : "image/png", data: fs.readFileSync(p).toString("base64") } };
}

async function callGemini(parts, aspect) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseModalities: ["IMAGE", "TEXT"], imageConfig: { aspectRatio: aspect } },
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(body?.error ?? body).slice(0, 300));
  const part = (body.candidates?.[0]?.content?.parts ?? []).find(p => p?.inlineData || p?.inline_data);
  const inline = part?.inlineData ?? part?.inline_data;
  if (!inline?.data) throw new Error("no image: " + JSON.stringify(body).slice(0, 300));
  const mime = inline.mimeType ?? inline.mime_type ?? "image/png";
  return { buf: Buffer.from(inline.data, "base64"), ext: mime.includes("jpeg") ? "jpg" : "png" };
}

fs.mkdirSync(RAW, { recursive: true });
const ids = ONLY ? ONLY.split(",") : Object.keys(PIECES);
await Promise.all(ids.map(async id => {
  const piece = PIECES[id];
  if (!piece) throw new Error(`unknown piece ${id}`);
  const refText = REF ? "The reference image shows the style to match exactly (painting technique, palette, light).\n\n" : "";
  for (let k = 1; k <= TRIES; k++) {
    try {
      const parts = [...(REF ? [refPart(REF)] : []), { text: `${refText}${CARTOON_STYLE ? CARTOON : STYLE}\n\n${piece.text}` }];
      const { buf, ext } = await callGemini(parts, piece.aspect);
      const file = path.join(RAW, `${id}${CARTOON_STYLE ? "_c" : ""}_${k}.${ext}`);
      fs.writeFileSync(file, buf);
      console.log(`✓ ${path.relative(process.cwd(), file)}`);
    } catch (e) { console.log(`✗ ${id}_${k}: ${e.message}`); }
  }
}));
