"""Bereitet die Rohdaten für Brasilien, Argentinien, Peru, USA und Kanada auf (vor mapshaper).

Brasilien: IBGE-Gemeinden (geoBoundaries BRA ADM2, 5570) bekommen über den Gemeindesitz (municipios.csv,
  github.com/kelvins/municipios-brasileiros, MIT) Bundesstaat und Vorwahl (DDD). Daraus entstehen Bundesstaaten und DDD-Bereiche.
Argentinien: IGN-Departamentos (geoBoundaries ARG ADM2) -> Provinz per Natural Earth admin-1, ohne Falklandinseln,
  Südgeorgien und Antarktis.
Peru: IGN-Provinzen (geoBoundaries PER ADM2) -> Region per geoBoundaries PER ADM1 (Lima Metropolitana und Callao eigenständig).
USA: Census TIGER (geoBoundaries USA ADM1), 50 Staaten und DC. Kanada: StatCan 2023 (geoBoundaries CAN ADM1).

Aufruf: python3 prep_americas.py <rohdaten-ordner> <ausgabe-ordner>
"""
import csv, json, sys, collections, unicodedata
from shapely.geometry import shape, mapping, Point, box
from shapely.strtree import STRtree

RAW, OUT = sys.argv[1:3]
load = lambda f: json.load(open(f"{RAW}/{f}", encoding="utf-8"))
dump = lambda feats, f: json.dump({"type": "FeatureCollection", "features": feats}, open(f"{OUT}/{f}", "w"), ensure_ascii=False)
fold = lambda s: unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()

def assign(features, parents, name):
    """Gibt je Feature den Elternteil (über name(parent)) zurück, in dem sein innerer Punkt liegt, sonst den nächsten."""
    pg = [shape(p["geometry"]) for p in parents]; tree = STRtree(pg)
    for f in features:
        pt = shape(f["geometry"]).representative_point()
        hits = [i for i in tree.query(pt) if pg[i].contains(pt)]
        yield f, name(parents[hits[0] if hits else tree.nearest(pt)])

# ---------------- Brasilien ----------------
UF = {11: ("Rondônia", "Norte"), 12: ("Acre", "Norte"), 13: ("Amazonas", "Norte"), 14: ("Roraima", "Norte"),
      15: ("Pará", "Norte"), 16: ("Amapá", "Norte"), 17: ("Tocantins", "Norte"), 21: ("Maranhão", "Nordeste"),
      22: ("Piauí", "Nordeste"), 23: ("Ceará", "Nordeste"), 24: ("Rio Grande do Norte", "Nordeste"), 25: ("Paraíba", "Nordeste"),
      26: ("Pernambuco", "Nordeste"), 27: ("Alagoas", "Nordeste"), 28: ("Sergipe", "Nordeste"), 29: ("Bahia", "Nordeste"),
      31: ("Minas Gerais", "Sudeste"), 32: ("Espírito Santo", "Sudeste"), 33: ("Rio de Janeiro", "Sudeste"), 35: ("São Paulo", "Sudeste"),
      41: ("Paraná", "Sul"), 42: ("Santa Catarina", "Sul"), 43: ("Rio Grande do Sul", "Sul"),
      50: ("Mato Grosso do Sul", "Centro-Oeste"), 51: ("Mato Grosso", "Centro-Oeste"), 52: ("Goiás", "Centro-Oeste"), 53: ("Distrito Federal", "Centro-Oeste")}
seats = list(csv.DictReader(open(f"{RAW}/municipios.csv", encoding="utf-8")))
mun = load("geoBoundaries-BRA-ADM2_simplified.geojson")["features"]
mg = [shape(f["geometry"]) for f in mun]; tree = STRtree(mg)
by_name = collections.defaultdict(list)
for i, f in enumerate(mun): by_name[fold(f["properties"]["shapeName"])].append(i)
got = {}
for s in seats:   # Gemeindesitz -> Gemeindefläche (gleichnamige zuerst, sonst die, in der der Punkt liegt)
    pt = Point(float(s["longitude"]), float(s["latitude"]))
    cand = [i for i in by_name.get(fold(s["nome"]), []) if mg[i].distance(pt) < 0.05] or \
           [i for i in tree.query(pt) if mg[i].contains(pt)] or [tree.nearest(pt)]
    got.setdefault(cand[0], s)
