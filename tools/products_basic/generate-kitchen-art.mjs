/**
 * generate-kitchen-art.mjs
 * «Продукты» kitchen: draws the extra furniture pieces (table, bread box, fruit
 * bowl, potato crate) in the style of tools/products_basic/art/kitchen.webp,
 * which is sent as an inline style reference with every request.
 *
 *   node tools/products_basic/generate-kitchen-art.mjs                  # all pieces, 3 drafts each
 *   node tools/products_basic/generate-kitchen-art.mjs --only=table     # one piece
 *   node tools/products_basic/generate-kitchen-art.mjs --tries=2
 *
 * Raw drafts (flat background) go to tools/products_basic/art/drafts/raw/<id>_<k>.jpg|png.
 * Then cut the background and size them:
 *   python3 tools/products_basic/cutout-kitchen-art.py <id> <k>   # → art/<id>.webp
 *
 * Whole scenes (`scene: true`, e.g. kitchen-room) are opaque pictures: no cutout, just
 * convert the chosen raw draft to lossless WebP. A piece with `editOf` edits one chosen
 * raw draft of another piece instead of drawing from scratch:
 *   node tools/products_basic/generate-kitchen-art.mjs --only=kitchen-room-freezer-closed --from=kitchen-room_2.jpg
 *
 * No npm dependencies; Python 3 + Pillow is used to flatten the reference.
 * In the cloud sandbox run with NODE_USE_ENV_PROXY=1: Node's fetch otherwise skips
 * HTTPS_PROXY, so the proxy never injects the key and Google answers "API key not valid".
 */
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ART = path.join(__dirname, "art");
const RAW = path.join(ART, "drafts", "raw");
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-3-pro-image";
// The cloud sandbox's proxy injects the real key into x-goog-api-key; elsewhere set GEMINI_API_KEY.
const API_KEY = process.env.GEMINI_API_KEY || "dummy";

const ONLY = process.argv.find(a => a.startsWith("--only="))?.split("=")[1];
const FROM = process.argv.find(a => a.startsWith("--from="))?.split("=")[1];
const START = Number(process.argv.find(a => a.startsWith("--start="))?.split("=")[1] ?? 1);
const TRIES = Number(process.argv.find(a => a.startsWith("--tries="))?.split("=")[1] ?? 3);

const STYLE_TEMPLATE = `The (first) reference image is a kitchen from a children's picture-book app: a soft, slightly 3D,
gently rendered illustration with a sage-green retro fridge, a light natural-wood (pale birch/maple)
cupboard with rounded wooden handles, a cream worktop, cream tiles. Soft even studio light from the
front, very soft shadows, clean rounded edges, smooth matte surfaces, subtle wood grain.

Draw ONE NEW object that clearly belongs to the same kitchen: the same rendering style, the same
palette, the same light, the same pale wood colour and grain as the cupboard, the same cream colour
as the worktop. Do NOT redraw the kitchen, fridge or cupboard.

The object stands alone, centred, fully visible with a margin on all sides, on a perfectly plain,
flat, uniform BACKGROUND background: no floor, no wall, no cast shadow on the background,
no gradient, no vignette. No people, no hands, no animals, no text, no letters, no numbers, no
labels, no logos, no watermark.`;

const BACKGROUNDS = {
  white: "PURE WHITE (#FFFFFF)",
  // for pieces with white parts (window frame, white jars): cut against magenta instead
  magenta: "PURE MAGENTA (#FF00FF) chroma-key",
};

const SCENE_STYLE = `The reference image shows the style to copy exactly: a soft, slightly 3D, gently rendered
children's picture-book illustration, almost flat, smooth matte surfaces, clean rounded edges, soft
even light, very soft shadows, subtle wood grain. Its sage-green retro fridge and its light
natural-wood (pale birch/maple) cupboard with rounded wooden handles and cream worktop must appear in
the new picture with the same look, colours and materials. Warm cream and pale wood palette with sage
green accents. No people, no animals, no text, no letters, no numbers, no labels, no logos, no
watermark.`;
const style = bg => STYLE_TEMPLATE.replace("BACKGROUND", BACKGROUNDS[bg ?? "white"]);

