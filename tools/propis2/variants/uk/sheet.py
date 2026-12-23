#!/usr/bin/env python3
"""Лист в разлиновке прописи Федієнко, все размеры измерены по сканам (docs/propis2-uk.md, «Разлиновка»).
Слова стоят в каждой строке, как в прописи, и так, чтобы на косые легло больше палочек. python3 sheet.py out.html 'слово,слово' ; печатает уход палочек от косых."""
import math, statistics as st, sys
from hand import FORMS, WORDS, Hand, cubics, xy
T, W = math.tan(math.radians(25)), 760
# единица = единица букв (строчная 30); в скане 1 единица = 2 px
ROW, XLINE, UNDER, STEP = 70, -31.1, 7.75, 19.25  # шаг строк; пунктир строчных; пунктир под базой; шаг косых (редкие косые = каждая шестая)
SOLID, DASH, SLANT, SIXTH = 2, 1.5, 1.2, 1.6      # толщины: база; оба пунктира; косые; каждая шестая косая
LONG, SHORT = "6.5 3.5", "3.25 3.75"             # штрих и пробел: пунктир строчных; пунктир под базой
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
def page(words, hand):
    rows = []; row = 1; x = 14
    for w in words:
        d = hand.word(w); X = [v for p in d["paths"] for v in xy(p)[::2]]; f = phase(stems(d["paths"]))
        def put(x, r): return (o := x - min(X)) + (-(o + f + r * ROW * T)) % STEP
        o = put(x, row)
        if o + max(X) > W - 8: row += 1; o = put(14, row)
        rows.append((row, o, d)); x = o + max(X) + 30
    H = ROW * (row + 1); line = lambda y, w, d="": f'<path d="M0 {y}H{W}" stroke-width="{w}"' + (f' stroke-dasharray="{d}"' if d else "") + "/>"
    h = f'<meta charset=utf-8><body style="margin:0;background:#fff"><svg width={W*2} height={H*2:.0f} viewBox="0 0 {W} {H}" fill=none style="display:block"><g stroke="#000">'
    h += "".join(f'<path d="M{i*STEP:.2f} 0L{i*STEP - H*T:.2f} {H}" stroke-width="{SLANT if i % 6 else SIXTH}"/>' for i in range(int((W + H * T) / STEP) + 2))
    for r in range(row + 2): h += line(r * ROW, SOLID) + line(r * ROW + XLINE, DASH, LONG) + line(r * ROW + UNDER, DASH, SHORT)
    h += '</g><g stroke="#1238b0" stroke-width=3 stroke-linecap=round stroke-linejoin=round>'
    for r, o, d in rows:
        h += f'<g transform="translate({o:.3f},{r*ROW})">' + "".join(f'<path d="{p}"/>' for p in d["paths"]) + "".join(f'<path d="M{x} {y}h.01" stroke-width=4.6 />' for x, y in d["dots"]) + "</g>"
    return h + "</g></svg>"
if __name__ == "__main__":
    H = Hand(); g = sys.argv[2].split(",")
    open(sys.argv[1], "w").write(page(g, H))
    each = {w: drift(H.word(w)["paths"]) for w in g}
    for w, d in each.items(): print(w, [round(v, 1) for v in d])
    flat = lambda ds: [abs(v) for d in ds for v in d if abs(v) < 6]
    print("средний уход палочки от косой (без средней палочки ж): слова Codex %.1f, этот лист %.1f" % (st.mean(flat(drift(r["p"]) for r in WORDS)), st.mean(flat(each.values()))))
