"""Bereitet die geoBoundaries-Rohdaten für Indonesien und die Philippinen auf (vor mapshaper).

Indonesien: ADM2 (BPS/OCHA, 514 Kabupaten/Kota + Gewässer) -> Gewässer raus, Namen auf heutigen Stand,
  Provinz per Schwerpunkt aus ADM1 (34 Provinzen), dann die Papua-Neugliederung 2022 (38 Provinzen) per Namensliste.
Philippinen: ADM3 (Gemeinden, PSA/NAMRIA) -> Provinz per Schwerpunkt aus ADM2, dann Maguindanao (2022 geteilt)
  per Gemeindeliste in del Norte/del Sur, NCR-Distrikte -> Metro Manila, unabhängige Städte zur umgebenden Provinz.

Aufruf: python3 prep_id_ph.py <rohdaten-ordner> <ausgabe-ordner>
Ausgabe: id-kab.geojson (id,name,type,group,island), ph-mun.geojson (prov,region)
"""
import json, re, sys, collections
from shapely.geometry import shape, mapping
from shapely.strtree import STRtree

RAW, OUT = sys.argv[1:3]
load = lambda f: json.load(open(f"{RAW}/{f}"))

def assign(features, parents, key):
    """Ordnet jedem Feature den Elternteil zu, in dem sein innerer Punkt liegt (sonst den nächsten)."""
    pg = [shape(p["geometry"]) for p in parents]
    tree = STRtree(pg)
    for f in features:
        pt = shape(f["geometry"]).representative_point()
        hits = [i for i in tree.query(pt) if pg[i].contains(pt)]
        i = hits[0] if hits else tree.nearest(pt)
        f["properties"][key] = parents[i]["properties"]["shapeName"]

# ---------------- Indonesien ----------------
PROV = {  # geoBoundaries-ADM1 (OSM, englisch) -> amtlicher indonesischer Name
 "Aceh": "Aceh", "North Sumatra": "Sumatera Utara", "West Sumatra": "Sumatera Barat", "Riau": "Riau",
 "Riau Islands": "Kepulauan Riau", "Jambi": "Jambi", "South Sumatra": "Sumatera Selatan",
 "Bangka-Belitung Islands": "Kepulauan Bangka Belitung", "Bengkulu": "Bengkulu", "Lampung": "Lampung",
 "Jakarta Special Capital Region": "DKI Jakarta", "Banten": "Banten", "West Java": "Jawa Barat",
 "Central Java": "Jawa Tengah", "Special Region of Yogyakarta": "DI Yogyakarta", "East Java": "Jawa Timur",
 "Bali": "Bali", "West Nusa Tenggara": "Nusa Tenggara Barat", "East Nusa Tenggara": "Nusa Tenggara Timur",
 "West Kalimantan": "Kalimantan Barat", "Central Kalimantan": "Kalimantan Tengah", "South Kalimantan": "Kalimantan Selatan",
 "East Kalimantan": "Kalimantan Timur", "North Kalimantan": "Kalimantan Utara", "North Sulawesi": "Sulawesi Utara",
 "Gorontalo": "Gorontalo", "Central Sulawesi": "Sulawesi Tengah", "West Sulawesi": "Sulawesi Barat",
 "South Sulawesi": "Sulawesi Selatan", "Southeast Sulawesi": "Sulawesi Tenggara", "Maluku": "Maluku",
 "North Maluku": "Maluku Utara", "Papua": "Papua", "West Papua": "Papua Barat"}
# Neue Provinzen 2022 (UU 14, 15, 16 und 29/2022); was nicht genannt ist, bleibt bei Papua bzw. Papua Barat
PAPUA = {
 "Papua Selatan": ["Merauke", "Boven Digoel", "Mappi", "Asmat"],
 "Papua Tengah": ["Nabire", "Puncak Jaya", "Paniai", "Mimika", "Puncak", "Dogiyai", "Intan Jaya", "Deiyai"],
 "Papua Pegunungan": ["Jayawijaya", "Pegunungan Bintang", "Yahukimo", "Tolikara", "Mamberamo Tengah", "Yalimo", "Lanny Jaya", "Nduga"],
 "Papua Barat Daya": ["Sorong", "Kota Sorong", "Sorong Selatan", "Raja Ampat", "Tambrauw", "Maybrat"]}
