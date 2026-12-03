# Lagermeldungen

Progressive Web App für Lagertablets: Meldung von Lagerplatzänderungen und Verschrottungen.

Der Startseiten-Header zeigt das WEGO-VTI-Logo (`icons/logo-wego-vti.png`) und die aktuelle
App-Version (`js/version.js`, `APP_VERSION`). Bei jeder inhaltlichen Änderung `APP_VERSION` sowie
`CACHE_NAME` in `sw.js` hochzählen, damit auf einen Blick erkennbar ist, welcher Stand auf einem
Tablet installiert ist.

## Funktionen

- **Lagerplatzänderung melden** – Artikelnummer, Art (**Hauptlagerplatz** oder **Referenzlagerplatz**,
  Pflichtauswahl), neuer Lagerplatz, Bemerkung. Wird beim Absenden sofort als Excel-Datei an
  `muenster@wego-vti.de` gemailt.
- **Verschrottung melden** – Artikelnummer, Menge, Grund, mindestens 1 Pflichtfoto (bis zu 4 Fotos), Bemerkung. Wird beim Absenden
  sofort als PDF (mit allen Fotos eingebettet) an `Martin.Jochheim@wego-vti.de` gemailt.
- **Massen-Lagerplatzkorrektur** – zur Inventurvorbereitung: Artikel scannen, aktuellen Hauptlagerplatz
  laut System (`data/artikel-lagerplatz.xlsx`) prüfen und ggf. korrigieren. Damit lässt sich **nur der
  Hauptlagerplatz** ändern (fester SAP-Massenupload); Referenzlagerplätze müssen einzeln über
  „Lagerplatzänderung melden“ erfasst werden – die Seite weist deutlich darauf hin. Mehrere Korrekturen
  werden auf der Seite gesammelt und gemeinsam als eine Excel-Datei an `muenster@wego-vti.de` gesendet –
  im festen SAP-Massenupload-Format `MATNR` (Artikelnummer), `WERKS`/`LGORT` (fest „106“), `LGPBE` (neuer
  Hauptlagerplatz), ohne weitere Spalten.
