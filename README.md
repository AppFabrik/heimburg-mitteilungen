# Heimburg Mitteilungen

Installierbare, mobiloptimierte PWA für die öffentlichen Bereiche **Aktuelle Meldungen** und **Wichtige Hinweise** auf der Heimburger Website.

## Geplante Funktionen

- Aktuelle Meldungen: erstellen, bearbeiten, veröffentlichen und löschen
- Wichtige Hinweise: priorisierte Hinweise mit Ablaufdatum
- Direkter Foto-Upload aus Kamera oder Galerie
- Kartenansicht mit vollständigem Text und vergrößertem Bild
- Öffentliche Einbettung in Jimdo Creator
- Gemeinsamer, geschützter Administrationsbereich
- Responsive Darstellung: drei Spalten am Desktop, untereinander auf Mobilgeräten

## Datenquellen und Abgrenzung

- Dieses Projekt verwendet das eigene Supabase-Projekt **Heimburg Mitteilungen**.
- Öffentliche, freigegebene Mängelmelder-Meldungen sollen später ausschließlich lesend aus dem bestehenden Mängelmelder eingebunden werden.
- Veranstaltungstermine bleiben im bestehenden Veranstaltungskalender. Sie werden hier nicht dupliziert.
- Personenbezogene Einreicher- und interne Verwaltungsdaten werden niemals öffentlich ausgegeben.

## Sicherheit

- Alle Tabellen im exponierten Schema erhalten Row Level Security (RLS).
- Öffentliche Besucher erhalten nur lesenden Zugriff auf ausdrücklich veröffentlichte Inhalte.
- Schreib- und Verwaltungsaktionen sind ausschließlich für berechtigte Administrationskonten vorgesehen.
- Supabase-Service-Role- oder Secret-Keys dürfen niemals in Browser-Code oder Git eingecheckt werden.
- Zugangsdaten gehören ausschließlich in lokale Umgebungsvariablen bzw. geschützte Deployment-Secrets.

## Entwicklungsstand

Grundlegende Projektbeschreibung. Anwendungscode, Datenbankschema und GitHub-Supabase-Deployment werden schrittweise ergänzt und geprüft.

## Lokale Einrichtung

Sobald das App-Grundgerüst ergänzt ist:

1. Abhängigkeiten installieren.
2. Lokale Umgebungsvariablen aus `.env.example` übernehmen.
3. Supabase-Projekt-URL und Publishable Key lokal eintragen.
4. Entwicklungsserver starten.

Es werden keine echten Schlüssel oder Passwörter in diesem Repository gespeichert.
