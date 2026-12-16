# SVA-1681 · Umfragen aus CMS und Studio

App-Basis für die Prüfung ist `origin/master` bei `f7dab4db8` mit App 5.0.0, Expo SDK 57 und React Native 0.86.2. Die Änderung betrifft das gemeinsame Umfragemodul. Die Bestätigung verwendet weiter `texts.survey.submitSuccess.header` und `entry`.

## Verifizierter Vertrag

- Legacy verwendet `votesForSurvey`. Beim Ändern werden nur neu hinzugekommene Optionen erhöht und abgewählte Optionen gesenkt. Auswahlwerte aus älteren App-Versionen bleiben lesbar.
- Studio kennzeichnet Umfragen mit `submissionBased: true`. `submitSurvey` benötigt `surveyId`, `uuid` und `answers` mit `questionId` und `selectedOptionIds`. Die App akzeptiert eine vollständig darstellbare Einzel- oder Mehrfachauswahlfrage pro Umfrage und wertet `success: true` und `accepted: true` gemeinsam als Bestätigung.
- Ältere GraphQL-Schemas liefern für `submissionBased` den typisierten Validierungsfehler `undefinedField`. Die App lädt dann mit der Legacy-Detailabfrage. Netzwerk- oder Serverfehler allein lösen keinen Wechsel zur Legacy-Mutation aus.
- Offene Studio-Anfragen lassen sich mit derselben UUID und identischen Antworten nach einem Timeout erneut senden. Dieser ausstehende Request ist getrennt von der bestätigten Auswahl gespeichert. Kommentare verwenden weiter `commentSurvey`. Für Studio stammen die Zahlen aus `results.questions.optionResults` und erscheinen nur bei Freigabe durch den Server.

## Übergabe an Mainserver und Studio vor Release

| Befund | Abnahmekriterium |
| --- | --- |
| Der Mainserver bestätigt eine vorhandene UUID auch bei geänderten Antworten und behält die ursprüngliche Auswahl. Eine andere UUID zählt zusätzlich. | Eine bestätigte Studio-Teilnahme kann aktualisiert werden. Dieselbe Teilnahme behält ihren Zählerstand, ein wiederholter Änderungsrequest ist idempotent und die Antwort bestätigt den tatsächlich gespeicherten Stand. Bis dahin zeigt die App die bestätigte Auswahl schreibgeschützt. |
| Der Legacy-Endpunkt kennt keinen Idempotenzschlüssel und bietet keine Zuordnung einer Stimme zum Gerät. Auch Status 500 kann nach einer Teiländerung auftreten. | Ein nicht bestätigter Request lässt sich sicher abgleichen oder wiederholen. Bis dahin sperrt die App bei unklarem Ausgang weitere Versuche für diese Legacy-Umfrage auf der Installation. Eine eindeutige Ablehnung vor Schreibzugriff gibt einen weiteren Versuch frei. |
| Mainserver prüft `result_visibility`. Der Studio-Adapter schreibt `resultVisibility`. Aktuell fehlt außerdem die Freigabe `AFTER_SUBMISSION` für die App-Rolle. | Beide Projekte verwenden denselben Ergebnisvertrag. Eine synthetische, in Studio erstellte Umfrage gibt aggregierte Ergebnisse gemäß ihrer Konfiguration frei. Die App übernimmt ausschließlich serverseitig freigegebene Zahlen. |
| Der Mainserver prüft den Zeitraum vor dem UUID-Abgleich. Läuft eine Umfrage zwischen Versand und Wiederholung ab, bleibt der Ausgang auf dem Gerät offen. | Eine vor Ablauf gespeicherte Teilnahme kann nach Ablauf ohne erneute Stimmabgabe bestätigt werden. |

