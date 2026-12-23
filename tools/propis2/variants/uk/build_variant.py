#!/usr/bin/env python3
"""Украинские буквы для приложения (docs/propis2-uk.md): variant.json из правил hand.py. Приложение кривых не считает: все
соединения всех пар форм сосчитаны здесь (script.hand.joins), а src/handwriting/handWords.js только выбирает формы и ставит их в ряд.
  python3 tools/propis2/variants/uk/build_variant.py"""
import itertools, json, math
from pathlib import Path
from hand import AFTER_TOP, BOTTOM, FORMS, LOW_ENTRY, SET, STEP, Hand, anchor, cubics, mapx, xy

LOWER = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
UPPER = LOWER.replace("ь", "").upper()  # заглавная бывает только первой в росчерке (handWords.js handRuns)
K = 52 / 30  # единица букв -> единица банка (строчная 52, база 62)
num = lambda v: f"{v:.2f}".rstrip("0").rstrip(".").replace("-0", "0") if abs(v) < .005 else f"{v:.2f}".rstrip("0").rstrip(".")
def cub(p, fx=lambda v: v, fy=lambda v: v):
    c = cubics(p); f = lambda q: f"{num(fx(q[0]))} {num(fy(q[1]))}"
    return "M " + f(c[0][0]) + "".join(" C " + " ".join(f(q) for q in s[1:]) for s in c)

H = Hand(); joins = {}; tails = {}; used = {}
# все формы и пары форм: выбор формы зависит от буквы слева (и её выхода) и буквы справа
around = itertools.product(["", "о", "і", "в", "н", "оо", "во", "ов"], LOWER, LOWER, ["", "а", "л"])
for p, a, b, n in itertools.chain(around, itertools.product([""], UPPER, LOWER, ["", "а", "л"])):
    w = p + a + b + n; fs = H.forms(w)
    for i, (f, tail, last, top) in enumerate(fs):
        assert used.setdefault(f, w[i]) == w[i], f
        if last and (tail or f == "а-ваги") and f not in tails: tails[f] = H.tail(f, w[i])
        if i + 1 < len(fs) and (f, fs[i + 1][0]) not in joins: joins[f, fs[i + 1][0]] = H.join(f, fs[i + 1][0], w[i], w[i + 1])
for a in LOWER + UPPER:  # буква одна
    f, tail, last, top = H.forms(a)[0]; used[f] = a
    if tail or f == "а-ваги": tails[f] = H.tail(f, a)

late = lambda f: 1 if f[0] in "йЙ" else None  # кратка й пишется после слова, как и точки
forms = {}
for f in used:
    ps = [cub(p) for p in FORMS[f]["paths"]]; g = {"s": ps}
    if late(f): g["s"], g["late"] = ps[:-1], ps[-1:]
    if FORMS[f]["dots"]: g["dots"] = [[round(v, 2) for v in d] for d in FORMS[f]["dots"]]
    if H.exit(f)[1] < -10: g["top"] = 1
    g["anchor"] = round(anchor(f, used[f]), 2)
    if tails.get(f): g["tail"] = cub(tails[f])
    # у апострофа: правый край чернил буквы перед ним, левый край буквы после него (мерка hand.word)
    v = [xy(q) for q in FORMS[f]["paths"]]; e = v + ([xy(tails[f])] if tails.get(f) else [])
    g["right"] = round(max(x for q in e for x, y in zip(q[::2], q[1::2]) if y > -30.5), 2); g["left"] = round(min(x for q in v for x in q[::2]), 2)
    forms[f] = g
hand = {"xHeight": 30, "slantStep": STEP, "set": SET, "lowEntry": LOW_ENTRY, "bottom": BOTTOM, "afterTop": AFTER_TOP, "forms": forms,
        # форма>форма: [шаг до начала следующей буквы, путь соединения]
        "joins": {f"{a}>{b}": [round(j[0] + j[2], 2), cub(j[3])] for (a, b), j in joins.items()}}

def glyph(c):
    """буква одна, в системе банка (база 62, верх строчной 10): плитки, карточки, части"""
    d = H.word(c); x0 = xy(d["paths"][0])[0]; fx, fy = lambda v: (v - x0) * K + 100, lambda v: v * K + 62
    s = [{"d": cub(p, fx, fy)} for p in d["paths"]]; n = len(s)
    s += [{"d": f"M {num(fx(x) - .35)} {num(fy(y))} L {num(fx(x) + .35)} {num(fy(y))}"} for x, y in d["dots"]]
    return {"label": c, "kind": "letter", "strokes": s, "noNormalize": True, "noLiftExit": True, "noOverrides": True, **({"noDotStrokes": list(range(1, len(s)))} if len(s) > 1 else {})}

