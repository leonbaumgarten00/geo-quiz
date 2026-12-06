"""Punkt im Inneren eines Gebiets für Klickpunkt und Eingabefeld.

Der Schwerpunkt des Außenrings liegt bei Gebieten mit Loch (Landkreis um eine kreisfreie Stadt, z. B. Bamberg;
Brandenburg um Berlin) oder bei stark gebogenen Formen außerhalb des Gebiets. Dann wird stattdessen der
Pole of Inaccessibility genommen (Algorithmus „polylabel“ von Mapbox): der Punkt mit dem größten Abstand
zum Rand, im größten Teilpolygon. Abstände in lokal entzerrten Koordinaten (Länge · cos Breite).
Nur Standardbibliothek, damit alle Bauskripte es ohne weitere Pakete nutzen können.
"""
import heapq, math


def _polys(g):
    return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]


def _in_ring(x, y, ring):
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def contains(g, pt):
    x, y = pt[0], pt[1]
    return any(_in_ring(x, y, [tuple(p[:2]) for p in poly[0]]) and
               not any(_in_ring(x, y, [tuple(p[:2]) for p in h]) for h in poly[1:]) for poly in _polys(g))


def _seg_dist2(px, py, a, b):
    x, y = a; dx, dy = b[0] - x, b[1] - y
    if dx or dy:
        t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy)
        if t > 1: x, y = b
        elif t > 0: x += dx * t; y += dy * t
    return (px - x) ** 2 + (py - y) ** 2


def _signed_dist(x, y, rings):   # > 0 innen, < 0 außen
    inside, best = False, math.inf
    for r in rings:
        for a, b in zip(r, r[1:] + r[:1]):
            if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
                inside = not inside
            best = min(best, _seg_dist2(x, y, a, b))
    return (1 if inside else -1) * math.sqrt(best)


def _area(r):
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]))) / 2


def polylabel(g, precision=0.002):
    """Pole of Inaccessibility des größten Teilpolygons (mit Löchern) als [lng, lat]."""
    poly = max(_polys(g), key=lambda p: _area([tuple(q[:2]) for q in p[0]]))
    lat0 = sum(p[1] for p in poly[0]) / len(poly[0]); k = math.cos(math.radians(lat0))
    rings = [[(p[0] * k, p[1]) for p in r] for r in poly]
    xs = [p[0] for p in rings[0]]; ys = [p[1] for p in rings[0]]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    size = min(x1 - x0, y1 - y0)
    if size == 0: return [round(x0 / k, 5), round(y0, 5)]
    cells, h, x = [], size / 2, x0
    cell = lambda cx, cy, hh: (lambda d: (-(d + hh * math.sqrt(2)), d, cx, cy, hh))(_signed_dist(cx, cy, rings))
    while x < x1:
        y = y0
        while y < y1:
            heapq.heappush(cells, cell(x + h, y + h, h)); y += size
        x += size
    # Startwert: Schwerpunkt des Außenrings
    a = cx = cy = 0
    r = rings[0]
    for (px0, py0), (px1, py1) in zip(r, r[1:] + r[:1]):
        cr = px0 * py1 - px1 * py0; a += cr; cx += (px0 + px1) * cr; cy += (py0 + py1) * cr
    best = cell(cx / (3 * a), cy / (3 * a), 0) if a else cell(x0, y0, 0)
    prec = precision * max(x1 - x0, y1 - y0)
    while cells:
        c = heapq.heappop(cells)
        if c[1] > best[1]: best = c
        if -c[0] - best[1] <= prec: continue
        hh = c[4] / 2
        for dx in (-hh, hh):
            for dy in (-hh, hh):
                heapq.heappush(cells, cell(c[2] + dx, c[3] + dy, hh))
    return [round(best[2] / k, 5), round(best[3], 5)]


def inner_point(g, c):
    """Schwerpunkt c behalten, wenn er im Gebiet liegt, sonst Pole of Inaccessibility."""
    return c if contains(g, c) else polylabel(g)
