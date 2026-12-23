#!/usr/bin/env python3
"""Лист в разлиновке прописи Федієнко: база, верх строчной, пунктир под строкой, частые косые 65° через 19,23 единицы (измерено по сканам).
Слово ставится так, чтобы на косые легло больше палочек. python3 sheet.py out.html 'Заголовок=слово,слово' ... ; печатает уход палочек от косых."""
import math, statistics as st, sys
from hand import FORMS, WORDS, Hand, cubics, xy
T, STEP, ROW, W = math.tan(math.radians(25)), 19.23, 69.75, 760
def stems(paths):
    """x прямых палочек, приведённый по наклону к базовой линии"""
    out = []
    for p in paths:
        for a, b, c, d in cubics(p):
            if abs(d[1] - a[1]) > 9 and abs((d[0] - a[0]) / (d[1] - a[1]) + T) < .03 and abs(math.dist(a, b) * 3 - math.dist(a, d)) < .1:
                x = a[0] + a[1] * T
                if all(abs(x - q) > 3 for q in out): out.append(x)
    return sorted(out)
def phase(s):
    """сдвиг косых, на который ложится больше палочек (средняя палочка «ж» в прописи стоит между косыми)"""
    return max((i * STEP / 200 for i in range(200)), key=lambda f: sum(max(0, 4 - abs(off(x, f))) for x in s), default=0)
off = lambda x, f: (x - f + STEP / 2) % STEP - STEP / 2
def drift(paths):
    s = stems(paths); f = phase(s); return [off(x, f) for x in s]
def page(groups, hand):
    rows = []; labels = []; row = 1
    for title, words in groups:
        labels.append((row, title)); x = 14
        for w in words:
            d = hand.word(w) if isinstance(w, str) else w; X = [v for p in d["paths"] for v in xy(p)[::2]]; s = stems(d["paths"])
            def put(x):
                o = x - min(X); return o + (-(o + phase(s))) % STEP
            o = put(x)
            if o + max(X) > W - 8 - STEP: row += 2; x = 14; o = put(x)
            rows.append((row, o, d)); x = o + max(X) + 26
        row += 2
    H = ROW * row + 6; n = int(H / ROW) + 1
    h = f'<meta charset=utf-8><body style="margin:0;background:#fff"><svg width={W*2} height={H*2:.0f} viewBox="0 0 {W} {H}" fill=none>'
    h += '<g stroke="#8fa3b5" stroke-width=.5>' + "".join(f'<path d="M{i*STEP:.2f} 0L{i*STEP - H*T:.2f} {H}"/>' for i in range(int((W + H * T) / STEP) + 2)) + "</g>"
    base = lambda r: r * ROW
    for r in range(n + 1):
        y = base(r); h += f'<path d="M0 {y}H{W}" stroke="#5b87b5" stroke-width=.8 /><path d="M0 {y-30}H{W}" stroke="#5b87b5" stroke-width=.6 stroke-dasharray="4 2.5"/><path d="M0 {y+7.6}H{W}" stroke="#9db7d1" stroke-width=.5 stroke-dasharray="1.5 2"/>'
    for r, t in labels: h += f'<text x=6 y={base(r)-61} font-size=8 font-family=sans-serif fill="#333" stroke="#fff" stroke-width=3 paint-order=stroke>{t}</text>'
    for r, o, d in rows:
        # косая i проходит через базу строки r в точке i*STEP - y*T: сдвиг строки
        k = (-(base(r) * T)) % STEP; h += f'<g transform="translate({o + k:.3f},{base(r)})" stroke="#16306e" stroke-width=1.9 stroke-linecap=round stroke-linejoin=round>' + "".join(f'<path d="{p}"/>' for p in d["paths"]) + "".join(f'<path d="M{x} {y}h.01" stroke-width=3.6 />' for x, y in d["dots"]) + "</g>"
    return h + "</svg>"
if __name__ == "__main__":
    H = Hand(); g = [(a.split("=")[0], a.split("=")[1].split(",")) for a in sys.argv[2:]]
    open(sys.argv[1], "w").write(page(g, H))
    each = {w: drift(H.word(w)["paths"]) for _, ws in g for w in ws}
    for w, d in each.items(): print(w, [round(v, 1) for v in d])
    flat = lambda ds: [abs(v) for d in ds for v in d if abs(v) < 6]
    print("средний уход палочки от косой (без средней палочки ж): слова Codex %.1f, этот лист %.1f" % (st.mean(flat(drift(r["p"]) for r in WORDS)), st.mean(flat(each.values()))))
