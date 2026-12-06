"""Bundesland-Ebene: mapshaper-Ausgabe (Länder mit SN_L, AREA) + de-kreise.json -> docs/data/de-laender.json.

Umriss, Maske und Staatsgrenze werden aus dem Kreis-Datensatz übernommen, damit beide Ebenen gleich aussehen.
"""
import json, sys, os
from innerpoint import inner_point   # Punkt im Gebiet (Schwerpunkt liegt bei Gebieten mit Loch außerhalb)
laender, kreise_ds, out = sys.argv[1:4]
L = json.load(open(laender)); K = json.load(open(kreise_ds))
NAMES = {"01":"Schleswig-Holstein","02":"Hamburg","03":"Niedersachsen","04":"Bremen","05":"Nordrhein-Westfalen",
 "06":"Hessen","07":"Rheinland-Pfalz","08":"Baden-Württemberg","09":"Bayern","10":"Saarland","11":"Berlin",
 "12":"Brandenburg","13":"Mecklenburg-Vorpommern","14":"Sachsen","15":"Sachsen-Anhalt","16":"Thüringen"}
STADTSTAAT = {"02", "04", "11"}
def polys(g): return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
def centroid(g):
    best = None
    for p in polys(g):
        r = p[0]; a = cx = cy = 0
        for (x0, y0), (x1, y1) in zip(r, r[1:]):
            cr = x0 * y1 - x1 * y0; a += cr; cx += (x0 + x1) * cr; cy += (y0 + y1) * cr
        if a == 0: continue
        c = (cx / (3 * a), cy / (3 * a), abs(a))
        if best is None or c[2] > best[2]: best = c
    return [round(best[0], 5), round(best[1], 5)]
regions, feats = [], []
for f in sorted(L["features"], key=lambda f: f["properties"]["SN_L"]):
    p = f["properties"]; sn = p["SN_L"]; g = f["geometry"]
    cs = [c for poly in polys(g) for r in poly for c in r]
    xs = [c[0] for c in cs]; ys = [c[1] for c in cs]
    regions.append({"id": sn, "name": NAMES[sn], "type": "Stadtstaat" if sn in STADTSTAAT else "Flächenland",
                    "group": "", "area": round(p["AREA"] / 1e6, 1), "c": inner_point(g, centroid(g)),
                    "bbox": [round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)]})
    feats.append({"type": "Feature", "properties": {"id": sn}, "geometry": g})
data = {"id": "de-laender", "title": "Deutschland: Bundesländer",
        "attribution": "Landesgrenzen: © GeoBasis-DE / BKG (2020), dl-de/by-2-0, vereinfacht",
        "bounds": K["bounds"], "outline": K["outline"], "mask": K["mask"], "border": K["border"],
        "dotMax": 1000,   # Stadtstaaten bekommen bei kleinem Maßstab einen Klickpunkt
        "merge": [], "regions": regions,
        "kreise": {"type": "FeatureCollection", "features": feats},
        "laender": {"type": "FeatureCollection", "features": []}}
json.dump(data, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(regions), "Bundesländer")
