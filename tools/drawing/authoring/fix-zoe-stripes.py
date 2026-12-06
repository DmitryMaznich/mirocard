"""Repair Zoe's face stripes, using the existing head/eye/mouth curves.

The visible stripe boundaries stop at the eyes and mouth. Colour masks share
those same cutouts, and their lower ends follow the head rather than floating
inside the chin. Running this script twice produces exactly the same lesson.
"""
import json
import math
import re
from pathlib import Path
from geometry import Path as CurvePath, at, chain, line, section

BASE = Path(__file__).resolve().parents[1]
FILE = BASE/'lessons/peppa_collection_zoe_freddy.json'
lesson = json.loads(FILE.read_text())
steps = lesson['steps']
def find(title):
    return next(step for step in steps if step['title'] == 'Зебра Зои · '+title)

def parse(raw):
    """Absolute SVG M/C/Q/L/Z, into the shared geometry module's 1× units."""
    curves = []
    start = current = None
    for command, body in re.findall(r'([MCQLZ])([^MCQLZ]*)', raw):
        values = [float(value)/2 for value in re.findall(r'-?\d+(?:\.\d+)?', body)]
        points = list(zip(values[::2], values[1::2]))
        if command == 'M':
            current = start = points[0]
        elif command == 'C':
            curves.append((current, *points)); current = points[-1]
        elif command == 'Q':
            control, end = points
            curves.append((current, tuple(current[j]+(control[j]-current[j])*2/3 for j in (0, 1)),
                           tuple(end[j]+(control[j]-end[j])*2/3 for j in (0, 1)), end))
            current = end
        elif command == 'L':
            curves.append(line(current, points[0])); current = points[0]
        elif command == 'Z' and math.dist(current, start) > 1e-8:
            curves.append(line(current, start)); current = start
    return CurvePath(curves)

head = parse(find('Голова целиком')['paths'][0])
eyes = find('Два глазика')['paths']
mouth = find('Улыбка')['paths'][0]
features = [parse(raw) for raw in [*eyes, mouth]]
polygons = [[at(curve, i/100) for curve in feature.cs for i in range(100)] for feature in features]
def inside(point, polygon):
    x, y = point
    result = False
    previous = polygon[-1]
    for current in polygon:
        a, b = previous, current
        if (a[1] > y) != (b[1] > y) and x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:
            result = not result
        previous = current
    return result

def hidden(point):
    return any(inside(point, polygon) for polygon in polygons)

def visible_paths(curves):
    runs = []
    current = []
    for curve in curves:
        boundaries = [0.]
        before = hidden(at(curve, 0))
        for i in range(1, 401):
            t = i/400
            after = hidden(at(curve, t))
            if before != after:
                lo, hi = (i-1)/400, t
                for _ in range(40):
                    mid = (lo+hi)/2
                    if hidden(at(curve, mid)) == before:
                        lo = mid
                    else:
                        hi = mid
                boundaries.append((lo+hi)/2)
            before = after
        boundaries.append(1.)
        for a, b in zip(boundaries, boundaries[1:]):
            if hidden(at(curve, (a+b)/2)):
                if current:
                    runs.append(chain(current)); current = []
            else:
                piece = section(curve, a, b)
                if current and math.dist(current[-1][-1], piece[0]) > 1e-6:
                    runs.append(chain(current)); current = []
                current.append(piece)
    if current:
        runs.append(chain(current))
    return runs

# These targets preserve the existing stripe positions, while extending the
# original left stripe to the real chin and fitting both ends of each band.
def anchor(x, y):
    u = head.nearest((x/2, y/2))
    return u, head.point(u)
a, top1 = anchor(287.56179, 175.65581)
b, bottom1 = anchor(305.5, 428)
first = line(top1, bottom1)
first_mask = chain([first]+head.short_arc(b, a))+' Z'
a, top2_left = anchor(352.71860, 163.73192)
b, bottom2_left = anchor(370, 439)
c, bottom2_right = anchor(410.32, 437)
f, top2_right = anchor(396.98049, 167.05229)
second_left = line(top2_left, bottom2_left)
second_right = line(bottom2_right, top2_right)
second_mask = chain([second_left]+head.short_arc(b, c)+[second_right]+head.short_arc(f, a))+' Z'
black = find('Чёрные полоски')
# The third old mask is the already-correct black ear. Keep it unchanged.
ear = re.findall(r'M[^M]+', black['clip'])[2].strip()
base_mask = ' '.join([first_mask, second_mask, ear])
first_step, second_step = find('Первая полоска'), find('Вторая полоска')
first_step['paths'] = visible_paths([first]); first_step['part'] = 'zoe-stripe-1'
second_step['paths'] = visible_paths([second_left, second_right]); second_step['part'] = 'zoe-stripe-2'
black['d'] = ' '.join([base_mask, *eyes, mouth])
black['clip'] = base_mask
black['part'] = 'zoe-stripes'
lesson['progressRevision'] = 2
FILE.write_text(json.dumps(lesson, ensure_ascii=False, indent=2)+'\n')
print('Repaired Zoe stripe boundaries:', len(first_step['paths']), '+', len(second_step['paths']), 'visible strokes; eyes and mouth excluded from colour')
