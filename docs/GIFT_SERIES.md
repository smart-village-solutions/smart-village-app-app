# Lokale Geschenkserien

## Aktivierung pro Kunden-App

Im versionsbezogenen CMS-Dokument `globalSettings` den Eintrag `giftSeries` unter den bestehenden `settings` ergänzen. Die Freischaltung erfordert `enabled: true`. Das folgende Beispiel enthält die vorläufigen Texte für Detmold.

```json
{
  "settings": {
    "giftSeries": {
      "enabled": true,
      "messages": [
        {
          "fromAge": 1,
          "body": "Im F.I.T. in der Schülerstraße wird dein Anspruch geprüft. Dort kannst du dein Geschenk abholen."
        },
        {
          "fromAge": 12,
          "body": "Im PuB.IT in der Schülerstraße wird dein Anspruch geprüft. Dort kannst du dein Geschenk abholen."
        }
      ]
    }
  }
}
```

Die App wählt den Text mit dem höchsten passenden `fromAge` anhand des Alters am Geschenkgeburtstag. Ohne passenden Text verwendet sie einen allgemeinen Hinweis zur Abholung. Die folgenden Felder in `settings.giftSeries` sind optional.

| Feld | Standard | Bedeutung |
| --- | --- | --- |
| `notificationTitle` | `Dein neues Geschenk liegt vor.` | Titel beider Mitteilungen |
| `maxAge` | `18` | Letztes teilnahmeberechtigtes Alter (1–18) |
| `intervalYears` | `2` | Jahre zwischen Geschenken (1–18) |
| `leadDays` | `14` | Vorlauf in Kalendertagen (0–365). Bei 0 gibt es nur die Geburtstagsmitteilung. |
| `hour` | `9` | Ortszeit in vollen Stunden (0–23) |
| `contentName` | `giftSeriesContent` | Name der öffentlichen JSON-Datei mit den redaktionellen Inhalten |

Bei Deaktivierung blendet die App die CMS-Kachel aus und entfernt beim Abgleich die geplanten Mitteilungen der gespeicherten Geschenkserien. Die lokalen Einträge bleiben für eine spätere Aktivierung erhalten. Änderungen an Regeln und Texten werden beim Laden der Einstellungen auch auf bestehende Serien angewendet.

## Services-Kachel und Seiteninhalt

Die Services-Kachel wird im CMS als Eintrag im Array `homeService` an der gewünschten Position angelegt. Beispiel mit vorläufigem Titel und Geschenk-Symbol

```json
{
  "title": "Geschenkserie",
  "accessibilityLabel": "Geschenkserie",
  "iconName": "gift",
  "routeName": "GiftSeries",
  "params": {
    "title": "Geschenkserie"
  }
}
```

`title` beschriftet die Kachel, `accessibilityLabel` ist ihr Vorlesetext und `params.title` setzt den Seitentitel. Für das offizielle Logo das Feld `iconName` durch `icon` mit der Bild-URL ersetzen.

Die öffentliche JSON-Datei `giftSeriesContent` nimmt in `forAbove` und `forBelow` HTML inklusive redaktioneller Bilder auf. Beide Felder sind optional. Auch ohne diese Inhalte können Familien ihre Einträge verwalten.

Unter „Meine Geschenkserien“ zeigt die App pro Kind den nächsten Geburtstag und das Geburtsdatum. „Neue Geschenkserie anlegen“ öffnet das Formular. Nach dem Speichern erscheint der Eintrag in der Übersicht. Ein Tipp auf die Zeile eines Kindes öffnet dessen Geschenkserie. Dort lässt sich die Serie nach Bestätigung löschen.

Beim Anlegen lässt sich der Erinnerungszeitpunkt pro Kind wählen. „Am Geburtstag“ plant eine einzelne Mitteilung. Bei einem Vorlauf (z. B. 3 oder 14 Tage) ist eine zusätzliche Mitteilung am Geburtstag voreingestellt und lässt sich abschalten. Auf der Bearbeitungsseite übernimmt „Speichern“ die geänderten Zeiten. Beim Zurückgehen ohne Speichern gilt die bisherige Auswahl. Ein bereits verstrichener Zeitpunkt wird übersprungen. Ohne persönliche Auswahl gilt weiterhin der Vorlauf aus `settings.giftSeries.leadDays`.

Vorname und Geburtsdatum liegen mit einer zufälligen lokalen ID und dem ersten Geschenkalter im AsyncStorage des Geräts. Beim Anlegen am Geburtstag zählt der heutige Termin bis unmittelbar vor der eingestellten Ortszeit. Danach beginnt die Serie am nächsten Geburtstag. Der 29. Februar fällt in Gemeinjahren auf den 28. Februar. Diese Regeln stehen in `src/giftSeries/plan.ts`.

Bei einem Zeitzonenwechsel passt die App ausstehende Mitteilungen an die neue Ortszeit an. Zustellbestätigungen bleiben bis zu drei Tage ab dem geplanten Zeitpunkt erhalten, damit eine bereits zugestellte Erinnerung dabei nicht erneut eingeplant wird.

Beim Start und bei Rückkehr in den Vordergrund gleicht die App ihre geplanten Mitteilungen mit dem Gerät ab. Bei fehlender Systemberechtigung bleiben die Einträge erhalten. Auf iOS und Android teilen sich Abfall-, Veranstaltungs- und Geschenkerinnerungen ein Budget von insgesamt 60 ausstehenden lokalen Mitteilungen. Andere bereits geplante Mitteilungen zählen mit. Abfall-Sync-Hinweise behalten reservierte Plätze. Die übrigen Plätze erhalten die nächsten Abfall-, Veranstaltungs- und Geschenkerinnerungen nach Auslösezeit. Bei gleicher Zeit entscheidet die Erinnerungs-ID. Verdrängte Erinnerungen bleiben gespeichert und können beim nächsten Abgleich auch offline nachrücken, solange ihr Auslösezeitpunkt noch bevorsteht. Die Zustellung erfolgt durch das Betriebssystem.

Beim ersten Speichern erscheint die Geschenkserie in der Liste, bevor die App die Systemberechtigung anfragt. Die App plant Geschenkerinnerungen, wenn die Systemberechtigung und der Push-Schalter in der App aktiv sind. Ist nur der Push-Schalter deaktiviert, bietet die Übersicht in einem Dialog an, die App-Einstellungen zu öffnen. Nach dem Schließen des Dialogs bleibt der Zugang zu den Einstellungen unter der Liste sichtbar.

Beim Ausschalten des App-Schalters pausiert die App geplante Geschenkerinnerungen und behält die Einträge. Beim Wiedereinschalten plant sie die noch zukünftigen Erinnerungen erneut.
