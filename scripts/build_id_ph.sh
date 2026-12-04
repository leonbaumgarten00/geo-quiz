#!/usr/bin/env bash
# Baut docs/data/id-provinsi.json, id-kabupaten.json und ph-provinces.json.
# Quellen: geoBoundaries gbOpen (IDN ADM1/ADM2, PHL ADM2/ADM3, Stand 2020–2023), Natural Earth 1:50m (gemeinfrei).
# Benötigt: node (npx mapshaper), python3 mit shapely, curl.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=${RAW:-data/raw/gb}; mkdir -p "$RAW"
GB=https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen
for f in IDN/ADM1/geoBoundaries-IDN-ADM1_simplified.geojson IDN/ADM2/geoBoundaries-IDN-ADM2_simplified.geojson \
         PHL/ADM2/geoBoundaries-PHL-ADM2_simplified.geojson PHL/ADM3/geoBoundaries-PHL-ADM3_simplified.geojson; do
  [ -s "$RAW/$(basename $f)" ] || curl -sSL -o "$RAW/$(basename $f)" "$GB/$f"
done
NE=$RAW/ne_50m_admin_0_countries.geojson
[ -s "$NE" ] || curl -sSL -o "$NE" https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
TMP=$(mktemp -d)
python3 scripts/prep_id_ph.py "$RAW" "$TMP"
MS="npx -y mapshaper@0.6"

# Umriss, Staatsgrenze und graue Nachbarländer (im Kartenausschnitt) aus einer fertigen Gebietsdatei
frame() {  # $1 Gebiete, $2 ADM0_A3, $3 bbox, $4 Präfix
  $MS -i "$1" -dissolve + -o "$4-border.json" format=geojson precision=0.0001 \
    -simplify 10% keep-shapes -o "$4-outline.json" format=geojson precision=0.001
  $MS -i "$NE" -filter "ADM0_A3!='$2'" -clip bbox="$3" -erase "$4-outline.json" -simplify 30% keep-shapes \
    -o "$4-mask.json" format=geojson precision=0.001
}

# ---------- Indonesien ----------
$MS -i "$TMP/id-kab.geojson" snap snap-interval=0.0005 -clean \
  -simplify 6% weighted keep-shapes -clean -each 'AREA=this.area' \
  -o "$TMP/id-kab.json" format=geojson precision=0.0001
$MS -i "$TMP/id-kab.json" -dissolve group copy-fields=island \
  -each 'id=group.toLowerCase().replace(/[^a-z0-9]+/g,"-"); name=group; type="Provinsi"; group=island; AREA=this.area' \
  -o "$TMP/id-prov.json" format=geojson precision=0.0001 \
  -dissolve group -o "$TMP/id-island.json" format=geojson precision=0.0001
frame "$TMP/id-kab.json" IDN 92,-14,144,9 "$TMP/id"
cat > "$TMP/m-kab.json" <<'J'
{"id": "id-kabupaten", "title": "Indonesien: Kabupaten und Kota", "dotMax": 400,
 "attribution": "Grenzen: BPS, OCHA ROAP via geoBoundaries (CC BY 3.0 IGO), OSM (ODbL), Stand 2022, vereinfacht",
 "merge": {"city": "Kota", "county": "Kabupaten", "prefix": "Kota ", "countyPrefix": "Kabupaten "}}
J
cat > "$TMP/m-prov.json" <<'J'
{"id": "id-provinsi", "title": "Indonesien: Provinzen", "dotMax": 400,
 "attribution": "Grenzen: BPS, OCHA ROAP via geoBoundaries (CC BY 3.0 IGO), OSM (ODbL), Stand 2022, vereinfacht"}
J
python3 scripts/to_quizjson_generic.py "$TMP/id-kab.json" "$TMP/id-prov.json" "$TMP/id-outline.json" "$TMP/id-mask.json" "$TMP/id-border.json" docs/data/id-kabupaten.json "$TMP/m-kab.json"
python3 scripts/to_quizjson_generic.py "$TMP/id-prov.json" "$TMP/id-island.json" "$TMP/id-outline.json" "$TMP/id-mask.json" "$TMP/id-border.json" docs/data/id-provinsi.json "$TMP/m-prov.json"

# ---------- Philippinen ----------
$MS -i "$TMP/ph-mun.geojson" snap snap-interval=0.0005 -dissolve prov copy-fields=region -clean \
  -simplify 12% weighted keep-shapes -clean \
  -each 'id=prov.toLowerCase().replace(/[^a-z0-9]+/g,"-"); name=prov; type=prov=="Metro Manila"?"Region":"Province"; group=region; AREA=this.area' \
  -o "$TMP/ph-prov.json" format=geojson precision=0.0001 \
  -dissolve group -o "$TMP/ph-reg.json" format=geojson precision=0.0001
frame "$TMP/ph-prov.json" PHL 114,3,129,22 "$TMP/ph"
cat > "$TMP/m-ph.json" <<'J'
{"id": "ph-provinces", "title": "Philippinen: Provinzen",
 "attribution": "Grenzen: PSA, NAMRIA, OCHA via geoBoundaries (CC BY 3.0 IGO), Stand 2025, vereinfacht"}
J
python3 scripts/to_quizjson_generic.py "$TMP/ph-prov.json" "$TMP/ph-reg.json" "$TMP/ph-outline.json" "$TMP/ph-mask.json" "$TMP/ph-border.json" docs/data/ph-provinces.json "$TMP/m-ph.json"
ls -la docs/data/id-*.json docs/data/ph-*.json
