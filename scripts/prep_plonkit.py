"""Bereitet die Rohdaten der Ebenen aus der Plonkit-Liste auf (vor mapshaper).

Verwaltungsebenen (geoBoundaries ADM1/ADM2): Vietnam (63 Provinzen vor der Reform 2025, gruppiert nach den
34 Provinzen danach, mit Kürzeln), Kenia (47 Counties), Schweiz (26 Kantone), Thailand (77 Provinzen),
Frankreich (96 Départements), Costa Rica (7 Provinzen), Türkei (81 Provinzen).
Vorwahlebenen:
  Polen: erste Ziffer der Ortsvorwahl. Gminy (geoBoundaries POL ADM3) bekommen die Vorwahl der nächstgelegenen Städte
    (Koordinaten und „strefa numeracyjna“ aus den Infoboxen der polnischen Wikipedia, data/raw/plonkit/pl-towns-zone.txt).
  Frankreich: Zonen 01–05, je Département (feste Zuordnung unten).
  Südafrika: zweistellige Ortsvorwahl (0XY), je Gemeinde (geoBoundaries ZAF ADM3) per Mehrheit der Orte darin
    (Koordinaten und area_code aus den Infoboxen der englischen Wikipedia, data/raw/plonkit/za-places-code.txt).

Aufruf: python3 prep_plonkit.py <geoboundaries-ordner> <plonkit-ordner> <ausgabe-ordner>
"""
import json, sys, collections, unicodedata
from shapely.geometry import shape, mapping, Point
from shapely.strtree import STRtree

RAW, PK, OUT = sys.argv[1:4]
load = lambda f: json.load(open(f"{RAW}/{f}", encoding="utf-8"))["features"]
fold = lambda s: unicodedata.normalize("NFKD", s.replace("đ", "d").replace("Đ", "D")).encode("ascii", "ignore").decode().lower().strip()
def dump(feats, f):
    json.dump({"type": "FeatureCollection", "features": feats}, open(f"{OUT}/{f}", "w"), ensure_ascii=False)
def feat(f, **props): return {"type": "Feature", "geometry": f["geometry"], "properties": props}
def points(fn):
    out = []
    for x in open(f"{PK}/{fn}").read().strip().split(";"):
        lat, lon, c = x.split(","); out.append((Point(float(lon), float(lat)), c))
    return out

# ---------------- Vietnam: 63 alte Provinzen (Plonkit: fast alle Aufnahmen stammen von vor der Reform) ----------------
# Neue Provinz (Beschluss 202/2025/QH15, seit 1.7.2025) -> alte Provinzen; Kürzel = Anfangsbuchstaben wie auf Schildern
VN_NEW = {
    "Hà Nội": ["Hà Nội"], "Huế": ["Thừa Thiên Huế"], "Lai Châu": ["Lai Châu"], "Điện Biên": ["Điện Biên"],
    "Sơn La": ["Sơn La"], "Lạng Sơn": ["Lạng Sơn"], "Quảng Ninh": ["Quảng Ninh"], "Thanh Hóa": ["Thanh Hóa"],
    "Nghệ An": ["Nghệ An"], "Hà Tĩnh": ["Hà Tĩnh"], "Cao Bằng": ["Cao Bằng"],
    "Tuyên Quang": ["Hà Giang", "Tuyên Quang"], "Lào Cai": ["Lào Cai", "Yên Bái"], "Thái Nguyên": ["Bắc Kạn", "Thái Nguyên"],
    "Phú Thọ": ["Vĩnh Phúc", "Hòa Bình", "Phú Thọ"], "Bắc Ninh": ["Bắc Giang", "Bắc Ninh"], "Hưng Yên": ["Thái Bình", "Hưng Yên"],
    "Hải Phòng": ["Hải Dương", "Hải Phòng"], "Ninh Bình": ["Hà Nam", "Nam Định", "Ninh Bình"], "Quảng Trị": ["Quảng Bình", "Quảng Trị"],
    "Đà Nẵng": ["Quảng Nam", "Đà Nẵng"], "Quảng Ngãi": ["Kon Tum", "Quảng Ngãi"], "Gia Lai": ["Gia Lai", "Bình Định"],
    "Khánh Hòa": ["Ninh Thuận", "Khánh Hòa"], "Lâm Đồng": ["Lâm Đồng", "Đắk Nông", "Bình Thuận"], "Đắk Lắk": ["Đắk Lắk", "Phú Yên"],
    "Hồ Chí Minh": ["Bà Rịa–Vũng Tàu", "Bình Dương", "Hồ Chí Minh"], "Đồng Nai": ["Đồng Nai", "Bình Phước"],
    "Tây Ninh": ["Tây Ninh", "Long An"], "Cần Thơ": ["Cần Thơ", "Sóc Trăng", "Hậu Giang"],
    "Vĩnh Long": ["Bến Tre", "Vĩnh Long", "Trà Vinh"], "Đồng Tháp": ["Tiền Giang", "Đồng Tháp"], "Cà Mau": ["Bạc Liêu", "Cà Mau"],
    "An Giang": ["Kiên Giang", "An Giang"]}
