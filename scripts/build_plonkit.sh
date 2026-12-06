#!/usr/bin/env bash
# Baut die Ebenen aus der Plonkit-Liste: Vietnam, Kenia, Schweiz, Thailand, Frankreich, Costa Rica, Türkei (Verwaltung)
# sowie die Vorwahlebenen Polen (erste Ziffer), Frankreich (01–05) und Südafrika (0XY).
# Quellen: geoBoundaries gbOpen (Lizenzen je Land in der attribution), Natural Earth (gemeinfrei),
# Vorwahl je Stadt/Ort: Infoboxen der polnischen bzw. englischen Wikipedia (data/raw/plonkit/, CC BY-SA).
# Benötigt: node (npx mapshaper), python3 mit shapely, curl.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=${RAW:-data/raw/gb}; mkdir -p "$RAW"
GB=https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen
for f in VNM/ADM1 KEN/ADM1 CHE/ADM1 THA/ADM1 FRA/ADM1 FRA/ADM2 CRI/ADM1 TUR/ADM1 POL/ADM1 POL/ADM3 ZAF/ADM1 ZAF/ADM3; do
  n=geoBoundaries-${f%/*}-${f#*/}_simplified.geojson
  [ -s "$RAW/$n" ] || curl -sSL -o "$RAW/$n" "$GB/$f/$n"
done
NE=$RAW/ne_50m_admin_0_countries.geojson
[ -s "$NE" ] || curl -sSL -o "$NE" https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
TMP=$(mktemp -d)
python3 scripts/prep_plonkit.py "$RAW" data/raw/plonkit "$TMP"
MS="npx -y mapshaper@0.6"
P="precision=0.0001"
ID='id=name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/g,"d").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")'

frame() {  # $1 Gebiete, $2 ADM0_A3, $3 bbox, $4 Präfix: Staatsgrenze, Umriss, graue Nachbarländer
  $MS -i "$1" -dissolve + -o "$4-border.json" format=geojson $P \
    -simplify 10% keep-shapes -o "$4-outline.json" format=geojson precision=0.001
  $MS -i "$NE" -filter "ADM0_A3!='$2'" -clip bbox="$3" -erase "$4-outline.json" \
    -simplify 30% keep-shapes -o "$4-mask.json" format=geojson precision=0.001
}
quiz() {  # $1 Gebiete, $2 Gruppen ("-" = keine), $3 Präfix, $4 Ausgabe, $5 meta-JSON
  echo "$5" > "$TMP/meta.json"
  python3 scripts/to_quizjson_generic.py "$1" "$2" "$3-outline.json" "$3-mask.json" "$3-border.json" "docs/data/$4.json" "$TMP/meta.json"
}
GBA="via geoBoundaries"

# ---------- Vietnam: 63 Provinzen (vor 2025), Gruppen = 34 Provinzen seit 2025 ----------
$MS -i "$TMP/vnm.geojson" snap snap-interval=0.0005 -dissolve fields=name copy-fields=abbr,group -clean \
  -simplify 8% weighted keep-shapes -filter-islands min-area=3km2 -clean \
  -each "$ID; type='Tỉnh'; alt=abbr; AREA=this.area" -o "$TMP/vn-old.json" format=geojson $P \
  -dissolve group -o "$TMP/vn-new.json" format=geojson $P
frame "$TMP/vn-old.json" VNM 100,7.5,112,24 "$TMP/vn"
quiz "$TMP/vn-old.json" "$TMP/vn-new.json" "$TMP/vn" vn-tinh "{\"id\":\"vn-tinh\",\"title\":\"Vietnam: Provinzen (vor 2025)\",\"attribution\":\"Grenzen: geoBoundaries (gemeinfrei), vereinfacht\"}"

# ---------- Kenia, Schweiz, Thailand, Costa Rica, Türkei ----------
admin1() {  # $1 Datei, $2 Kürzel, $3 Typ, $4 ADM0_A3, $5 bbox, $6 Ausgabe, $7 Titel, $8 Quelle, $9 Vereinfachung
  $MS -i "$TMP/$1.geojson" snap snap-interval=0.0005 -clean -simplify $9 weighted keep-shapes -clean \
    -each "$ID; type='$3'; AREA=this.area" -o "$TMP/$2.json" format=geojson $P \
    -dissolve group -o "$TMP/$2-grp.json" format=geojson $P
  frame "$TMP/$2.json" $4 $5 "$TMP/$2"
  local grp="$TMP/$2-grp.json"; python3 -c "import json,sys;sys.exit(0 if any(f['properties'].get('group') for f in json.load(open('$TMP/$2.json'))['features']) else 1)" || grp=-
  quiz "$TMP/$2.json" "$grp" "$TMP/$2" $6 "{\"id\":\"$6\",\"title\":\"$7\",\"attribution\":\"Grenzen: $8 $GBA, vereinfacht\"}"
}
admin1 ken ke County KEN 33,-5.2,42.5,5.5 ke-counties "Kenia: Counties" "RCMRD (gemeinfrei)" 10%
admin1 che ch Kanton CHE 5.8,45.7,10.6,47.9 ch-kantone "Schweiz: Kantone" "swisstopo (Lizenz swisstopo, freie Nutzung)" 15%
admin1 tha th Changwat THA 97,5.5,106,20.6 th-changwat "Thailand: Provinzen" "OpenStreetMap (ODbL)" 10%
admin1 cri cr Provincia CRI -86.2,7.9,-82.4,11.4 cr-provincias "Costa Rica: Provinzen" "OpenStreetMap (ODbL)" 15%
admin1 tur tr İl TUR 25.5,35.7,45,42.3 tr-iller "Türkei: Provinzen" "OpenStreetMap (CC BY-SA 2.0)" 10%