missing = [i for i in range(len(mun)) if i not in got]
for i in missing:   # Gemeinden ohne Treffer: Werte der Nachbargemeinde mit dem längsten gemeinsamen Rand
    nb = [j for j in tree.query(mg[i].buffer(0.001)) if j in got and j != i]
    j = max(nb, key=lambda j: mg[i].buffer(0.001).intersection(mg[j]).area) if nb else tree.nearest(mg[i].centroid)
    got[i] = got[j]
out = []
for i, f in enumerate(mun):
    s = got[i]; st, reg = UF[int(s["codigo_uf"])]
    out.append({"type": "Feature", "geometry": f["geometry"], "properties": {"state": st, "region": reg, "ddd": s["ddd"]}})
# Gruppe eines DDD-Bereichs: der Staat mit den meisten Gemeinden (61, 42, 47, 49 reichen über eine Staatsgrenze)
maj = collections.defaultdict(collections.Counter)
for f in out: maj[f["properties"]["ddd"]][f["properties"]["state"]] += 1
for f in out: p = f["properties"]; p["dddstate"] = maj[p["ddd"]].most_common(1)[0][0]; p["key"] = p["ddd"] + "|" + p["state"]
ddd_states = collections.defaultdict(set)
for f in out: ddd_states[f["properties"]["ddd"]].add(f["properties"]["state"])
print("Brasilien:", len(out), "Gemeinden,", len(missing), "ohne eigenen Sitz,", len({f["properties"]["state"] for f in out}), "Staaten,",
      len(ddd_states), "DDD;", "über Staatsgrenzen:", {d: s for d, s in ddd_states.items() if len(s) > 1})
assert len(ddd_states) == 67
dump(out, "bra-mun.geojson")

# ---------------- Argentinien ----------------
ARG_REG = {"Noroeste (NOA)": ["Jujuy", "Salta", "Tucumán", "Catamarca", "Santiago del Estero", "La Rioja"],
           "Noreste (NEA)": ["Misiones", "Corrientes", "Chaco", "Formosa"],
           "Cuyo": ["Mendoza", "San Juan", "San Luis"],
           "Pampeana": ["Ciudad Autónoma de Buenos Aires", "Buenos Aires", "Córdoba", "Santa Fe", "Entre Ríos", "La Pampa"],
           "Patagonia": ["Neuquén", "Río Negro", "Chubut", "Santa Cruz", "Tierra del Fuego"]}
REG_OF = {p: r for r, ps in ARG_REG.items() for p in ps}
ne1 = [f for f in load("ne10a1.geojson")["features"] if f["properties"]["adm0_a3"] == "ARG"]
flk = [shape(f["geometry"]) for f in load("ne_50m_admin_0_countries.geojson")["features"] if f["properties"]["ADM0_A3"] in ("FLK", "SGS")]
keep = box(-74, -55.2, -53, -21)   # Festland und Feuerland, ohne Antarktis und Südatlantik-Inseln
out = []
for f, p in assign(load("geoBoundaries-ARG-ADM2_simplified.geojson")["features"], ne1, lambda p: p["properties"]["name"]):
    p = {"Ciudad de Buenos Aires": "Ciudad Autónoma de Buenos Aires"}.get(p, p)
    g = shape(f["geometry"]).buffer(0).intersection(keep)
    for x in flk: g = g.difference(x.buffer(0.05))
    if g.is_empty or g.area < 1e-6: continue
    out.append({"type": "Feature", "geometry": mapping(g), "properties": {"prov": p, "region": REG_OF[p]}})
assert len({f["properties"]["prov"] for f in out}) == 24
print("Argentinien:", len(out), "Departamentos in 24 Provinzen")
dump(out, "arg-dep.geojson")