NEW_OF = {old: new for new, olds in VN_NEW.items() for old in olds}
assert len(VN_NEW) == 34 and len(NEW_OF) == 63
VN_ABBR = {"Hồ Chí Minh": "HCM", "Bà Rịa–Vũng Tàu": "BR-VT", "Thừa Thiên Huế": "TTH"}
def initials(n): return VN_ABBR.get(n) or "".join(w[0].upper() for w in n.split())
out = []
for f in load("geoBoundaries-VNM-ADM1_simplified.geojson"):
    n = f["properties"]["shapeName"].strip()
    n = {"Ho Chi Minh": "Hồ Chí Minh", "Côn Đảo": "Bà Rịa–Vũng Tàu"}.get(n, n)
    ab = initials(n)
    out.append(feat(f, old=n, name=f"{n} ({ab})", abbr=ab, group=NEW_OF[n]))
assert len({f["properties"]["old"] for f in out}) == 63
dump(out, "vnm.geojson")
abbr = collections.Counter(f["properties"]["abbr"] for f in out)
print("Vietnam: 63 Provinzen; gleiche Kürzel:", {a: n for a, n in abbr.items() if n > 2})

# ---------------- Kenia: 47 Counties, gruppiert nach den früheren Provinzen ----------------
KE_PROV = {"Coast": "Mombasa Kwale Kilifi Tana_River Lamu Taita_Taveta", "North Eastern": "Garissa Wajir Mandera",
           "Eastern": "Marsabit Isiolo Meru Tharaka-Nithi Embu Kitui Machakos Makueni",
           "Central": "Nyandarua Nyeri Kirinyaga Murang'a Kiambu",
           "Rift Valley": "Turkana West_Pokot Samburu Trans_Nzoia Uasin_Gishu Elgeyo-Marakwet Nandi Baringo Laikipia Nakuru Narok Kajiado Kericho Bomet",
           "Western": "Kakamega Vihiga Bungoma Busia", "Nyanza": "Siaya Kisumu Homa_Bay Migori Kisii Nyamira", "Nairobi": "Nairobi"}
KE_OF = {c.replace("_", " "): p for p, cs in KE_PROV.items() for c in cs.split()}
out = []
for f in load("geoBoundaries-KEN-ADM1_simplified.geojson"):
    n = {"Tharaka": "Tharaka-Nithi"}.get(f["properties"]["shapeName"], f["properties"]["shapeName"])
    out.append(feat(f, name=n, group=KE_OF[n]))
assert len(out) == 47; dump(out, "ken.geojson")

# ---------------- Schweiz: 26 Kantone ----------------
out = [feat(f, name=f["properties"]["shapeName"], group="") for f in load("geoBoundaries-CHE-ADM1_simplified.geojson")]
assert len(out) == 26; dump(out, "che.geojson")

# ---------------- Thailand: 77 Provinzen in 6 Regionen ----------------
TH_REG = {"North": "Chiang Mai|Chiang Rai|Lampang|Lamphun|Mae Hong Son|Nan|Phayao|Phrae|Uttaradit",
          "Northeast (Isan)": "Amnat Charoen|Bueng Kan|Buri Ram|Chaiyaphum|Kalasin|Khon Kaen|Loei|Maha Sarakham|Mukdahan|Nakhon Phanom|"
                            "Nakhon Ratchasima|Nong Bua Lam Phu|Nong Khai|Roi Et|Sakon Nakhon|Si Sa Ket|Surin|Ubon Ratchathani|Udon Thani|Yasothon",
          "West": "Kanchanaburi|Phetchaburi|Prachuap Khiri Khan|Ratchaburi|Tak",
          "Central": "Ang Thong|Bangkok|Chai Nat|Kamphaeng Phet|Lopburi|Nakhon Nayok|Nakhon Pathom|Nakhon Sawan|Nonthaburi|Pathum Thani|"
                     "Phetchabun|Phichit|Phitsanulok|Phra Nakhon Si Ayutthaya|Samut Prakan|Samut Sakhon|Samut Songkhram|Saraburi|Sing Buri|"
                     "Sukhothai|Suphan Buri|Uthai Thani",
          "East": "Chachoengsao|Chanthaburi|Chon Buri|Prachin Buri|Rayong|Sa Kaeo|Trat",
          "South": "Chumphon|Krabi|Nakhon Si Thammarat|Narathiwat|Pattani|Phangnga|Phatthalung|Phuket|Ranong|Satun|Songkhla|Surat Thani|Trang|Yala"}
