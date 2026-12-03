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
const TRIES = Number(process.argv.find(a => a.startsWith("--tries="))?.split("=")[1] ?? 3);

const STYLE = `The reference image is a kitchen from a children's picture-book app: a soft, slightly 3D,
gently rendered illustration with a sage-green retro fridge, a light natural-wood (pale birch/maple)
cupboard with rounded wooden handles, a cream worktop, cream tiles. Soft even studio light from the
front, very soft shadows, clean rounded edges, smooth matte surfaces, subtle wood grain.

Draw ONE NEW object that clearly belongs to the same kitchen: the same rendering style, the same
palette, the same light, the same pale wood colour and grain as the cupboard, the same cream colour
as the worktop. Do NOT redraw the kitchen, fridge or cupboard.

The object stands alone, centred, fully visible with a margin on all sides, on a perfectly plain,
flat, uniform PURE WHITE (#FFFFFF) background: no floor, no wall, no cast shadow on the background,
no gradient, no vignette. No people, no hands, no animals, no text, no letters, no numbers, no
labels, no logos, no watermark.`;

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
};

function referencePart() {
  // kitchen.webp is RGBA; flatten onto a warm paper colour so transparency is not read as black.
  const b64 = execFileSync("python3", ["-I", "-c", `
import sys, io, base64
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
bg = Image.new("RGBA", im.size, (250, 246, 238, 255))
bg.alpha_composite(im)
buf = io.BytesIO(); bg.convert("RGB").save(buf, "PNG")
sys.stdout.write(base64.b64encode(buf.getvalue()).decode())
`, path.join(ART, "kitchen.webp")], { maxBuffer: 64 << 20 }).toString();
  return { inline_data: { mime_type: "image/png", data: b64 } };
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
const ref = referencePart();
const ids = ONLY ? ONLY.split(",") : Object.keys(PIECES);
await Promise.all(ids.map(async id => {
  const piece = PIECES[id];
  if (!piece) throw new Error(`unknown piece ${id}`);
  for (let k = 1; k <= TRIES; k++) {
    try {
      const { buf, ext } = await callGemini([ref, { text: `${STYLE}\n\n${piece.text}` }], piece.aspect);
      const file = path.join(RAW, `${id}_${k}.${ext}`);
      fs.writeFileSync(file, buf);
      console.log(`✓ ${path.relative(process.cwd(), file)}`);
    } catch (e) { console.log(`✗ ${id}_${k}: ${e.message}`); }
  }
}));
