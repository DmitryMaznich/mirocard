// Takes the white studio background off a food picture, keeping its soft shadow. The background is the light, colourless
// area reached from the picture's edge; there white becomes transparency («un-multiply»), so the picture looks
// exactly as before on white and has no white box on the kitchen. The food itself stays opaque.
import sharp from 'sharp';

// light — darkest shadow still taken for background; tint — largest difference between channels;
// step — largest jump between neighbours, the flood stops at the edge of the food.
const COLOURED = { light: 120, tint: 26, step: 24 };
// A saturated food has no pale edge, so the whole shadow goes, also where it carries the colour of the food above it
// (yellow under a banana): from the lightness `glow` on a pixel may be coloured up to `glowTint`.
const VIVID = { light: 120, tint: 26, step: 255, glow: 140, glowTint: 90 };
const PLUM = { ...VIVID, light: 175, glow: 175 }; // its bluish bloom is as colourless as a shadow
// White or see-through packages differ from the background by a thin line only: a careful flood, then every row
// is filled between the package's left and right edge (`solid`), which closes what still leaked.
const WHITE = { light: 226, tint: 12, step: 3, solid: true };
const TRAY = { light: 226, tint: 12, step: 5 };
const LEAVES = { ...COLOURED, holes: true }; // white shows between the leaves, not reached from the edge
const profiles = {
  milk: WHITE, milkAlt: WHITE, kefir: WHITE, kefirAlt: WHITE, yogurtAlt: WHITE, flour: WHITE, rice: WHITE, buckwheat: WHITE,
  pasta: WHITE, cream: WHITE, yogurtCup: WHITE, oil: WHITE, juice: WHITE, butter: WHITE, corn: WHITE, beans: WHITE,
  peasCan: WHITE, tomatoCan: WHITE, tuna: WHITE, yogurt: WHITE,
  dumplings: WHITE, peasFrozen: WHITE, berriesFrozen: WHITE, mix: WHITE, cutletsFrozen: WHITE, curd: TRAY, beef: TRAY, salmon: TRAY,
  apple: VIVID, pear: VIVID, banana: VIVID, orange: VIVID, mandarin: { ...VIVID, holes: true }, lemon: VIVID, peach: VIVID, mango: VIVID, plum: PLUM,
  carrot: VIVID, cucumber: VIVID, zucchini: VIVID, potato: VIVID, pepper: VIVID, tomato: VIVID, onion: VIVID, strawberry: VIVID,
  patty: VIVID, fishPatty: VIVID,
  dill: LEAVES, parsley: LEAVES, basil: LEAVES, scallion: LEAVES, redcurrant: LEAVES, blackcurrant: LEAVES,
};

export async function cutBackground(buffer, name) {
  const { light: LIGHT, tint: TINT, step: STEP, solid, holes, glow = 256, glowTint } = profiles[name] ?? COLOURED;
  const { data, info: { width: w, height: h } } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const low = i => Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  const high = i => Math.max(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  const plain = i => low(i) >= LIGHT && high(i) - low(i) <= (low(i) >= glow ? glowTint : TINT);
  const background = new Uint8Array(w * h);
  const queue = [];
  const reach = (i, from) => {
    if (background[i] || !plain(i) || (from >= 0 && Math.abs(low(i) - low(from)) > STEP)) return;
    background[i] = 1;
    queue.push(i);
  };
  const around = (i, visit) => {
    const x = i % w;
    if (x) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  };
  for (let x = 0; x < w; x++) { reach(x, -1); reach(w * (h - 1) + x, -1); }
  for (let y = 0; y < h; y++) { reach(y * w, -1); reach(y * w + w - 1, -1); }
  if (holes) for (let i = 0; i < w * h; i++) if (low(i) >= 250) reach(i, -1);
  while (queue.length) { const i = queue.pop(); around(i, next => reach(next, i)); }
  // crumbs along the picture's border (a sliver of a neighbouring picture in patty.webp)
  const crumb = Math.round(w * .02);
  if (!solid) for (let y = 0; y < h; y++) for (const x0 of [0, w - crumb]) {
    const inner = x0 ? x0 - 1 : crumb;
    if (background[y * w + inner]) for (let x = x0; x < x0 + crumb; x++) background[y * w + x] = 2;
  }
  if (solid) for (let y = 0; y < h; y++) {
    const row = background.subarray(y * w, y * w + w);
    const left = row.indexOf(0);
    if (left >= 0) row.fill(0, left, row.lastIndexOf(0) + 1);
  }
  // the food's own edge is blended with white: two more pixels
  let edge = background;
  for (let pass = 0; pass < 2; pass++) {
    const wider = Uint8Array.from(edge);
    for (let i = 0; i < edge.length; i++) if (edge[i]) around(i, next => { wider[next] = 1; });
    edge = wider;
  }
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const alpha = background[i] === 2 ? 0 : edge[i] ? 255 - low(i) : 255;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = alpha ? Math.max(0, Math.round((data[i * 3 + c] - (255 - alpha)) * 255 / alpha)) : 0;
    out[i * 4 + 3] = alpha;
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toBuffer();
}
