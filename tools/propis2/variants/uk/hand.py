#!/usr/bin/env python3
"""Украинский почерк (проход 107 Codex) как правила: формы букв + соединение для ЛЮБОЙ пары (docs/propis2-uk.md). Заглавная только первая.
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
    "ш": ("ш-шина",) * 2 + (None,), "щ": ("щ-щока",) * 2 + (None,), "ь": ("ь-106", "ь-106", "ь-овал"), "ю": ("ю-в’юн",) * 3,
    "я": ("я-105",) * 2 + (None,),
}
LOW_ENTRY = "лмяеґз"  # перед ними о, в, ю, ь выходят снизу (в прописи: «ол», «ве», «оз»; но «ожина», «кохати» сверху)
BOTTOM = {"о": "о-гол", "в": "в-102", "ю": "ю-тюльпан", "ь": "ь*"}
AFTER_TOP = {"а": "а-ваги", "о": "о-во102", "г": "г-ноги", "б": "б^2", "ж": "ж^", "х": "х^",  # формы после верхнего выхода (о, в, ю, ь)
             "с-ясна": "с^", "є*": "є^", "є-гріє": "є^2", "д-борода": "д^", "ф*": "ф^", "ж-жук": "ж^", "х-хом’як": "х^", "б^": "б^2"}  # или ключ — форма: та же, но линия вливается выше
RAISED = {}  # форма после верхнего выхода > (исходная форма, на сколько правее её начало)
DIP = -21.3  # до этой высоты провисает линия после «о», «ю» (по скану «пилосос», «моє»)
TWIN_IN = {"ш": "и", "щ": "и", "ц": "и", "й": "и", "ї": "і", "ю": "н", "ф": "а", "б": "а", "ж": "х", "ґ": "л"}  # вход такой же
TWIN_OUT = {"й": "и", "ї": "і", "ф": "б", "Ц": "ц", "Щ": "ц", **{c: "и" for c in "АИЙКЛМНПТЧШЯ"}, **{c: "с" for c in "ЕЄСХЖОЮВБЗДГҐІЇУРФ"}}  # выход такой же
STEM = set("иійїкнпртуцчшщью")  # начинаются прямой вниз: соединение приходит к вершине, угол там и должен быть

# Заглавные: траектории алфавита Codex (проверены владельцем) без изменений, подогнаны к сетке прописи наложением на сканы:
# множитель ширины, множитель высоты, скос. Заготовки были на 3-4 % мельче прописи.
CAP_FIT = {
    "А": (1.024, 1.044, -0.008), "Б": (1.026, 1.039, 0.003), "В": (1.066, 1.044, 0.017), "Г": (1.047, 1.032, 0.015), "Ґ": (0.979, 1.046, -0.035),
    "Д": (1.009, 1.028, -0.004), "Е": (1.065, 1.045, 0.005), "Є": (1.06, 1.044, 0.006), "Ж": (1.03, 1.045, -0.01), "З": (1.029, 1.057, -0.026),
    "И": (1.071, 1.031, 0.012), "І": (1.109, 1.023, 0.008), "Ї": (1.045, 0.999, 0.018), "Й": (1.022, 0.961, 0.023), "К": (1.048, 1.044, 0.011),
    "Л": (1.01, 1.038, 0.0), "М": (1.042, 1.035, 0.009), "Н": (1.047, 1.029, 0.008), "О": (1.031, 1.033, -0.009), "П": (1.013, 1.03, -0.001),
    "Р": (1.023, 1.035, -0.011), "С": (1.033, 1.018, 0.019), "Т": (1.026, 1.039, -0.018), "У": (1.033, 1.028, 0.004), "Ф": (1.03, 1.032, -0.008),
    "Х": (1.041, 1.042, -0.017), "Ц": (1.029, 1.03, 0.004), "Ч": (1.048, 1.038, 0.016), "Ш": (1.034, 1.041, 0.002), "Щ": (1.036, 1.035, 0.008),
    "Ю": (1.027, 1.031, -0.002), "Я": (1.061, 1.06, 0.001),
}
# Соединение после заглавной выходит из нижней точки последнего элемента, с линии строки. Номер штриха и как перо туда попадает:
# bowl: у Д отрыв, но выход из низа правой дуги, а не петли; oval: чуть дальше низа, там, где линия отходит от овала.
# tail: конечный хвостик не пишется, на его месте соединение; back: возврат по написанному (О, Ю по овалу, крючки назад); lift: отрыв.
CAP_EXIT = {**{c: (0, "tail") for c in "СЄ"}, **{c: (1, "tail") for c in "АЕИЙЛНПХЧЯ"}, **{c: (2, "tail") for c in "ЖМТШ"}, "К": (3, "tail"),
            "Ц": (1, "loop"), "Щ": (2, "loop"), "О": (0, "oval"), "Ю": (2, "oval"), "В": (1, "back"), "З": (1, "back"), "І": (0, "back"),
            "Ї": (0, "back"), "У": (1, "back"), "Б": (1, "lift"), "Г": (0, "lift"), "Ґ": (0, "lift"), "Д": (0, "bowl"), "Р": (0, "lift"), "Ф": (2, "lift")}
CAP_OUT = {}; CAP_DIR = {}  # форма заглавной перед строчной > выход соединения (x, y, отрыв) и направление пера в нём
# Соединение заглавной со строчной: одна дуга. Её рычаги сняты с прописи для 112 пар: «пара»: [рычаг начала, рычаг конца (доли шага), угол
# прихода в градусах]. Для остальных пар: та же заглавная с буквой того же входа, иначе такой же вход при ближайшем шаге.
CAP_JOINS = Path(__file__).parent / "capital-joins.json"
CAP_JOINS = json.loads(CAP_JOINS.read_text()) if CAP_JOINS.exists() else {}
KIND = lambda c: next((g for g in ("лмяґ", "в", "гзжх", "еє") if c in g), "и" if c in STEM else "о")
def cap_arc(a, b, ca, cb, run, shape=None):
    ex, ey, _ = CAP_OUT[a]; E = (ex + run, xy(FORMS[b]["paths"][0])[1])
    if shape is None:
        near_ = [(k[0] != ca, abs(v[3] - run), v) for k, v in CAP_JOINS.items() if KIND(k[1]) == KIND(cb)]
        shape = CAP_JOINS.get(ca + cb) or min(near_, key=lambda q: q[:2])[2] if near_ else (.4, .3, 45)
    u, w, ang = shape[:3]; dx, dy = CAP_DIR[a]; sx, sy = start_dir(b)
    if KIND(cb) not in ("о", "еє", "гзжх"): sx, sy = math.cos(math.radians(ang)), -math.sin(math.radians(ang))
    return [((ex, ey), (ex + dx * u * run, ey + dy * u * run), (E[0] - sx * w * run, E[1] - sy * w * run), E)]

# «У» переведена по скану заново (рамка с образцом): в алфавите палочка входила в крючок углом
CAP_SHAPE = {"У": ["M-0.2 -49.3 C12.4831 -63.0825 24.0511 -63.3304 16.149 -46.3841 L12.4425 -38.4355 C9.0181 -31.0917 13.2 -29.3431 17 -29.3431 C22.5 -29.3431 33.5505 -41.937 40.1576 -58.4549",
                   "M40.1576 -58.4549 L18.3396 -11.666 C14.5373 -3.5118 9.839 0 5.839 0 C2.3 0 -0.4 -4 -1.2 -9.5"],
             # «Ф» по нумерации прописи: 1 левый овал влево, 2 правый вправо, 3 палочка с крючком (в алфавите левый овал и палочка — один штрих)
             "Ф": ["M0.00 -59.49 C-5.10 -59.49 -11.83 -52.96 -15.03 -44.90 C-18.24 -36.85 -16.70 -30.32 -11.60 -30.32 C-6.49 -30.32 0.24 -36.85 3.44 -44.90 C6.64 -52.96 5.10 -59.49 0.00 -59.49",
                   "M18.54 -59.65 C23.64 -59.65 25.24 -53.12 22.12 -45.07 C18.99 -37.01 12.33 -30.48 7.23 -30.48 C2.13 -30.48 0.52 -37.01 3.64 -45.07 C6.77 -53.12 13.43 -59.65 18.54 -59.65",
                   "M10.07 -59.00 L-10.11 -15.71 C-13.07 -9.37 -17.46 0.00 -22.32 0.00 C-26.26 0.00 -30.70 -4.50 -31.30 -9.60"]}
def smooth(cs):
    """стык палочки с дугой без угла: рычаг дуги ложится на продолжение палочки (у двух дуг на общую касательную); настоящие углы не трогает"""
    line = lambda c: abs(math.dist(c[0], c[1]) + math.dist(c[1], c[2]) + math.dist(c[2], c[3]) - math.dist(c[0], c[3])) < .01
    cs = [list(c) for c in cs]
    for a, b in zip(cs, cs[1:]):
        p = a[3]; u, w = unit(a[2], p), unit(p, b[1]); turn = abs(math.degrees(math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1])))
        if not .5 < turn < 25: continue
        d = u if line(a) else w if line(b) else unit((0, 0), (u[0] + w[0], u[1] + w[1]))
        if not line(a): h = math.dist(a[2], p); a[2] = (p[0] - d[0] * h, p[1] - d[1] * h)
        if not line(b): h = math.dist(b[1], p); b[1] = (p[0] + d[0] * h, p[1] + d[1] * h)
    return [tuple(c) for c in cs]
def capitals():
    for a in load("alphabet"):
        c = a["c"]
        if c not in CAP_EXIT: continue
        sx, sy, sk = CAP_FIT[c]; H_ = re.compile(r"(-?[\d.]+)\s*H\s*(-?[\d.]+)")
        dots = [xy(p)[:2] for p in a["paths"] if "l" in p]
        ps = [cubics(H_.sub(r"\1 L \2 \1", p)) for p in a["paths"] if "l" not in p]
        if c in "ОЮ":  # овал влево, как по стрелке прописи (в алфавите Codex был вправо), начало справа от верха; линия та же
            o = ps[-1]; s_, h1, h2 = o[0][0], o[0][1], o[-1][2]; d = unit(h2, h1)  # стык овала без излома
            o[0] = (s_, tuple(v + e * math.dist(s_, h1) for v, e in zip(s_, d)), *o[0][2:]); o[-1] = (*o[-1][:2], tuple(v - e * math.dist(s_, h2) for v, e in zip(s_, d)), s_)
            l, r = split(o[0], .55); ps[-1] = [q[::-1] for q in [r, *o[1:], l][::-1]]
        cubics_raw = ps; el, how = CAP_EXIT[c]; ox = ps[0][0][0][0]; m = a["scale"]
        f = lambda q: ((q[0] - ox) * m * sx + (q[1] - a["base"]) * m * sk, (q[1] - a["base"]) * m * sy)
        ps = [[tuple(map(f, q)) for q in p] for p in ps]
        if c in CAP_SHAPE: ps = [cubics(p) for p in CAP_SHAPE[c]]
        ps = [smooth(p) for p in ps]; e = ps[el]
        # нижняя точка: у хвостика последняя перед подъёмом, иначе самая низкая; у Ц, Щ место, где петля вышла на линию
        P = [(q[3 if t == 1 else 0] if t in (0, 1) else split(q, t)[0][3], i, t) for i, q in enumerate(e) for t in [k / 100 for k in range(101)]]
        if how == "loop": j = max(k for k in range(1, len(P)) if P[k][0][1] <= 0 < P[k - 1][0][1])
        elif how == "tail":
            j = len(P) - 1
            while P[j - 1][0][1] >= P[j][0][1]: j -= 1
        else: j = max((k for k in range(len(P)) if how != "bowl" or P[k][0][0] > P[-1][0][0]), key=lambda k: P[k][0][1])
        base = 0 if how == "loop" else -P[j][0][1]; jb = j
        if how == "oval": j = next(k for k in range(j, len(P)) if P[k][0][1] < P[j][0][1] - 2.5)
        if c == "Й":  # дужка стоит там, где в прописи (по скану), буква под ней ниже остальных
            lo = lambda g: min(g(q)[0] for p in cubics_raw[:2] for u in p for q in u); raw = lambda q: (q[0] * m, (q[1] - a["base"]) * m)
            ps[2] = [tuple((raw(q)[0] - lo(raw) + lo(f) - 4.5, raw(q)[1] + 4.5) for q in u) for u in cubics_raw[2]]
        (bx, by), i, t = P[j]; dy = base  # нижняя точка стоит на линии
        first, rest = split(e[i], t); head, back = e[:i] + [first], [rest] + e[i + 1:]
        if how in ("tail", "loop"): e2 = head
        elif how == "oval": e2 = e + head
        elif how == "back": e2 = e + [q[::-1] for q in back[::-1]]
        else: e2 = e
        low = lambda p: mapy(fmt(p), dy)
        dd = [[18.2, -66.3], [30.8, -66.3]] if c == "Ї" else [[round(v, 4) for v in (f(d)[0], f(d)[1] + dy)] for d in dots]
        if how == "oval":  # перед л м я е ґ з линия идёт почти по строке, от самого низа овала
            q, qi, qt = P[jb]; ps2 = [p if k != el else e + e[:qi] + [split(e[qi], qt)[0]] for k, p in enumerate(ps)]; o = c + "^"
            FORMS[o] = {"paths": [low(p) for p in ps2], "dots": dd, "lifts": []}; CAP_OUT[o] = (q[0], 0.0, False); CAP_DIR[o] = (1.0, 0.0); BOTTOM[c] = o
        FORMS[c] = {"paths": [low(p) for p in ps], "dots": dd, "lifts": []}
        FORMS[c + "*"] = {"paths": [low(p if k != el else e2) for k, p in enumerate(ps)], "dots": dd, "lifts": []}
        CAP_OUT[c + "*"] = (bx, by + dy, how in ("lift", "bowl") or el < len(ps) - 1)
        CAP_DIR[c + "*"] = unit(first[2], first[3]) if how in ("oval", "loop") else (1.0, 0.0); SET[c] = (c + "*", c + "*", c)
mapy = lambda p, d: re.sub(r"(-?[\d.]+) (-?[\d.]+)", lambda m: f"{m[1]} {float(m[2]) + d:.4f}", p)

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
    # ь в конце слова и отдельно: овал замкнут, верх закругляется вниз к палочке (рамка с образцом, «день»; замечание владельца 2026-12-23).
    # Внутри слова перед верхним соединением полочка остаётся, как в прописи («льон»). С нижним выходом: по овалу обратно вниз
    OV = [((-6.2, 0), (-0.4, 0), (4.9, -5.6), (4.9, -10.9)), ((4.9, -10.9), (4.9, -14.7), (2.6, -16.9), (-0.4, -16.9)), ((-0.4, -16.9), (-3.4, -16.9), (-6.2, -15.2), (-8.1, -12.6))]
    q = cubics("M0 -30 L-10.25877 -8 Q-13.98923 0 -6.2 0")
    FORMS["ь-овал"] = {**FORMS["ь-106"], "paths": [fmt(q + OV)]}
    FORMS["ь*"] = {**FORMS["ь-106"], "paths": [fmt(q + OV + [c[::-1] for c in OV[::-1]])]}
    # с, є, д, ф после верхнего выхода: начало выше по той же дуге, линия вливается в неё плавно, а не упирается в бок
    for key, base in [(v, k) for k, v in AFTER_TOP.items() if len(k) > 1]:
        o = cubics(FORMS[base]["paths"][0]); t = next(k / 500 for k in range(501) if split(o[0], k / 500)[0][3][1] <= (-26.3 if key[0] in "жх" else -25.4))
        _, right = split(o[0], t); dx = right[0][0]; RAISED[key] = (base, dx)
        FORMS[key] = {**FORMS[base], "paths": [mapx(p, lambda u: u - dx) for p in [fmt([right] + o[1:])] + FORMS[base]["paths"][1:]],
                      "dots": [[u - dx, v] for u, v in FORMS[base]["dots"]]}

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
def split(q, t):
    lerp = lambda u, w: (u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t)
    a, b, c = (lerp(q[i], q[i + 1]) for i in range(3)); d, e = lerp(a, b), lerp(b, c); m = lerp(d, e)
    return (q[0], a, d, m), (m, e, c, q[3])
fmt = lambda cs: f"M{cs[0][0][0]:.4f} {cs[0][0][1]:.4f}" + "".join(" C" + " ".join(f"{v:.4f}" for q in c[1:] for v in q) for c in cs)

derived(); capitals()

STEP, T = 19.25, math.tan(math.radians(25))  # шаг косых, их наклон
def stems(paths):
    """x прямых палочек, приведённый по наклону к базовой линии"""
    out = []
    for p in paths:
        for a, b, c, d in cubics(p):
            if abs(d[1] - a[1]) > 9 and abs((d[0] - a[0]) / (d[1] - a[1]) + T) < .03 and abs(math.dist(a, b) * 3 - math.dist(a, d)) < .1:
                x = a[0] + a[1] * T
                if all(abs(x - q) > 3 for q in out): out.append(x)
    return sorted(out)
def sides(paths):
    """касательные к штрихам вдоль косых: x левой и правой, приведённые к базовой линии"""
    v = [x + y * T for p in paths for c in cubics(p) for t in range(41) for x, y in [split(c, t / 40)[1][0]]]
    return min(v), max(v)
def anchor(f, c):
    """Каким местом буква стоит на косой линейке (x от начала формы, на базовой линии). Снято с прописи (рамки с образцом и слова): каждая
    буква стоит на косой, разброс 0,3-0,5 единицы. Прямая палочка лежит на косой; у с е є С Е Є на косой левый бок, у о оба, у О З правый;
    у х Х Ч Ф второй штрих касается косой слева; у ж на косых стоят обе половинки, а палочка посередине между косыми."""
    ps = FORMS[f]["paths"]; l, r = sides(ps[:1])
    if c in "сеєСЄ": return l
    if c == "Е": return sides(ps)[0]
    if c == "о": return (l + STEP + r) / 2
    if c == "О": return r
    if c == "З": return sides(ps)[1]
    if c in "хХЧФ": return sides(ps[1:2])[0]
    s = stems(ps)
    if c == "ж": return s[0] + STEP / 2
    if c == "Ю": return s[0] + math.remainder(sides(ps[2:])[1] - s[0], STEP) / 2
    return s[-1] + st.mean(math.remainder(x - s[-1], STEP) for x in s)
def on_grid(x, a, b, ca, cb):
    """место следующей буквы: ближайшее к x (от начала буквы a), при котором обе стоят на косых"""
    return x + math.remainder(anchor(a, ca) - x - anchor(b, cb), STEP)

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
        if form in CAP_OUT: return CAP_OUT[form]
        if form in RAISED: ex, ey, l = self.exit(RAISED[form][0]); return ex - RAISED[form][1], ey, l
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
        """соединение пары; после верхнего выхода «о», «ю» и перед с, є, д, ф линия переделана по скану"""
        base, dx = RAISED.get(b, (b, 0)); ex, ey, run, path, lift, how = self.pair(a, base, ca, cb)
        if ey >= -10 or a in CAP_OUT or not (ca in "ою" or b in RAISED or ca == "ь" and cb in "аог"): return ex, ey, run, path, lift, how
        cs = cubics(path); run += dx + (STEP if ca + cb == "ьг" else 0); k = 1 if b == "б-101" and ca == "о" else len(cs) - 1; q = cs[k]; E = (ex + run if k == len(cs) - 1 else q[3][0], xy(FORMS[b]["paths"][0])[1] if k == len(cs) - 1 else q[3][1])
        d1 = start_dir(b) if b in RAISED or ca == "ь" else unit(q[2], q[3])
        if ca in "ою":  # перо замкнуло овал у верха: возвращается по правому плечу, сходит с него по касательной
            top = cs[0] if b != "б-101" else cubics(self.pair(a, "н-ноги", ca, "н")[3])[0]
            back = split(top[::-1], .55)[0]; head = [top, back]; P = back[3]; d0 = unit(back[2], P); deep = DIP
        else: head = cs[:-1]; P = q[0]; d0 = unit(P, q[1]); deep = DIP + 1 if ca == "в" else None
        D = math.dist(P, E); arc = lambda m: (P, (P[0] + d0[0] * m * D, P[1] + d0[1] * m * D), (E[0] - d1[0] * m * D, E[1] - d1[1] * m * D), E)
        m = .36 if deep is None else max((v / 200 for v in range(20, 121) if max(split(arc(v / 200), t / 40)[0][3][1] for t in range(41)) <= deep), default=.3)
        return ex, ey, run, fmt(head + [arc(m)] + cs[k + 1:]), lift, how
    def pair(self, a, b, ca, cb):
        ex, ey, lift = self.exit(a); ny = xy(FORMS[b]["paths"][0])[1]; top = ey < -10
        same = [s for s in self.s if s["ca"] == ca and s["cb"] == cb and near(s["ey"], ey) and near(s["ny"], ny) and (cb != "б" or b == "б-101")]
        if same and ca.islower():
            run = on_grid(ex + st.median(s["run"] for s in same), a, b, ca, cb) - ex; m = min(same, key=lambda s: abs(s["run"] - run)); x0 = m["c"][0][0][0]; k = run / m["run"]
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
        o = f"{a if a.endswith('^') and a in CAP_OUT else ca}|out"
        if o in RUNS: run = RUNS[o] + (B[kb] if kb else st.median(B.values()))  # заглавная
        run = RUNS.get(run_key(ca, cb, top, ny), run)
        run = on_grid(ex + run, a, b, ca, cb) - ex
        if a in CAP_OUT: return ex, ey, run, fmt(cap_arc(a, b, ca, cb, run)), lift, "заглавная"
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
                f = "о*" if f == "о-гол" and not last and plain[i + 1] in LOW_ENTRY else AFTER_TOP.get(f, AFTER_TOP.get(c, f))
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
                    x += on_grid(q + 9 - min(v for p in b for v in p[::2]) - x, f, forms[i + 1][0], plain[i], plain[i + 1])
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
