#!/usr/bin/env bash
# Baut docs/data/de-kreise.json und de-laender.json aus BKG VG250 (Kreise, Stand 01.01.2020, vorvereinfacht).
# Benötigt: node (npx mapshaper), python3.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=data/raw/vg250_kreise_2020_simplified.geojson
TMP=$(mktemp -d)
npx -y mapshaper@0.6 -i "$SRC" snap snap-interval=0.0005 \
  -filter 'GF==4' \
  -each 'if (AGS=="16056") {AGS="16063"; GEN="Wartburgkreis"; BEZ="Landkreis"}' \
  -dissolve AGS copy-fields=GEN,BEZ,SN_L \
  -clean \
  -simplify 30% weighted keep-shapes \
  -each 'AREA=this.area' \
  -o "$TMP/kreise.json" format=geojson precision=0.0001 \
  -dissolve SN_L + name=laender -o "$TMP/laender.json" format=geojson precision=0.0001 \
  -dissolve + name=border -o "$TMP/border.json" format=geojson precision=0.0001 \
  -simplify 4% keep-shapes -o "$TMP/outline.json" format=geojson precision=0.001
# Nachbarländer als graue Maske (ohne Deutschland), Natural Earth 1:50m
npx -y mapshaper@0.6 data/raw/ne/ne_50m_admin_0_countries_europe.geojson -filter 'ADM0_A3!="DEU"' \
  -erase "$TMP/outline.json" -simplify 15% keep-shapes \
  -o "$TMP/mask.json" format=geojson precision=0.001
python3 scripts/to_quizjson.py "$TMP/kreise.json" "$TMP/laender.json" "$TMP/outline.json" "$TMP/mask.json" "$TMP/border.json" docs/data/de-kreise.json
# Bundesland-Ebene aus denselben (vereinfachten) Kreisgrenzen, damit die Grenzen deckungsgleich sind
npx -y mapshaper@0.6 -i "$TMP/kreise.json" -dissolve SN_L sum-fields=AREA \
  -o "$TMP/laender_q.json" format=geojson precision=0.0001
python3 scripts/laender_quizjson.py "$TMP/laender_q.json" docs/data/de-kreise.json docs/data/de-laender.json
