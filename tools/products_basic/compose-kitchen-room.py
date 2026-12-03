"""Finish the kitchen-room pictures (opaque, lossless WebP).

    python3 tools/products_basic/compose-kitchen-room.py <base raw> <freezer-closed raw> [<open-bag raw>]

All raws are in art/drafts/raw/. <base raw> (kitchen-room-bag_1.jpg) is the picture; the model's
edits (freezer closed, bag open) re-render the whole image with small drifts (edges, colour), so
from each edit ONLY the changed area is taken: the solid change blob inside the edit's region
(thin edge noise removed by an opening), as a solid rectangle, feathered. Outside those
rectangles both output files are identical to the base.

  art/kitchen-room.webp                  base (+ open bag)
  art/kitchen-room-freezer-closed.webp   the same + closed freezer
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), "art")
RAW = os.path.join(ART, "drafts", "raw")
# where each edit is allowed to change anything (x0, y0, x1, y1)
REGIONS = {"freezer": (3000, 1500, 5056, 3392), "bag": (0, 600, 2300, 2400)}


def patch(base, edit, region, pad=24, feather=8):
    """base with the changed blob of `edit` inside `region` pasted in; returns (image, box)."""
    assert base.size == edit.size, (base.size, edit.size)
    d = np.abs(np.asarray(edit, int) - np.asarray(base, int)).max(axis=2) > 40
    lim = np.zeros_like(d)
    x0, y0, x1, y1 = region
    lim[y0:y1, x0:x1] = True
    m = Image.fromarray(((d & lim) * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(15)).filter(ImageFilter.MaxFilter(15))  # opening: drop edge lines
    bx = m.getbbox()
    # a SOLID rectangle: a blob-shaped mask has holes where edit and base happen to agree,
    # and the old content would ghost through them
    box = (max(bx[0] - pad, 0), max(bx[1] - pad, 0), min(bx[2] + pad, base.width), min(bx[3] + pad, base.height))
    mask = Image.new("L", base.size, 0)
    mask.paste(255, box)
    mask = mask.filter(ImageFilter.GaussianBlur(feather))
    return Image.composite(edit, base, mask), box


def load(name):
    return Image.open(os.path.join(RAW, name)).convert("RGB")


def main():
    base = load(sys.argv[1])
    if len(sys.argv) > 3:
        base, box = patch(base, load(sys.argv[3]), REGIONS["bag"])
        print("bag patch box (x0,y0,x1,y1)", box)
    closed, box = patch(base, load(sys.argv[2]), REGIONS["freezer"])
    print("freezer patch box (x0,y0,x1,y1)", box)
    base.save(os.path.join(ART, "kitchen-room.webp"), "WEBP", lossless=True, quality=100, method=4)
    closed.save(os.path.join(ART, "kitchen-room-freezer-closed.webp"), "WEBP", lossless=True, quality=100, method=4)
    print("size", base.size)


if __name__ == "__main__":
    main()
