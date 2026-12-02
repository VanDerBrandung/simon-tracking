# Stundenbuch – eigene Schichten, Stunden und Gehalt

Kleine iPhone-Web-App (PWA), in der eine Person ihre eigenen Schichten erfasst, den Verdienst sieht und die Stunden auswertet. Auf dem Home-Bildschirm heißt sie „Stundenbuch“.

- Schicht: Datum, Beginn und Ende erfassen, auch über Mitternacht (z. B. 22:00–06:00); das Gehalt wird live berechnet
- Stundenlohn: Standard 25,00 € für neue Schichten (unter Einstellungen änderbar), pro Schicht anpassbar; eine Schicht behält ihren Lohn, auch wenn sich der Standard später ändert
- Schichtliste: neueste zuerst, nach Monaten gruppiert mit Summen; Antippen bearbeitet, dort lässt sich eine Schicht auch löschen
- Auswertung für Dieser Monat, Letzter Monat, Dieses Jahr oder einen eigenen Zeitraum: Stunden, Gehalt, Schichten, Ø Stunden pro Schicht, Diagramm, Schichten und Stunden je Wochentag und die Schichten des Zeitraums
- Export eines Zeitraums als PDF oder CSV (für Excel)
- Backup und Import mit Erinnerung nach 14 Tagen
- Alle Daten bleiben lokal auf dem iPhone, es gibt keinen Server und keine Datenbank
- Nicht enthalten: Pausen, Steuern, Zuschläge oder Trinkgeld; gerechnet wird Zeit × Stundenlohn

## Daten sichern

Alle Daten liegen nur auf dem iPhone. Unter **Einstellungen** erstellt „Backup sichern“ eine Datei (`stundenbuch-backup-JJJJ-MM-TT.json`) mit allen Schichten und dem Standard-Stundenlohn – am besten in iCloud Drive ablegen. Gibt es Schichten und ist das letzte Backup älter als 14 Tage (oder fehlt es), erinnert die Schichtliste daran.

„Backup importieren“ spielt eine solche Datei wieder ein (z. B. auf einem neuen iPhone) und zeigt vorher eine Vorschau. Vorhandene Daten bleiben erhalten; zugeordnet wird über interne Kennungen, sodass keine Doppelten entstehen. Bei derselben Schicht gewinnt die zuletzt bearbeitete Fassung. Hinweis: Eine lokal gelöschte Schicht, die noch im Backup steht, ist nach dem Import wieder da. Backups anderer Apps (z. B. Schichtbuch) werden abgelehnt.

## Auf dem iPhone installieren

1. In **Safari** öffnen: <https://vanderbrandung.github.io/simon-tracking/>
2. Teilen-Symbol → **„Zum Home-Bildschirm“**
3. Ab jetzt über das Symbol starten; die App funktioniert auch offline.
4. Schichten erst **nach** der Installation eintragen: Safari und die Home-Bildschirm-App haben getrennte Daten, in Safari eingetragene Schichten erscheinen in der installierten App nicht.

> Wichtig: Die Daten liegen nur in dieser App auf diesem iPhone. Wird die App vom Home-Bildschirm gelöscht, sind auch die gespeicherten Schichten weg. Exportierte PDFs/CSVs und Backup-Dateien bleiben natürlich erhalten.

## Entwicklung

Voraussetzung: Node 22.

```bash
npm install
npm run dev      # lokaler Dev-Server
npm test         # Unit-Tests (Vitest)
npm run build    # Produktions-Build nach dist/
npm run preview  # Build lokal ansehen: http://localhost:4173/simon-tracking/
```

Aufbau:

- `src/domain/` – Lohnrechnung (`pay.ts`), Zeitrechnung (`time.ts`), Auswertung (`analytics.ts`), Backup-Regeln (`backup.ts`), Eingabe-Parsing, Formatierung, Zustandsänderungen
- `src/storage/` – Speichern in `localStorage` (Schlüssel `stundenbuch:v1`)
- `src/export/` – CSV, PDF (jsPDF), Backup-Datei, Teilen/Download
- `src/screens/`, `src/components/` – Oberfläche (Preact), Diagramm mit Chart.js

Chart.js und jsPDF stecken nicht im Haupt-Bundle: Chart.js wird erst mit dem Tab „Auswertung“ geladen, jsPDF erst beim PDF-Export.

Design und Plan: `docs/superpowers/specs/` und `docs/superpowers/plans/`.

## Veröffentlichen (GitHub Pages)

Einmalig im GitHub-Repo:

1. Repo **öffentlich** stellen (GitHub Pages ist für private Repos nur mit bezahltem Plan verfügbar).
2. Zuerst `main` pushen, danach `dev` (`git push -u origin main`, dann `git push -u origin dev`). Der erste Push legt das Repo-Standardbranch fest; der Workflow läuft nur auf `main`.
3. Unter *Settings → Branches* prüfen, dass `main` der Standardbranch ist.
4. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
5. Ist der Deploy-Job des ersten Workflow-Laufs fehlgeschlagen (Pages war noch nicht eingerichtet), unter *Actions* diesen Lauf mit *Re-run failed jobs* bzw. *Re-run all jobs* neu starten.

Danach baut und veröffentlicht der Workflow `.github/workflows/deploy.yml` die App bei jedem Push auf `main` (oder manuell unter *Actions → Deploy to GitHub Pages → Run workflow*). Entwickelt wird auf `dev`; zum Veröffentlichen `dev` nach `main` mergen. Installierte Apps holen sich Updates beim nächsten Start automatisch.
