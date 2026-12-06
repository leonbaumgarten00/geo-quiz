"""mapshaper-Ausgabe (WGS84) -> Quiz-Datensatz für die App.

Format: {id,title,attribution,bounds,outline,mask,border,merge:[{city,county,name}],
         regions:[{id,name,type,group,area,c:[lon,lat],bbox:[w,s,e,n]}],
         kreise: FeatureCollection (properties.id), laender: FeatureCollection}
"""
import json, sys, re, collections, os
from innerpoint import inner_point   # Punkt im Gebiet (Schwerpunkt liegt bei Gebieten mit Loch außerhalb)
kreise, laender, outline, mask, border, out = sys.argv[1:7]
K = json.load(open(kreise)); L = json.load(open(laender))
def geom(fn, keep_all=False):
    g = json.load(open(fn))
    gs = [f["geometry"] for f in g["features"]] if g["type"] == "FeatureCollection" else g.get("geometries", [g])
    if not keep_all: return gs[0]
    return {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {}, "geometry": x} for x in gs if x]}
LAENDER = {"01":"Schleswig-Holstein","02":"Hamburg","03":"Niedersachsen","04":"Bremen","05":"Nordrhein-Westfalen",
 "06":"Hessen","07":"Rheinland-Pfalz","08":"Baden-Württemberg","09":"Bayern","10":"Saarland","11":"Berlin",
 "12":"Brandenburg","13":"Mecklenburg-Vorpommern","14":"Sachsen","15":"Sachsen-Anhalt","16":"Thüringen"}
STADT = {"Kreisfreie Stadt", "Stadtkreis"}
def polys(g): return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
def rings(g): return [r for p in polys(g) for r in p]

def centroid(g):   # Schwerpunkt des größten Teilpolygons (Punkt für kleine Gebiete)
    best = None
    for p in polys(g):
        r = p[0]; a = cx = cy = 0
        for (x0, y0), (x1, y1) in zip(r, r[1:]):
            cr = x0 * y1 - x1 * y0; a += cr; cx += (x0 + x1) * cr; cy += (y0 + y1) * cr
        if a == 0: continue
        c = (cx / (3 * a), cy / (3 * a), abs(a))
        if best is None or c[2] > best[2]: best = c
    return [round(best[0], 5), round(best[1], 5)]

names = collections.Counter(f["properties"]["GEN"] for f in K["features"])
regions, feats = [], []
for f in sorted(K["features"], key=lambda f: f["properties"]["AGS"]):
    p = f["properties"]; name = p["GEN"]
    if names[name] > 1: name += " (Stadt)" if p["BEZ"] in STADT else " (Landkreis)"
    xs = [c[0] for r in rings(f["geometry"]) for c in r]; ys = [c[1] for r in rings(f["geometry"]) for c in r]
    regions.append({"id": p["AGS"], "name": name, "type": p["BEZ"], "group": LAENDER[p["SN_L"]],
                    "area": round(p["AREA"] / 1e6, 1), "c": inner_point(f["geometry"], centroid(f["geometry"])),
                    "bbox": [round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)]})
    feats.append({"type": "Feature", "properties": {"id": p["AGS"]}, "geometry": f["geometry"]})

# Kreisfreie Städte, die an einen gleichnamigen Landkreis grenzen (gemeinsame Stützpunkte nach snap)
pts = collections.defaultdict(set)
for f in K["features"]:
    for r in rings(f["geometry"]):
        for c in r: pts[(round(c[0], 5), round(c[1], 5))].add(f["properties"]["AGS"])
adj = collections.defaultdict(set)
for s in pts.values():
    for a in s: adj[a] |= s - {a}
P = {f["properties"]["AGS"]: f["properties"] for f in K["features"]}
base = lambda n: re.sub(r"\s+am Main$", "", re.sub(r"\s*\(.*?\)", "", n)).strip()
merge = [{"city": a, "county": b, "name": base(P[a]["GEN"])} for a in sorted(P) if P[a]["BEZ"] in STADT
         for b in sorted(adj[a]) if P[b]["BEZ"] not in STADT and base(P[b]["GEN"]) == base(P[a]["GEN"])]
for m in merge:
    for r in regions:
        if r["id"] == m["county"] and "(" not in r["name"]: r["name"] += " (Landkreis)"

xs = [b for r in regions for b in (r["bbox"][0], r["bbox"][2])]; ys = [b for r in regions for b in (r["bbox"][1], r["bbox"][3])]
data = {"id": "de-kreise", "title": "Deutschland: Landkreise und kreisfreie Städte",
        "attribution": "Kreisgrenzen: © GeoBasis-DE / BKG (2020), dl-de/by-2-0, vereinfacht",
        "bounds": [min(xs), min(ys), max(xs), max(ys)],
        "outline": geom(outline),   # vereinfachter Umriss: Ortsnamen nur innerhalb anzeigen
        "mask": geom(mask, True),
        "border": geom(border),     # Staatsgrenze (dick gezeichnet)         # Nachbarländer, die grau überdeckt werden
        "merge": merge, "regions": regions,
        "kreise": {"type": "FeatureCollection", "features": feats},
        "laender": {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {}, "geometry": f["geometry"]} for f in L["features"]]}}
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
json.dump(data, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(regions), "Gebiete,", len(merge), "Paare:", ", ".join(m["name"] for m in merge))