// Optional per piece: refs (extra reference images in art/, sent after kitchen.webp),
// bg ("white" default | "magenta"; the cutout script knows which is which),
// size ("1K" | "2K" | "4K" output resolution), scene (true: the text is the whole prompt,
// a full picture rather than one object on a flat background), editOf (id of the piece
// whose chosen raw draft, given with --from=, is the only reference to edit).
export const PIECES = {
  table: {
    aspect: "9:16",
    text: `OBJECT: a plain small kitchen table seen STRAIGHT FROM THE FRONT (orthographic, eye level with
the worktop, no top surface visible beyond a thin edge). The worktop is the same cream worktop as
the cupboard's (thick, rounded front edge), the frame/apron and 4 straight square legs are the same
pale wood as the cupboard. The two front legs are at the left and right edges; the two back legs
are only slightly visible inside them. The top is EMPTY. The table is narrow and tall-ish:
overall width:height about 3:4 (slightly taller than wide). Nothing under the table.`,
  },
  breadbox: {
    aspect: "4:3",
    text: `OBJECT: a CLOSED wooden bread box with a curved roll-top (tambour) lid made of thin horizontal
slats, same pale wood as the cupboard, a small round wooden knob on the front of the lid, seen from
the front and very slightly from above. Box proportions about 4:3 (wider than tall). Closed lid,
nothing inside visible, no bread.`,
  },
  "fruit-bowl": {
    aspect: "21:9",
    text: `OBJECT: an EMPTY, wide, shallow, light cream ceramic fruit bowl on a short low foot, seen from
the front at a slight angle from above so a thin ellipse of its inner rim shows. Glazed, soft
highlight. Very wide and low: width about 2.3 times its height. Empty — no fruit.
Because the bowl is light, make its outline and soft shading clearly separate it from the white
background.`,
  },
  "potato-crate": {
    aspect: "21:9",
    text: `OBJECT: an EMPTY wooden slatted crate for potatoes and onions, front view (very slightly from
above, so the top edges of the back slats are just visible). Same pale wood as the cupboard,
3 horizontal slats on the front with gaps between them, sturdy corner posts, a cut-out handle hole
in each short side. Long and low: width about 2.25 times its height. Empty.`,
  },
  "kitchen-room": {
    aspect: "3:2",
    size: "4K",
    scene: true,
    text: `${SCENE_STYLE}

Draw ONE complete, cosy kitchen interior seen straight from the front, landscape. It must read as a
real room: back wall in warm cream, a tiled cream backsplash behind the worktop, a pale wooden floor
going back in gentle perspective with a baseboard along the wall, a soft round ceiling lamp hanging
from the top edge. Everything open and empty must be clearly visible and not hidden behind anything.

RIGHT HALF — the fridge: the tall sage-green retro fridge from the reference, standing on the floor,
with BOTH doors swung WIDE open towards the right so the inside faces the viewer:
- Fridge part (top, larger): empty cream interior with exactly 2 glass shelves, and at its bottom 2
  transparent crisper drawers side by side, empty. The open fridge door shows its inside with door
  shelves (2-3 shallow rails), empty.
- Freezer part (below, smaller): its door is also wide open; empty freezer box. The inside of the
  freezer door is a PLAIN smooth panel with NO shelves, NO rails, NO pockets.

CENTRE — next to the fridge, on the floor: the light-wood base cupboard from the reference with both
doors wide open, two empty shelves inside (an empty wooden slatted crate on the lower shelf is fine),
cream worktop on top. On the worktop, clearly apart from each other: a closed wooden roll-top bread box
(left) and a beautiful, wide, shallow, empty glazed ceramic fruit platter with a pretty soft pattern on
its rim (right). Above the worktop on the wall: one open light-wood wall shelf with a few small cream
and sage ceramic jars. Further up and towards the left: a proper, generously sized kitchen window
(white frame, light sky with a soft tree outside) with light-green curtains on both sides — the window
is big, not tiny.

LEFT FOREGROUND — a separate small light-wood kitchen table standing on the floor in front of the room
at the left edge, lower than the worktop and clearly separate from it, not covering the cupboard or
the fridge. On the left part of the table top: a LARGE beige canvas shopping tote with thin sage-green
side stripes and two handles. The bag is BIG: its body is as tall as the cupboard doors (about a third
of the picture height) and about as wide as half the table. It is full of groceries (bulging) but the
contents are completely hidden: the top of the bag is folded over and closed, NOTHING sticks out. To the right of
the bag a clearly FREE, empty part of the table top, wide enough for one product.

No food visible anywhere (only hidden inside the bag). No dishes except the empty fruit platter and
the jars.`,
  },
  "kitchen-room-bag": {
    aspect: "3:2",
    size: "4K",
    scene: true,
    editOf: "kitchen-room",
    text: `Edit this picture. Change ONLY the canvas shopping bag on the small table at the left: make it
clearly BIGGER — its body about 1.4 times taller and wider than now, as tall as the cupboard doors —
still standing on the left part of the same table top, its bottom on the table top, top folded over
and closed, nothing sticking out, same beige canvas with sage-green stripes and handles. Keep a free
empty part of the table top to the right of the bag. Everything else must stay exactly the same, pixel
for pixel: framing, room, window, curtains, cupboard, worktop, bread box, platter, fridge, freezer,
table. Do not move, crop, zoom or redraw anything else. No text, no logos.`,
  },
  "kitchen-room-open-bag": {
    aspect: "3:2",
    size: "4K",
    scene: true,
    editOf: "kitchen-room",
    refs: ["shopping-bag.webp"],
    text: `Edit the FIRST image. Change ONLY the big canvas shopping bag on the small table at the left.

The bag stays UPRIGHT, standing on its flat bottom on the same place of the table top, same width, same
beige canvas with the same sage-green vertical stripes on its front, about the same height (a little
taller is fine). The ONLY difference: its top is now OPEN instead of rolled closed — like the open tote
in the SECOND image: straight walls up to a hemmed rim. We look at it from slightly above, so:
- the FRONT rim is a nearly straight horizontal line a bit lower than the BACK rim;
- between them the opening is clearly visible: the inside of the BACK wall (inner canvas) and a dark,
  softly shadowed, EMPTY interior below it;
- the two handles rise from the front and back rims and arch UP above the opening (not hanging down).
Nothing inside the bag, nothing sticking out. The bag is not tilted, not lying, not turned.

Everything else must stay exactly the same, pixel for pixel: framing, room, window, curtains, table,
cupboard, fridge, floor. Do not move, crop, zoom or redraw anything else. No text, no logos.`,
  },
  "kitchen-room-freezer-closed": {
    aspect: "3:2",
    size: "4K",
    scene: true,
    editOf: "kitchen-room",
    text: `Edit this picture. Change ONLY one thing: the freezer door (the lower, smaller door of the
sage-green fridge) is now CLOSED: a smooth sage-green freezer door covering the freezer box exactly,
with the same rounded edges and a sage-green handle like the fridge's own door handle. The freezer
interior is no longer visible and the open freezer door is gone. Everything else must stay exactly the
same, pixel for pixel: same framing, composition, size, position, colours, light, the open fridge part
above, the room, the cupboard, the table and the bag. Do not move, crop, zoom or redraw anything else.
No text, no logos.`,
  },
  bag: {
    aspect: "4:3",
    refs: ["shopping-bag.webp"],
    text: `OBJECT: the SAME canvas shopping tote as in the SECOND reference image: beige canvas, a thin
sage-green stripe down each front side edge, two beige canvas handles. Draw it alone: no board, no
table, no shelf, no shadow plate under it. Front view, slightly from above so the opening is clearly
visible: the bag is OPEN and EMPTY, and through the opening the INSIDE BACK WALL of the bag shows
as a wide band of the inner canvas above the front rim. The front rim is a clean, gently curved
hemmed line. Handles rise from the side edges and loop outwards. The bag fills most of the image
width; its flat bottom edge is fully visible.`,
  },
  window: {
    aspect: "5:4",
    bg: "magenta",
    text: `OBJECT: a kitchen window for a warm cream wall, front view: a white painted wooden frame with a
cross of glazing bars (4 panes), soft rounded edges. Through the glass: a light pale-blue sky and
one soft, rounded green tree, gently blurred, picture-book style. Short light-green (same sage green
as the fridge) café curtains hang on a thin rod across the lower half of the window, slightly
gathered. Below: a small white windowsill with ONE small terracotta or cream pot holding a little
green herb. Nothing outside the frame and sill: the background around them is the plain
background.`,
  },
  "wall-shelf": {
    aspect: "21:9",
    bg: "magenta",
    text: `OBJECT: a short wooden wall shelf, front view, same pale wood as the cupboard: one thick plank
with two small rounded wooden brackets under it. On the shelf: three small ceramic jars with lids
in the kitchen's palette (cream, pale sage green, warm white; different heights) and one tiny
green plant in a small cream pot. No labels or writing on the jars. Long and low: width about 2.7
times the height of everything together.`,
  },
};