- **Lagerplatz-Erfassung (Kamera)** – Massenerfassung pro Lagerplatz: Lagerplatz wählen, dann die Kamera über die
  Ware halten; alle gleichzeitig sichtbaren Barcodes (EAN oder Artikelnummer) werden fortlaufend erfasst
  (`js/massScan.js`, `BarcodeDetector`). Ein Code zählt erst nach zwei Erkennungen. Ergebnis ist eine Liste
  der Artikel auf dem Platz – **keine Mengen**, jeder Artikel nur einmal – mit Abgleich gegen
  `artikel-lagerplatz.xlsx` (passt / abweichend / ohne Referenz / unbekannt). Versand als Excel an die
  Standort-Mailadresse.
  Zusätzlich wird – für Artikel, die laut System nicht auf diesem Lagerplatz stehen oder noch gar keinen Lagerplatz
  haben (ab v1.4.4) – eine zweite Excel-Datei im
  Format der Massen-Lagerplatzkorrektur (`MATNR`, `WERKS`, `LGORT`, `LGPBE`) mit dem erfassten Lagerplatz als neuem
  Hauptlagerplatz angehängt.
  Ist der erfasste Lagerplatz für einen Artikel bereits als **Referenzlagerplatz** eingetragen, warnt die App
  (rot im Kamerabild + Vibration, Hinweis in Liste und Mail); solche Artikel kommen nicht in die SAP-Datei,
  da die Massenänderung nur Hauptlagerplätze setzen kann.
  **Sammelversand (ab v1.4.0):** Mehrere Lagerplätze werden nacheinander erfasst („Lagerplatz abschließen –
  nächsten erfassen") und erst mit „Alles senden" in **einer** Mail verschickt (ein Bericht mit Spalte
  Lagerplatz, eine gemeinsame SAP-Datei). Die laufende Erfassung wird als Entwurf in der IndexedDB
  gespeichert und beim nächsten Öffnen fortgesetzt. Artikel, die in einer Runde auf mehreren Plätzen
  erfasst wurden, kommen nicht in die SAP-Datei, sondern werden in der Mail zum Klären aufgeführt.
- **Fehlbestand melden** – nur Artikelnummer (+ optionale Bemerkung), ohne Lagerplatz oder Menge. Wird
  beim Absenden sofort als einfache Text-Mail (kein Anhang) an `muenster@wego-vti.de` gemailt.
- Lagerplatzänderung, Verschrottung und Fehlbestand werden einzeln und sofort versendet, kein
  Sammel-Export nötig
- Nach Auswahl einer Artikelnummer (auch in Lagerplatzänderung, Verschrottung und Fehlbestand, nicht
  nur in der Massen-Lagerplatzkorrektur) wird – sofern in `data/artikel-lagerplatz.xlsx` hinterlegt –
  der aktuelle Lagerplatz laut System eingeblendet
- Artikelnummer & Lagerplatz per Barcode-/QR-Scan über die Tablet-Kamera erfassbar, mit
  Suche/Vorschlagsliste aus hinterlegten Listen (Fallback: manuelle Eingabe). Die Suche ist eine
  Volltextsuche über Nummer + Bezeichnung: mehrere durch Leerzeichen getrennte Suchbegriffe (z.B.
  „rigips feuchtraum") müssen alle irgendwo vorkommen, unabhängig von der Reihenfolge
- „Gemeldet von“ ist überall eine Pflicht-Auswahl aus der Mitarbeiterliste (`data/mitarbeiter.xlsx`) –
  keine Freitext-Eingabe, damit es keine anonymen Meldungen gibt
- Meldungen werden lokal auf dem Tablet gespeichert (IndexedDB, als Verlauf) und sind offline nutzbar –
  bei fehlgeschlagenem automatischem Versand gibt es auf der Startseite einen „Erneut senden“-Button
- Automatischer Mailversand über ein Google-Apps-Script-Webhook; Fallback: Download + E-Mail-Entwurf,
  falls der automatische Versand nicht erreichbar ist (Anhang muss dann manuell hinzugefügt werden)

- **Lagerplatz-Check** (ab v1.4.6, nur Standort 106) – Gegencheck je Lagerplatz: Lagerplatz wählen oder scannen,
  dann werden alle Artikel angezeigt, die laut `data/artikel-lagerplatz.xlsx` dort stehen. Ist der Platz für einen
  Artikel nur **Referenzlagerplatz**, wird er rot markiert und der Hauptlagerplatz genannt. Jeder Artikel lässt sich
  per Checkbox abhaken (Zähler „x von N abgehakt“). Es wird nichts gesendet; die Häkchen bleiben je Lagerplatz auf
  dem Tablet gespeichert (`localStorage`) und lassen sich je Platz zurücksetzen (`js/views/lagerplatzCheck.js`).
  Ab v1.4.7 auch per **Scan**: „Artikel per Kamera abhaken“ (Kamera bleibt offen, erkennt mehrere Codes) oder
  Einzelscan/Eingabe (Nummer/EAN). Steht ein gescannter Artikel laut System nicht auf dem Platz, wird er rot gemeldet
  und unter „Gescannt, aber laut System NICHT auf …“ mit seinem Systemplatz aufgelistet.

## Artikel- und Lagerplatzliste aktualisieren

Die Vorschlagslisten für die Formulare liegen als Excel-Dateien im Repo:

- `data/artikelliste.xlsx` – SAP-Exportformat, Spalten `Material` (Artikelnummer) + beliebig viele
  Text-Spalten (`Materialkurztext`, `Artikelkurztext 2`, `Materialkurztext 3`, …), die automatisch zu
  einer Bezeichnung zusammengefügt werden. Optionale Spalte `EAN` (als Text, nicht als Zahl formatieren): wird in der Artikelsuche (ab 6 Ziffern) und beim Scannen berücksichtigt, ein gescannter EAN wird direkt dem Artikel zugeordnet. Aktuell ca. 61.900 Artikel mit EAN. Mehrere EANs je Artikel (z.B. je Verpackungseinheit) stehen in derselben Zelle, durch „;" getrennt – alle gelten. Aktuell ca. 94.600 Artikel (SAP-MARA-Export vom 20.11.2026 plus Artikel, die an einem Standort auf einem Lagerplatz stehen).
- `data/lagerplatzliste.xlsx` – Spalte `Lagerplatz` (eine `Bezeichnung`-Spalte ist optional, wird aber
  aktuell nicht mitgeführt). Aktuell 265 Plätze.
- `data/artikel-lagerplatz.xlsx` – nur für die Massen-Lagerplatzkorrektur: welcher Artikel steht laut
  System aktuell auf welchem Lagerplatz (Spalten wie `artikelliste.xlsx` + `Lagerplatz` + optional
  `KZ Hlp`). Ein Artikel darf mehrfach vorkommen (mehrere Lagerplätze) – die Zeile mit `KZ Hlp` = „X“
  gilt als Hauptlagerplatz und wird in der App zuerst und mit „(Haupt)“ markiert angezeigt, weitere
  Lagerplätze folgen kommagetrennt (`js/refData.js`: `groupArtikelLagerplatz`). Aktuell ca. 2.480
  Artikel (Filiale/Lager „106“).
- `data/mitarbeiter.xlsx` – Spalte `Name`, füllt die „Gemeldet von“-Auswahl in allen Formularen (kein
  Freitext möglich). Bei Personalwechsel hier einfach Namen ergänzen/entfernen.

Erkannt werden außerdem die gängigen deutschen Varianten (`Artikelnummer`, `Bezeichnung`, `Beschreibung`
usw.) – siehe `js/refData.js`. Nur die erste Spalte (Nummer/Platz) muss über einen dieser Namen erkennbar
sein, weitere Spalten sind optional.

Um eine Liste zu aktualisieren: auf GitHub in den Ordner `data/` gehen, die jeweilige Datei öffnen und über
„Upload file“ durch eine neue Version mit denselben (oder erkennbaren) Spaltenüberschriften ersetzen
(Commit direkt im Browser). Es ist **keine Code-Änderung** nötig – die App liest beim nächsten Laden
automatisch die aktuelle Version. Tablets, die offline sind, nutzen bis zur nächsten Online-Verbindung
weiterhin die zuletzt geladene Version.

## Automatischer Mailversand einrichten

Jede Meldung wird beim Absenden einzeln per E-Mail über ein Google-Apps-Script-Webhook
(`apps-script/Code.gs`) verschickt – analog zur bestehenden WeGo-VTI-Unfallaufnahme-App. Empfänger und
Format sind je nach Meldungstyp fest hinterlegt (`js/export.js`):

| Meldungstyp | Empfänger | Format |
|---|---|---|
| Lagerplatzänderung | `muenster@wego-vti.de` | Excel (1 Zeile) |
| Verschrottung | `Martin.Jochheim@wego-vti.de` | PDF mit bis zu 4 eingebetteten Fotos (`js/pdf.js`) |
| Massen-Lagerplatzkorrektur | `muenster@wego-vti.de` | Excel im SAP-Format `MATNR`/`WERKS`/`LGORT`/`LGPBE` (1 Zeile je Korrektur, gesammelt) |
| Fehlbestand | `muenster@wego-vti.de` | Kein Anhang – reine Text-Mail |

Solange kein Script hinterlegt ist, fällt die App automatisch auf Download + vorausgefüllten
E-Mail-Entwurf zurück (Anhang muss dann manuell hinzugefügt werden).

Einrichtung (einmalig):

1. [script.google.com](https://script.google.com) → mit dem Google-Konto einloggen, das senden soll
   (z.B. `wegounfallapp@gmail.com`, gleiches Konto wie die Unfallaufnahme-App)
2. Neues Projekt anlegen, Inhalt von `apps-script/Code.gs` einfügen
3. „Bereitstellen“ → „Web-App“ → Ausführen als „Ich“, Zugriff „Jeder“ → Bereitstellen
4. Die erzeugte Exec-URL in `js/export.js` bei `MAIL_SCRIPT_URL` eintragen, committen
5. Bei späteren Code-Änderungen am Script: „Bereitstellungen verwalten“ → Stift → **neue Version** →
   Bereitstellen (sonst läuft weiterhin der alte Code)

**Bekanntes Risiko:** Bei der Unfallaufnahme-App wurden E-Mails vom Gmail-Absender an manche
`@wego-vti.de`-Adressen per SPF abgelehnt (bei `muenster@wego-vti.de` funktioniert es nachweislich).
Falls das bei `Martin.Jochheim@wego-vti.de` ebenfalls auftritt, muss die IT den Gmail-Absender
freischalten.

**Barcode-Erkennung auf iPhone/iPad (ab v1.4.2):** Safari (und Firefox, Chrome unter Windows) haben keine eingebaute
`BarcodeDetector`-API. Dafür sind `vendor/barcode-detector-polyfill.js` (npm `barcode-detector` 3.2.3, MIT) und
`vendor/zxing_reader.wasm` (zxing-wasm 3.1.6) eingebunden; `vendor/barcode-detector-setup.js` lädt die WASM-Datei lokal statt
vom CDN. Der Polyfill wird nur aktiv, wenn der Browser selbst keinen `BarcodeDetector` hat.

## Installation auf einem Tablet

1. Diese App über GitHub Pages öffnen (Chrome auf Android)
2. Menü → „Zum Startbildschirm hinzufügen“
3. Die App läuft danach wie eine installierte App, auch offline

## Entwicklung

Kein Build-Prozess nötig – reines HTML/CSS/JS. Lokal starten:

```
python -m http.server 8421
```

Danach `http://localhost:8421` öffnen.