TH_OF = {p: r for r, ps in TH_REG.items() for p in ps.split("|")}
out = []
for f in load("geoBoundaries-THA-ADM1_simplified.geojson"):
    n = f["properties"]["shapeName"].removesuffix(" Province")
    out.append(feat(f, name={"Phangnga": "Phang Nga"}.get(n, n), group=TH_OF[n]))
assert len(out) == 77 and len(TH_OF) == 77; dump(out, "tha.geojson")

# ---------------- Frankreich: 96 Départements in 13 Regionen; Telefonzonen 01–05 ----------------
FR_ZONE = {"01": "Paris|Seine-et-Marne|Yvelines|Essonne|Hauts-de-Seine|Seine-Saint-Denis|Val-de-Marne|Val-d'Oise",
           "02": "Côtes-d'Armor|Finistère|Ille-et-Vilaine|Morbihan|Calvados|Eure|Manche|Orne|Seine-Maritime|Loire-Atlantique|"
                 "Maine-et-Loire|Mayenne|Sarthe|Vendée|Cher|Eure-et-Loir|Indre|Indre-et-Loire|Loir-et-Cher|Loiret",
           "03": "Aisne|Nord|Oise|Pas-de-Calais|Somme|Ardennes|Aube|Marne|Haute-Marne|Meurthe-et-Moselle|Meuse|Moselle|Bas-Rhin|"
                 "Haut-Rhin|Vosges|Côte-d'Or|Doubs|Jura|Nièvre|Haute-Saône|Saône-et-Loire|Yonne|Territoire de Belfort",
           "04": "Ain|Allier|Ardèche|Cantal|Drôme|Isère|Loire|Haute-Loire|Puy-de-Dôme|Rhône|Savoie|Haute-Savoie|"
                 "Alpes-de-Haute-Provence|Hautes-Alpes|Alpes-Maritimes|Bouches-du-Rhône|Var|Vaucluse|Corse-du-Sud|Haute-Corse|"
                 "Aude|Gard|Hérault|Lozère|Pyrénées-Orientales",
           "05": "Charente|Charente-Maritime|Corrèze|Creuse|Dordogne|Gironde|Landes|Lot-et-Garonne|Pyrénées-Atlantiques|Deux-Sèvres|"
                 "Vienne|Haute-Vienne|Ariège|Aveyron|Haute-Garonne|Gers|Lot|Hautes-Pyrénées|Tarn|Tarn-et-Garonne"}
ZONE_OF = {d: z for z, ds in FR_ZONE.items() for d in ds.split("|")}
assert len(ZONE_OF) == 96
regs = load("geoBoundaries-FRA-ADM1_simplified.geojson"); rg = [shape(r["geometry"]) for r in regs]
out = []
for f in load("geoBoundaries-FRA-ADM2_simplified.geojson"):
    n = f["properties"]["shapeName"].replace("\xa0", "").strip()
    n = {"Côtes d'Armor": "Côtes-d'Armor"}.get(n, n)
    pt = shape(f["geometry"]).representative_point()
    reg = max(range(len(regs)), key=lambda i: rg[i].intersection(shape(f["geometry"]).buffer(0)).area)
    out.append(feat(f, name=n, group=regs[reg]["properties"]["shapeName"], zone=ZONE_OF[n]))
assert len(out) == 96; dump(out, "fra.geojson")

