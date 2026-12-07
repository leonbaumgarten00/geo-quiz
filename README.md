# geoquiz

Seterra-artiges Quiz zum Lernen von Verwaltungsgebieten für GeoGuessr: Bundesstaaten, Provinzen, Landkreise und Spezialebenen wie Vorwahlbereiche. Statische Web-App ohne Build-Schritt, auf Deutsch und Englisch, für Desktop und Handy.

- Spielen (stabile Version, `main`): https://leonbaumgarten00.github.io/geo-quiz/
- Testversion (`dev`): https://leonbaumgarten00.github.io/geo-quiz/dev/
- Versionen und Änderungen: [CHANGELOG.md](CHANGELOG.md)

## Länder und Ebenen
| Land | Ebenen |
|---|---|
| Deutschland | Landkreise & kreisfreie Städte (400), Bundesländer (16) |
| Indonesien | Provinzen (38), Kabupaten & Kota (514, auch nach Inselgruppe) |
| Philippinen | Provinzen (83) |
| Brasilien | Bundesstaaten (27), ★ Vorwahlbereiche DDD (67) |
| Argentinien | Provinzen (24) |
| Peru | Regionen (26) |
| USA | Bundesstaaten (51) |
| Kanada | Provinzen & Territorien (13) |
| Mexiko | Bundesstaaten (32) |
| Vietnam | Provinzen vor 2025 mit Kürzeln (63, gruppiert nach den 34 Provinzen seit 2025) |
| Kenia | Counties (47) |
| Schweiz | Kantone (26) |
| Thailand | Provinzen (77) |
| Frankreich | Départements (96), ★ Telefonzonen 01–05 (5) |
| Costa Rica | Provinzen (7) |
| Türkei | Provinzen (81) |
| Polen | ★ Vorwahlen, erste Ziffer (9) |
| Südafrika | ★ Ortsvorwahlen (36) |

★ = Spezialebene (geht über Verwaltungsgrenzen hinaus).

## Funktionen
- **Hauptmenü** mit drehbarem Tischglobus: spielbare Länder sind farbig, Länder mit GeoGuessr-Abdeckung hell, die übrigen gedämpft. Land anklicken, Ebene und Gebiet (z. B. ein Bundesland oder eine Inselgruppe) wählen.
- **Spielmodus Auswählen:** Ein Name erscheint, man klickt das Gebiet. Höchstens 3 Fehlklicks je Gebiet zählen, danach blinkt die Lösung.
- **Spielmodus Eingeben:** Ein Gebiet ist markiert, man tippt den Namen (bei Vorwahlen die Nummer). Groß-/Kleinschreibung, Akzente und kleine Tippfehler sind egal; nach 3 Fehlversuchen wird die Lösung gezeigt. Stadt und gleichnamiger Landkreis (z. B. Kassel) zählen beide.
- Farben: grün = 1. Versuch, gelb = 2., orange = 3., rot = nicht gefunden. Ergebnis mit Trefferquote, Zeit, Fehlerliste und „Fehler üben“; Bestwerte im Browser (localStorage), getrennt nach Ebene, Gebiet, Modus und Einstellungen.
- Wiederholen (verteiltes Wiederholen, Leitner-Stufen): Jede Antwort wird je Ebene und Region gemerkt (`gq.srs.<Ebene>` in localStorage). Falsches ist heute wieder fällig, Sicheres erst nach 1, 3, 7, 14 und 30 Tagen. Die Länder-Kachel zeigt, wie viele Regionen der Auswahl heute fällig sind, die Länder-Chips ein Abzeichen mit der Zahl.
- **Karte erkunden:** Gebiete antippen zeigt ihre Namen.
- **Einstellungen:** Kartenstil (Straßenkarte von OpenFreeMap oder leere Karte), schwerer Modus (gefundene Gebiete bleiben unmarkiert), Ortsnamen, Klickpunkte für kleine Gebiete, Grenzen der Obergebiete, Obergebiet beim Namen, Töne. Zusammenfassen von Städten mit gleichnamigem Landkreis (Deutschland, Indonesien).
- **Konto (optional):** Anmelden per Login-Link (oder Google) gleicht Fortschritt, Bestwerte und Einstellungen über Supabase zwischen Geräten ab. Einrichtung in [SUPABASE.md](SUPABASE.md).
- Hell/Dunkel, Deutsch/Englisch, eigenes Handy-Layout (Hoch- und Querformat, ein-/ausklappbare Kacheln). Das Desktop-Layout bleibt davon unberührt.

