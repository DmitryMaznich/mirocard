"""Build the word_problems scene layers from chosen Gemini drafts.

    python3 tools/word_problems/build-scene-art.py [OUT_DIR]

OUT_DIR defaults to docs/mockups/word-problems-2026-12-10/art (the design prototype).
- sprites: the flat white background is cut off (border-connected near-white, neutral pixels),
  the edge is feathered and white is un-mixed out of it, the object is cropped and scaled to
  SPRITE_H px high; its outer contour is written to sprites.json as an SVG path in a box
  1 unit high, (0,0) = bottom centre — the prototype uses it for the dashed "gone" silhouette.
- backgrounds: cropped from 16:9 to 2:1 (vertical offset per scene) and scaled to BG_W.
- basket: everything below the inner front edge of the basket rim is also saved as
  bg_basket_front.webp, drawn over the pears so they sit inside the basket.
Needs Pillow, numpy, opencv-python-headless.
"""
import json
import os
import shutil
import sys

import cv2
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DRAFTS = os.path.join(HERE, "scenes", "drafts")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "docs", "mockups", "word-problems-2026-12-10", "art")

SPRITE_H = 180
BG_W = 1200
# item -> draft
SPRITES = {"bird": "bird_1", "pear": "pear_1", "cookie": "cookie_1", "duck": "duck_1", "cube": "cube_r3", "sticker": "sticker_r1"}
# scene -> (draft, top of the 2:1 crop as a fraction of the spare height: 0 = top, 1 = bottom)
BGS = {"branch": ("bg_branch_1", 0.5), "basket": ("bg_basket_1", 0.6), "shelf": ("bg_shelf_r1", 0.5),
       "plate": ("bg_plate_2", 0.7), "pond": ("bg_pond_1", 0.6), "stickers": ("kids_behind_1", 0.0)}
# portraits of the stickers scene's children: draft -> square face crop, drawn in a circle (owner 2026-12-14)
PORTRAITS = {}  # 0.8.1: the children are in the background picture itself (kids_behind_1); was {"ira": "ira_2", "dima": "dima_3"}
over = {}
for a in sys.argv[2:]:
    k, v = a.split("=")
    over[k] = v
SPRITES.update({k: v for k, v in over.items() if k in SPRITES})


def load(name):
    for ext in (".png", ".jpg", ".webp"):
        for d in (os.path.join(DRAFTS, "raw"), DRAFTS):
            p = os.path.join(d, name + ext)
            if os.path.exists(p):
                return Image.open(p).convert("RGB")
    raise FileNotFoundError(name)


