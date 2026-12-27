# Builds the letter-sound review page: python3 build.py <out.html>
# Round 1 (2026-12-25) compared dictation tails and generated takes — all rejected by the owner.
# Now per letter: the owner's own recording, cut by own/cut.py. Formerly: the tail cut from the dictation clip «Строчная б.» (cuts/dict_<L>.mp3; vowels — the cuts
# «Где звук?» already uses, tools/phonetic_analysis/sounds), the two drawn-out takes «Ббббб.» of
# 2026-10-10 (public/audio/propis-elevenlabs-review), for stops the first burst of take 1
# (cuts/burst_<L>.mp3), and the whole dictation clip for context. The owner marks one take as good
# or the letter as «переделать»; marks go to the page's db (marks/<letter>), with a Copy fallback.
import base64, json, os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
H = os.path.dirname(os.path.abspath(__file__))
VOW = "аеёиоуыэюя"
LETTERS = [c for c in "абвгдеёжзийклмнопрстуфхцчшщыэюя"]
def b64(p):
    return "data:audio/mpeg;base64," + base64.b64encode(open(p, "rb").read()).decode() if os.path.exists(p) else None
rows = []
for L in LETTERS:
    # the owner's own recording (2026-12-27): own/<L>.mp3, own/<L>2.mp3 for an extra take
    c = [["own", "Твоя запись", b64(f"{H}/own/{L}.mp3")], ["own2", "Твоя запись, ещё раз", b64(f"{H}/own/{L}2.mp3")]]
    rows.append({"L": L, "vowel": L in VOW, "cands": [x for x in c if x[2]], "ctx": None})
tpl = open(f"{H}/page.html", encoding="utf-8").read()
out = tpl.replace("/*DATA*/[]", json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c"))
open(sys.argv[1], "w", encoding="utf-8").write(out)
print(sys.argv[1], round(len(out) / 1e6, 1), "MB")