ISLAND = {"Sumatra": ["Aceh", "Sumatera Utara", "Sumatera Barat", "Riau", "Kepulauan Riau", "Jambi", "Sumatera Selatan",
                      "Kepulauan Bangka Belitung", "Bengkulu", "Lampung"],
          "Jawa": ["DKI Jakarta", "Banten", "Jawa Barat", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur"],
          "Bali & Nusa Tenggara": ["Bali", "Nusa Tenggara Barat", "Nusa Tenggara Timur"],
          "Kalimantan": ["Kalimantan Barat", "Kalimantan Tengah", "Kalimantan Selatan", "Kalimantan Timur", "Kalimantan Utara"],
          "Sulawesi": ["Sulawesi Utara", "Gorontalo", "Sulawesi Tengah", "Sulawesi Barat", "Sulawesi Selatan", "Sulawesi Tenggara"],
          "Maluku": ["Maluku", "Maluku Utara"],
          "Papua": ["Papua", "Papua Barat", "Papua Selatan", "Papua Tengah", "Papua Pegunungan", "Papua Barat Daya"]}
ISLAND_OF = {p: i for i, ps in ISLAND.items() for p in ps}
DROP = {"Danau", "Danau Toba", "Hutan", "Waduk Cirata", "Wadung Kedungombo"}   # Seen/Wald, keine Verwaltungseinheit
RENAME = {  # Datenstand BPS 2020 -> heutige amtliche Schreibweise (Kemendagri)
 "Toba Samosir": "Toba", "Mamuju Utara": "Pasangkayu", "Maluku Tenggara Barat": "Kepulauan Tanimbar",
 "Banyu Asin": "Banyuasin", "Karang Asem": "Karangasem", "Kota Baru": "Kotabaru", "Tulangbawang": "Tulang Bawang",
 "Pangkajene Dan Kepulauan": "Pangkajene dan Kepulauan", "Labuhan Batu": "Labuhanbatu",
 "Labuhan Batu Selatan": "Labuhanbatu Selatan", "Labuhan Batu Utara": "Labuhanbatu Utara", "Gunung Kidul": "Gunungkidul",
 "Batang Hari": "Batanghari", "Toli-Toli": "Tolitoli", "Siau Tagulandang Biaro": "Kepulauan Siau Tagulandang Biaro",
 "Kota Banjar Baru": "Kota Banjarbaru", "Kota Pangkal Pinang": "Kota Pangkalpinang", "Kota Sawah Lunto": "Kota Sawahlunto",
 "Kota Tanjung Pinang": "Kota Tanjungpinang", "Kota Tanjung Balai": "Kota Tanjungbalai",
 "Kota Pematang Siantar": "Kota Pematangsiantar"}
COUNT = {"Aceh": 23, "Sumatera Utara": 33, "Sumatera Barat": 19, "Riau": 12, "Jambi": 11, "Sumatera Selatan": 17,
 "Bengkulu": 10, "Lampung": 15, "Kepulauan Bangka Belitung": 7, "Kepulauan Riau": 7, "DKI Jakarta": 6, "Jawa Barat": 27,
 "Jawa Tengah": 35, "DI Yogyakarta": 5, "Jawa Timur": 38, "Banten": 8, "Bali": 9, "Nusa Tenggara Barat": 10,
 "Nusa Tenggara Timur": 22, "Kalimantan Barat": 14, "Kalimantan Tengah": 14, "Kalimantan Selatan": 13,
 "Kalimantan Timur": 10, "Kalimantan Utara": 5, "Sulawesi Utara": 15, "Sulawesi Tengah": 13, "Sulawesi Selatan": 24,
 "Sulawesi Tenggara": 17, "Gorontalo": 6, "Sulawesi Barat": 6, "Maluku": 11, "Maluku Utara": 10, "Papua": 9,
 "Papua Barat": 7, "Papua Selatan": 4, "Papua Tengah": 8, "Papua Pegunungan": 8, "Papua Barat Daya": 6}

kab = [f for f in load("geoBoundaries-IDN-ADM2_simplified.geojson")["features"] if f["properties"]["shapeName"] not in DROP]
assign(kab, load("geoBoundaries-IDN-ADM1_simplified.geojson")["features"], "adm1")
papua_of = {n: p for p, ns in PAPUA.items() for n in ns}
papua_of["Kepulauan Seribu"] = "DKI Jakarta"   # Inseln vor Jakarta, Schwerpunkt fällt sonst in Banten
slug = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
out = []
for f in kab:
    raw = f["properties"]["shapeName"]; name = RENAME.get(raw, raw)
    prov = papua_of.get(name) or PROV[f["properties"]["adm1"]]
    kota = name.startswith("Kota ")
    out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
        "id": ("kota-" if kota else "kab-") + slug(name.removeprefix("Kota ")), "name": name,
        "type": "Kota" if kota else "Kabupaten", "group": prov, "island": ISLAND_OF[prov]}})
