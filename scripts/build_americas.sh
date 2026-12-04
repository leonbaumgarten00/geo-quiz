#!/usr/bin/env bash
# Baut die Datensätze für Brasilien (Bundesstaaten, DDD-Vorwahlbereiche), Argentinien, Peru, USA, Kanada und Mexiko.
# Quellen: geoBoundaries gbOpen (IBGE, IGN Argentinien, IGN Peru, US Census TIGER, StatCan, INEGI), Natural Earth (gemeinfrei),
# Gemeindesitze mit DDD: github.com/kelvins/municipios-brasileiros (MIT).
# Benötigt: node (npx mapshaper), python3 mit shapely, curl.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=${RAW:-data/raw/gb}; mkdir -p "$RAW"
GB=https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen
for f in BRA/ADM2 ARG/ADM2 PER/ADM1 PER/ADM2 USA/ADM1 CAN/ADM1 MEX/ADM1; do
  n=geoBoundaries-${f%/*}-${f#*/}_simplified.geojson
  [ -s "$RAW/$n" ] || curl -sSL -o "$RAW/$n" "$GB/$f/$n"
done
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
[ -s "$RAW/ne_50m_admin_0_countries.geojson" ] || curl -sSL -o "$RAW/ne_50m_admin_0_countries.geojson" $NE/ne_50m_admin_0_countries.geojson
[ -s "$RAW/ne10a1.geojson" ] || curl -sSL -o "$RAW/ne10a1.geojson" $NE/ne_10m_admin_1_states_provinces.geojson
[ -s "$RAW/municipios.csv" ] || curl -sSL -o "$RAW/municipios.csv" https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/csv/municipios.csv
TMP=$(mktemp -d)
python3 scripts/prep_americas.py "$RAW" "$TMP"
MS="npx -y mapshaper@0.6"
P="precision=0.0001"
ID='id=name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"-")'

frame() {  # $1 Gebiete, $2 ADM0_A3, $3 bbox, $4 Präfix: Staatsgrenze, Umriss, graue Nachbarländer
  $MS -i "$1" -dissolve + -o "$4-border.json" format=geojson $P \
    -simplify 10% keep-shapes -o "$4-outline.json" format=geojson precision=0.001
  $MS -i "$RAW/ne_50m_admin_0_countries.geojson" -filter "ADM0_A3!='$2'" -clip bbox="$3" -erase "$4-outline.json" \
    -simplify 30% keep-shapes -o "$4-mask.json" format=geojson precision=0.001
}
quiz() {  # $1 Gebiete, $2 Gruppen ("-" = keine), $3 Präfix, $4 Ausgabe, $5 meta-JSON
  echo "$5" > "$TMP/meta.json"
  python3 scripts/to_quizjson_generic.py "$1" "$2" "$3-outline.json" "$3-mask.json" "$3-border.json" "docs/data/$4.json" "$TMP/meta.json"
}

# ---------- Brasilien: Gemeinden -> (DDD, Staat) -> DDD-Bereiche und Bundesstaaten ----------
$MS -i "$TMP/bra-mun.geojson" snap snap-interval=0.0005 -dissolve key copy-fields=ddd,state,region,dddstate -clean \
  -simplify 4% weighted keep-shapes -clean -o "$TMP/br-key.json" format=geojson $P
$MS -i "$TMP/br-key.json" -dissolve state copy-fields=region \
  -each "name=state; $ID; type='Estado'; group=region; AREA=this.area" -o "$TMP/br-est.json" format=geojson $P \
  -dissolve group -o "$TMP/br-reg.json" format=geojson $P
$MS -i "$TMP/br-key.json" -dissolve ddd copy-fields=dddstate \
  -each "name=ddd; id='ddd-'+ddd; type='DDD'; group=dddstate; AREA=this.area" -o "$TMP/br-ddd.json" format=geojson $P
frame "$TMP/br-est.json" BRA -76,-36,-26,7 "$TMP/br"
SRC_BR="Grenzen: IBGE (2020) via geoBoundaries, CC BY 3.0 IGO, vereinfacht"
quiz "$TMP/br-est.json" "$TMP/br-reg.json" "$TMP/br" br-estados "{\"id\":\"br-estados\",\"title\":\"Brasilien: Bundesstaaten\",\"attribution\":\"$SRC_BR\"}"
quiz "$TMP/br-ddd.json" "$TMP/br-est.json" "$TMP/br" br-ddd "{\"id\":\"br-ddd\",\"title\":\"Brasilien: Vorwahlbereiche (DDD)\",\"attribution\":\"$SRC_BR; DDD je Gemeinde: Anatel via kelvins/municipios-brasileiros (MIT)\"}"

