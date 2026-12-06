"""Cut bag-front.webp out of bag.webp: only the front panel (everything below the front
rim of the opening), on the same 900x700 canvas, so products can be layered between
bag.webp (back) and bag-front.webp (front).

    python3 tools/products_basic/cut-bag-front.py

The rim is found per column: going down from the top of the bag through the shaded
inside back wall, the first bright row is the hem highlight of the front rim. The rows
are fitted with a smooth curve (quadratic), which is extended flat past the bag's
corners; everything from a few pixels above the curve downwards is kept, with an
anti-aliased cut edge.
"""
import os

import numpy as np
from PIL import Image, ImageDraw

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), "art")
LIFT = 3        # keep this many px above the hem highlight (the hem itself is front)
SS = 4          # supersampling for the anti-aliased cut edge


def main():
    bag = Image.open(os.path.join(ART, "bag.webp")).convert("RGBA")
    a = np.asarray(bag).astype(float)
    W, H = bag.size
    L = 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    xs, ys = [], []
    for x in range(int(W * 0.2), int(W * 0.8)):
        col, al = L[:, x], a[:, x, 3]
        top = np.argmax(al > 200)
        dark = 0
        for y in range(top + 10, int(H * 0.75)):
            if col[y] < 170:
                dark += 1
            elif col[y] > 185 and dark >= 40:
                xs.append(x); ys.append(y); break
    xs, ys = np.array(xs), np.array(ys)
    coef = np.polyfit(xs, ys, 2)
    resid = np.abs(np.polyval(coef, xs) - ys)
    keep = resid < 6  # refit without outliers (seams, stitching)
    coef = np.polyfit(xs[keep], ys[keep], 2)
    x0, x1 = xs[keep].min(), xs[keep].max()
    print(f"rim found in {keep.sum()} columns, x {x0}..{x1}, "
          f"y {np.polyval(coef, x0):.0f} / {np.polyval(coef, (x0 + x1) / 2):.0f} / {np.polyval(coef, x1):.0f}")

    def rim(x):
        return np.polyval(coef, min(max(x, x0), x1)) - LIFT

    pts = [(x * SS, rim(x) * SS) for x in range(0, W + 1)]
    mask = Image.new("L", (W * SS, H * SS), 0)
    ImageDraw.Draw(mask).polygon(pts + [(W * SS, H * SS), (0, H * SS)], fill=255)
    mask = mask.resize((W, H), Image.LANCZOS)
    front = np.asarray(bag).copy()
    front[..., 3] = (front[..., 3].astype(np.uint16) * np.asarray(mask) // 255).astype(np.uint8)
    front[front[..., 3] == 0] = 0
    out = os.path.join(ART, "bag-front.webp")
    Image.fromarray(front, "RGBA").save(out, "WEBP", lossless=True, quality=100, method=6, exact=False)
    print("→", os.path.relpath(out))


if __name__ == "__main__":
    main()
