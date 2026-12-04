# Changelog

Versionen nach [Semantic Versioning](https://semver.org/lang/de/): MAJOR.MINOR.PATCH.
Die Versionsnummer steht in `docs/app.js` (`APP_VERSION`) und im Hauptmenü. Auf `dev` trägt sie den Zusatz `-dev`.

## Ablauf
- Neue Funktionen entstehen auf `dev` und sind unter https://leonbaumgarten00.github.io/geo-quiz/dev/ testbar.
- Erst nach Leons Bestätigung wird `dev` in `main` übernommen, der Zusatz `-dev` entfernt und die Version als Tag `vX.Y.Z` markiert.
- `main` ist die Version unter https://leonbaumgarten00.github.io/geo-quiz/.

## Experimentell: Design „Aurora“ (Branch `experimental`, Version `-exp`)
- Völlig neue Oberfläche zum Ausprobieren, nicht für `dev`/`main` freigegeben
- Glasflächen mit Unschärfe und Lichtkante, Lichtkegel folgt dem Mauszeiger
- Hauptmenü: wabernder Polarlicht-Himmel (dunkel) bzw. Morgenhimmel (hell), Parallaxe, Lichthof hinter dem Globus, gestaffelter Einstieg
- Schriften Geist und Geist Mono; Logo mit Farbverlauf
- Ebenen als Segmentschalter mit gleitender Markierung; Länder-Chips zeigen das gewählte Land
- Übergänge: Kreisblende aus dem Startknopf ins Spiel und beim Wechsel der Darstellung, Zoom-Blende zurück ins Hauptmenü
- Spiel: Aufgabenleiste mit Fortschrittslinie, neue Frage gleitet herein, Ring und Funken an der Klickstelle, Wackeln bei Fehlern, Serie ab drei Treffern beim ersten Versuch
- Leuchtender Saum an der Staatsgrenze, neue Kartenfarben für hell und dunkel
- Ergebnis: Trefferquote als Ring, der sich füllt, Verteilung als Balken, Konfetti bei 100 % oder neuem Bestwert
- Einstellungen als Schublade (Handy: von unten) mit Wahl System/Hell/Dunkel
- Respektiert „Bewegung reduzieren“ des Systems
- Realistischer Globus: Satellitenbild NASA Blue Marble (gemeinfrei) als Kacheln in `docs/tiles/earth` (Stufe 0–4, erzeugt mit `scripts/earth_tiles.py`); spielbare Länder blau getönt, Länder ohne GeoGuessr abgedunkelt
- Tag und Nacht in Echtzeit: Nachtseite mit drei Dämmerungsstufen nach dem aktuellen Sonnenstand, Uhrzeit (UTC) in der Legende
- Sternenhimmel neu gezeichnet: Milchstraße mit Staubstreifen, Sternfarben nach Spektralklasse, helle Sterne mit Beugungsstrahlen, Funkeln, Sternschnuppen, Parallaxe
- Einflug zum Start: der Globus kommt aus der Ferne heran, die Tagseite zeigt nach vorn
- Hauptmenü liegt in beiden Darstellungen im Weltall

## 0.7.0 (in Arbeit auf dev)
- Globus: alle Länder anklickbar; nicht verfügbare Länder zeigen in der Kachel, dass sie noch fehlen und ob sie in GeoGuessr vorkommen
- Globus: Länder mit offizieller Street-View-Abdeckung (GeoGuessr) heben sich farblich ab, mit Legende; Liste und Quellen in `docs/data/geoguessr-coverage.json`
- Fehler behoben: Hinweis beim Überfahren nicht verfügbarer Länder auf dem Globus brach ab
- Deutschland: neue Ebene „Bundesländer“ (16), wählbar unter „Ebene“; Stadtstaaten haben einen Klickpunkt, Gebietsauswahl und Zusammenfassen entfallen hier
- Datensätze können `dotMax` (km²) setzen: bis zu dieser Fläche bekommt ein Gebiet einen Klickpunkt
- Quellenangabe der Karte wechselt jetzt mit dem gewählten Datensatz
- Indonesien: Ebenen „Provinzen“ (38, mit den neuen Papua-Provinzen von 2022, Gruppen nach Inselgruppen) und „Kabupaten & Kota“ (514, Gruppen nach Provinz; Kota mit gleichnamigem Kabupaten zusammenfassbar, 25 Paare)
- Philippinen: Ebene „Provinzen“ (82 Provinzen und Metro Manila, Gruppen nach den 18 Regionen; Maguindanao del Norte/del Sur seit 2022, Negros Island Region seit 2024, Sulu bei Zamboanga Peninsula seit 2025)
- Indonesien und Philippinen leuchten auf dem Globus als spielbar
- Datensätze können in `datasets.json` unter `labels` eigene Texte für „Zusammenfassen“, „Grenzen hervorheben“ und „Gruppe beim Namen“ setzen
- Globus: nur das angewählte Land leuchtet und pulsiert, die übrigen spielbaren Länder sind nur farblich abgehoben
- GeoGuessr-Länderliste neu geprüft (Stand GeoHints 2026-11-26): u. a. Panama, Namibia, Oman, Katar, Libanon, Kosovo, Zypern und Pakistan ergänzt; seltene Länder getrennt unter `rare`
- Fehler behoben: Beim Erkunden (und „Karte ansehen“ nach einer Runde) war der Name des angeklickten Gebiets hinter der Frageleiste verdeckt. Er steht jetzt groß in der Leiste, darüber Land und Gruppe; Meldungen erscheinen immer unter der Leiste
- Fehler behoben: Konsolenfehler beim Überfahren der Karte nach einem Wechsel der Ebene
- Brasilien: Ebene „Bundesstaaten“ (27, Gruppen nach Großregion) und Spezialebene „Vorwahlbereiche (DDD)“ (67 zweistellige Ortsvorwahlen, Gruppen nach Bundesstaat), beide aus den IBGE-Gemeinden zusammengesetzt
- Argentinien (24 Provinzen, Gruppen nach Region), Peru (26 Regionen inkl. Lima Metropolitana und Callao), USA (50 Staaten und DC, Gruppen nach Census-Region), Kanada (13 Provinzen und Territorien, Gruppen nach Region), Mexiko (32 Bundesstaaten)
- Spezialebenen, die über die üblichen Verwaltungsgebiete hinausgehen, stehen in der Ebenen-Auswahl mit ★ in Violett und erklären sich in einem Hinweis darunter (`"special": true` und `note` in `datasets.json`)
- Fehler behoben: Bei sehr großen Ländern (USA, Kanada) blieb die Karte leer, weil der Kartenbereich über den Pol hinausging

## 0.6.0 – 2026-12-04
- Neues Design: Logo „geoquiz“ mit Favicon, Schriften Space Grotesk und Inter
- Helle Darstellung „Papieratlas“ (Papier und Petrol) und dunkle Darstellung „Gletscher“ (Nachtblau und Eisblau), umschaltbar in den Einstellungen (Standard: wie im System)
- Spielansicht: schwebende Aufgabenleiste mit Statistik über der Karte, Schalter statt Häkchen in den Einstellungen
- Karten- und Globusfarben passen sich der Darstellung an
- Hauptmenü: Globus schwebt vor einem Sternenhimmel mit Milchstraße und Sternhaufen (auch in der hellen Darstellung), große Überschrift „geoquiz“
- App-Logo als Icon im Browser-Tab (SVG und PNG), als Homescreen-Icon (Apple) und im Web-App-Manifest
- Hauptmenü: Globus über den ganzen Bildschirm, schwebende Kachel nur für das gewählte Land, Erklärtext und Länderauswahl unter dem Logo, dunkleres Meer in der hellen Darstellung
- Knopf zum Wechseln des Farbthemas (hell/dunkel) neben dem Zahnrad, im Hauptmenü und im Spiel; die Auswahl „Darstellung“ in den Einstellungen entfällt
- „Kreisfreie Städte zusammenfassen“ jetzt in der Länder-Kachel statt in den allgemeinen Einstellungen
- Sprachen Deutsch und Englisch: Knopf mit Landesflagge neben Farbthema und Zahnrad, alle Texte übersetzt (Gebietsnamen bleiben in der Landessprache), Startsprache nach Browsereinstellung
- Hauptmenü startet ohne vorgewähltes Land
- Karte lässt oben Platz für die Aufgabenleiste, damit nichts verdeckt wird
- Schwerer Modus: gefundene Gebiete werden während der Runde nicht dauerhaft markiert (mit Erklärung am i-Symbol)

## 0.5.0 – 2026-12-04
- Versionsnummer im Hauptmenü und in den Einstellungen
- Testvorschau von `dev` unter `/dev/` (GitHub-Actions-Workflow)

## 0.4.0 – 2026-12-04
- Hauptmenü mit drehbarem Globus, verfügbare Länder leuchten
- Einstellungsmenü hinter dem Zahnrad
- Leistung: Gebäude, POIs, Relief u. a. aus der Straßenkarte entfernt, Kachelbereich begrenzt
- Nachbarländer sichtbar, Staatsgrenze dick, Bundesländergrenzen dünn und gestrichelt

## 0.3.0 – 2026-12-04
- Umzug auf GitHub Pages
- Karte mit MapLibre GL und Vektorkacheln von OpenFreeMap (flüssiges Zoomen)

## 0.2.0 – 2026-12-04
- Option: kreisfreie Städte mit gleichnamigem Landkreis zusammenfassen
- Straßenkarte mit Ortsnamen als Hintergrund

## 0.1.0 – 2026-12-04
- Klickquiz für die 400 Landkreise und kreisfreien Städte im Seterra-Stil