Geprüfte Mainserver-Quellen auf `446becd2` sind `app/services/surveys/submit_service.rb`, `app/services/surveys/results_builder.rb`, `app/graphql/mutations/votes_for_survey.rb` und `app/graphql/types/input_types/submit_survey_input.rb`. Die relevanten Services stimmen mit `gitlab/staging` bei `995cd57f` überein. Studio-Quelle für den Ergebnisschlüssel ist `packages/sva-mainserver/src/server/service-internals/survey-operation-inputs.ts` bei `6f2359270`.

## Teststand vom 10. Dezember 2026

| Umgebung | Ergebnis |
| --- | --- |
| App 5.0.0, Node 22.13.0 | 21 gezielte Jest-Tests erfolgreich. Die Suiten prüfen beide Mutationspfade, die Auswahlfolgen, Wiederöffnen und Wiederherstellung aus AsyncStorage, Timeout, Serverablehnung, Ergebnisfreigabe, Kommentare und abgelaufene bzw. inaktive Antworten. |
| Lokaler Mainserver `446becd2` mit Rails 6.1.7.10, GraphQL-Ruby 1.13.25 und MySQL 8.0.29 | 26 RSpec-Beispiele in einer separaten lokalen Testdatenbank erfolgreich, einschließlich synthetischer Legacy- und Studio-Abgaben, geändertem UUID-Replay, Wiederholung nach Ablauf und Ergebnisfreigabe. |
| Legacy-Mainserver-Schema `0f735d37` / `37f86dce`, GraphQL-Ruby 1.9.21 | Der Schema-Fixture-Test akzeptiert die Legacy-Abfrage und bestätigt die strukturierten Fehlerfelder für ein fehlendes `submissionBased`. |
| Studio Sandbox `de-studio-sandbox` | Authentifizierte Schemaabfrage erfolgreich. Beide App-Detailabfragen lieferten mit der ID `0` HTTP 200 und eine leere Liste ohne GraphQL-Fehler. Die Deployment-Revision bleibt offen. EAS hat für die Runtime `5.0.0-audio.1` Store-Builds 12 auf beiden Plattformen geliefert. Ein installierbarer Testbuild war in EAS nicht verfügbar. Lokal ist als Sandbox-App nur iOS 4.3.0 Build 10 installiert. Die Testabstimmungen auf iOS und Android mit passenden Builds und eigens angelegten Sandbox-Umfragen stehen aus. |

Die vollständigen App-Prüfungen wurden mit der unveränderten Basis verglichen. `yarn test --watchman=false --maxWorkers=4` meldete auf beiden Ständen dieselben 51 fehlgeschlagenen Suiten, unter anderem wegen fehlender lokaler `secrets.js`. Die App-Änderung fügt zwei erfolgreiche Suiten mit 21 Tests hinzu. `yarn lint` meldete 960 Fehler gegenüber 961 in der Basis. Die geänderten Dateien hatten im gezielten Lint-Lauf null Fehler und die bestehende Hook-Warnung in `CommentSection.tsx`.

Für den fehlenden Gerätecheck je eine Legacy- und Studio-Umfrage mit den Optionen A, B und C im Sandbox-Mandanten anlegen. Einzel- und Mehrfachauswahl sowie Wechsel und Neustart prüfen, eine abgesendete Anfrage kontrolliert unterbrechen, die Teilnahme- und Optionszähler serverseitig vergleichen und Ablauf, Ergebnisfreigabe sowie Kommentaroptionen auf beiden Plattformen prüfen. Für Studio gilt bis zur Vertragsänderung die einmalige Abgabe. SVA-1685 verfolgt die neuen Fragebogenansichten.

## OTA und native Builds

