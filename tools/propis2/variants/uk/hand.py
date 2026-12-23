#!/usr/bin/env python3
"""Украинский почерк (проход 107 Codex) как правила: строчные формы + соединение для ЛЮБОЙ пары букв (docs/propis2-uk.md).
Соединение = ход пера от выхода буквы до входа следующей. Если такая пара есть в принятых словах, берётся её соединение. Если нет,
оно складывается из двух половин (кубическая кривая): начало как у этой буквы в других парах (продолжает её выход), конец как перед
следующей буквой в других парах (приходит по её касательной). Шаг = выход буквы + вход следующей (сумма, подобранная по словам).
Координаты: база y=0, верх строчной y=-30.
  python3 hand.py --check          построить 155 слов, каждое без его собственных данных, и сравнить с принятыми
  python3 hand.py --words а,б      JSON слов {слово: {paths, dots}}"""
import json, math, re, statistics as st, sys
from collections import defaultdict
from pathlib import Path

D = Path(__file__).parent / "codex-pass107"
load = lambda k: json.loads((D / f"{k}.json").read_text())
FORMS, RECIPES, LINKS, WORDS = map(load, ["forms", "recipes", "connections", "words"])
RUNS = Path(__file__).parent / "workbook-runs.json"  # шаг пары, измеренный по сканам прописи: «пара|t или b (выход)|верх входа»
RUNS = json.loads(RUNS.read_text()) if RUNS.exists() else {}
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
    "а": ("а-ванна", "а-ванна", "а-ліга"), "б": ("б-101", "б*", None), "в": ("в-ваги107", "в-нива107", "в-лев107"),
    "г": ("г-глина", "г-ліга", None), "ґ": ("ґ-ґанок",) * 2 + (None,), "д": ("д-донька", "д-борода", None),
    "е": ("е-синенькі",) * 2 + ("е-сонце",), "є": ("є-єнот", "є*", "є-гріє"), "ж": ("ж-жук", "ж*", None),
    "з": ("з-зірка", "з*", None), "и": ("и-ними#1", "и-ними#1", "и-ними#3"), "і": ("і-ліга", "і-ліга", "і-нині"),
    "ї": ("ї*", "ї*", "ї-чиї"), "й": ("й*", "й*", "й-новий"), "к": ("к-липка", "к-липка", "к-півник"),
    "л": ("л-ліга", "л-ліга", "л-гол"), "м": ("м-ними", "м-ними", "м-сім’я"), "н": ("н-ноги", "н-ноги", "н-план"),
    "о": ("о-ноги",) * 3, "п": ("п-пий", "п-пий", "п-п’ять"), "р": ("р-бурулька", "р-бурулька", "р-цукор"),
    "с": ("с-сім’я", "с-ясна", None), "т": ("т-тюльпан", "т-тюльпан", "т-ґрунт"), "у": ("у-папуга",) * 2 + (None,),
    "ф": ("ф*",) * 3, "х": ("х-хом’як", "х-тихо", "х-сміх"), "ц": ("ц-цар",) * 2 + (None,), "ч": ("ч-чим", "ч-ручка", "ч-м’яч"),
    "ш": ("ш-шина",) * 2 + (None,), "щ": ("щ-щока",) * 2 + (None,), "ь": ("ь-106",) * 3, "ю": ("ю-в’юн",) * 3,
    "я": ("я-105",) * 2 + (None,),
}
LOW_ENTRY = "лмяеґз"  # перед ними о, в, ю, ь выходят снизу (в прописи: «ол», «ве», «оз»; но «ожина», «кохати» сверху)
BOTTOM = {"о": "о-гол", "в": "в-102", "ю": "ю-тюльпан", "ь": "ь*"}
AFTER_TOP = {"а": "а-ваги", "о": "о-во102", "г": "г-ноги", "б": "б^", "ж": "ж-жук", "х": "х-хом’як"}  # формы после верхнего выхода (о, в, ю, ь)
TWIN_IN = {"ш": "и", "щ": "и", "ц": "и", "й": "и", "ї": "і", "ю": "н", "ф": "а", "б": "а", "ж": "х", "ґ": "л"}  # вход такой же
TWIN_OUT = {"й": "и", "ї": "і", "ф": "б"}  # выход такой же
STEM = set("иійїкнпртуцчшщью")  # начинаются прямой вниз: соединение приходит к вершине, угол там и должен быть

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
    # б в середине: начинается с левого края овала (верхняя дуга из соединений «іб» и «об»)
    b = FORMS["б-101"]; rest = b["paths"][0][len("M0 -20"):]
    for key, x, y, arc in [("б*", -19.93, -18, "-12.93 -33 2.59 -34.24"), ("б^", -16.94, -23, "-9.32 -33.07 2.26 -32.45")]:
        FORMS[key] = {**b, "paths": [mapx(f"M{x} {y} C{arc} 0 -20{rest}", lambda u: u - x)]}
    # є в середине: конечная форма без хвостика вверх — до нижней точки чаши, оттуда идёт соединение
    e = FORMS["є-гріє"]; o = cubics(e["paths"][0]); q = o[-1]; lerp = lambda u, w, t: (u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t)
    def left(q, t):
        a, b, c = (lerp(q[i], q[i + 1], t) for i in range(3)); d, f = lerp(a, b, t), lerp(b, c, t); return q[0], a, d, lerp(d, f, t)
    low = max((left(q, t / 500) for t in range(501)), key=lambda c: c[3][1])
    low = (*low[:2], (low[2][0], 0.0), (low[3][0], 0.0))
    FORMS["є*"] = {**e, "paths": [fmt(o[:-1] + [low])] + e["paths"][1:]}
    # ж в середине: как «х», соединение приходит к верху первой дуги
    j = FORMS["ж-жук"]["paths"]
    FORMS["ж*"] = {**FORMS["ж-жук"], "paths": [mapx("M12 -30 C" + j[0].split(" C", 1)[1], lambda u: u - 12)] + [mapx(p, lambda u: u - 12) for p in j[1:]]}
    # ф: как «а», начинается с левого края овала, по верхней дуге вперёд и обратно
    f = FORMS["ф*"]; o = cubics(f["paths"][0]); t = .3
    mid = lambda u, w: (u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t)
    a0, a1, a2, a3 = o[0]; b0, b1, b2 = mid(a0, a1), mid(a1, a2), mid(a2, a3); c0, c1 = mid(b0, b1), mid(b1, b2); m = mid(c0, c1)
    back = lambda c: c[::-1]; left = (a0, b0, c0, m)
    f["paths"] = [mapx(q, lambda u: u - m[0]) for q in [fmt([back(left), back(o[-1]), o[-1], left, (m, c1, b2, a3)] + o[1:])] + f["paths"][1:]]
    # в с нижним выходом в середине слова: без начального захода, соединение приходит к (0, -30)
    v = FORMS["в-102"]["paths"][0]
    FORMS["в*"] = {**FORMS["в-102"], "paths": [mapx("M13 -30 C" + v.split(" C", 1)[1], lambda u: u - 13)]}
    # о после верхнего выхода и с нижним выходом («воля», «сьомий»): по овалу обратно вниз
    o = FORMS["о-во102"]
    FORMS["о*"] = {**o, "paths": [o["paths"][0] + " Q16.254188 -30 9.254188 -30 C4.254188 -30 -1.245812 -25.5 -5.245812 -18.5 C-9.245812 -11.5 -10.745812 0 -3.745812 0"]}
    # ножка ф в прописи до той же глубины, что у р (36), в алфавите была короче
    f["paths"] = [re.sub(r"^M(\S+) (\S+) L(\S+) (\S+)$", lambda m: (lambda x, y, u, w: f"M{x} {y} L{u + (u - x) * (36 - w) / (w - y):.4f} 36")(*map(float, m.groups())), q) for q in f["paths"]]
    # з внутри слова: соединение входит в неё ровной диагональю, без бугорка
    z = FORMS["з-зірка"]
    FORMS["з*"] = {**z, "paths": [z["paths"][0].replace("C5.994 -32.3077721", "C9.5 -31")]}; assert FORMS["з*"]["paths"] != z["paths"]
    # ь с нижним выходом: по овалу обратно вниз
    q = FORMS["ь-106"]["paths"][0]
    FORMS["ь*"] = {**FORMS["ь-106"], "paths": [q + " L-0.8 -17.5 C7.3 -17.5 1.2 0 -6.2 0"]}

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

