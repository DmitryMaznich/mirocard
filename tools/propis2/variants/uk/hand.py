#!/usr/bin/env python3
"""Украинский почерк (проход 107 Codex) как правила: строчные формы + соединение для ЛЮБОЙ пары букв (docs/propis2-uk.md).
Соединение = ход пера от выхода буквы до входа следующей. Его длина и форма берутся из принятых слов: сначала та же пара форм,
потом «такой же выход -> та же буква», потом «такой же выход -> такой же вход». Координаты: база y=0, верх строчной y=-30.
  python3 hand.py --check          построить 155 слов, каждое без его собственных данных, и сравнить с принятыми
  python3 hand.py --words а,б      JSON слов {слово: {paths, dots}}"""
import json, re, statistics as st, sys
from collections import defaultdict
from pathlib import Path

D = Path(__file__).parent / "codex-pass107"
load = lambda k: json.loads((D / f"{k}.json").read_text())
FORMS, RECIPES, LINKS, WORDS = map(load, ["forms", "recipes", "connections", "words"])
NUM = re.compile(r"-?\d*\.?\d+(?:[eE][+-]?\d+)?")
xy = lambda p: [float(v) for v in NUM.findall(p)]

def mapx(p, f):
    i = [0]
    def g(m):
        i[0] += 1
        return f"{f(float(m[0])):.4f}" if i[0] % 2 else m[0]
    return NUM.sub(g, p)

# форма буквы: (в начале слова, в середине, в конце); None = как в середине. Конец без своей формы получает общий хвостик TAIL.
SET = {
    "а": ("а-ванна", "а-ванна", "а-ліга"), "б": ("б-101",) * 2 + (None,), "в": ("в-ваги107", "в-нива107", "в-лев107"),
    "г": ("г-глина", "г-ліга", None), "ґ": ("ґ-ґанок",) * 2 + (None,), "д": ("д-донька", "д-борода", "д-глід"),
    "е": ("е-синенькі",) * 2 + ("е-сонце",), "є": ("є-єнот", "є-гріє", "є-гріє"), "ж": ("ж-жук",) * 2 + (None,),
    "з": ("з-зірка", "з-зірка", "з-мороз"), "и": ("и-ними#1", "и-ними#1", "и-ними#3"), "і": ("і-ліга", "і-ліга", "і-нині"),
    "ї": ("ї*", "ї*", "ї-чиї"), "й": ("й*", "й*", "й-новий"), "к": ("к-липка", "к-липка", "к-півник"),
    "л": ("л-ліга", "л-ліга", "л-гол"), "м": ("м-ними", "м-ними", "м-сім’я"), "н": ("н-ноги", "н-ноги", "н-план"),
    "о": ("о-ноги",) * 3, "п": ("п-пий", "п-пий", "п-п’ять"), "р": ("р-бурулька", "р-бурулька", "р-цукор"),
    "с": ("с-сім’я", "с-ясна", None), "т": ("т-тюльпан", "т-тюльпан", "т-ґрунт"), "у": ("у-папуга",) * 2 + (None,),
    "ф": ("ф*",) * 3, "х": ("х-хом’як", "х-тихо", "х-сміх"), "ц": ("ц-цар",) * 2 + (None,), "ч": ("ч-чим", "ч-ручка", "ч-м’яч"),
    "ш": ("ш-шина",) * 2 + (None,), "щ": ("щ-щока",) * 2 + (None,), "ь": ("ь-106",) * 3, "ю": ("ю-в’юн",) * 3,
    "я": ("я-105",) * 2 + (None,),
}
LOW_ENTRY = "лмя"  # входят от строки: перед ними о и в выходят снизу
BOTTOM = {"о": "о-гол", "в": "в-102", "ю": "ю-тюльпан"}
OVAL = "б"  # соединение само обводит верх овала и кончается справа; у остальных оно кончается на левом краю буквы
TAIL = "Q {0:.4f} 0 {1:.4f} -11"

