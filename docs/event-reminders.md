# Local event reminders

Configure `settings.personalizedPush` in a municipality's `globalSettings`.
`eventReminders.singleEnabled` enables individual local reminders. Including
`event_record` in `categories.queryVariables.tagList` enables category reminders.
`news_item` enables the existing remote news category preferences.

```json
{
  "settings": {
    "personalizedPush": {
      "categories": {
        "queryVariables": { "tagList": ["news_item", "event_record"] },
        "sectionTitle": "Push-Benachrichtigungen für Nachrichtenkategorien",
        "eventSectionTitle": "Erinnerungen für Veranstaltungskategorien"
      },
      "eventReminders": { "singleEnabled": true }
    }
  }
}
```

**Push-Benachrichtigungen** contains one event category list. Tagged event
categories start off. A category enabled from an event detail is added in
alphabetical order even if the category has no `event_record` tag. Switching
off cancels pending notifications and retains the rule for reactivation. Active
categories show **An** before the navigation arrow. Tapping the row opens
category settings with a switch. The lead time,
time-of-day rule and planning details are visible while the category is enabled
and notification permissions are granted. The switch restores the last saved
lead time and time-of-day rule when reactivated. Category names display decoded
HTML character references as plain text.
Set `categories.eventSectionTitle` to override the default event category
heading. `categories.sectionTitle` configures the news category heading.

**Veranstaltungserinnerungen** is at the end of **Push-Benachrichtigungen**.
It shows active individual reminders using the standard event list layout.
Tapping a row opens the reminder settings. Switching push off removes the
single reminder from the list and retains its rule. From the event detail,
turn the switch back on and save to reactivate the rule while the selected
time is still in the future. Completed reminders also drop out of the list. The app
observes incoming deliveries while open and reconciles past scheduled reminders
against the pending OS inventory when activated.

On an eligible event, **Merken** saves the bookmark and opens the overlay.
Turning on **Push-Benachrichtigungen** reveals the setup. The user picks the
occurrence for multi-date events, sets **Tag(e) vor Veranstaltung** and
**Uhrzeit**, then saves to activate the reminder. The editor shares the waste
calendar's lead-day picker and supports up to 14 days in advance. Existing
absolute rules and longer lead times are preserved until the timing is edited.

The remove action is at the top of the overlay. Its confirmation explains that
removing the bookmark pauses every single reminder for that event across all
occurrences. Category subscriptions continue to apply independently. Instances
can customize the action and confirmation with
`settings.personalizedPush.eventReminders.bookmarkRemoveLabel` and
`settings.personalizedPush.eventReminders.bookmarkRemoveConfirmation`, for
example `Aus Favoriten entfernen` for the action.

Local rules use device storage. Activation and scheduling require both the
in-app push switch and the operating system's notification permission. Turning
off either permission suspends pending reminders and keeps the saved rules.
Choosing to set up a reminder while permissions are off directs
the user to the relevant settings. Instances that enable event reminders
without configuring remote push still offer the in-app switch for local reminders. With remote push enabled,
the app records opt-out immediately and defers remote device removal until the news
preferences have been backed up. If the preferences cannot be read or saved,
background synchronization retries the backup before attempting removal.
In instances that offer both, the switch saves local consent while offline or
when remote device registration fails. The app retries remote registration or
removal when it reconnects or returns to the foreground. Background sync restores
the saved exclusions after registration and retains the backup until the server
confirms the write. Remote category controls become available after preferences
have loaded.
Removing `event_record` or disabling `singleEnabled` cancels the corresponding
pending requests once the app receives the changed configuration.

The default reminder is three calendar days before the occurrence in
`Europe/Berlin`. When the source has no fixed start, the default time is noon.
A same-day category reminder without a fixed reminder time is scheduled one hour
before a known start time. For a start shortly after midnight this can be on the
previous calendar day. Events without a start time use noon. When a local time occurs
twice, the planner chooses the first instant. During a clock change that skips an
hour, it moves the time forward by that hour and displays the resulting time in
the preview. Android may deliver the notification near the chosen time because
the current native configuration uses inexact alarms when exact alarms are unavailable.
The app keeps a due category request while it is still pending in the OS and
the occurrence and subscription remain eligible. This also prevents a later
overlapping category rule from generating a second notification.

Waste, event and gift scheduling share one serialized queue and an application
budget of 60 pending local notifications on both iOS and Android. The inventory
reserves slots for unrelated requests and waste sync notices. Waste pickups,
events and gifts compete for the remaining slots by delivery time, with the
reminder identifier breaking ties. Displaced entries stay on disk. Releasing
a slot lets the next reconciliation refill it offline from future candidates. Android retains its separate event
notification channel.

The app refreshes stored occurrence details and category subscriptions when it
has a connection on launch or foreground. Subscriptions use their own
paginated Main-Server query and match the selected category ID. They consider
reminders due over the next 90 calendar days. Category settings show a summary
of confirmed reminders for a saved rule and a preview while editing the rule.
The same page displays the last successful fetch and the scheduling coverage
confirmed from the native notification inventory. A failed fetch
preserves the prior schedule.

The app refreshes dates using the stable event ID and updates a saved rule
when the same occurrence ID moves. Single reminders and category exclusions
stay linked to their original occurrence ID. An independent date with a new ID
starts without a single reminder or exclusion. Only an applicable category
subscription can schedule it automatically. A one-to-one change in the date
list or the same date and time cannot establish that an occurrence was moved.

Absolute reminders that become invalid need review. An explicitly invisible
event or a verified category membership change removes the affected planning.
Reinstating a reminder after a confirmed removal requires a newer event record.
When an occurrence ID is absent from a response, its existing plan is preserved
until the source confirms removal. Partial or failed requests also preserve
existing plans. A cached occurrence entering a wider scheduling window becomes
eligible after the source confirms its category membership. Recently ended
occurrences are hidden and retained locally for seven days.