run_key = lambda ca, cb, top, ny: f"{ca}{cb}|{'t' if top else 'b'}|{round(ny)}"
near = lambda p, q: abs(p - q) < 2.5
def cubics(path):
    """[(P0, P1, P2, P3)...]: L и Q как кубические"""
    out = []; p = None
    for c, args in re.findall(r"([MLQC])([^MLQC]*)", path):
        v = xy(args); pts = list(zip(v[::2], v[1::2]))
        if c == "M": p = pts[0]; continue
        n = {"L": 1, "Q": 2, "C": 3}[c]
        for i in range(0, len(pts), n):
            g = pts[i:i + n]; e = g[-1]; mix = lambda u, w, k: (u[0] + (w[0] - u[0]) * k, u[1] + (w[1] - u[1]) * k)
            out.append((p, *( (mix(p, e, 1 / 3), mix(p, e, 2 / 3)) if c == "L" else (mix(p, g[0], 2 / 3), mix(e, g[0], 2 / 3)) if c == "Q" else g[:2]), e)); p = e
    return out
def unit(u, w):
    d = math.hypot(w[0] - u[0], w[1] - u[1]) or 1
    return (w[0] - u[0]) / d, (w[1] - u[1]) / d
def start_dir(form):
    c = cubics(FORMS[form]["paths"][0])[0]
    return unit(c[0], next(q for q in c[1:] if math.dist(c[0], q) > .3))
