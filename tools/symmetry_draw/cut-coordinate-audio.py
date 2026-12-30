# Coordinate recordings: python3 tools/symmetry_draw/cut-coordinate-audio.py (numpy, ffmpeg)
# Everything is the owner's voice, already approved elsewhere; nothing is synthesized here.
# - letters: the name at the end of the «Прописи» dictation clip «Заглавная Б.» / «Строчная б.»;
# - numbers: the number names of «Разряды числа» (public/audio/place-value-numbers).
# Both get the same loudness, a soft start and a short tail, so the pair sounds like one command.
import os, subprocess
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
OUT = f"{ROOT}/tools/symmetry_draw/audio/dictation"
LETTERS = "абвгдежиклмнопрстуфх"  # column order, see column_label.mjs
# No pause before the name in either clip: cut inside the closure (г, д) or the glide (е).
MANUAL = {"г": ("up", 1.235), "д": ("up", 1.235), "е": ("up", 1.375)}
SR, HOP, LEVEL = 44100, 441, -17.0

def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16) / 32768

def db(x):
    return np.array([20 * np.log10(np.sqrt((x[i:i + HOP] ** 2).mean()) + 1e-6) for i in range(0, len(x) - HOP, HOP)])

def name_start(x):
    """Start of the last word: the end of the last pause of 40+ ms, in seconds; None if there is none."""
    quiet = db(x) < -47
    loud = np.where(~quiet)[0]
    voiced = np.where(db(x) > -30)[0]
    best, run = None, 0
    for i in range(loud[0], voiced[-1] + 1):
        if quiet[i]: run += 1
        else:
            if run >= 4: best = (i, run)
            run = 0
    return best and (best[0] * HOP / SR, best[1] * 10)

def finish(x, path, tail):
    e = db(x)
    last = np.where(e > -42)[0][-1] + 1
    x = x[:min(len(x), last * HOP + int(.03 * SR))].copy()
    loud = np.sort(db(x))[::-1][:8]  # the loudest 80 ms carry the loudness
    x *= 10 ** ((LEVEL + 5 - loud.mean()) / 20)
    x *= min(1, .95 / np.abs(x).max())
    a, b = int(.012 * SR), int(.05 * SR)
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b)
    x = np.concatenate([np.zeros(int(.02 * SR)), x, np.zeros(int(tail * SR))])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-b:a", "96k", path], input=(x * 32767).astype(np.int16).tobytes(), check=True)
    return len(x) / SR, db(x).max()

for col, letter in enumerate(LETTERS):
    clips = {p: load(f"{ROOT}/public/audio/propis-dictation/{p}_{letter}.mp3") for p in ("up", "lo")}
    if letter in MANUAL: kind, start = MANUAL[letter]; gap = 0
    else:
        found = {p: s for p, x in clips.items() if (s := name_start(x)) and s[0] > .8}
        kind = "up" if "up" in found else "lo"
        start, gap = found[kind]; start -= .015
    print(letter, kind, f"{start:.2f}s gap {gap}ms", "-> %.2fs %.0fdB" % finish(clips[kind][int(start * SR):], f"{OUT}/coordinate_letters/{col}.mp3", .12))
for n in range(1, 21):
    print(n, "-> %.2fs %.0fdB" % finish(load(f"{ROOT}/public/audio/place-value-numbers/n{n}.mp3"), f"{OUT}/coordinate_numbers/{n}.mp3", .05))