# ---------------- Peru ----------------
PER_NAME = {"El Callao": "Callao", "Municipalidad Metropolitana de Lima": "Lima Metropolitana"}
def per_dep(f, p):   # Lima Metropolitana und Callao sind je genau eine IGN-Provinz; das grobe ADM1 trifft sie nicht sauber
    n = fold(f["properties"]["shapeName"])
    if n in ("callao", "prov. const. del callao"): return "Callao"
    if n == "lima": return "Lima Metropolitana"
    p = PER_NAME.get(p, p)
    return "Lima" if p in ("Lima Metropolitana", "Callao") else p
out = [{"type": "Feature", "geometry": f["geometry"], "properties": {"dep": per_dep(f, p)}}
       for f, p in assign(load("geoBoundaries-PER-ADM2_simplified.geojson")["features"],
                          load("geoBoundaries-PER-ADM1_simplified.geojson")["features"], lambda p: p["properties"]["shapeName"])]
cnt = collections.Counter(f["properties"]["dep"] for f in out)
assert len(cnt) == 26 and cnt["Lima Metropolitana"] == 1 and cnt["Callao"] == 1, cnt
print("Peru:", len(out), "Provinzen in", len(cnt), "Regionen")
dump(out, "per-prov.geojson")

# ---------------- USA ----------------
US_REG = {"Northeast": "Connecticut Maine Massachusetts New_Hampshire Rhode_Island Vermont New_Jersey New_York Pennsylvania",
          "Midwest": "Illinois Indiana Michigan Ohio Wisconsin Iowa Kansas Minnesota Missouri Nebraska North_Dakota South_Dakota",
          "South": "Delaware Florida Georgia Maryland North_Carolina South_Carolina Virginia District_of_Columbia West_Virginia "
                   "Alabama Kentucky Mississippi Tennessee Arkansas Louisiana Oklahoma Texas",
          "West": "Arizona Colorado Idaho Montana Nevada New_Mexico Utah Wyoming Alaska California Hawaii Oregon Washington"}
US_OF = {s.replace("_", " "): r for r, ss in US_REG.items() for s in ss.split()}
out = []
for f in load("geoBoundaries-USA-ADM1_simplified.geojson")["features"]:
    n = f["properties"]["shapeName"]
    if n not in US_OF: continue   # Außengebiete (Puerto Rico, Guam …) nicht
    g = shape(f["geometry"])
    if n == "Alaska": g = g.intersection(box(-180, 50, -129, 72))   # Aleuten jenseits der Datumsgrenze abschneiden
    out.append({"type": "Feature", "geometry": mapping(g), "properties": {"name": n, "region": US_OF[n]}})
assert len(out) == 51
dump(out, "usa.geojson")

# ---------------- Kanada ----------------
CA_REG = {"Atlantic Canada": ["Newfoundland and Labrador", "Nova Scotia", "New Brunswick", "Prince Edward Island"],
          "Central Canada": ["Quebec", "Ontario"], "Prairies": ["Manitoba", "Saskatchewan", "Alberta"],
          "West Coast": ["British Columbia"], "Northern Canada": ["Yukon", "Northwest Territories", "Nunavut"]}
CA_OF = {p: r for r, ps in CA_REG.items() for p in ps}
out = [{"type": "Feature", "geometry": f["geometry"], "properties": {"name": f["properties"]["shapeName"], "region": CA_OF[f["properties"]["shapeName"]]}}
       for f in load("geoBoundaries-CAN-ADM1_simplified.geojson")["features"]]
assert len(out) == 13
dump(out, "can.geojson")
print("USA 51, Kanada 13")

# ---------------- Mexiko ----------------
MX = {"Distrito Federal": "Ciudad de México", "Coahuila de Zaragoza": "Coahuila", "Mexico": "México",
      "Michoacan de Ocampo": "Michoacán", "Nuevo Leon": "Nuevo León", "Queretaro de Arteaga": "Querétaro",
      "San Luis Potosi": "San Luis Potosí", "Veracruz de Ignacio de la Llave": "Veracruz", "Yucatan": "Yucatán"}
out = [{"type": "Feature", "geometry": f["geometry"], "properties": {"name": MX.get(f["properties"]["shapeName"], f["properties"]["shapeName"])}}
       for f in load("geoBoundaries-MEX-ADM1_simplified.geojson")["features"]]
assert len(out) == 32
dump(out, "mex.geojson")
print("Mexiko 32")
