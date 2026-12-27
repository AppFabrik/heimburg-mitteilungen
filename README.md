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
- Neue Mängelmelder-Eingänge werden intern im Redaktionsportal gesammelt, lösen eine Push-Benachrichtigung aus und werden erst nach redaktioneller Bearbeitung als **Wichtiger Hinweis** veröffentlicht.
- Die Veröffentlichung nutzt für manuelle Beiträge und Mängelmelder-Hinweise denselben Button und denselben optionalen Facebook-/Instagram-Schalter. WhatsApp-Texte werden als Kopiervorlage bereitgestellt.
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

## Jimdo-Einbettung

Die drei separaten Mitteilungs-/Hinweisbereiche werden als unabhängige Iframes eingebunden:

```html
<iframe src="https://appfabrik.github.io/heimburg-mitteilungen/embed/news/"
        title="Aktuelle Meldungen aus Heimburg" loading="lazy"
        style="width:100%;height:520px;border:0;"></iframe>

<iframe src="https://appfabrik.github.io/heimburg-mitteilungen/embed/notices/"
        title="Wichtige Hinweise aus Heimburg" loading="lazy"
        style="width:100%;height:420px;border:0;"></iframe>

Mängelmelder-Hinweise erscheinen nach redaktioneller Freigabe automatisch in diesem Bereich **Wichtige Hinweise**. Ein zusätzlicher Mängelmelder-Iframe ist dafür nicht erforderlich.
```

Der bereits bestehende Veranstaltungs-Iframe bleibt unverändert. Die Höhen können im Jimdo-HTML-Element an die tatsächliche Zahl der Einträge angepasst werden.
