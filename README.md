# Geo-Quiz

Seterra-artiges Klickquiz zum Lernen von Verwaltungseinheiten für GeoGuessr. Start: Deutschland mit Landkreisen und kreisfreien Städten (400) sowie Bundesländern (16).

Spielen: https://leonbaumgarten00.github.io/geo-quiz/ (Testversion von `dev`: https://leonbaumgarten00.github.io/geo-quiz/dev/)

Branches, Versionen und Änderungen: siehe [CHANGELOG.md](CHANGELOG.md).

## Funktionen
- Ein Name erscheint, man klickt das passende Gebiet. Fehlklicks zählen, nach 3 Fehlversuchen blinkt die Lösung.
- Farben: grün = 1. Versuch, gelb = 2., orange = 3., rot = nicht gefunden. Am Ende Trefferquote, Zeit, Fehlerliste und „Fehler üben“.
- Ganz Deutschland oder einzelne Bundesländer; Bestwerte im Browser (localStorage).
- Kartenstil „Straßenkarte“ (Vektorkacheln von OpenFreeMap, OpenStreetMap-Daten, Ortsnamen ein-/ausblendbar) oder „Leere Karte“ wie bei Seterra.
- Option: kreisfreie Städte mit gleichnamigem angrenzenden Landkreis zusammenfassen (24 Paare, z. B. München).

## Aufbau
- `docs/` ist die App (statisch, kein Build-Schritt). `.github/workflows/pages.yml` veröffentlicht `main` unter `/` und `dev` unter `/dev/`. Lokal: `cd docs && python3 -m http.server`.
- `docs/app.js`: Spiellogik, Karte mit MapLibre GL JS (`docs/vendor/`, BSD-3-Clause).
- `docs/data/datasets.json`: Liste der Karten. Ein neues Land = neuer Eintrag + neue Datensatzdatei.
- `docs/data/<id>.json`: `{title, attribution, bounds, merge[], regions[{id,name,type,group,area,c,bbox}], kreise (GeoJSON, properties.id), laender (GeoJSON)}`.
- `scripts/build_de_kreise.sh` + `scripts/to_quizjson.py`: erzeugen den Datensatz aus den Rohdaten (mapshaper + Python).

## Neues Land hinzufügen (z. B. Indonesien, Kabupaten)
GeoJSON der Ebene beschaffen (z. B. geoBoundaries ADM2, Lizenz prüfen), Namens- und Gruppenfeld (Provinz) zuordnen,
mit einem an `to_quizjson.py` angelehnten Skript nach `docs/data/<id>.json` schreiben und in `datasets.json` eintragen.

## Daten & Lizenzen
- Kreisgrenzen: Verwaltungsgebiete 1:250 000 (VG250), Stand 01.01.2020, © GeoBasis-DE / BKG, Datenlizenz Deutschland – Namensnennung 2.0 (dl-de/by-2-0).
  Vorvereinfachte Fassung aus github.com/jgehrcke/covid-19-germany-gae (`geodata/DE-counties.geojson`), weiter vereinfacht.
  Änderung: Eisenach (16056) in den Wartburgkreis (16063) eingegliedert (Gebietsreform 1.7.2021).
- Indonesien: geoBoundaries gbOpen IDN ADM2 (Quelle BPS, WFP, OCHA ROAP; CC BY 3.0 IGO) und ADM1 (OpenStreetMap, ODbL) zur Provinzzuordnung.
  Änderungen: Namen auf heutige amtliche Schreibweise gebracht (z. B. Toba, Pasangkayu, Kepulauan Tanimbar), Papua-Provinzen nach UU 14–16 und 29/2022 neu zugeordnet, Seen entfernt.
- Philippinen: geoBoundaries gbOpen PHL ADM2/ADM3 (Quelle PSA, NAMRIA, OCHA; CC BY 3.0 IGO). Provinzen aus Gemeinden zusammengesetzt,
  Maguindanao nach RA 11550 (2022) geteilt, Compostela Valley → Davao de Oro, unabhängige Städte zur umgebenden Provinz, NCR als „Metro Manila“.
- Nachbarländer und Globus: Natural Earth (gemeinfrei). Bauskript: `scripts/build_id_ph.sh` (lädt die Rohdaten selbst nach `data/raw/gb/`).
- Brasilien: IBGE-Gemeinden (2020) via geoBoundaries BRA ADM2 (CC BY 3.0 IGO), zu Bundesstaaten und DDD-Bereichen zusammengesetzt.
  Bundesstaat und DDD je Gemeinde aus github.com/kelvins/municipios-brasileiros (MIT, Daten von IBGE und Anatel).
- Argentinien: IGN-Departamentos (2020) via geoBoundaries ARG ADM2 (CC BY 3.0 IGO), Provinzzuordnung über Natural Earth; ohne Falklandinseln, Südgeorgien und Antarktis.
- Peru: IGN-Provinzen (2020) via geoBoundaries PER ADM2 (CC BY 3.0 IGO). USA: U.S. Census Bureau TIGER (2018, gemeinfrei).
  Kanada: Statistics Canada (2023, Open Government Licence – Canada). Mexiko: INEGI (2020, CC BY 3.0 IGO). Alle via geoBoundaries.
  Bauskript: `scripts/build_americas.sh`.
- Hintergrundkarte: OpenFreeMap, © OpenMapTiles, Daten © OpenStreetMap-Mitwirkende (ODbL).
- MapLibre GL JS: BSD-3-Clause, siehe `docs/vendor/LICENSE.txt`.
