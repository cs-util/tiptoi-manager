# Tiptoi Manager (GitHub Pages)

Webseite, mit der man Audiodateien (`.gme`) für Tiptoi-Bücher und -Spiele findet und direkt auf den Stift kopiert,
ohne eigenen Server: https://cs-util.github.io/tiptoi-manager/

Fork von [nico-martin/tiptoi-manager](https://github.com/nico-martin/tiptoi-manager). Die alte Katalog-Schnittstelle von
Ravensburger liefert inzwischen leere Listen, und die `.gme`-Dateien lassen sich von einer fremden Seite aus nicht per
Skript laden. Diese Version bringt deshalb eine eigene Bücherliste mit und lässt den Browser die Datei herunterladen.

## Ablauf

1. Stift per USB anschließen, "Stift verbinden" tippen und den Ordner des Stifts wählen. Die Seite fragt dabei gleich
   nach dem Schreibrecht. Fehlt `tiptoi.ico`, warnt sie; man kann trotzdem weitermachen.
2. Buch suchen und "Download" tippen. Das Fenster zeigt je Audiodatei einen Link; der Browser speichert die Datei im
   Download-Ordner.
3. "Datei auswählen" und die heruntergeladenen Dateien wählen (mehrere auf einmal geht). Die Seite ordnet sie am Namen
   zu (auch wenn das Handy " (1)" angehängt hat) und prüft Dateikopf und Größe.
4. "Auf den Stift kopieren". Solange "Stift nicht abziehen" dasteht, schreibt sie; danach liest sie die Größe zurück
   und meldet "Fertig". Den Stift vor dem Abziehen auswerfen.

"Installiert" zeigt die Seite erst, wenn alle Dateien eines Produkts mit Name und Größe auf dem Stift liegen; sonst
"Aktualisieren" oder "Unvollständig". Kopierte Dateien hebt sie im Browser auf ("Meine Tiptois") und kann sie später
ohne Netz erneut kopieren.

Nötig ist ein Browser mit Ordnerzugriff (File System Access API): Chrome auf Android, Chrome, Edge oder Opera auf dem
Computer.

## Bücherliste

`public/catalog/de_DE.json` enthält Produkte, Bild-Adressen und Audiodateien (Name, Adresse, Version, Größe). Quelle
sind `https://cdn.ravensburger.de/db/tiptoi2.csv` und die Serviceseite von Ravensburger. Audiodateien liegen nicht im
Repository.

- Von Hand auffrischen: `npm run catalog:update`. Das Skript bricht ab und lässt die alte Liste stehen, wenn die neue
  kaputt aussieht (zum Beispiel keine Dateien, doppelte Dateinamen, fremde Adressen).
- Automatisch: `.github/workflows/refresh-catalog.yml` läuft montags (und von Hand über "Run workflow"). Es frischt
  die Liste auf, lässt Tests und Build laufen, committet erst danach als `github-actions[bot]` und veröffentlicht die
  Seite im selben Lauf.
- **Weniger Dateien:** Fehlen mehr als 5 % der Dateien (gemessen am bisherigen Höchststand `peakFiles` in der Liste),
  hält das Skript die neue Liste zurück und merkt sich in `tools/catalog/decline.json`, welche Dateien fehlen. Fehlen
  in vier wöchentlichen Läufen über mindestens drei Wochen genau dieselben Dateien, übernimmt es die Liste und setzt
  `peakFiles` neu. Ein einmaliger Einbruch (kaputte CSV) wird so nie veröffentlicht. Unter der Hälfte der Dateien
  übernimmt es nie von selbst; diese Grenze misst sich am höchsten Stand `floorFiles`, den nur eine Übernahme von Hand
  senkt. Ein Lauf zählt nur, wenn er mindestens 5 Tage nach dem zuletzt gezählten liegt.
- **Von Hand übernehmen**, wenn der Rückgang sicher echt ist: unter "Actions", "Refresh book list", "Run workflow"
  das Häkchen "Publish a list with fewer files at once" setzen (lokal: `npm run catalog:update -- --accept-decline`).
  Das übernimmt die Liste sofort, setzt `peakFiles` und `floorFiles` neu und leert `tools/catalog/decline.json`; unter die Hälfte
  geht es auch so nicht (gemessen an der zuletzt veröffentlichten Liste).
- **Benachrichtigung:** Ein zurückgehaltener oder abgebrochener Lauf endet als fehlgeschlagen. GitHub schickt dann
  eine Mail, bei Zeitplänen an die Person, die den Zeitplan im Workflow zuletzt geändert hat (Einstellung unter
  "Settings, Notifications, Actions").
- **In einem Fork sind Zeitpläne zunächst aus.** Unter "Actions" die Workflows einschalten, sonst läuft die
  Auffrischung nie. GitHub schaltet Zeitpläne in öffentlichen Repositories nach 60 Tagen ohne Commit ab; die
  Auffrischung schreibt deshalb spätestens alle 28 Tage das Prüfdatum fort, und ein zurückgehaltener Rückgang
  committet jede Woche `tools/catalog/decline.json`.

## Veröffentlichen

`.github/workflows/deploy.yml` baut die Seite bei jedem Push auf `main` und stellt sie auf GitHub Pages. In den
Repository-Einstellungen unter "Pages" muss als Quelle "GitHub Actions" gewählt sein. Die Seite liegt unter
`/tiptoi-manager/`; bei einem anderen Repository-Namen muss `BASE` in `vite.config.ts` angepasst werden.

## Entwickeln

```sh
npm ci
npm test        # Logik der App (src/logic) und der Liste (tools/catalog), node:test
npm run build   # tsc und vite build nach dist/
npm run dev
```