- Dieser Commit ist JavaScript/TypeScript und verwendet das bereits eingebundene `expo-crypto`. Eine OTA kommt nach dem Gerätecheck für eine App mit identischem nativen Stand, identischer Runtime und passendem EAS-Projekt und Channel infrage. Die Änderung dafür auf den jeweiligen Zielbranch übernehmen.
- Studio Sandbox 5.0.0 Build 12 läuft auf iOS und Android mit `5.0.0-audio.1` (`31ca94ffd`). Für eine OTA ist diese Runtime des Sandbox-Branches maßgeblich. Der verifizierte iOS-Build 11 verwendet `5.0.0` (`dfaac14cf`) und benötigt für `5.0.0-audio.1` einen neuen Build. Eine getrennte OTA für Build 11 benötigt einen Backport auf dessen nativen Stand.
- App 4.3.0 nutzt Expo SDK 54 und die Runtime `4.3.0`. Das Bundle vom 5.0.0-Branch benötigt einen kompatiblen 5.0.0-Build. Eine OTA für 4.3.0 wäre ein eigener getesteter Backport.
- Das vollständige Bundle vom aktuellen `origin/master` enthält gegenüber dem ursprünglichen 5.0.0-Tag weitere native Änderungen. Vor dessen Veröffentlichung den nativen Stand pro Zielbuild abgleichen, auch wenn beide nominell `5.0.0` als Runtime verwenden.

Ticketverweise [SVA-1681](https://tpwd.atlassian.net/browse/SVA-1681), [SVA-1685](https://tpwd.atlassian.net/browse/SVA-1685), [SVA-928](https://tpwd.atlassian.net/browse/SVA-928), [SVA-993](https://tpwd.atlassian.net/browse/SVA-993), [SVA-1059](https://tpwd.atlassian.net/browse/SVA-1059) und [SVA-292](https://tpwd.atlassian.net/browse/SVA-292).

## Mobile-Folgeänderung für Mainserver 62a3d7db

Der obige Prüfstand und die damaligen Vertragslücken beziehen sich auf die erste App-Implementierung. Die App prüft jetzt die Argumente und Rückgabefelder im Server-Schema und verwendet nach erfolgreicher Erkennung den Revisions- und Retry-Vertrag aus `main-server/doc/sva-1681-app-survey-graphql.md`. Ohne diese Fähigkeit gelten die bisherigen Mutationsdokumente.

- Revidierbare Studio-Teilnahmen behalten ihre Teilnahme-UUID im SecureStore. Gespeichert werden die bestätigte Optionsauswahl und die vom Server gelieferte Revision. Für einen Retry bleiben Operationsschlüssel, erwartete Revision und Auswahl gleich. Ein Revisionskonflikt kann die lokal angezeigte Auswahl anhand der Serverantwort aktualisieren.
- Keyed Legacy-Abgaben persistieren die exakte Differenz mit dem Operationsschlüssel. Ein alter unklarer Request ohne Schlüssel bleibt gesperrt. Die App kann eine bereits verarbeitete Operation mit Schlüssel auch nach regulärem Umfrageende abgleichen.
- Bei `AFTER_SUBMISSION` speichert die App die von der Mutation freigegebenen Aggregate lokal und beachtet beim Anzeigen die aktuelle Studio-Konfiguration.
- Das Upgrade liest sowohl die alte einzelne Options-ID als auch Auswahllisten aus dem bisherigen Legacy-Schlüssel. Eine dort erkennbare Studio-Teilnahme bleibt schreibgeschützt. Gleiches gilt für eine erkennbare unbestätigte Legacy-Anfrage und für eine frühere Studio-Auswahl ohne Revision. Der Server stellt keinen Übernahmevertrag für die alte Sitzungsidentität bereit. Die Schutzwirkung setzt vorhandene lokale Daten voraus.

Die Regressionstests simulieren das Upgrade mit einer bereits gezählten Altbuild-Teilnahme und prüfen, dass dabei keine neue Mutation gesendet wird. Geräteprüfungen folgen auf Studio Sandbox mit Mainserver 62a3d7db und Migration 20261210170000.

## Fragenbeschreibung in der App

Die App zeigt bei Studio-Umfragen mit einer Auswahlfrage die Fragenbeschreibung direkt unter dem Fragetitel an. Damit bleiben auch „Julias 2.“ und „Test Julia Umfrage“ auf Studio Sandbox mit ihren Fragenbeschreibungen abstimmbar.