def cut_sprite(item, draft):
    im = np.asarray(load(draft)).astype(np.float32)
    mn, mx = im.min(axis=2), im.max(axis=2)
    whiteish = ((mn > 236) & (mx - mn < 14)).astype(np.uint8)
    n, lab = cv2.connectedComponents(whiteish, connectivity=4)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    obj = (~bg).astype(np.uint8)
    # keep the largest object blob, fill its holes
    n, lab, stats, _ = cv2.connectedComponentsWithStats(obj, connectivity=8)
    big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    obj = (lab == big).astype(np.uint8)
    cnts, _ = cv2.findContours(obj, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cnt = max(cnts, key=cv2.contourArea)
    obj = cv2.drawContours(np.zeros_like(obj), [cnt], -1, 1, thickness=cv2.FILLED)
    obj = cv2.erode(obj, np.ones((3, 3), np.uint8), iterations=1)
    a = cv2.GaussianBlur(obj.astype(np.float32), (0, 0), 1.1)
    a3 = np.clip(a, 1e-3, 1)[..., None]
    rgb = np.clip((im - (1 - a3) * 255) / a3, 0, 255)
    rgba = np.dstack([rgb, a * 255]).astype(np.uint8)
    x, y, w, h = cv2.boundingRect((a > 0.02).astype(np.uint8))
    rgba = rgba[y:y + h, x:x + w]
    s = SPRITE_H / h
    out = Image.fromarray(rgba, "RGBA").resize((round(w * s), SPRITE_H), Image.LANCZOS)
    out.save(os.path.join(OUT, f"{item}.webp"), lossless=True)
    # silhouette path, 1 unit high, (0,0) = bottom centre
    eps = 0.006 * cv2.arcLength(cnt, True)
    poly = cv2.approxPolyDP(cnt, eps, True)[:, 0, :].astype(np.float32)
    pts = [((px - x - w / 2) / h, (py - y - h) / h) for px, py in poly]
    d = "M" + " L".join(f"{px:.3f} {py:.3f}" for px, py in pts) + "Z"
    return {"aspect": round(w / h, 4), "sil": d, "from": draft}


def crop_bg(scene, draft, f):
    im = load(draft)
    W, H = im.size
    h = W // 2
    top = round((H - h) * f)
    im = im.crop((0, top, W, top + h)).resize((BG_W, BG_W // 2), Image.LANCZOS)
    im.save(os.path.join(OUT, f"bg_{scene}.webp"), quality=86)
    return im


# inner edge of the basket rim as an ellipse in scene units (400×200): cx, cy, rx, ry.
# Measured on bg_basket_1; change it together with the draft.
BASKET_RIM = (199, 111, 138, 16)


def basket_front(im):
    """Everything below the front half of the rim's inner edge, drawn over the pears."""
    W, H = im.size
    k = W / 400
    cx, cy, rx, ry = (v * k for v in BASKET_RIM)
    xx = np.arange(W)[None, :]
    yy = np.arange(H)[:, None]
    t = np.clip(1 - ((xx - cx) / rx) ** 2, 0, 1)
    arc = np.where(np.abs(xx - cx) < rx, cy + ry * np.sqrt(t), cy)
    mask = yy >= arc
    alpha = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))
    front = im.convert("RGBA")
    front.putalpha(alpha)
    front.save(os.path.join(OUT, "bg_basket_front.webp"), quality=88)
    return {"rim": BASKET_RIM}


def cut_portrait(name, draft):
    im = load(draft)
    w, h = im.size
    ink = im.convert("L").point(lambda v: 255 if v < 235 else 0)
    l, top, r, b = ink.getbbox()
    side = int(w * 0.62)
    cx = (l + r) // 2 if r - l < side else w // 2
    x0, y0 = max(0, cx - side // 2), max(0, top - int(side * 0.05))
    im.crop((x0, y0, x0 + side, y0 + side)).resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, f"{name}.webp"), quality=88)


os.makedirs(OUT, exist_ok=True)
for name, draft in PORTRAITS.items():
    cut_portrait(name, draft)
meta = {"sprites": {}, "backgrounds": {}}
for item, draft in SPRITES.items():
    meta["sprites"][item] = cut_sprite(item, draft)
for scene, (draft, f) in BGS.items():
    im = crop_bg(scene, draft, f)
    meta["backgrounds"][scene] = {"from": draft}
    if scene == "basket":
        meta["backgrounds"][scene]["front"] = basket_front(im)
with open(os.path.join(OUT, "sprites.json"), "w") as fh:
    json.dump(meta, fh, ensure_ascii=False, indent=1)
# the prototype opens from file:// too, where fetch() of a JSON file is blocked: also as a script
with open(os.path.join(OUT, "art.js"), "w") as fh:
    fh.write("/* generated by tools/word_problems/build-scene-art.py */\nwindow.WP_ART = " + json.dumps(meta, ensure_ascii=False) + ";\n")
# the topic itself: pictures into the deck's media, outlines into the renderer
DECK_MEDIA = os.path.join(HERE, "media", "scenes")
os.makedirs(DECK_MEDIA, exist_ok=True)
for f in os.listdir(OUT):
    if f.endswith(".webp"):
        shutil.copyfile(os.path.join(OUT, f), os.path.join(DECK_MEDIA, f))
art = {k: {"aspect": v["aspect"], "sil": v["sil"]} for k, v in meta["sprites"].items()}
with open(os.path.join(ROOT, "src", "topics", "renderers", "word_problems", "sceneArt.js"), "w") as fh:
    fh.write("// Generated by tools/word_problems/build-scene-art.py: sprite aspect (w/h) and outer outline\n"
             "// (SVG path, 1 unit high, (0,0) = bottom centre) for the dashed silhouette of a gone item.\n"
             "export const SPRITES = " + json.dumps(art, ensure_ascii=False, indent=1) + ";\n")
print(json.dumps({k: v["from"] for k, v in meta["sprites"].items()}), "->", OUT, "+", DECK_MEDIA)