function referencePart(file = "kitchen.webp") {
  // the references are RGBA; flatten onto a warm paper colour so transparency is not read as black.
  const b64 = execFileSync("python3", ["-I", "-c", `
import sys, io, base64
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
bg = Image.new("RGBA", im.size, (250, 246, 238, 255))
bg.alpha_composite(im)
buf = io.BytesIO(); bg.convert("RGB").save(buf, "PNG")
sys.stdout.write(base64.b64encode(buf.getvalue()).decode())
`, path.join(ART, file)], { maxBuffer: 64 << 20 }).toString();
  return { inline_data: { mime_type: "image/png", data: b64 } };
}

async function callGemini(parts, aspect, size) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseModalities: ["IMAGE", "TEXT"], imageConfig: { aspectRatio: aspect, ...(size ? { imageSize: size } : {}) } },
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
const ref = referencePart();
const ids = ONLY ? ONLY.split(",") : Object.keys(PIECES);
await Promise.all(ids.map(async id => {
  const piece = PIECES[id];
  if (!piece) throw new Error(`unknown piece ${id}`);
  for (let k = START; k < START + TRIES; k++) {
    try {
      let refs = [ref, ...(piece.refs ?? []).map(f => referencePart(f))];
      if (piece.editOf) {
        if (!FROM?.startsWith(piece.editOf)) throw new Error(`needs --from=${piece.editOf}_<k>.<ext>`);
        refs = [referencePart(path.join("drafts", "raw", FROM)), ...(piece.refs ?? []).map(f => referencePart(f))];
      }
      const text = piece.scene ? piece.text : `${style(piece.bg)}\n\n${piece.text}`;
      const { buf, ext } = await callGemini([...refs, { text }], piece.aspect, piece.size);
      const file = path.join(RAW, `${id}_${k}.${ext}`);
      fs.writeFileSync(file, buf);
      console.log(`✓ ${path.relative(process.cwd(), file)}`);
    } catch (e) { console.log(`✗ ${id}_${k}: ${e.message}`); }
  }
}));