# ---------- Argentinien, Peru: aus den feineren IGN-Einheiten zusammengesetzt ----------
$MS -i "$TMP/arg-dep.geojson" snap snap-interval=0.0005 -dissolve prov copy-fields=region -clean -simplify 8% weighted keep-shapes -clean \
  -each "name=prov; $ID; type=prov=='Ciudad Autónoma de Buenos Aires'?'Ciudad Autónoma':'Provincia'; group=region; AREA=this.area" \
  -o "$TMP/ar-prov.json" format=geojson $P -dissolve group -o "$TMP/ar-reg.json" format=geojson $P
frame "$TMP/ar-prov.json" ARG -78,-57,-50,-20 "$TMP/ar"
quiz "$TMP/ar-prov.json" "$TMP/ar-reg.json" "$TMP/ar" ar-provincias '{"id":"ar-provincias","title":"Argentinien: Provinzen","attribution":"Grenzen: IGN Argentinien (2020) via geoBoundaries, CC BY 3.0 IGO, vereinfacht"}'

$MS -i "$TMP/per-prov.geojson" snap snap-interval=0.0005 -dissolve dep -clean -simplify 10% weighted keep-shapes -clean \
  -each "name=dep; $ID; type='Región'; group=''; AREA=this.area" -o "$TMP/pe-dep.json" format=geojson $P
frame "$TMP/pe-dep.json" PER -84,-20,-66,1.5 "$TMP/pe"
quiz "$TMP/pe-dep.json" - "$TMP/pe" pe-regiones '{"id":"pe-regiones","title":"Peru: Regionen","attribution":"Grenzen: IGN Perú (2020) via geoBoundaries, CC BY 3.0 IGO, vereinfacht"}'

# ---------- USA, Kanada, Mexiko ----------
$MS -i "$TMP/usa.geojson" -clean -simplify 8% weighted keep-shapes -clean \
  -each "$ID; type=name=='District of Columbia'?'Federal district':'State'; group=region; AREA=this.area" \
  -o "$TMP/us-st.json" format=geojson $P -dissolve group -o "$TMP/us-reg.json" format=geojson $P
frame "$TMP/us-st.json" USA -180,15,-60,73 "$TMP/us"
quiz "$TMP/us-st.json" "$TMP/us-reg.json" "$TMP/us" us-states '{"id":"us-states","title":"USA: Bundesstaaten","attribution":"Grenzen: U.S. Census Bureau TIGER (2018, gemeinfrei) via geoBoundaries, vereinfacht"}'

$MS -i "$TMP/can.geojson" -clean -simplify 1.5% weighted keep-shapes -filter-islands min-area=20km2 -clean \
  -each "$ID; type=/Territories|Yukon|Nunavut/.test(name)?'Territory':'Province'; group=region; AREA=this.area" \
  -o "$TMP/ca-pr.json" format=geojson $P -dissolve group -o "$TMP/ca-reg.json" format=geojson $P
frame "$TMP/ca-pr.json" CAN -145,40,-50,84 "$TMP/ca"
quiz "$TMP/ca-pr.json" "$TMP/ca-reg.json" "$TMP/ca" ca-provinces '{"id":"ca-provinces","title":"Kanada: Provinzen und Territorien","attribution":"Grenzen: Statistics Canada (2023), Open Government Licence – Canada, via geoBoundaries, vereinfacht"}'

$MS -i "$TMP/mex.geojson" -clean -simplify 10% weighted keep-shapes -clean \
  -each "$ID; type=name=='Ciudad de México'?'Entidad federativa':'Estado'; group=''; AREA=this.area" -o "$TMP/mx-est.json" format=geojson $P
frame "$TMP/mx-est.json" MEX -120,13,-85,34 "$TMP/mx"
quiz "$TMP/mx-est.json" - "$TMP/mx" mx-estados '{"id":"mx-estados","title":"Mexiko: Bundesstaaten","attribution":"Grenzen: INEGI (2020) via geoBoundaries, CC BY 3.0 IGO, vereinfacht"}'
ls -la docs/data/{br,ar,pe,us,ca,mx}-*.json
