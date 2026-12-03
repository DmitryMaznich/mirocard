"""Cut the flat white background off a kitchen-art draft and size it.

    python3 tools/products_basic/cutout-kitchen-art.py <id> <k> [--draft]

Reads art/drafts/raw/<id>_<k>.jpg (or .png) (written by generate-kitchen-art.mjs), flood-fills
the background from every edge pixel (so white areas inside the object stay opaque),
softens the edge, removes the white fringe, crops to the object and places it on the
target canvas. Writes art/<id>.webp, or art/drafts/<id>_<k>.webp with --draft
(lossless WebP with alpha).
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "art")

# id: (width, height, top fraction or None). With a top fraction the object's top
# edge goes there and the object fills the rest of the height down to the bottom.
TARGETS = {
    "table": (440, 774, 0.25),
    "breadbox": (600, 450, None),
    "fruit-bowl": (700, 300, None),
    "potato-crate": (900, 400, None),
}
# pieces with see-through gaps: enclosed near-white areas (background seen between
# slats) are cleared too, not only what touches the image edge
HOLES = {"potato-crate"}
HOLE_MIN_AREA = 150
TOL = 14       # max per-channel distance from pure white counted as background
MARGIN = 0.03  # free border for contain-fitted pieces


def background_mask(rgb, holes=False):
    h, w, _ = rgb.shape
    near_white = (255 - rgb.astype(np.int16)).max(axis=2) <= TOL
    bg = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near_white[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near_white[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near_white[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    if holes:
        seen = bg.copy()
        for sy, sx in zip(*np.nonzero(near_white & ~bg)):
            if seen[sy, sx]:
                continue
            comp = [(sy, sx)]; seen[sy, sx] = True; i = 0
            while i < len(comp):
                y, x = comp[i]; i += 1
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and near_white[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; comp.append((ny, nx))
            if len(comp) >= HOLE_MIN_AREA:
                ys, xs = zip(*comp); bg[list(ys), list(xs)] = True
    return bg


def cutout(path, holes=False):
    im = Image.open(path).convert("RGB")
    rgb = np.asarray(im)
    bg = background_mask(rgb, holes)
    # soft edge: grow the background by a pixel, then blur the mask
    hard = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8))
    alpha = hard.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.0))
    a = np.asarray(alpha).astype(np.float32) / 255.0
    # un-mix the white background out of the semi-transparent edge pixels
    c = rgb.astype(np.float32)
    safe = np.maximum(a, 1e-3)[..., None]
    c = np.where(a[..., None] > 0, (c - (1 - a[..., None]) * 255.0) / safe, 0)
    c = np.clip(c, 0, 255)
    out = np.dstack([c, a * 255.0]).astype(np.uint8)
    out[a < 1 / 255] = 0
    return Image.fromarray(out, "RGBA")


def place(obj, pid):
    W, H, top = TARGETS[pid]
    box = Image.fromarray((np.asarray(obj)[..., 3] > 8).astype(np.uint8) * 255).getbbox()
    obj = obj.crop(box)
    ow, oh = obj.size
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if top is not None:
        th = round(H * (1 - top))
        nw = round(ow * th / oh)
        squash = 1.0
        if nw > W:
            squash = W / nw
            if squash < 0.92:  # too much: keep proportions, leave room below
                th = round(oh * W / ow)
            nw = W
        print(f"  {pid}: object {nw}x{th}, horizontal squash {squash:.3f}")
        obj = obj.resize((nw, th), Image.LANCZOS)
        canvas.alpha_composite(obj, ((W - nw) // 2, round(H * top)))
    else:
        mw, mh = W * (1 - 2 * MARGIN), H * (1 - 2 * MARGIN)
        s = min(mw / ow, mh / oh)
        nw, nh = round(ow * s), round(oh * s)
        obj = obj.resize((nw, nh), Image.LANCZOS)
        # centred horizontally, standing on the bottom margin
        canvas.alpha_composite(obj, ((W - nw) // 2, round(H - H * MARGIN - nh)))
        print(f"  {pid}: object {nw}x{nh}")
    return canvas


def main():
    pid, k = sys.argv[1], sys.argv[2]
    draft = "--draft" in sys.argv
    src = next(p for p in (os.path.join(ART, "drafts", "raw", f"{pid}_{k}.{e}") for e in ("jpg", "png")) if os.path.exists(p))
    out = os.path.join(ART, "drafts", f"{pid}_{k}.webp") if draft else os.path.join(ART, f"{pid}.webp")
    place(cutout(src, pid in HOLES), pid).save(out, "WEBP", lossless=True, quality=100, method=6, exact=False)
    print("→", os.path.relpath(out))


if __name__ == "__main__":
    main()
