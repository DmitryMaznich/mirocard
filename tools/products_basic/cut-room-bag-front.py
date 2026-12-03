"""Cut art/kitchen-room-bag-front.webp from art/kitchen-room.webp: a transparent layer on the
same 5056x3392 canvas with ONLY the open bag's front panel (front rim down to the bag's bottom
edge, including the left side wall's top edge) plus the whole front handle (both straps and the
arch above the opening), so products sticking out of the bag go behind it. Products drawn between the room and this layer look as if they stand in the
bag.

    python3 tools/products_basic/cut-room-bag-front.py [--demo out.png]

The outline was measured by hand on gridded full-res crops of the chosen picture
(kitchen-room-open-bag_6 composed onto kitchen-room-bag_1); remeasure if the bag changes.
The front handle is a hand-traced polygon; inside it only warm canvas pixels are kept
(R - B > 8), which drops the bluish-white window that shows at the polygon's edges.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), "art")
SS = 4  # supersampling for anti-aliased polygon edges

# front rim of the opening, left corner -> right corner (top edge of the front panel)
FRONT_RIM = [(196, 1172), (250, 1230), (297, 1271), (384, 1306), (500, 1311), (627, 1312),
             (800, 1308), (1017, 1301), (1190, 1284), (1300, 1270), (1398, 1254), (1418, 1250)]
# rest of the outline: right edge down, bottom edge right -> left, left edge up
OUTLINE_REST = [(1418, 2010), (1395, 2035), (1379, 2040), (1127, 2057), (753, 2077), (343, 2099),
                (300, 2088), (249, 2068), (193, 2063), (184, 2040), (186, 1200)]
# the front handle: left strap up, arch, right strap down (outer edge), then back (inner edge)
FRONT_HANDLE = [(626, 1318), (630, 1200), (635, 1100), (640, 1000), (645, 900), (650, 820), (655, 760),
                (660, 705), (680, 668), (715, 650), (760, 648), (810, 658), (860, 680), (905, 715),
                (945, 750), (975, 790), (995, 830), (1010, 870), (1022, 905), (1040, 945), (1060, 985),
                (1080, 1025), (1100, 1065), (1120, 1105), (1145, 1160), (1175, 1200), (1195, 1240),
                (1205, 1290), (1210, 1318),
                (1105, 1318), (1100, 1240), (1087, 1200), (1065, 1160), (1050, 1100), (1045, 1060),
                (1025, 1020), (1010, 980), (1000, 940), (990, 900), (978, 860), (958, 820), (935, 780),
                (905, 745), (870, 715), (830, 695), (790, 688), (755, 690), (728, 705), (722, 760),
                (722, 820), (721, 900), (723, 1000), (721, 1100), (716, 1200), (718, 1318)]
WARM = 8  # strap canvas has R - B > WARM, the window behind it does not


def poly_mask(size, pts):
    W, H = size
    m = Image.new("L", (W * SS, H * SS), 0)
    ImageDraw.Draw(m).polygon([(x * SS, y * SS) for x, y in pts], fill=255)
    return m.resize(size, Image.LANCZOS)


def main():
    room = Image.open(os.path.join(ART, "kitchen-room.webp")).convert("RGB")
    W, H = room.size
    panel = poly_mask(room.size, FRONT_RIM + OUTLINE_REST)

    rgb = np.asarray(room).astype(int)
    warm = (rgb[..., 0] - rgb[..., 2]) > WARM
    handle = (np.asarray(poly_mask(room.size, FRONT_HANDLE)) > 128) & warm
    s = Image.fromarray((handle * 255).astype(np.uint8))
    s = s.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))   # close texture gaps
    s = s.filter(ImageFilter.GaussianBlur(1))                                   # soft edge

    alpha = np.maximum(np.asarray(panel), np.asarray(s))
    out = np.dstack([np.asarray(room), alpha]).astype(np.uint8)
    out[alpha == 0] = 0
    layer = Image.fromarray(out, "RGBA")
    layer.save(os.path.join(ART, "kitchen-room-bag-front.webp"), "WEBP", lossless=True, quality=100, method=4)
    print("layer bbox", layer.getbbox())

    if "--demo" in sys.argv:
        demo = room.convert("RGBA")
        d = ImageDraw.Draw(demo)
        for (cx, top, w, col) in [(420, 980, 230, (230, 120, 40)), (760, 900, 200, (190, 40, 40)),
                                  (1050, 1020, 260, (240, 200, 60)), (1290, 1060, 160, (90, 150, 60))]:
            d.rounded_rectangle((cx - w // 2, top, cx + w // 2, 1700), radius=60, fill=col + (255,))
        demo.alpha_composite(layer)
        demo.convert("RGB").save(sys.argv[sys.argv.index("--demo") + 1])


if __name__ == "__main__":
    main()
