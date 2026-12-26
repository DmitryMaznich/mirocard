"""Cuts the recorded states (record.mjs) and the captions (captions.mjs) into $OUT/propis-stories.mp4: 1080x1920, 30 fps, no sound."""
import json, os, subprocess
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from PIL import Image, ImageDraw

OUT = os.environ["OUT"]
W, H, FPS = 1080, 1920, 30
PX = W / 405  # a css px of the recorded screen

# (scene, first key, last key, seconds, caption or (caption, seconds the last state holds), camera zoom from -> to, the point it goes to in css px)
CUT = [
    ("print", "show", "show", 2.2, "hook", (1.42, 1.27), (6, 112)),
    ("build", "blank", "letter", 1.5, ("letter", 0.8), (1, 1), (0, 0)),
    ("build", "parts", "parts", 5.2, ("parts", 0.6), (1, 1), (0, 0)),
    ("build", "word", "sentence", 2.6, ("words", 0.6), (1, 1), (0, 0)),
    ("build", "papers", "paper4", 2.1, "paper", (1, 1), (0, 0)),
    ("ru", "type", "again", 1.4, "ru", (1, 1), (0, 0)),
    ("uk", "type", "again", 1.4, "uk", (1, 1), (0, 0)),
    ("bg", "type", "again", 1.4, "bg", (1, 1), (0, 0)),
    ("kk", "type", "again", 1.4, "kk", (1, 1), (0, 0)),
    ("en", "type", "type", 2.0, "en", (1, 1), (0, 0)),
    *[("en", f"style{i}", f"style{i}", 0.75, f"style{i}", (1, 1), (0, 0)) for i in range(4)],
    ("en", "style4", "style4", 1.4, "style4", (1, 1), (0, 0)),
    ("print", "fill", "show", 3.0, ("print", 1.3), (1, 1), (0, 0)),
    ("kits", "list", "book", 2.1, ("kits", 0.3), (1, 1), (0, 0)),
    ("kits", "leaf", "leaf", 1.4, ("kits", 0.3), (1, 1), (0, 0)),
    ("kits", "pdf", "booklet", 2.5, ("staple", 1.0), (1, 1), (0, 0)),
    (None, None, None, 3.0, "end", (1, 1), (0, 0)),
]

CAPTION_Y = {"parts": 118}  # as in captions.mjs: over the header, the strokes' window is where the captions usually are

SHORT = bool(os.environ.get("SHORT"))  # the shorter cut: no papers, the languages run faster
if SHORT:
    CUT = [(s, a, b, 1.1 if s in ("ru", "uk", "bg", "kk") else sec, *rest) for s, a, b, sec, *rest in CUT if a != "papers"]
FILE = f"{OUT}/propis-stories{'-short' if SHORT else ''}.mp4"


@lru_cache(64)
def picture(path):
    return Image.open(path).convert("RGB")


@lru_cache(64)
def caption(cid):
    return Image.open(f"{OUT}/cap/{cid}.png").convert("RGBA")


def states(scene, first, last):
    rec = json.load(open(f"{OUT}/rec/{scene}/rec.json"))
    base = [r["k"].removesuffix(":tap") for r in rec]
    i, j = base.index(first), len(base) - 1 - base[::-1].index(last)
    while first == last and rec[i]["k"].startswith("show"):  # the finished sheet alone, without the tap that opens it
        if not rec[i]["k"].endswith(":tap"):
            return [{**rec[i], "tap": None}]
        i += 1
    return rec[i:j + 1]


def plan():
    frames, prev = [], None
    for scene, a, b, sec, cap, zoom, at in CUT:
        cap, keep = cap if isinstance(cap, tuple) else (cap, min(0.5, sec * 0.28))
        n = round(sec * FPS)
        st = states(scene, a, b) if scene else []
        if st:
            # typing runs through most of the shot, its last state holds; a tap's two states stay longer than a typed letter
            hold = 0 if len(st) == 1 else keep
            weight = [1.6 if r["k"].endswith(":tap") else 3 if r["tap"] else 2.2 if r["k"] == "fill" else 1 for r in st]
            total = sum(weight)
            ends, acc = [], 0
            for w in weight:
                acc += w
                ends.append(acc / total * (sec - hold))
        same = cap.startswith("style") and (prev or "").startswith("style") or cap in ("uk", "bg", "kk") or cap == prev
        for f in range(n):
            t = f / FPS
            if st:
                k = next((q for q, e in enumerate(ends) if t < e), len(st) - 1)
                r = st[k]
                since = t - (ends[k - 1] if k else 0)
                frames.append((f"{OUT}/rec/{scene}/{r['f']}", r["tap"] if r["k"].endswith(":tap") else None, since, cap, 1.0 if same else min(1, (f + 1) / 5), zoom, at, f / max(1, n - 1)))
            else:
                frames.append((None, None, 0, cap, min(1, (f + 1) / 6), zoom, at, 0))
        prev = cap
    return frames


def draw(fr):
    path, tap, since, cap, pop, zoom, at, u = fr
    if path is None:
        end = caption(cap).convert("RGB")
        return end.tobytes()
    im = picture(path)
    ease = u * u * (3 - 2 * u)
    z = zoom[0] + (zoom[1] - zoom[0]) * ease
    if z > 1.0001:
        x, y = at[0] * PX, at[1] * PX
        w, h = W / z, H / z
        x, y = min(x, W - w), min(y, H - h)
        im = im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))
    else:
        im = im.copy()
    if tap and since < 0.3:
        s = 3
        r = int((20 + 10 * since / 0.3) * PX)
        a = int(150 * (1 - since / 0.36))
        dot = Image.new("RGBA", (2 * r * s, 2 * r * s))
        ImageDraw.Draw(dot).ellipse((2, 2, 2 * r * s - 3, 2 * r * s - 3), fill=(31, 56, 51, a), outline=(255, 255, 255, min(255, a + 90)), width=5 * s)
        dot = dot.resize((2 * r, 2 * r), Image.LANCZOS)
        im.paste(dot, (int(tap[0] * PX) - r, int(tap[1] * PX) - r), dot)
    c = caption(cap)
    if pop < 1:
        k = 0.86 + 0.14 * pop
        small = c.resize((int(W * k), int(H * k)), Image.BILINEAR)
        c = Image.new("RGBA", (W, H))
        cy = CAPTION_Y.get(cap, 500) * PX
        c.paste(small, (int((W - W * k) / 2), int(cy - cy * k)))
        c.putalpha(c.getchannel("A").point(lambda v: int(v * pop)))
    im.paste(c, (0, 0), c)
    return im.tobytes()


frames = plan()
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                       "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", FILE], stdin=subprocess.PIPE)
with ThreadPoolExecutor(4) as pool:
    for i in range(0, len(frames), 40):
        for data in pool.map(draw, frames[i:i + 40]):
            ff.stdin.write(data)
ff.stdin.close()
assert ff.wait() == 0
print(len(frames) / FPS, "s")
