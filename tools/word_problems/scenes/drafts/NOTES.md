# Scene art drafts — word_problems (2026-12-10)

Model: **`gemini-3.1-flash-image`**, the newest full image model on the key. Also available: `gemini-2.5-flash-image`,
`gemini-3-pro-image(-preview)`, `gemini-3.1-flash-image-preview` and `gemini-3.1-flash-lite-image`.
Command: `generate-scene-art.mjs --tries=2`. All 24 requests succeeded on the first try. Output was JPEG:
backgrounds 1376×768 (16:9, not yet cropped to 2:1), sprites 1024×1024. Converted to WebP q88.
Contact sheet: `sheet.webp`.

Best draft per id is **bold**.

## Backgrounds

- bg_branch — **_1**: blue sky, both branches empty, no birds, leaves only at the right ends; the lower branch sits at ~85 %. _2: the lower half turns muddy olive-green (doesn't read as sky), branches are fine.
- bg_basket — **_1**: very wide (~85 % of the width) and shallow, empty, with a plain light interior to drop items into. _2: deep and narrower (~70 %); its interior is barely visible, so there's no room for the items.
- bg_shelf — **_2**: plain wall, empty shelf at ~74 % of the height, close to the requested 78 %. _1: shelf too high, at ~64 %; otherwise clean.
- bg_plate — **_2**: viewed more from above, with a larger flat empty inner area. _1: calmer but the plate is smaller (~70 %). Both empty, no food.
- bg_pond — **_1**: calm water over ~75 %, reeds only along the top strip, no ducks or birds. _2: the same, plus a bright glare on the left of the water (less even light where the ducks go).
- bg_table2 — **_2**: two large empty mats (yellow and green), blank name cards on the far edge of each, clear gap. _1: also clean, but the mats are smaller and the cards sit on the table rather than the mats.

All backgrounds keep the requested empty area free: no extra objects, animals or people.

## Sprites (all are one object on flat white; the edge pixels are ≥ 252)

- bird — **_1**: sparrow in profile facing right, plain brown, reads well small. _2: same, but its belly is near-white and may get cut away with the background.
- pear — **_1** / _2: both are a single yellow-green pear with a stem and no leaf; _1 is warmer and sharper at the edges.
- cube — **_2**: soft orange-red, top face visible as asked, faint wood grain (still calm). _1: the top face is barely visible, so it reads more like a cushion.
- cookie — **_1** / _2: both are plain round shortbread with fork holes; _1 fills the frame better.
- duck — **_2**: larger, simple yellow body with an orange beak and a flat bottom. _1: smaller in the frame; the outlined wing adds a little detail.
- sticker — **_2** / _1: yellow-orange star with a cream die-cut border. The border is close to white, so check the alpha cut-out. Both are equal; _2's colour is a little more saturated.

Note: in every sprite the object is about 70–80 % of the frame, there's no shadow and only one colour.

## Round 2 (2026-12-10): cube, sticker, bg_shelf with prompts from c15f768

Model `gemini-3.1-flash-image`, `--tries=3`. Cube and sticker used style reference `pear_1` (`--ref`); shelf had none.
Originals are kept this time as `raw/<id>_r<k>.jpg` (JPEG as returned), with WebP q88 copies here.

- bg_shelf — **_r1**: level, thick shelf at ~75 % of the height, empty; window with curtain only in the far-left ~10 %, rest of the wall plain. _r2: thinner shelf, otherwise the same. _r3: window wider (~16 %), shelf higher (~65 %) and thin.
- cube — **_r3**: calm teal-green, matte, top face clearly visible, only a faint brush texture. _r1: same colour, but visible wood-grain scratches (busier when small). _r2: almost straight-on front view, top face barely shows.
- sticker — **_r1**: lemon yellow with no orange, light grey die-cut border (easier to cut out than round 1's cream border). _r2: lower points drift to orange. _r3: pale, greyish, a little dull.

The pear reference carried the style over well: same gouache texture and soft light as round 1.
