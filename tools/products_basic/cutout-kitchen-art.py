"""Cut the flat background off a kitchen-art draft and size it.

    python3 tools/products_basic/cutout-kitchen-art.py <id> <k> [--draft]

Reads art/drafts/raw/<id>_<k>.jpg (or .png) (written by generate-kitchen-art.mjs), flood-fills
the background (white, or magenta for pieces with white parts) from every edge pixel, so
light areas inside the object stay opaque; softens the edge, un-mixes the background colour
out of the edge pixels, crops to the object and places it on the target canvas.
Writes art/<id>.webp, or art/drafts/<id>_<k>.webp with --draft (lossless WebP with alpha).

bag-front.webp (front panel of bag.webp for layering products inside the bag) is cut
from the finished bag.webp by tools/products_basic/cut-bag-front.py.
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "art")

# id: (width, height, placement). placement: None = contain with a margin, standing on
# the bottom margin; a number = the object's top edge goes at that fraction of the height
# and the object fills the rest down to the bottom; "bottom" = contain, flush with the
# bottom edge.
TARGETS = {
    "table": (440, 774, 0.25),
    "breadbox": (600, 450, None),
    "fruit-bowl": (700, 300, None),
    "potato-crate": (900, 400, None),
    "bag": (900, 700, "bottom"),
    "window": (700, 600, None),
    "wall-shelf": (700, 260, None),
}
KEYS = {"white": (255, 255, 255), "magenta": (255, 0, 255)}
# must match `bg` in generate-kitchen-art.mjs
KEY_OF = {"window": "magenta", "wall-shelf": "magenta"}
# white: max per-channel distance from white counted as background.
# magenta: how far both R and B must stand above G (no object here has that, cream and
# terracotta have B below G), which also catches magenta blended into leaves.
TOL = {"white": 14, "magenta": 60}
# enclosed key-coloured areas (background seen through gaps) are cleared too, not only
# what touches the image edge. Magenta never belongs to an object, so always for it.
HOLES = {"potato-crate": 150, "bag": 150, "window": 1, "wall-shelf": 1}
MARGIN = 0.03  # free border for contain-fitted pieces


def flood(mask, seeds):
    h, w = mask.shape
    out = np.zeros_like(mask)
    q = deque()
    for y, x in seeds:
        if mask[y, x] and not out[y, x]:
            out[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True; q.append((ny, nx))
    return out


def background_mask(rgb, keyname, tol, hole_min=None):
    h, w, _ = rgb.shape
    c = rgb.astype(np.int16)
    if keyname == "magenta":
        near = np.minimum(c[..., 0], c[..., 2]) - c[..., 1] > tol
    else:
        near = np.abs(c - np.array(KEYS[keyname], np.int16)).max(axis=2) <= tol
    edges = [(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)]
    bg = flood(near, edges)
    if hole_min:
        rest = near & ~bg
        while rest.any():
            sy, sx = map(int, np.argwhere(rest)[0])
            comp = flood(rest, [(sy, sx)])
            if comp.sum() >= hole_min:
                bg |= comp
            rest &= ~comp
    return bg


def bleed(c, known, steps):
    """Fill unknown pixels outward from known ones: each step an unknown pixel next to
    known ones takes their average colour."""
    c = np.where(known[..., None], c, 0).astype(np.float32)
    known = known.copy()
    for _ in range(steps):
        acc = np.zeros_like(c); n = np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy or dx:
                    k = np.roll(np.roll(known, dy, 0), dx, 1)
                    acc += np.roll(np.roll(c, dy, 0), dx, 1) * k[..., None]; n += k
        new = ~known & (n > 0)
        c[new] = acc[new] / n[new][:, None]
        known |= new
    return c


def cutout(path, pid):
    keyname = KEY_OF.get(pid, "white")
    key = np.array(KEYS[keyname], np.float32)
    rgb = np.asarray(Image.open(path).convert("RGB"))
    bg = background_mask(rgb, keyname, TOL[keyname], HOLES.get(pid))
    # soft edge: grow the background by a pixel, then blur the mask
    hard = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8))
    alpha = hard.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.0))
    a = np.asarray(alpha).astype(np.float32) / 255.0
    c = rgb.astype(np.float32)
    if keyname == "magenta":
        # un-mixing magenta overshoots into a green halo; instead every pixel near the
        # edge takes its colour from the solid pixels 2px inside the object
        solid = np.asarray(hard.filter(ImageFilter.MinFilter(5))) == 255
        c = bleed(c, solid, steps=8)
    else:
        # un-mix the white out of the semi-transparent edge pixels
        a3 = a[..., None]
        c = np.where(a3 > 0, (c - (1 - a3) * key) / np.maximum(a3, 1e-3), 0)
        c = np.clip(c, 0, 255)
    out = np.dstack([c, a * 255.0]).astype(np.uint8)
    out[a < 1 / 255] = 0
    return Image.fromarray(out, "RGBA")


def place(obj, pid):
    W, H, mode = TARGETS[pid]
    box = Image.fromarray((np.asarray(obj)[..., 3] > 8).astype(np.uint8) * 255).getbbox()
    obj = obj.crop(box)
    ow, oh = obj.size
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if isinstance(mode, float):
        th = round(H * (1 - mode))
        nw = round(ow * th / oh)
        squash = 1.0
        if nw > W:
            squash = W / nw
            if squash < 0.92:  # too much: keep proportions, leave room below
                th = round(oh * W / ow)
            nw = W
        print(f"  {pid}: object {nw}x{th}, horizontal squash {squash:.3f}")
        obj = obj.resize((nw, th), Image.LANCZOS)
        canvas.alpha_composite(obj, ((W - nw) // 2, round(H * mode)))
    else:
        mw, mh = W * (1 - 2 * MARGIN), H * (1 - 2 * MARGIN)
        s = min(mw / ow, mh / oh)
        nw, nh = round(ow * s), round(oh * s)
        obj = obj.resize((nw, nh), Image.LANCZOS)
        bottom = 0 if mode == "bottom" else round(H * MARGIN)
        # centred horizontally, standing on the bottom (margin)
        canvas.alpha_composite(obj, ((W - nw) // 2, H - bottom - nh))
        print(f"  {pid}: object {nw}x{nh}")
    return canvas


def main():
    pid, k = sys.argv[1], sys.argv[2]
    draft = "--draft" in sys.argv
    raw = os.path.join(ART, "drafts", "raw")
    src = next(p for p in (os.path.join(raw, f"{pid}_{k}.{e}") for e in ("jpg", "png")) if os.path.exists(p))
    out = os.path.join(ART, "drafts", f"{pid}_{k}.webp") if draft else os.path.join(ART, f"{pid}.webp")
    place(cutout(src, pid), pid).save(out, "WEBP", lossless=True, quality=100, method=6, exact=False)
    print("→", os.path.relpath(out))


if __name__ == "__main__":
    main()