Single reminders take precedence over category subscriptions. When several
category rules apply, the earliest future time wins. Occurrence exclusions and
category rules are stored locally. Deactivating a single reminder restores the
applicable category rule. Switching a category off leaves any independent
single reminder in place.

Before enabling the feature in a release, confirm the iOS budget and actual
delivery on iOS and Android. Include offline delivery, cold-start navigation,
permission changes, and waste replacement with a full queue. Validate the
source's stable occurrence IDs and explicit cancellation or removal information
for the instances that will enable the feature.

Waste replacements reuse matching requests. When staging a full new batch would
exceed the budget, obsolete waste requests and later regular reminders can yield slots. The
scheduler checks native capacity before adding replacements. When there is
insufficient capacity even for protected sync notices, it uses the existing
waste retry path.

The app also reconciles at startup and on returning to the foreground. A reminder
outside the native window needs the app to run again before it can be delivered.
The budget is an application policy, not a measured device-specific OS maximum.

### sva-studio and Main-Server follow-up

1. **Preserve occurrence IDs through edits.** Main-Server should update each
   existing occurrence in place using its stable ID and validate that the ID
   belongs to the edited event and instance. It should allocate an ID when a
   new occurrence is created. Studio should carry the ID of every existing
   occurrence through the calendar editor and normal save flow. Cover imports
   and recurring events as well as manually created single- and multi-date
   events. An event ID identifies the event, while the occurrence ID identifies
   the date the user subscribed to.
2. **Expose authoritative cancellations.** Distinguish cancellation or removal
   of one occurrence, deletion or unpublishing of the whole event, and removal
   from a category. Align the Studio actions and Main-Server read contract so
   the mobile app can confirm the affected IDs after coming back online.
   Define how long removed items remain queryable, how changes update the
   event version, and how a complete category query is distinguished from an
   incomplete response.
3. **Publish settings per municipality.** Use Studio's app configuration
   editor to publish `event_record` in `personalizedPush.categories.queryVariables.tagList`
   and independently set `personalizedPush.eventReminders.singleEnabled`.
   Support `personalizedPush.categories.eventSectionTitle` for a custom label.
   Verify the existing event category type is assigned where intended and
   preserve unrelated settings, including `news_item` subscriptions. Verify
   the default configuration and opt-in for Bad Belzig before rollout.
4. **Cover the contracts end to end.** Create a multi-date event in Studio,
   move one occurrence while keeping its ID, remove another, then unpublish the
   event. Exercise an imported or recurring event and verify that a client
   returning after an offline period receives the same IDs and explicit
   changes. Check the mobile app reschedules a moved relative reminder and
   cancels only the requests affected by a removal.

### Device verification for SVAK-245

On the iPhone 17 simulator, a single reminder was delivered after the app was
terminated. Tapping the notification opened the
correct occurrence. Using the same test CMS event (record `9998`, occurrence
`92231`), a category subscription displayed a confirmed request in the app and
the OS inventory. Excluding and re-including the occurrence changed the detail
status. Deleting the subscription cleared its entry and removed the pending
request from the OS inventory. The deleted subscription stayed absent after an
app restart.

On the Pixel 4a Android emulator, denying notification permission showed the
explanation and opened the system settings from the provided action. After
enabling notifications there, saving the same category subscription created
one native notification request for occurrence `92231`. Deleting the
subscription removed that request and cleared the app's entry. A single
reminder was delivered with Wi-Fi and mobile data disabled and with the app
process stopped before the alarm fired. After reconnecting, tapping the
notification launched the app and opened occurrence `92231`. The app retained
its completion marker.

The Pixel 4a also verified that the in-app push switch can be turned on and
off with both Wi-Fi and mobile data disabled. The event category switches
became available on opt-in and were disabled on opt-out. The remote news
category switches stayed disabled while offline.

The category switch layout was verified on both simulators with the
`Führung / Besichtigung` category. Activating it left the list layout intact,
and tapping its name revealed the sync status in the dialog. On iOS,
switching `Veranstaltung` off canceled its pending request for occurrence
`92231`. After reactivation, permanent deletion removed both the saved rule
and the pending request.

On iOS, restoring notification permission in System Settings allowed the
in-app switch to be enabled on the next attempt. Switching it off disabled
both category lists and canceled the planned event request. The reminder
action in the event detail stayed visible and opened the in-app permission
alert.

Release acceptance still requires checking source-confirmed moves and
cancellations, full waste queue coexistence, permission revocation, device
reboot, time-zone changes, and accessibility on the supported platforms.

### Persistent local reminder queue

The app keeps the chronological plan in `local-reminders-v1.json` in its documents
directory. Each entry has a source, an occurrence identifier and a Unix timestamp in
milliseconds. Equal times can have multiple entries. Updating a source replaces its
old dates and leaves the other sources intact. The file contains dates outside the
60-request native window, including waste pickups beyond the calendar's coverage
window. It contains no child names, addresses or notification bodies.

On launch and return to the foreground, the app compares the file with pending OS
requests and notifications still in the notification center. A delivery or tap removes
only the matching occurrence and timestamp. Dismissed notifications may leave no
delivery receipt. An overdue date missing from the OS queue expires; a delayed
request still pending in the OS stays eligible. A late receipt for a previous date
cannot remove a rescheduled reminder.

Cold startup can restore event and gift rules from cached customer settings before the
CMS is available. Waste restores missing requests within its last verified coverage
window from local state. Regular calendar maintenance advances that window with the
pickup data. Previously installed versions can import their pending requests when
opening the updated app. While the app is terminated, the OS delivers the requests
already registered; the file and the remaining window are reconciled when it next runs.
