# Builds the letter-sound review page: python3 build.py <out.html>
# Per letter: the tail cut from the dictation clip «Строчная б.» (cuts/dict_<L>.mp3; vowels — the cuts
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
    c = []
    dict_cut = f"{R}/tools/phonetic_analysis/sounds/{L}.mp3" if L in VOW else f"{H}/cuts/dict_{L}.mp3"
    c.append(["dict", "Из «Диктанта»", b64(dict_cut)])
    c.append(["long1", "Протяжно, дубль 1", b64(f"{R}/public/audio/propis-elevenlabs-review/sound_{L}.mp3")])
    c.append(["long2", "Протяжно, дубль 2", b64(f"{R}/public/audio/propis-elevenlabs-review/sound_{L}__2.mp3")])
    c.append(["burst", "Один удар (из дубля 1)", b64(f"{H}/cuts/burst_{L}.mp3")])
    rows.append({"L": L, "vowel": L in VOW, "cands": [x for x in c if x[2]],
                 "ctx": b64(f"{R}/public/audio/propis-dictation/lo_{L}.mp3")})
tpl = open(f"{H}/page.html", encoding="utf-8").read()
out = tpl.replace("/*DATA*/[]", json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c"))
open(sys.argv[1], "w", encoding="utf-8").write(out)
print(sys.argv[1], round(len(out) / 1e6, 1), "MB")
