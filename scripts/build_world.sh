#!/usr/bin/env bash
# Baut docs/data/world.json (Länder für den Globus im Hauptmenü) aus Natural Earth 1:110m (gemeinfrei).
set -euo pipefail
cd "$(dirname "$0")/.."
npx -y mapshaper@0.6 data/raw/ne/ne_110m_admin_0_countries.geojson \
  -each 'id = ADM0_A3; name = NAME_DE || NAME; name_en = NAME_EN || NAME' -filter-fields id,name,name_en \
  -simplify 50% keep-shapes -o docs/data/world.json format=geojson precision=0.01