fmt = lambda cs: f"M{cs[0][0][0]:.4f} {cs[0][0][1]:.4f}" + "".join(" C" + " ".join(f"{v:.4f}" for q in c[1:] for v in q) for c in cs)

derived()

class Hand:
    def __init__(self, skip=None):
        self.s = samples(skip); self.exits = defaultdict(list)
        for s in self.s:
            if not (s["ca"] == "б" and s["ey"] < -10): self.exits[s["a"]].append((s["ex"], s["ey"], s["lift"])); s["top"] = s["ey"] < -10
            s["c"] = cubics(s["path"])
        self.runs = {}
        for top in (False, True):  # шаг = выход[a] + вход[b]
            S = [s for s in self.s if s["top"] == top and s["cb"] != "б"]; A = defaultdict(float); B = defaultdict(float)
            key = lambda s: (s["cb"], round(s["ny"] / 4))
            for _ in range(60):
                for f, k, g, l in ((A, lambda s: s["ca"], B, key), (B, key, A, lambda s: s["ca"])):
                    d = defaultdict(list)
                    for s in S: d[k(s)].append(s["run"] - g[l(s)])
                    for q, v in d.items(): f[q] = st.median(v)
            self.runs[top] = (A, B)
    def exit(self, form):
        if form in ("ї*", "й*"): form = {"ї*": "і-ліга", "й*": "и-ними#1"}[form]
        e = self.exits.get(form)
        if e: return st.median(x for x, _, _ in e), st.median(y for _, y, _ in e), st.mode([l for *_, l in e])
        if form == "ж*": ex, ey, l = self.exit("ж-жук"); return ex - 12, ey, l
        if form == "з*": form = "з-зірка"
        if form == "в*": ex, ey, l = self.exit("в-102"); return ex - 13, ey, l
        if form in ("б*", "б^"): ex, ey, l = self.exit("б-101"); return ex + (19.93 if form == "б*" else 16.94), 0.0, l
        if form == "ф*":  # выход из нижней точки правого овала
            v = xy(FORMS[form]["paths"][-1]); y = max(v[1::2]); return v[::2][v[1::2].index(y)], 0.0, True
        v = xy(FORMS[form]["paths"][0]); return v[-2], v[-1], False
    def join(self, a, b, ca, cb):
        ex, ey, lift = self.exit(a); ny = xy(FORMS[b]["paths"][0])[1]; top = ey < -10
        same = [s for s in self.s if s["ca"] == ca and s["cb"] == cb and near(s["ey"], ey) and near(s["ny"], ny) and (cb != "б" or b == "б-101")]
        if same:
            run = st.median(s["run"] for s in same); m = min(same, key=lambda s: abs(s["run"] - run)); x0 = m["c"][0][0][0]; k = run / m["run"]
            cs = [tuple((ex + (x - x0) * k, y) for x, y in c) for c in m["c"]]
            if cb not in STEM and cb not in "лмяґб":  # без угла: последний рычаг по касательной буквы
                q0, q1, q2, q3 = cs[-1]; dx, dy = start_dir(b); L = math.dist(q2, q3) * (.7 if cb == "з" else 1); cs[-1] = (q0, q1, (q3[0] - dx * L, q3[1] - dy * L), q3)
            return ex, ey, run, fmt(cs), lift, "пара"
        ta, tb = TWIN_OUT.get(ca, ca), TWIN_IN.get(cb, cb); A, B = self.runs[top]
        out = [s for s in self.s if s["ca"] == ta and s["top"] == top and s["cb"] != "б"] or [s for s in self.s if s["top"] == top and s["cb"] != "б"]
        into = [s for s in self.s if s["cb"] == tb and s["top"] == top and near(s["ny"], ny)]
        fam = next((g for g in ("ою", "в", "ь") if ca in g), "") if top else ""  # прогиб после «о» глубже, чем после «в»
        own = [s for s in into if s["ca"] in fam] or [s for s in self.s if s["top"] and s["ca"] in fam and cb in STEM and s["cb"] in STEM]
        into = own or into
        kb = min((k for k in B if k[0] == tb), key=lambda k: abs(k[1] * 4 - ny), default=None)
        run = (A[ta] if ta in A else st.median(A.values())) + (B[kb] if kb else st.median(B.values()))
        run = RUNS.get(run_key(ca, cb, top, ny), run)
        # начало: ход пера этой буквы (у «о», «ю» сначала возврат по овалу), дальше одна дуга
        group = lambda c: next((g for g in (STEM, set("аодбфсєегз"), set("лмяґ")) if c in g), {c})
        out = [s for s in out if s["cb"] in group(cb)] or out
        r0 = st.median(s["run"] for s in out); m = min(out, key=lambda s: abs(s["run"] - r0)); x0 = m["c"][0][0][0]
        cs = [tuple((x - x0 + ex, y) for x, y in c) for c in m["c"]]; p0, p1, _, p3 = cs[-1]; E = (ex + run, ny)
        k = max(.7, min(1.3, (E[0] - p0[0]) / (p3[0] - p0[0]))); P1 = (p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k)
        # конец: рычаг, как у других букв перед этой; у букв без угла в начале направлен строго по их касательной
        if into:
            r1 = st.median(s["run"] for s in into); q = min(into, key=lambda s: abs(s["run"] - r1))["c"][-1]
            h = (q[2][0] - q[3][0], q[2][1] - q[3][1]); w = (E[0] - p0[0]) / (q[3][0] - q[0][0]); h = (h[0] * min(w, 1.2), h[1] * min(w, 1.2))
        else: h = (-.35 * (E[0] - p0[0]), 0 if cb not in STEM else 8)
        if cb not in STEM and cb not in "лмяґ":
            dx, dy = start_dir(b); L = math.hypot(*h) * (.7 if cb == "з" else 1); h = (-dx * L, -dy * L)
        cs[-1] = (p0, P1, (E[0] + h[0], E[1] + h[1]), E)
        return ex, ey, run, fmt(cs), lift, "сложено"
    def forms(self, plain, gaps=()):
        """[(форма, нужен ли концевой хвостик, конец ли слова, выходит ли сверху)]; gaps: после каких букв стоит апостроф"""
        forms = []; n = len(plain)
        for i, c in enumerate(plain):
            first, last = i == 0 or i - 1 in gaps, i == n - 1 or i in gaps
            f = SET[c][0 if first and not last else 2 if last else 1]
            tail = f is None
            if tail: f = SET[c][0 if first else 1]
            if not last and c in BOTTOM and plain[i + 1] in LOW_ENTRY: f = "в*" if c == "в" and not first else BOTTOM[c]
            if not first and forms[-1][3]:
                f = "о*" if f == "о-гол" and not last and plain[i + 1] in LOW_ENTRY else AFTER_TOP.get(c, f)
            if c == "б" and not first and plain[i - 1] in "іо": f = "б-101"
            forms.append((f, tail, last, not last and self.exit(f)[1] < -10))
        return forms
    def tail(self, f, c):
        """концевой хвостик буквы без своей конечной формы (от начала буквы), None = не нужен"""
        ex, ey, lift = self.exit(f)
        if ey <= -2 or c in "бф": return None
        o = [s["c"][-1] for s in self.s if s["ca"] == c and not s["top"]]
        dx, dy = unit(o[0][0], o[0][1]) if o else (1, 0)
        return f"M {ex:.4f} {ey} Q {ex+5*dx:.4f} {ey+5*dy:.4f} {ex+13:.4f} -11"
    def word(self, w):
        w = re.sub("['ʼ]", "’", w)
        plain = w.replace("’", ""); n = len(plain)
        gaps = {len(w[:k].replace("’", "")) - 1 for k, c in enumerate(w) if c == "’"}
        forms = self.forms(plain, gaps)
        x = 0.0; paths = []; dots = []; at = []; how = []
        for i, (f, tail, last, _) in enumerate(forms):
            at.append(x); g = FORMS[f]
            ps = [mapx(p, lambda v: v + x) for p in g["paths"]]
            if last and (tail or f == "а-ваги"):
                t = self.tail(f, plain[i])
                if t: ps.append(mapx(t, lambda v: v + x))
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
        return dict(paths=paths, dots=dots, at=at, how=how, forms=[f[0] for f in forms])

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
