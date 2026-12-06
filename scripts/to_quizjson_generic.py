"""mapshaper-Ausgabe (WGS84) -> Quiz-Datensatz, für beliebige Länder (Format wie to_quizjson.py).

Aufruf: to_quizjson_generic.py regions.json groups.json outline.json mask.json border.json out.json meta.json
regions.json: Features mit properties id, name, type, group, AREA (m²).
meta.json: {id, title, attribution, dotMax?, merge?: {city: <type>, county: <type>, prefix: <Namensvorsatz der Stadt>,
            countyPrefix: <Vorsatz für den Landkreis bei Namensgleichheit>}}
"""
import json, sys, collections, os
from innerpoint import inner_point   # Punkt im Gebiet (Schwerpunkt liegt bei Gebieten mit Loch außerhalb)
regions_f, groups_f, outline_f, mask_f, border_f, out, meta_f = sys.argv[1:8]
meta = json.load(open(meta_f))
R = json.load(open(regions_f))["features"]
def geom(fn, keep_all=False):
    g = json.load(open(fn))
    gs = [f["geometry"] for f in g["features"]] if g["type"] == "FeatureCollection" else g.get("geometries", [g])
    if not keep_all: return gs[0]
    return {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {}, "geometry": x} for x in gs if x]}
def polys(g): return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
def rings(g): return [r for p in polys(g) for r in p]
def centroid(g):   # Schwerpunkt des größten Teilpolygons
    best = None
    for p in polys(g):
        r = p[0]; a = cx = cy = 0
        for (x0, y0), (x1, y1) in zip(r, r[1:]):
            cr = x0 * y1 - x1 * y0; a += cr; cx += (x0 + x1) * cr; cy += (y0 + y1) * cr
        if a == 0: continue
        c = (cx / (3 * a), cy / (3 * a), abs(a))
        if best is None or c[2] > best[2]: best = c
    return [round(best[0], 5), round(best[1], 5)]

R = [f for f in R if f["geometry"]]
P = {f["properties"]["id"]: f["properties"] for f in R}
merge = []
mm = meta.get("merge")
if mm:   # Stadt grenzt an gleichnamigen Landkreis (gemeinsame Stützpunkte nach snap)
    pts = collections.defaultdict(set)
    for f in R:
        for r in rings(f["geometry"]):
            for c in r: pts[(round(c[0], 4), round(c[1], 4))].add(f["properties"]["id"])
    adj = collections.defaultdict(set)
    for s in pts.values():
        for a in s: adj[a] |= s - {a}
    base = lambda p: p["name"].removeprefix(mm["prefix"]) if p["type"] == mm["city"] else p["name"]
    cities = {base(p) for p in P.values() if p["type"] == mm["city"]}
    for p in P.values():   # gleichnamige Landkreise kenntlich machen
        if p["type"] == mm["county"] and p["name"] in cities: p["name"] = mm["countyPrefix"] + p["name"]
    merge = [{"city": a, "county": b, "name": base(P[a])} for a in sorted(P) if P[a]["type"] == mm["city"]
             for b in sorted(adj[a]) if P[b]["type"] == mm["county"] and P[b]["name"] == mm["countyPrefix"] + base(P[a])]

regions, feats = [], []
for f in sorted(R, key=lambda f: (f["properties"]["group"], f["properties"]["name"])):
    p = f["properties"]
    xs = [c[0] for r in rings(f["geometry"]) for c in r]; ys = [c[1] for r in rings(f["geometry"]) for c in r]
    regions.append({"id": p["id"], "name": p["name"], "type": p["type"], "group": p["group"],
                    "area": round(p["AREA"] / 1e6, 1), "c": inner_point(f["geometry"], centroid(f["geometry"])),
                    "bbox": [round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)]})
    if p.get("island"): regions[-1]["sup"] = p["island"]   # Obergruppe (z. B. Inselgruppe) als zweiter Filter
    if p.get("alt"): regions[-1]["alt"] = p["alt"].split("|")   # weitere richtige Eingaben (Kürzel, Vorwahl ohne 0)
    feats.append({"type": "Feature", "properties": {"id": p["id"]}, "geometry": f["geometry"]})
assert len({r["name"] for r in regions}) == len(regions), "doppelte Namen"
xs = [b for r in regions for b in (r["bbox"][0], r["bbox"][2])]; ys = [b for r in regions for b in (r["bbox"][1], r["bbox"][3])]
data = {"id": meta["id"], "title": meta["title"], "attribution": meta["attribution"],
        "bounds": [min(xs), min(ys), max(xs), max(ys)],
        "outline": geom(outline_f), "mask": geom(mask_f, True), "border": geom(border_f),
        "merge": merge, "regions": regions,
        "kreise": {"type": "FeatureCollection", "features": feats},
        "laender": geom(groups_f, True) if groups_f != "-" else {"type": "FeatureCollection", "features": []}}
if "dotMax" in meta: data["dotMax"] = meta["dotMax"]
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
json.dump(data, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
print(meta["id"], len(regions), "Gebiete,", len(merge), "Paare:", ", ".join(m["name"] for m in merge))
