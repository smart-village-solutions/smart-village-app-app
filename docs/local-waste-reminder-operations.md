# Lokale Abfall-Erinnerungen: Android-Diagnose

## Verifizierte Android-Basis

Die Prüfung mit Expo SDK 54 und `expo-notifications` 0.32.17 ergab:

- Die Notifications-Library deklariert `POST_NOTIFICATIONS` und
  `RECEIVE_BOOT_COMPLETED` sowie Receiver für Boot und Paket-Aktualisierung.
- Weder die generierte App-Konfiguration noch die Library deklariert
  `SCHEDULE_EXACT_ALARM` oder `USE_EXACT_ALARM`.
- `ExpoSchedulingDelegate` nutzt bei fehlendem Exact-Alarm-Zugriff
  `setAndAllowWhileIdle`. Deshalb gibt es in der App keinen Link zu „Alarme &
  Erinnerungen“. Exakte Zustellung ist kein Versprechen dieser Funktion.

Nach einem Expo-Upgrade müssen Manifest und Scheduling-Delegate erneut geprüft
werden.

## Testmatrix

| Szenario | Native inventory direkt danach | Interpretation |
|---|---:|---|
| Benachrichtigungen verweigert | 0 | `permission-required`; Registrierung blockiert |
| Kanal deaktiviert | 0 oder API-Fehler | Kanal-/Berechtigungsproblem |
| Expo-Scheduling schlägt fehl | alte Anzahl bleibt erhalten | Registrierungsfehler |
| Scheduling erfolgreich, erwartete IDs fehlen | alte Anzahl bleibt erhalten | Verifikationsfehler |
| Erwartete IDs vorhanden, Erinnerung verspätet/fehlt | erwartete Anzahl | Zustellung/OEM/Energiesparen untersuchen |
| Owner-/Token-Wechsel | alte Owner-IDs entfernt | nur validierte Einstellungen des neuen Owners |
| Neustart | Bestand erneut prüfen | Wiederherstellung/Zustellung untersuchen |

Die Matrix ist auf einem Samsung-Gerät mit Android 12 oder neuer (normale und
eingeschränkte Akku-Nutzung) und einem Nicht-Samsung-Gerät auszuführen. Dafür
einen Release- oder Dev-Client-Build verwenden, nicht nur Expo Go. Permission
und Kanal jeweils aktiviert und deaktiviert testen; zusätzlich direkt nach dem
Speichern, nach Force-Stop/App-Start, nach Neustart und nach dem erwarteten
Zeitpunkt prüfen.

## Registrierung und Zustellung

Ein von Expo zurückgegebener und anschließend im native inventory gefundener
Eintrag belegt nur die Registrierung. Er garantiert keine pünktliche
Zustellung. Samsung-/OEM-Energiesparen ist erst dann eine plausible
Zustellungsdiagnose, wenn die Registrierung unmittelbar zuvor bestätigt wurde.
Ein sofortiger nativer Bestand von 0 ist kein Energiesparproblem.

## Android-Update auf 5.1.0

Expo SDK 57 mit `expo-notifications` 57.0.12 lädt gespeicherte Anfragen bei
einer Paketaktualisierung und registriert zukünftige Auslöser erneut. Beim
App-Start und beim Ersetzen des Zeitplans gleicht die App ihren gültigen
Zeitplan mit dem Expo-Bestand ab. Übrige lokale Abfall-Erinnerungen werden
storniert. Fehlen Abholdaten für eine aktive Abfallart, wartet die App auf
einen vollständigen Zeitplan. Nach einem Adresswechsel entfernt die App die
Erinnerungen der bisherigen Adresse. Sind nach der Bereinigung keine lokalen
Abholerinnerungen mehr vorhanden, plant die App die bekannten Abholungen ein
und meldet dafür Abdeckung je Abfallart.
Bewusst deaktivierte Abfallarten werden aus gemeinsamen Meldungen entfernt,
sobald der Ersatz bestätigt ist und die App die neue Alarm-ID zusammen mit
den Einstellungen und der dazugehörigen Abdeckung gespeichert hat. Ändert
sich die Abdeckung während der Server-Synchronisierung, speichert die App
die bestätigte Registrierungs-ID für weiterhin aktive Einträge und
synchronisiert die aktuelle Abdeckung beim nächsten Versuch. Fällt
bestätigte Abdeckung weg, kann der Server wieder zustellen. Der angezeigte
Bestand kann
mehrere Slots pro Abfuhr, Termine des Folgejahrs und bei begrenzter lokaler
Abdeckung bis zu zwei Hinweise zur Aktualisierung umfassen.

Für die Release-Abnahme eine ältere Android-Version mit einem zusätzlichen
lokalen Abfall-Eintrag und einer gültigen, kurzfristigen Erinnerung vorbereiten.
5.1.0 als Update installieren und die App öffnen. Im Expo-Bestand prüfen, dass
der zusätzliche Eintrag entfernt wurde und die gültige Erinnerung erhalten
bleibt. Anschließend die App in den Hintergrund legen und die tatsächliche
Zustellung dieser Erinnerung prüfen.

## Datenschutz

Für interne System-, Diagnose- und Testprotokolle sind nur Hersteller, Modell,
Android-Version, App-Version, feste Fehlerklasse, feste Status-/Outcome-Werte,
unpersönliche Modus- und Verfügbarkeitswerte sowie aggregierte erwartete und
tatsächlich registrierte Anzahlen zulässig. Keine Adresse, Abfallart, Push- oder
Access-Token, Owner-Hashes, Server- oder Notification-IDs, Reminder-Keys,
Inhalte oder konkreten Termine aufzeichnen. Daten, die Nutzerinnen und Nutzer
über den bestehenden Feedback-/Diagnosebericht bewusst übermitteln, fallen
nicht unter diese Einschränkung und werden durch diese interne Logging-Regel
nicht verändert.