## Aufbau
- `docs/` ist die App (statisch). `.github/workflows/pages.yml` veröffentlicht `main` unter `/` und `dev` unter `/dev/`. Lokal: `cd docs && python3 -m http.server`.
- `docs/index.html`: Markup und CSS (Handy-Regeln in eigenen Media-Queries). `docs/app.js`: Spiellogik, Globus, Karte (MapLibre GL JS in `docs/vendor/`, BSD-3-Clause). `docs/i18n.js`: alle Texte DE/EN. `docs/cloud.js`: Konto und Abgleich (supabase-js in `docs/vendor/`, MIT, wird erst bei Bedarf geladen), Schema in `supabase/schema.sql`.
- `docs/data/datasets.json`: Liste der Ebenen mit Beschriftungen je Land (`labels`), Obergruppen (`sups`) und Spezialebenen (`special`).
- `docs/data/<id>.json`: `{title, attribution, bounds, merge[], regions[{id,name,type,group,sup?,area,c,bbox}], kreise (GeoJSON, properties.id), laender (GeoJSON), mask, border}`. `c` ist ein Punkt im Inneren des Gebiets (Klickpunkt, Eingabefeld).
- `docs/data/world.json` und `docs/globe/` (Relief- und Meerestiefen-Kacheln): Globus. `docs/data/geoguessr-coverage.json`: Länder mit Street-View-Abdeckung.
- `docs/globus-vorschau.html`, `docs/sound-vorschau.html`: Vorschauseiten aus der Gestaltung (nicht Teil der App).

## Versionen und Branches
- `dev`: Entwicklung, Version mit Zusatz `-dev`. `main`: nur von Leon bestätigte Versionen.
- Die Versionsnummer steht in `docs/app.js` (`APP_VERSION`) und als `?v=` an den Script-Tags in `docs/index.html` (sonst laden Handys alten Code); dazu ein Abschnitt in `CHANGELOG.md`.
- `archiv/experimental`: archiviertes Design „Aurora“ (Glas, Bewegung, realistischer Globus). Wird nicht mehr weiterentwickelt, dient als Fundus für einzelne Elemente.

## Daten bauen
Die Skripte in `scripts/` erzeugen `docs/data/*.json` aus offenen Rohdaten (benötigt node für `npx mapshaper`, python3, für einige Skripte shapely).
- `build_de_kreise.sh` (+ `to_quizjson.py`, `laender_quizjson.py`): Deutschland.
- `build_id_ph.sh` (+ `prep_id_ph.py`, `to_quizjson_generic.py`): Indonesien, Philippinen. Lädt Rohdaten selbst nach `data/raw/gb/`.
- `build_americas.sh` (+ `prep_americas.py`): Brasilien, Argentinien, Peru, USA, Kanada, Mexiko.
- `build_plonkit.sh` (+ `prep_plonkit.py`): Vietnam, Kenia, Schweiz, Thailand, Frankreich, Costa Rica, Türkei, Vorwahlen Polen, Frankreich, Südafrika. Die Vorwahl je Stadt/Ort liegt in `data/raw/plonkit/` (aus Wikipedia-Infoboxen, siehe unten).
- `build_world.sh`: Globus-Länder. `build_globe_tiles.py`: Relief- und Meerestiefen-Kacheln.
- `innerpoint.py`: Punkt im Inneren eines Gebiets (von allen Bauskripten genutzt). `fix_points.py`: korrigiert diesen Punkt in vorhandenen Datensätzen.

### Neues Land hinzufügen
GeoJSON der Ebene beschaffen (z. B. geoBoundaries, Lizenz prüfen), Namen und Obergebiet (`group`) zuordnen, mit einem an `to_quizjson_generic.py` angelehnten Skript nach `docs/data/<id>.json` schreiben und in `docs/data/datasets.json` eintragen. Das Land in `docs/data/geoguessr-coverage.json` prüfen.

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
- Vietnam: geoBoundaries VNM ADM1 (gemeinfrei), 63 Provinzen vor der Reform 2025; Zuordnung zu den 34 neuen Provinzen nach Beschluss 202/2025/QH15. Kürzel aus den Anfangsbuchstaben (wie auf Schildern, z. B. TG = Tiền Giang).
- Kenia: RCMRD via geoBoundaries (gemeinfrei). Schweiz: swisstopo via geoBoundaries. Thailand, Costa Rica: OpenStreetMap (ODbL) via geoBoundaries. Türkei: OpenStreetMap via geoBoundaries (CC BY-SA 2.0). Frankreich: IGN (Licence Ouverte Etalab 2.0) via geoBoundaries; Telefonzonen 01–05 je Département.
- Polen, Vorwahlen: Gminy aus geoBoundaries POL ADM3 (OpenStreetMap, ODbL); jede Gmina bekommt die Vorwahl der Städte darin bzw. der nächstgelegenen (Infobox „strefa numeracyjna“ von 1022 Städten der polnischen Wikipedia, CC BY-SA).
- Südafrika, Vorwahlen: Gemeinden aus geoBoundaries ZAF ADM3 (Municipal Demarcation Board, OCHA; CC BY 3.0 IGO); je Gemeinde die häufigste Vorwahl ihrer Orte (Infobox „area_code“ von 960 Orten der englischen Wikipedia, CC BY-SA). Die echten Grenzen folgen nicht überall den Gemeindegrenzen.
- Globus-Relief und Meerestiefen: Mapzen Terrain Tiles (AWS Open Data), daraus erzeugt mit `scripts/build_globe_tiles.py`.
- Hintergrundkarte: OpenFreeMap, © OpenMapTiles, Daten © OpenStreetMap-Mitwirkende (ODbL).
- MapLibre GL JS: BSD-3-Clause, siehe `docs/vendor/LICENSE.txt`.