# ---------- Frankreich: Départements und Telefonzonen 01–05 ----------
$MS -i "$TMP/fra.geojson" snap snap-interval=0.0005 -clean -simplify 8% weighted keep-shapes -clean \
  -each "$ID; type='Département'; AREA=this.area" -o "$TMP/fr-dep.json" format=geojson $P \
  -dissolve group -o "$TMP/fr-reg.json" format=geojson $P
$MS -i "$TMP/fr-dep.json" -dissolve zone -each "name=zone; id='fr-'+zone; type='Indicatif'; group=''; alt=String(+zone); AREA=this.area" \
  -o "$TMP/fr-zone.json" format=geojson $P
frame "$TMP/fr-dep.json" FRA -5.5,41.2,10,51.2 "$TMP/fr"
SRC_FR="Grenzen: IGN (Licence Ouverte Etalab 2.0) $GBA, vereinfacht"
quiz "$TMP/fr-dep.json" "$TMP/fr-reg.json" "$TMP/fr" fr-departements "{\"id\":\"fr-departements\",\"title\":\"Frankreich: Départements\",\"attribution\":\"$SRC_FR\"}"
quiz "$TMP/fr-zone.json" - "$TMP/fr" fr-indicatifs "{\"id\":\"fr-indicatifs\",\"title\":\"Frankreich: Telefonzonen 01–05\",\"attribution\":\"$SRC_FR\"}"

# ---------- Polen: erste Ziffer der Ortsvorwahl ----------
$MS -i "$TMP/pol-gmina.geojson" snap snap-interval=0.0005 -dissolve zone -clean -simplify 6% weighted keep-shapes -clean \
  -each "name=zone; id='pl-'+zone; type='Strefa'; group=''; AREA=this.area" -o "$TMP/pl-zone.json" format=geojson $P
frame "$TMP/pl-zone.json" POL 13.5,48.8,24.5,55 "$TMP/pl"
quiz "$TMP/pl-zone.json" - "$TMP/pl" pl-strefy "{\"id\":\"pl-strefy\",\"title\":\"Polen: Vorwahlen (erste Ziffer)\",\"attribution\":\"Grenzen: OpenStreetMap (ODbL) $GBA, vereinfacht; Vorwahl je Stadt: polnische Wikipedia (CC BY-SA)\"}"

# ---------- Südafrika: Ortsvorwahlen 0XY ----------
$MS -i "$TMP/zaf-muni.geojson" snap snap-interval=0.0005 -clean -o "$TMP/za-m.json" format=geojson $P
$MS -i "$TMP/za-m.json" -dissolve prov -each "name=prov; group=''" -simplify 8% weighted keep-shapes \
  -o "$TMP/za-prov.json" format=geojson $P
python3 - "$TMP/za-m.json" <<'PY'
import json, sys, collections
f = sys.argv[1]; d = json.load(open(f))
area = collections.defaultdict(collections.Counter)   # Provinz eines Vorwahlbereichs: die mit der größten Fläche
from shapely.geometry import shape
for x in d["features"]: area[x["properties"]["code"]][x["properties"]["prov"]] += shape(x["geometry"]).area
for x in d["features"]: x["properties"]["cprov"] = area[x["properties"]["code"]].most_common(1)[0][0]
json.dump(d, open(f, "w"))
PY
$MS -i "$TMP/za-m.json" -dissolve code copy-fields=cprov -clean -simplify 8% weighted keep-shapes -clean \
  -each "name=code; id='za-'+code; type='Area code'; group=cprov; alt=String(+code); AREA=this.area" -o "$TMP/za-code.json" format=geojson $P
frame "$TMP/za-code.json" ZAF 15.5,-35.2,33.3,-21.8 "$TMP/za"
quiz "$TMP/za-code.json" "$TMP/za-prov.json" "$TMP/za" za-codes "{\"id\":\"za-codes\",\"title\":\"Südafrika: Ortsvorwahlen\",\"attribution\":\"Grenzen: Municipal Demarcation Board, OCHA (CC BY 3.0 IGO) $GBA, vereinfacht; Vorwahl je Ort: englische Wikipedia (CC BY-SA)\"}"
ls -la docs/data/{vn,ke,ch,th,cr,tr,fr,pl,za}-*.json
