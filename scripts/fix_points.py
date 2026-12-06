"""Korrigiert in vorhandenen Datensätzen (docs/data/*.json) die Punkte c, die außerhalb ihres Gebiets liegen.
Neu gebaute Datensätze bekommen den Innenpunkt schon von den Bauskripten (innerpoint.inner_point).
Aufruf: python3 scripts/fix_points.py"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from innerpoint import inner_point
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs"))
for meta in json.load(open("data/datasets.json")):
    d = json.load(open(meta["file"], encoding="utf-8"))
    geo = {f["properties"]["id"]: f["geometry"] for f in d["kreise"]["features"]}
    fixed = []
    for r in d["regions"]:
        c = inner_point(geo[r["id"]], r["c"])
        if c != r["c"]: r["c"] = c; fixed.append(r["name"])
    if fixed:
        json.dump(d, open(meta["file"], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f'{meta["id"]}: {len(fixed)} Punkte korrigiert {fixed}')
