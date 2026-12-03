"""Finish the kitchen-room pictures (opaque, lossless WebP).

    python3 tools/products_basic/compose-kitchen-room.py <base raw> <freezer-closed raw>

<base raw> (e.g. kitchen-room-bag_1.jpg in art/drafts/raw/) becomes art/kitchen-room.webp.
The model's freezer-closed edit re-renders the whole picture with small drifts (edges,
colour), so art/kitchen-room-freezer-closed.webp is the base image with ONLY the changed
freezer area taken from the edit: a solid rectangle around the change blob (thin edge
noise removed by an opening), feathered. Outside the mask the two files are identical; prints the
mask's bounding box.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), "art")
RAW = os.path.join(ART, "drafts", "raw")


def main():
    base = Image.open(os.path.join(RAW, sys.argv[1])).convert("RGB")
    edit = Image.open(os.path.join(RAW, sys.argv[2])).convert("RGB")
    assert base.size == edit.size, (base.size, edit.size)
    d = np.abs(np.asarray(edit, int) - np.asarray(base, int)).max(axis=2) > 40
    m = Image.fromarray((d * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(15)).filter(ImageFilter.MaxFilter(15))  # opening: drop edge lines
    # replace a SOLID rectangle around what survived (a blob-shaped mask has holes where
    # edit and base happen to agree, and the open freezer would ghost through them)
    box = m.getbbox()
    pad = 24
    m = Image.new("L", base.size, 0)
    m.paste(255, (max(box[0] - pad, 0), max(box[1] - pad, 0),
                  min(box[2] + pad, base.width), min(box[3] + pad, base.height)))
    m = m.filter(ImageFilter.GaussianBlur(8))
    out = Image.composite(edit, base, m)
    base.save(os.path.join(ART, "kitchen-room.webp"), "WEBP", lossless=True, quality=100, method=4)
    out.save(os.path.join(ART, "kitchen-room-freezer-closed.webp"), "WEBP", lossless=True, quality=100, method=4)
    print("size", base.size, "changed blob bbox", box, "mask bbox", m.getbbox())


if __name__ == "__main__":
    main()