# ---------------- Costa Rica, Türkei ----------------
out = [feat(f, name=f["properties"]["shapeName"].removeprefix("Provincia "), group="") for f in load("geoBoundaries-CRI-ADM1_simplified.geojson")]
assert len(out) == 7; dump(out, "cri.geojson")
TR_REG = {"Marmara": "Edirne Kırklareli Tekirdağ İstanbul Kocaeli Yalova Sakarya Bilecik Bursa Balıkesir Çanakkale",
          "Ege": "İzmir Manisa Aydın Denizli Muğla Afyonkarahisar Kütahya Uşak",
          "Akdeniz": "Antalya Isparta Burdur Mersin Adana Hatay Osmaniye Kahramanmaraş",
          "İç Anadolu": "Ankara Konya Kayseri Eskişehir Sivas Kırıkkale Aksaray Karaman Kırşehir Niğde Nevşehir Yozgat Çankırı",
          "Karadeniz": "Rize Trabzon Artvin Sinop Tokat Çorum Kastamonu Samsun Zonguldak Ordu Düzce Bolu Amasya Bartın Karabük Giresun Gümüşhane Bayburt",
          "Doğu Anadolu": "Erzurum Malatya Elazığ Van Kars Ağrı Erzincan Bingöl Muş Bitlis Tunceli Iğdır Ardahan Hakkâri",
          "Güneydoğu Anadolu": "Gaziantep Diyarbakır Şanlıurfa Mardin Batman Siirt Şırnak Adıyaman Kilis"}
TR_OF = {p: r for r, ps in TR_REG.items() for p in ps.split()}
out = [feat(f, name=f["properties"]["shapeName"], group=TR_OF[f["properties"]["shapeName"]]) for f in load("geoBoundaries-TUR-ADM1_simplified.geojson")]
assert len(out) == 81 and len(TR_OF) == 81; dump(out, "tur.geojson")

# ---------------- Polen: erste Ziffer der Ortsvorwahl, je Gmina ----------------
pts = points("pl-towns-zone.txt"); tree = STRtree([p for p, _ in pts])
voiv = load("geoBoundaries-POL-ADM1_simplified.geojson"); vg = [shape(v["geometry"]) for v in voiv]
out = []
for f in load("geoBoundaries-POL-ADM3_simplified.geojson"):
    g = shape(f["geometry"]); rp = g.representative_point()
    inside = [pts[i][1] for i in tree.query(g) if g.contains(pts[i][0])]
    near = [pts[i][1] for i in tree.query_nearest(rp, all_matches=False)] if not inside else []
    if not inside:   # die drei nächsten Städte abstimmen lassen
        d = sorted(range(len(pts)), key=lambda i: pts[i][0].distance(rp))[:3]; near = [pts[i][1] for i in d]
    z = collections.Counter(inside or near).most_common(1)[0][0]
    out.append(feat(f, zone=z))
dump(out, "pol-gmina.geojson")
print("Polen:", len(out), "Gminy,", collections.Counter(f["properties"]["zone"] for f in out))

# ---------------- Südafrika: Ortsvorwahl je Gemeinde ----------------
pts = [(p, "11" if c == "10" else c) for p, c in points("za-places-code.txt")]   # 010 überlagert 011
tree = STRtree([p for p, _ in pts])
# Gleichstand der Orte: Vorwahl des Hauptorts (Bela-Bela, Heidelberg, Bothaville, Ixopo, Bultfontein …)
ZA_FIX = {"Bela-Bela": "14", "Lesedi": "16", "Moretele": "12", "Msinga": "33", "Nala": "56", "Richmond": "33",
          "Dr Nkosazana Dlamini Zuma": "39", "Tswelopele": "51"}
prov = load("geoBoundaries-ZAF-ADM1_simplified.geojson"); pg = [shape(p["geometry"]) for p in prov]
out = []
for f in load("geoBoundaries-ZAF-ADM3_simplified.geojson"):
    g = shape(f["geometry"]); rp = g.representative_point()
    inside = [pts[i][1] for i in tree.query(g) if g.contains(pts[i][0])]
    if not inside:
        d = sorted(range(len(pts)), key=lambda i: pts[i][0].distance(rp))[:3]; inside = [pts[i][1] for i in d]
    c = ZA_FIX.get(f["properties"]["shapeName"]) or collections.Counter(inside).most_common(1)[0][0]
    pr = max(range(len(prov)), key=lambda i: pg[i].intersection(g.buffer(0)).area)
    out.append(feat(f, muni=f["properties"]["shapeName"], code="0" + c, prov=prov[pr]["properties"]["shapeName"],
                    votes=" ".join(f"{k}:{v}" for k, v in collections.Counter(inside).most_common())))
dump(out, "zaf-muni.geojson")
codes = collections.Counter(f["properties"]["code"] for f in out)
print("Südafrika:", len(out), "Gemeinden,", len(codes), "Vorwahlen:", dict(sorted(codes.items())))