cnt = collections.Counter(f["properties"]["group"] for f in out)
bad = {p: (cnt[p], n) for p, n in COUNT.items() if cnt[p] != n}
assert not bad and len(out) == 514, bad
assert len({f["properties"]["id"] for f in out}) == 514
json.dump({"type": "FeatureCollection", "features": out}, open(f"{OUT}/id-kab.geojson", "w"))
print("Indonesien:", len(out), "Kabupaten/Kota in", len(cnt), "Provinzen")

# ---------------- Philippinen ----------------
REGION = {
 "Cordillera Administrative Region (CAR)": ["Abra", "Apayao", "Benguet", "Ifugao", "Kalinga", "Mountain Province"],
 "Ilocos Region": ["Ilocos Norte", "Ilocos Sur", "La Union", "Pangasinan"],
 "Cagayan Valley": ["Batanes", "Cagayan", "Isabela", "Nueva Vizcaya", "Quirino"],
 "Central Luzon": ["Aurora", "Bataan", "Bulacan", "Nueva Ecija", "Pampanga", "Tarlac", "Zambales"],
 "National Capital Region (NCR)": ["Metro Manila"],
 "Calabarzon": ["Batangas", "Cavite", "Laguna", "Quezon", "Rizal"],
 "Mimaropa": ["Marinduque", "Occidental Mindoro", "Oriental Mindoro", "Palawan", "Romblon"],
 "Bicol Region": ["Albay", "Camarines Norte", "Camarines Sur", "Catanduanes", "Masbate", "Sorsogon"],
 "Western Visayas": ["Aklan", "Antique", "Capiz", "Guimaras", "Iloilo"],
 "Negros Island Region": ["Negros Occidental", "Negros Oriental", "Siquijor"],   # seit 2024 (RA 12000)
 "Central Visayas": ["Bohol", "Cebu"],
 "Eastern Visayas": ["Biliran", "Eastern Samar", "Leyte", "Northern Samar", "Samar", "Southern Leyte"],
 "Zamboanga Peninsula": ["Zamboanga del Norte", "Zamboanga del Sur", "Zamboanga Sibugay", "Sulu"],   # Sulu seit 2025
 "Northern Mindanao": ["Bukidnon", "Camiguin", "Lanao del Norte", "Misamis Occidental", "Misamis Oriental"],
 "Davao Region": ["Davao de Oro", "Davao del Norte", "Davao del Sur", "Davao Occidental", "Davao Oriental"],
 "Soccsksargen": ["Cotabato", "Sarangani", "South Cotabato", "Sultan Kudarat"],
 "Caraga": ["Agusan del Norte", "Agusan del Sur", "Dinagat Islands", "Surigao del Norte", "Surigao del Sur"],
 "Bangsamoro (BARMM)": ["Basilan", "Lanao del Sur", "Maguindanao del Norte", "Maguindanao del Sur", "Tawi-Tawi"]}
REGION_OF = {p: r for r, ps in REGION.items() for p in ps}
# Maguindanao del Norte laut RA 11550 (2022); alle übrigen Gemeinden gehören zu Maguindanao del Sur
MDN = {"barira", "buldon", "datu blah t. sinsuat", "datu odin sinsuat", "kabuntalan", "matanog", "northern kabuntalan",
       "parang", "sultan kudarat", "sultan mastura", "talitay", "upi"}
P2 = {"Compostela Valley": "Davao de Oro", "City of Isabela": "Basilan", "Cotabato City": "Maguindanao del Norte"}
mun = load("geoBoundaries-PHL-ADM3_simplified.geojson")["features"]
assign(mun, load("geoBoundaries-PHL-ADM2_simplified.geojson")["features"], "adm2")
out = []
for f in mun:
    p = f["properties"]["adm2"]
    p = "Metro Manila" if p.startswith("NCR") else P2.get(p, p)
    if p == "Maguindanao":
        n = re.sub(r"\s*\(.*\)", "", f["properties"]["shapeName"]).lower()
        p = "Maguindanao del Norte" if n in MDN else "Maguindanao del Sur"
    out.append({"type": "Feature", "geometry": f["geometry"], "properties": {"prov": p, "region": REGION_OF[p]}})
cnt = collections.Counter(f["properties"]["prov"] for f in out)
assert set(cnt) == set(REGION_OF), set(cnt) ^ set(REGION_OF)
print("Philippinen:", len(cnt), "Provinzen; Maguindanao del Norte:", cnt["Maguindanao del Norte"], "Gemeinden, del Sur:", cnt["Maguindanao del Sur"])
json.dump({"type": "FeatureCollection", "features": out}, open(f"{OUT}/ph-mun.geojson", "w"))