def derived():
    i, y = FORMS["і-ліга"], FORMS["и-ними#1"]
    FORMS["ї*"] = {**i, "dots": FORMS["ї-чиї"]["dots"]}
    FORMS["й*"] = {**y, "paths": [y["paths"][0], FORMS["й-новий"]["paths"][1]]}
    a = next(a for a in load("alphabet") if a["c"] == "ф")
    x0 = xy(a["paths"][0])[0]
    def norm(p):
        i = [0]
        def g(m):
            i[0] += 1
            v = float(m[0])
            return f"{((v - x0) if i[0] % 2 else (v - a['base'])) * a['scale']:.4f}"
        return NUM.sub(g, p)
    # левый овал начинается слева, как у «а»: туда приходит соединение (в алфавите он начат справа вверху)
    ps = [norm(p) for p in a["paths"]]; v = xy(ps[0])
    turn = v[6:8] + v[8:-2] + v[0:2] + v[2:8]; x1 = v[6]; f = lambda u: f"{u:.4f}"
    ps[0] = "M" + " ".join(map(f, turn[:2])) + "".join(" C" + " ".join(map(f, turn[i:i + 6])) for i in range(2, len(turn), 6))
    FORMS["ф*"] = {"paths": [mapx(p, lambda u: u - x1) for p in ps], "dots": [], "lifts": a["lifts"]}
derived()

def samples(skip=None):
    """(форма a, форма b, буква a, буква b, выход x/y от начала a, шаг соединения, вход y, путь, отрыв)"""
    out = []
    for w, r in RECIPES.items():
        if w == skip: continue
        plain = w.replace("’", "")
        gaps = {len(w[:k].replace("’", "")) - 1 for k, c in enumerate(w) if c == "’"}
        for i in range(len(plain) - 1):
            if i in gaps: continue
            (a, ax), (b, bx), l = r[2 * i], r[2 * i + 2], LINKS[r[2 * i + 1]]
            v = xy(l["path"])
            out.append(dict(a=a, b=b, ca=plain[i], cb=plain[i + 1], ex=v[0] - ax, ey=v[1], run=v[-2] - v[0], ny=v[-1], path=l["path"], lift=l["lift"]))
    return out

