# Changelog

Versionen nach [Semantic Versioning](https://semver.org/lang/de/): MAJOR.MINOR.PATCH.
Die Versionsnummer steht in `docs/app.js` (`APP_VERSION`) und im Hauptmenü. Auf `dev` trägt sie den Zusatz `-dev`.

## Ablauf
- Neue Funktionen entstehen auf `dev` und sind unter https://leonbaumgarten00.github.io/geo-quiz/dev/ testbar.
- Erst nach Leons Bestätigung wird `dev` in `main` übernommen, der Zusatz `-dev` entfernt und die Version als Tag `vX.Y.Z` markiert.
- `main` ist die Version unter https://leonbaumgarten00.github.io/geo-quiz/.

## 1.13.1 (in Arbeit auf dev)
- Supabase-Projekt (Frankfurt) eingetragen: der Konto-Bereich in den Einstellungen ist jetzt sichtbar

## 1.13.0 (in Arbeit auf dev)
- Konto und geräteübergreifender Fortschritt (optional): In den Einstellungen unter „Konto“ per Login-Link an die E-Mail (optional mit Google) anmelden. Wiederholen-Fortschritt, Bestwerte und Einstellungen werden dann über Supabase auf allen Geräten abgeglichen. Ohne Anmeldung bleibt alles nur im Browser
- Abgleich: je Region gilt die zuletzt gegebene Antwort (Einträge tragen jetzt einen Zeitstempel), Bestwerte: der bessere Lauf, Einstellungen: die neuere Wahl. Beim ersten Anmelden werden die Daten des Browsers mit dem Konto zusammengeführt
- Neu: `docs/cloud.js`, `supabase/schema.sql` (Tabelle mit Row Level Security), Anleitung `SUPABASE.md`; supabase-js 2.120.0 liegt in `docs/vendor/` und wird erst bei Bedarf geladen
- Der Konto-Bereich erscheint erst, wenn in `docs/cloud.js` Project URL und Publishable key eingetragen sind

## 1.12.0 (in Arbeit auf dev)
- Neue Länder und Ebenen aus den Lernempfehlungen von Plonkit: Vietnam (63 Provinzen vor der Reform 2025 mit ihren Kürzeln, gruppiert nach den 34 Provinzen seit 2025), Kenia (47 Counties), Schweiz (26 Kantone), Thailand (77 Provinzen), Frankreich (96 Départements), Costa Rica (7 Provinzen), Türkei (81 Provinzen)
- Neue Spezialebenen für Vorwahlen: Polen (erste Ziffer der Ortsvorwahl, 9 Zonen), Frankreich (Telefonzonen 01–05), Südafrika (36 Ortsvorwahlen 0XY, Grenzen auf Gemeindeebene angenähert)
- Eingeben: Vietnam akzeptiert auch das Kürzel (z. B. „TG“ für Tiền Giang), Vorwahlen auch ohne führende 0. „đ“ zählt beim Tippen als „d“
- Bauskript `scripts/build_plonkit.sh` (+ `prep_plonkit.py`); Vorwahl je Stadt/Ort aus den Wikipedia-Infoboxen in `data/raw/plonkit/`
- Noch ohne Fun-Facts für die neuen Ebenen

## 1.11.1 (in Arbeit auf dev)
- Fehlerbehebung Hauptmenü: Ein Klick (oder Tippen) ins All neben dem Globus wählte ein Land aus, und beim Darüberfahren erschien ein Ländername. MapLibre bildet Punkte außerhalb der Globusscheibe auf den Horizont ab; Klick und Hover zählen jetzt nur noch auf der Scheibe

## 1.11.0 (in Arbeit auf dev)
- Fun-Facts jetzt für alle Länder und Ebenen (bisher nur Indonesien Kabupaten & Kota): Deutschland Landkreise & kreisfreie Städte (400, jeweils mit Kfz-Kennzeichen als Eselsbrücke) und Bundesländer (16), Indonesien Provinzen (38), Philippinen Provinzen (83), Brasilien Bundesstaaten (27) und Vorwahlbereiche (67, welche Städte die Vorwahl abdeckt), Argentinien (24), Peru (26), USA (51), Kanada (13), Mexiko (32). Insgesamt 1291 Regionen
- Quellen: deutsche Wikipedia für Deutschland, englische Wikipedia für alle anderen Länder; Kennzeichen aus Wikidata

## 1.10.0 (in Arbeit auf dev)
- Neu: Einstellung „Regionsgrenzen ausblenden (Straßenkarte)“. Die Grenzen und Klickpunkte der Regionen sind unsichtbar, die Region findet man nur über Städte, Flüsse und Straßen wie in GeoGuessr. Die Flächen bleiben unsichtbar anklickbar, der Hover-Hinweis entfällt (er würde den Umriss verraten). Nach der Antwort erscheint die Region mit Farbe und Umriss, ein falsch geklicktes Gebiet leuchtet wie gewohnt rot auf. Im schweren Modus verschwindet sie danach wieder
- Bei der leeren Karte ist die Option ausgegraut, weil die Gebiete dort nur durch ihre Grenzen sichtbar sind

## 1.9.0 (in Arbeit auf dev)
- Neu: Fun-Facts als Eselsbrücke. Nach jeder Region (richtig getroffen oder Lösung gezeigt, in beiden Spielmodi) und beim Antippen in „Karte erkunden“ erscheint eine Kachel mit einem kurzen Fakt zur Region und einem Link zur Quelle. Desktop: unten links; Handy: unten über die Breite, per Tippen auf den Kopf einklappbar. Abschaltbar in den Einstellungen („Fun-Fact nach jeder Antwort zeigen“)
- Fakten liegen je Ebene in `docs/data/facts/<ebene>.json` (Verweis über `facts` in `datasets.json`), getrennt von `app.js`
- Erste Ebene: Indonesien Kabupaten & Kota, alle 514 Regionen, auf Deutsch zusammengefasst aus der Einleitung der englischen Wikipedia-Artikel

## 1.8.0 (in Arbeit auf dev)
- Neu: Wiederholen mit verteiltem Wiederholen (Leitner-Stufen). Jede Antwort in jeder Runde wird je Ebene und Region gespeichert, für Auswählen und Eingeben gemeinsam. Falsch oder erst beim 3. Versuch: die Region ist heute wieder fällig. Beim 1. Versuch richtig: eine Stufe weiter, sie kommt erst nach 1, 3, 7, 14 und zuletzt 30 Tagen wieder. Beim 2. Versuch: eine Stufe zurück. Noch nicht fällige Regionen rücken nicht vor
- Die Länder-Kachel zeigt, wie viele Regionen der aktuellen Auswahl (auch bei mehreren Gebieten) heute fällig sind, mit Knopf „Wiederholen“ und einem Balken sicher / im Lernen / neu. Die Länder-Chips tragen ein Abzeichen mit der Zahl fälliger Regionen, die Ebenen-Liste den Zusatz „· n fällig“
- Nach einer Wiederholungsrunde geht es mit „Weiter wiederholen“ direkt mit dem weiter, was noch fällig ist. Wiederholungsrunden zählen nicht für Bestwerte

## 1.7.0 (in Arbeit auf dev)
- Neu: Die Halterung des Tischglobus im Hauptmenü ist jetzt ein in Blender modelliertes, realistisch gerendertes 3D-Modell statt einer Zeichnung: Halbmeridian mit Gradteilung, Achsstifte mit Sechskantmuttern, geschwungener Tragarm, gedrechselte Säule und zweistufiger Sockel. Hell: Messing auf mattem Palisander, dunkel: Stahl auf nachtblauem Lack. Die Bilder (`docs/staender-hell.webp`, `docs/staender-dunkel.webp`) sitzen wie bisher genau an der Globusscheibe; das Modell entsteht mit `blender/globusstaender.py`

## 1.6.0 (in Arbeit auf dev)
- Neu: Mehrfachauswahl beim Gebiet. Die Auswahl in der Spieleinstellungskachel ist jetzt eine aufklappbare Liste mit Haken, in der man beliebig viele Gruppen gleichzeitig wählen kann, z. B. Bayern und Baden-Württemberg für die Landkreise genau dieser beiden Bundesländer, oder mehrere Inselgruppen bzw. Provinzen bei Indonesien. Gilt für alle Länder und Ebenen mit Gebietsfilter. „Alle“ hebt die Einzelauswahl auf; Bestwerte werden je Kombination gespeichert, bisherige Bestwerte für einzelne Gebiete bleiben erhalten

## 1.5.4 (in Arbeit auf dev)
- Fehlerbehebung: Bei 40 Gebieten lag der gespeicherte Mittelpunkt außerhalb des Gebiets, vor allem bei Landkreisen rund um eine gleichnamige kreisfreie Stadt (z. B. Bamberg, Passau, Regensburg) und bei Brandenburg (Punkt lag in Berlin), außerdem einige Gebiete in Indonesien, auf den Philippinen, Salta und Tabasco. Beim Eingeben zeigte der Pfeil des Eingabefelds dadurch auf das falsche Gebiet. Diese Gebiete haben jetzt einen Punkt in ihrem Inneren (größter Abstand zum Rand)
- Bauskripte: neues `scripts/innerpoint.py`, das alle Bauskripte nutzen; `scripts/fix_points.py` korrigiert vorhandene Datensätze

## 1.5.3 (in Arbeit auf dev)
- Fehlerbehebung Eingeben: Die Tippfehler-Toleranz nahm auch den Namen eines anderen Gebiets als richtig an (z. B. „South Carolina“ für North Carolina, „Hamburg“ für Harburg, „Davao del Sur“ für Lanao del Sur). Jetzt zählt das als falsch
- Fehlerbehebung: Wer ein Land oder eine Ebene wählt und sofort „Spiel starten“ drückt, spielte noch den alten Datensatz (oder beim ersten Mal blieb die App hängen); bei schnell nacheinander gewählten Ländern konnte das falsche Land geladen werden. Die Knöpfe warten jetzt, bis die Karte geladen ist, und nur die zuletzt gewählte zählt
- Fehlerbehebung: „Karte erkunden“ nach „Fehler üben“ zeigte nur die Fehler-Gebiete der letzten Runde, jetzt wieder die ganze Auswahl
- Leistung: Der Globus im Hauptmenü zeichnet nicht mehr ununterbrochen neu, solange kein Land gewählt ist (schont den Akku)

## 1.5.2 (in Arbeit auf dev)
- Eingeben: Die Meldung „Richtig: …“ nach einer richtigen Antwort ist wieder lesbar. Sie wurde vorher zu einer winzigen Ellipse zusammengedrückt, weil ihre Klasse `info` mit der des ⓘ-Symbols zusammenfiel
- Auswählen: Pro Region zählen höchstens drei Fehlklicks in die Statistik. Sobald die richtige Region rot blinkt, wirken sich weitere Fehlklicks nicht mehr auf die Treffsicherheit aus

## 1.5.1 (in Arbeit auf dev)
- Tischglobus-Halterung überarbeitet: Halbmeridian (etwas mehr als ein Halbkreis) statt vollem Ring, mit Gradteilung, Kanten und Glanzlicht; Achsstifte mit Kappen; geschwungener Tragarm außen am Globus vorbei zur Meridianmitte; gedrechselte Säule und runder, zweistufiger Sockel (hell Holz mit Messing, dunkel lackiert mit Metall)

## 1.5.0 (in Arbeit auf dev)
- Globus im Hauptmenü als Tischglobus: Halterung mit Meridianring (Gradstriche), Achse und Standfuß, hell in Messing, dunkel in kühlem Metall. Die Erdachse ist wie bei einem echten Globus um 23,4° geneigt; gedreht wird um die Achse, nach oben/unten kippen nur begrenzt
- Größe und Lage des Globus passen sich dem freien Platz an (unter der Überschrift, neben bzw. über der Länder-Kachel), damit Ring und Fuß immer ganz sichtbar sind, auch auf dem Handy hoch und quer

## 1.4.0 (in Arbeit auf dev)
- Indonesien, Kabupaten & Kota: unter „Gebiet“ lässt sich jetzt auch nach Inselgruppe spielen (Sumatra, Jawa, Bali & Nusa Tenggara, Kalimantan, Sulawesi, Maluku, Papua), zusätzlich zur Auswahl nach Provinz. Maluku und Papua tragen den Zusatz „kaum in GeoGuessr“ und zeigen beim Auswählen einen Hinweis, dass sie dort praktisch nicht vorkommen
- Datensätze können Obergruppen haben (`sups` in `datasets.json`, `sup` je Gebiet); sie erscheinen in der Gebietsauswahl als eigener Abschnitt vor den Gruppen

## 1.3.0 (in Arbeit auf dev)
- Globus im Hauptmenü detaillierter (Variante A aus der Globus-Vorschau): Gebirge plastisch schattiert, im Meer helle Schelfmeere und dunklere Tiefsee. Farben, Legende und Sternenhimmel bleiben wie bisher. Höhendaten: Mapzen Terrain (AWS Open Data), als Kacheln in `docs/globe/` (erzeugt mit `scripts/build_globe_tiles.py`)

## 1.2.0 (in Arbeit auf dev)
- Töne (Set „Tropfen“ aus der Sound-Vorschau): kurzer Klick bei Knöpfen, positiver Ton bei richtiger und tiefer Ton bei falscher Antwort, in beiden Spielmodi. Die Töne werden im Browser erzeugt (keine Audiodateien). In den Einstellungen mit „Töne abspielen“ abschaltbar, die Wahl wird gespeichert

## 1.1.1 (in Arbeit auf dev)
- Fehlerbehebung: Im Spiel ließ sich die Karte bei großen Ländern (USA, Kanada) nicht verschieben, nur zoomen, vor allem auf dem Handy. Ursache: Der erlaubte Kartenbereich endete genau an der Datumsgrenze (sperrt in MapLibre das Verschieben) und war auf schmalen/flachen Bildschirmen kleiner als die Ansicht. Der Bereich ist jetzt immer etwas größer als der Bildschirm und wird beim Drehen des Handys neu berechnet

## 1.1.0 (in Arbeit auf dev)
- Handy-Layout überarbeitet (Desktop unverändert): keine überlappenden Kacheln mehr, Hoch- und Querformat getrennt angepasst
  - Hauptmenü: Länder-Kachel als ein-/ausklappbares Blatt am unteren Rand (quer: rechts), klappt beim Drehen des Globus ein und beim Wählen eines Landes auf; „Spiel starten“ bleibt immer sichtbar
  - Beschreibung („Worum geht’s?“) und Globus-Legende ein-/ausklappbar, Länder-Chips als wischbare Zeile
  - Spielleiste in einer Zeile: Zurück, Frage mit Pfeilen und Werten, Knöpfe für Sprache/Farbthema/Einstellungen hinter einem „…“-Menü
  - Ergebnis-Kachel einklappbar, damit die Karte darunter sichtbar und bedienbar ist; Knöpfe bleiben unten sichtbar
  - Quellenangabe der Karte auf dem Handy eingeklappt (Tippen auf „i“)

## 1.0.0 – 2026-12-04
Erste stabile Version. Enthält alles, was auf dev als 0.7.0 entwickelt wurde.
- Neuer Spielmodus „Eingeben“ neben „Auswählen“ (Wahl im Menü unter „Spielmodus“): ein Gebiet wird markiert und herangezoomt, über ihm erscheint ein Eingabefeld für den Namen, bei Spezialebenen mit Nummern (DDD) für die Vorwahl. Groß-/Kleinschreibung, Akzente, Satzzeichen und kleine Tippfehler sind egal, ä = ae; Zusätze wie „(Stadt)“ oder „Kota“ dürfen fehlen. Nach drei Fehlversuchen wird die Lösung gezeigt. Bestwerte getrennt je Modus
- Pfeile links und rechts in der Frageleiste (und Pfeiltasten im Auswählen-Modus): zur vorherigen/nächsten offenen Region springen; Fehlversuche pro Region bleiben erhalten
- Knopf oben links ist jetzt ein beschrifteter, farbig umrandeter „Zurück“-Knopf statt des Logos
- Beschreibung auf der Startseite an die aktuellen Länder und Ebenen angepasst (nicht mehr nur Landkreise)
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