# апостроф внутри слова пишет handWords.js; этот знак нужен, чтобы он набирался, и для апострофа отдельно
APOSTROPHE = {"label": "’", "aliases": ["'", "ʼ"], "kind": "punct", "noJoin": True, "noNormalize": True, "noOverrides": True,
              "strokes": [{"d": "M " + " ".join(num(v * K + (62 if i % 2 else 100)) for i, v in enumerate([0, -31])) + " C " + " ".join(num(v * K + (62 if i % 2 else 100)) for i, v in enumerate([4.5, -31, 5.5, -24.5, -2.5, -21]))}]}
# цифры: свои, по образцам МОН (digits.json, доли клетки) -> система банка: верх заглавной -42, база 62; ширина в клетке — как у образца
def digit(n, paths):
    fit = lambda t, i: num(float(t) * 104 + (100 if i % 2 == 0 else -42))
    ds = []
    for p in paths:
        i, o = 0, []
        for t in p.split():
            if t in "MLC": o.append(t)
            else: o.append(fit(t, i)); i += 1
        ds.append(" ".join(o))
    xs = [x for d in ds for x in curve_xs(d)]
    return {"label": f"№{n}", "kind": "digit", "noJoin": True, "stretch": DIGIT_STRETCH, "cellSpan": round((max(xs) - min(xs)) / 104, 3), "strokes": [{"d": d} for d in ds]}

def curve_xs(d):
    t, xs, cur, i = d.split(), [], None, 0
    while i < len(t):
        c = t[i]; k = {"M": 1, "L": 1, "C": 3}[c]; q = [(float(t[i + 1 + 2 * j]), float(t[i + 2 + 2 * j])) for j in range(k)]; i += 1 + 2 * k
        if c == "C": xs += [(1 - u) ** 3 * cur[0] + 3 * (1 - u) ** 2 * u * q[0][0] + 3 * (1 - u) * u * u * q[1][0] + u ** 3 * q[2][0] for u in (j / 40 for j in range(41))]
        else: xs.append(q[0][0])
        cur = q[-1]
    return xs

DIGIT_STRETCH = 1
DIGITS = [digit(n, paths) for n, paths in json.loads((Path(__file__).parent / "digits.json").read_text())["digits"].items()]
out = {
    "note": "Украинский язык темы propis2 (docs/propis2-uk.md). Файл собран: python3 tools/propis2/variants/uk/build_variant.py, руками не править.",
    "meta": {"alphabet": {"lower": LOWER, "noCapital": ["ь"]}, "script": {"joins": False, "letterGap": 8, "wordGap": 50, "hand": hand},
             "papers": ["uk", "square", "ruled"], "methodology": False,
             "coverWords": {"headings": {"alphabet": "Абетка", "digits": "Цифри", "signs": "Знаки", "digits-signs": "Цифри і знаки", "punctuation": "Розділові знаки"},
                            "signs": {"+": "плюс", "-": "мінус", "=": "дорівнює", ">": "більше", "<": "менше"},
                            "punctuation": {".": "крапка", ",": "кома", "?": "знак питання", "!": "знак оклику"},
                            "stamp": {"kicker": "ЗОШИТ", "fields": {"name": "Ім’я", "surname": "Прізвище", "class": "Клас", "school": "Школа", "started": "Розпочато", "finished": "Закінчено"},
                                      "leaves": {"one": "аркуш", "many": "аркушів"}, "price": ""}}},
    "glyphs": [glyph(c) for c in LOWER + UPPER] + [APOSTROPHE] + DIGITS,
}
p = Path(__file__).parent / "variant.json"; p.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"') + "\n")
# слова, по которым тест сверяет приложение с правилами (variantUk.test.jsx)
CHECK = "мама,цвях,їжак,книжка,земля,розвага,хліб,кохати,жабка,фарба,люблю,телефон,сьомий,об’їзд,дужка,джміль,гойдалка,приємно,заєць,моє,боєць,в’юн,щука,ґава,а,ф,й,Мама,Київ,Ґанок,Їжак,Євген,Щука,Йосип,Оля,Юрко,Дніпро,Яблуко,Б,О,Й"
rnd = lambda w: {"paths": [[round(v, 1) for v in (*xy(q)[:2], *xy(q)[-2:])] for q in w["paths"]], "dots": [[round(v, 1) for v in d] for d in w["dots"]]}
(p.parent / "check-words.json").write_text(json.dumps({w: rnd(H.word(w)) for w in CHECK.split(",")}, ensure_ascii=False, separators=(",", ":")).replace('},"', '},\n"') + "\n")
print(f"форм {len(forms)}, соединений {len(joins)}, {p.stat().st_size // 1024} КБ")