near = lambda p, q: abs(p - q) < 2.5
class Hand:
    def __init__(self, skip=None):
        self.s = samples(skip)
        self.exits = defaultdict(list)
        for s in self.s: self.exits[s["a"]].append((s["ex"], s["ey"], s["lift"]))
    def exit(self, form):
        e = self.exits.get(form)
        if e: return st.median(x for x, _, _ in e), st.median(y for _, y, _ in e), st.mode([l for *_, l in e])
        if form == "ф*":  # выход из нижней точки правого овала
            v = xy(FORMS[form]["paths"][-1]); y = max(v[1::2]); return v[::2][v[1::2].index(y)], 0.0, True
        v = xy(FORMS[form]["paths"][0]); return v[-2], v[-1], False
    def side(self, form):
        """правый край чернил (в полосе строчной) от точки выхода, вдоль наклона"""
        ex, ey, _ = self.exit(form); t = 0.4663
        return max(u + t * y for p in FORMS[form]["paths"] for u, y in zip(xy(p)[::2], xy(p)[1::2]) if y > -32) - (ex + t * ey)
    def join(self, a, b, ca, cb):
        ex, ey, lift = self.exit(a); ny = xy(FORMS[b]["paths"][0])[1]
        ok = [s for s in self.s if near(s["ey"], ey) and near(s["ny"], ny) and (s["cb"] in OVAL) == (cb in OVAL)]
        for how, test in [("пара", lambda s: s["a"] == a and s["b"] == b), ("пара букв", lambda s: s["ca"] == ca and s["cb"] == cb),
                          ("выход+вход", lambda s: s["a"] == a), ("буква", lambda s: s["b"] == b), ("вход", lambda s: True)]:
            c = [s for s in ok if test(s)]
            if c: break
        else:
            return ex, ey, 18.0, f"M{ex} {ey} C {ex+7} {ey} {ex+13} {ny+4} {ex+18} {ny}", lift, "нет"
        # чужая буква перед входом: зазор считается от её правого края, а не от точки выхода
        side = self.side(a) if how in ("буква", "вход") else None
        R = lambda s: s["run"] + (side - self.side(s["a"]) if side is not None else 0)
        run = st.median(R(s) for s in c)
        m = min(c, key=lambda s: abs(R(s) - run)); v = xy(m["path"]); k = run / (v[-2] - v[0])
        return ex, ey, run, mapx(m["path"], lambda x: ex + (x - v[0]) * k), lift, how
    def word(self, w):
        plain = w.replace("’", ""); n = len(plain)
        gaps = {len(w[:k].replace("’", "")) - 1 for k, c in enumerate(w) if c == "’"}
        forms = []
        for i, c in enumerate(plain):
            first, last = i == 0 or i - 1 in gaps, i == n - 1 or i in gaps
            f = SET[c][0 if first and not last else 2 if last else 1]
            tail = f is None
            if tail: f = SET[c][1]
            if not last and c in BOTTOM and plain[i + 1] in LOW_ENTRY + ("е" if c == "в" else ""): f = BOTTOM[c]
            forms.append((f, tail, last))
        x = 0.0; paths = []; dots = []; at = []; how = []
        for i, (f, tail, last) in enumerate(forms):
            at.append(x); g = FORMS[f]
            ps = [mapx(p, lambda v: v + x) for p in g["paths"]]
            if tail:
                ex, ey, lift = self.exit(f)
                t = f"M {x+ex:.4f} {ey} " + TAIL.format(x + ex + 4, x + ex + 14)
                if ey > -2: ps.append(t)
            paths += ps; dots += [[u + x, v] for u, v in g["dots"]]
            if last:
                if i < n - 1:  # апостроф: отрыв, запятая под верхней линией, следующая буква через полклетки
                    b = [xy(p) for p in FORMS[forms[i + 1][0]]["paths"]]
                    ink = [u for p in ps for u, y in zip(xy(p)[::2], xy(p)[1::2]) if y > -30.5]
                    q = max(ink) + (22 if plain[i] == "б" else 12)
                    paths.append(f"M {q:.4f} -31 C {q+4.5:.4f} -31 {q+5.5:.4f} -24.5 {q-2.5:.4f} -21"); dots.append([q, -31])
                    x = q + 9 - min(v for p in b for v in p[::2])
                continue
            ex, ey, run, path, lift, h = self.join(f, forms[i + 1][0], plain[i], plain[i + 1])
            paths.append(mapx(path, lambda v: v + x)); how.append(plain[i:i + 2] + ":" + h); x += ex + run
        return dict(paths=paths, dots=dots, at=at, how=how)

if __name__ == "__main__":
    if sys.argv[1] == "--words":
        H = Hand(); print(json.dumps({w: H.word(w) for w in sys.argv[2].split(",")}, ensure_ascii=False))
    else:
        rows = []; kinds = defaultdict(list)
        for w, r in RECIPES.items():
            if "’" in w or any(c.isupper() for c in w): continue
            h = Hand(skip=w).word(w); true = [x for _, x in r[::2]]
            for i in range(len(w) - 1):
                if r[2 * i][0] != "": kinds[h["how"][i].split(":")[1]].append(abs((h["at"][i + 1] - h["at"][i]) - (true[i + 1] - true[i])))
            wid = lambda ps: (lambda xs: max(xs) - min(xs))([v for p in ps for v in xy(p)[::2]])
            t = next(d for d in WORDS if d["w"] == w)["p"]; rows.append((abs(wid(h["paths"]) / wid(t) - 1), w))
        rows.sort(reverse=True)
        print("слов", len(rows), "| ошибка длины слова: медиана %.1f%%, 90-й %.1f%%" % (100 * st.median(r for r, _ in rows), 100 * rows[len(rows) // 10][0]))
        print("худшие:", ", ".join(f"{w} {100*e:.0f}%" for e, w in rows[:10]))
        for k, v in kinds.items(): print(f"шаг [{k}]: {len(v)}, медиана ошибки {st.median(v):.1f} (клетка 19)")
