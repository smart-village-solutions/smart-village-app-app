import * as Notifications from 'expo-notifications';
import { DeviceEventEmitter, Platform } from 'react-native';

import { texts } from '../config';
import {
  CategoryPlanEntry,
  CategorySourceResult,
  CategorySourceSnapshot,
  CategorySubscription,
  EVENT_CATEGORY_TAG,
  EventReminderModes,
  EventReminderSettingsState,
  ReminderCandidate,
  ReminderSourceRemovals,
  ReminderStatus,
  SingleEventReminder,
  allEventReminderModes,
  buildReminderCandidates,
  categoryReminderCoverageEnd,
  getCategoryReminderTimestamp,
  newlyCoveredCategoryOccurrences,
  rememberElapsedCategoryPlans
} from '../helpers/eventReminderPlan';
import {
  EventOccurrence,
  EventReminderCategory,
  EventReminderListDetails,
  EventReminderRule,
  RelativeEventReminderRule,
  eventOccurrenceKey,
  EventReminderRecord,
  getEventOccurrences,
  getEventReminderCategories,
  getEventReminderListDetails,
  getReminderTimestamp,
  isValidReminderTimestamp,
  occurrenceEndForReminders,
  parseEventRecordUpdateTime
} from '../helpers/eventReminderTime';
import { forEachSequential } from '../helpers/forEachSequential';
import {
  EVENT_REMINDER_NOTIFICATION_KIND,
  isEventReminderNotification
} from '../helpers/notificationHelper';
import { addToStore, readFromStore } from '../helpers/storageHelper';

import {
  assertRoomForNotifications,
  refreshCompetingReminders,
  selectTimedNotifications,
  runLocalNotificationUpdate
} from './LocalNotificationCapacity';
import { replaceReminderDates } from './LocalReminderQueue';
import { getInAppPermission, getLocalNotificationPermission } from './PermissionHandling';

const legacyStoreKey = '@eventReminders:v1';
const storeKey = '@eventReminders:v2';
export const EVENT_REMINDERS_CHANGED = 'event-reminders-changed';
export const EVENT_REMINDER_SUBSCRIPTIONS_CHANGED = 'event-reminder-subscriptions-changed';
const androidChannel = 'event-reminders';
const recentOccurrenceLookback = 7 * 24 * 60 * 60 * 1000;

const pruneSourceRemovals = (removals: ReminderSourceRemovals, now: number) =>
  Object.fromEntries(Object.entries(removals).filter(([, removal]) => removal.retainUntil > now));

const isBlockedBySourceRemoval = (
  occurrence: EventOccurrence,
  ...removals: (ReminderSourceRemovals | undefined)[]
) =>
  removals.some((entries) => {
    const removal = entries?.[occurrence.eventId];
    return (
      removal &&
      removal.retainUntil > Date.now() &&
      (occurrence.sourceUpdatedAt ?? 0) <= removal.sourceUpdatedAt
    );
  });

export type { SingleEventReminder } from '../helpers/eventReminderPlan';

export const getEventReminderModes = (globalSettings: unknown): EventReminderModes => {
  const personalizedPush = (
    globalSettings as {
      settings?: {
        personalizedPush?: {
          categories?: { queryVariables?: { tagList?: unknown } };
          eventReminders?: { singleEnabled?: boolean };
        };
      };
    }
  )?.settings?.personalizedPush;
  const tags = personalizedPush?.categories?.queryVariables?.tagList;
  return {
    singleEnabled: personalizedPush?.eventReminders?.singleEnabled === true,
    categoryEnabled: Array.isArray(tags) && tags.includes(EVENT_CATEGORY_TAG)
  };
};

export const getEventRemindersEnabled = (globalSettings: unknown): boolean => {
  const { singleEnabled, categoryEnabled } = getEventReminderModes(globalSettings);
  return singleEnabled || categoryEnabled;
};

const emptyEventReminderSettings = (
  singles: EventReminderSettingsState['singles'] = {}
): EventReminderSettingsState => ({
  singles,
  subscriptions: {},
  exclusions: {},
  categoryPlan: {},
  elapsedCategoryReminders: {},
  revision: 0
});

const readStoredEventReminderSettings = async (): Promise<EventReminderSettingsState | null> => {
  const saved = await readFromStore(storeKey);
  if (saved) return saved;
  const singles = await readFromStore(legacyStoreKey);
  return singles ? emptyEventReminderSettings(singles) : null;
};

export const readEventReminderSettings = async (): Promise<EventReminderSettingsState> =>
  (await readStoredEventReminderSettings()) ?? emptyEventReminderSettings();

export const readEventReminders = async () => (await readEventReminderSettings()).singles;

const writeEventReminders = async (state: EventReminderSettingsState) => {
  await addToStore(storeKey, state);
  DeviceEventEmitter.emit(EVENT_REMINDERS_CHANGED);
};

export const getEventReminderPermission = async (): Promise<'system' | 'app' | 'allowed'> => {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return 'system';
  if (!(await getLocalNotificationPermission())) return 'system';
  if (!(await getInAppPermission())) return 'app';

  if (Platform.OS === 'android') {
    const channel = await Notifications.setNotificationChannelAsync(androidChannel, {
      name: texts.eventReminders.title,
      importance: Notifications.AndroidImportance.DEFAULT
    });
    if (!channel || channel.importance === Notifications.AndroidImportance.NONE) return 'system';
  }

  return 'allowed';
};

const notificationId = (key: string) => `${EVENT_REMINDER_NOTIFICATION_KIND}:${key}`;

const scheduleEventReminder = async ({ key, occurrence, when, categoryId }: ReminderCandidate) => {
  const { eventId, occurrenceId, title } = occurrence;
  await Notifications.scheduleNotificationAsync({
    identifier: notificationId(key),
    content: {
      title: texts.eventReminders.notificationTitle,
      body: title,
      data: {
        id: eventId,
        occurrenceId,
        query_type: 'EventRecord',
        notificationKind: EVENT_REMINDER_NOTIFICATION_KIND,
        reminderScope: categoryId ? 'category' : 'single',
        reminderAt: when
      }
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
      channelId: androidChannel
    }
  });
};

const matchesNativeReminder = (
  data: Notifications.NotificationContent['data'],
  candidate: ReminderCandidate
) =>
  data?.reminderAt === candidate.when &&
  (data.reminderScope == null ||
    data.reminderScope === (candidate.categoryId ? 'category' : 'single'));

const commitNativePlan = async (
  eventInventory: Notifications.NotificationRequest[],
  desired: Map<string, ReminderCandidate>
) => {
  const unchanged = new Map(eventInventory.map((request) => [request.identifier, request]));
  const cancellationAttempts = new Set<string>();
  const removedIds = new Set<string>();
  let cancellationFailed = false;
  let releasedSlot = false;
  await forEachSequential(eventInventory, async ({ identifier, content }) => {
    const candidate = desired.get(identifier);
    if (
      candidate &&
      matchesNativeReminder(content.data, candidate) &&
      (candidate.when <= Date.now() || content.body === candidate.occurrence.title)
    )
      return;

    unchanged.delete(identifier);
    cancellationAttempts.add(identifier);
    const cancelled = await Notifications.cancelScheduledNotificationAsync(identifier).then(
      () => true,
      () => false
    );
    if (!cancelled) cancellationFailed = true;
    else releasedSlot = true;
    if (!candidate) removedIds.add(identifier);
  });

  if (releasedSlot) refreshCompetingReminders('event');
  const additions = [...desired].filter(
    ([id, candidate]) => !unchanged.has(id) && candidate.when > Date.now()
  );
  // A failed cancellation may leave the native budget full.
  const canAdd =
    !cancellationFailed &&
    (await assertRoomForNotifications(additions.length).then(
      () => true,
      () => false
    ));
  if (canAdd) {
    await forEachSequential(additions, async ([, candidate]) => {
      if (candidate.when > Date.now()) {
        await scheduleEventReminder(candidate).catch(() => undefined);
      }
    });
  }

  const inventory = await readFinalInventory(desired.size > 0 || removedIds.size > 0);
  // Fall back only to requests that the reconciliation did not touch.
  const confirmed = new Set(
    (inventory ?? [...unchanged.values()])
      .filter(({ identifier, content }) => {
        const candidate = desired.get(identifier);
        return (
          candidate &&
          isEventReminderNotification(content.data) &&
          matchesNativeReminder(content.data, candidate)
        );
      })
      .map(({ identifier }) => identifier)
  );
  const verified =
    canAdd && !!inventory && !inventory.some(({ identifier }) => removedIds.has(identifier));
  return { confirmed, verified, cancellationAttempts };
};

const readFinalInventory = (needsVerification: boolean) =>
  needsVerification
    ? Notifications.getAllScheduledNotificationsAsync().catch(() => undefined)
    : Promise.resolve([]);

const planningStatus = (
  key: string,
  canSchedule: boolean,
  desired: Map<string, ReminderCandidate>,
  confirmed: Set<string>
): ReminderStatus => {
  if (!canSchedule) return 'permission';
  const id = notificationId(key);
  if (!desired.has(id)) return 'capacity';
  return confirmed.has(id) ? 'scheduled' : 'failed';
};

const pruneReminderSettings = (
  state: EventReminderSettingsState,
  now: number,
  nativePendingCategoryKeys: ReadonlySet<string>
) => {
  const keepOccurrence = (occurrence: EventOccurrence) =>
    occurrenceEndForReminders(occurrence) > now - recentOccurrenceLookback &&
    !isBlockedBySourceRemoval(occurrence, state.sourceCancellations);
  state.singles = Object.fromEntries(
    Object.entries(state.singles).filter(([, { occurrence }]) => keepOccurrence(occurrence))
  );
  state.elapsedCategoryReminders = rememberElapsedCategoryPlans(
    state,
    now,
    nativePendingCategoryKeys
  );
  if (state.sourceCancellations) {
    state.sourceCancellations = pruneSourceRemovals(state.sourceCancellations, now);
  }
  for (const subscription of Object.values(state.subscriptions)) {
    if (subscription.sourceRemovals) {
      subscription.sourceRemovals = pruneSourceRemovals(subscription.sourceRemovals, now);
    }
    subscription.occurrences = Object.fromEntries(
      Object.entries(subscription.occurrences).filter(([, occurrence]) =>
        keepOccurrence(occurrence)
      )
    );
  }
};

const applySinglePlanStatus = (
  reminder: SingleEventReminder,
  now: number,
  getStatus: () => ReminderStatus,
  cancellationAttempted: boolean
) => {
  if (reminder.status === 'paused' || reminder.completedAt != null) return;
  const when = getReminderTimestamp(reminder.occurrence, reminder.rule);
  if (reminder.requiresReview || !isValidReminderTimestamp(reminder.occurrence, when, -Infinity)) {
    reminder.status = 'review';
    return;
  }
  const status = getStatus();
  const elapsed = when <= now && status !== 'scheduled';
  if (elapsed && reminder.status === 'scheduled' && !cancellationAttempted) {
    reminder.completedAt = now;
  }
  reminder.status = elapsed ? 'elapsed' : status;
};

const applyPlanStatus = (
  state: EventReminderSettingsState,
  now: number,
  candidates: ReminderCandidate[],
  { singleEnabled }: EventReminderModes,
  statusFor: (key: string) => ReminderStatus,
  cancellationAttempts: ReadonlySet<string>
) => {
  for (const [key, reminder] of Object.entries(singleEnabled ? state.singles : {})) {
    applySinglePlanStatus(
      reminder,
      now,
      () => statusFor(key),
      cancellationAttempts.has(notificationId(key))
    );
  }
  state.categoryPlan = Object.fromEntries(
    candidates.flatMap(({ key, categoryId, occurrence, when }) => {
      if (!categoryId) return [];
      const entry: CategoryPlanEntry = { categoryId, occurrence, when, status: statusFor(key) };
      return [[key, entry]];
    })
  );
};

const waitingSingleCandidates = (
  state: EventReminderSettingsState,
  requests: ReadonlyMap<string, Notifications.NotificationContent['data']>,
  now: number
) => {
  return Object.entries(state.singles).flatMap(([key, reminder]) => {
    const { occurrence, rule, status } = reminder;
    // A previous verification can fail after the native scheduler accepted the request.
    if (
      reminder.requiresReview ||
      !canBePending(status) ||
      occurrenceEndForReminders(occurrence) <= now
    ) {
      return [];
    }
    const when = getReminderTimestamp(occurrence, rule);
    const candidate = { key, occurrence, when };
    return when <= now && matchesNativeReminder(requests.get(notificationId(key)), candidate)
      ? [candidate]
      : [];
  });
};

const canBePending = (status: ReminderStatus) => status === 'scheduled' || status === 'failed';

const pendingCategoryPlans = (
  state: EventReminderSettingsState,
  requests: ReadonlyMap<string, Notifications.NotificationContent['data']>,
  now: number
) =>
  Object.entries(state.categoryPlan).filter(([key, entry]) => {
    const { status, when, occurrence } = entry;
    return (
      canBePending(status) &&
      when <= now &&
      occurrenceEndForReminders(occurrence) > now &&
      matchesNativeReminder(requests.get(notificationId(key)), { ...entry, key })
    );
  });

const waitingCategoryCandidates = (
  state: EventReminderSettingsState,
  pending: ReturnType<typeof pendingCategoryPlans>,
  { singleEnabled, categoryEnabled }: EventReminderModes,
  now: number
): ReminderCandidate[] => {
  if (!categoryEnabled) return [];
  return pending.flatMap(([key, { categoryId, when }]) => {
    const subscription = state.subscriptions[categoryId];
    if (!subscription || subscription.paused || state.exclusions[key]) return [];
    const single = singleEnabled ? state.singles[key] : undefined;
    if (single && single.status !== 'paused') return [];
    const occurrence = subscription.occurrences[key];
    if (
      !occurrence ||
      occurrenceEndForReminders(occurrence) <= now ||
      when >= categoryReminderCoverageEnd(subscription.sourceCoverageThrough) ||
      getCategoryReminderTimestamp(occurrence, subscription.rule) !== when
    ) {
      return [];
    }
    return [{ key, categoryId, occurrence, when }];
  });
};

const reconcileEventReminders = async (
  state: EventReminderSettingsState,
  modes: EventReminderModes,
  inventory: Notifications.NotificationRequest[]
) => {
  const now = Date.now();
  const eventInventory = inventory.filter(({ content }) =>
    isEventReminderNotification(content.data)
  );
  const requests = new Map(
    eventInventory.map(({ identifier, content }) => [identifier, content.data])
  );
  const pendingCategories = pendingCategoryPlans(state, requests, now);
  pruneReminderSettings(state, now, new Set(pendingCategories.map(([key]) => key)));
  const waiting = [
    ...(modes.singleEnabled ? waitingSingleCandidates(state, requests, now) : []),
    ...waitingCategoryCandidates(state, pendingCategories, modes, now)
  ].sort((left, right) => left.when - right.when || left.key.localeCompare(right.key));
  const waitingKeys = new Set(waiting.map(({ key }) => key));
  const candidates = [
    ...waiting,
    ...buildReminderCandidates(state, now, modes).filter(({ key }) => !waitingKeys.has(key))
  ];
  const canSchedule = candidates.length > 0 && (await getEventReminderPermission()) === 'allowed';
  const { selected } = await selectTimedNotifications(
    'event',
    inventory,
    canSchedule ? candidates : [],
    (candidate) => ({
      identifier: notificationId(candidate.key),
      when: candidate.when
    })
  );
  const desired = new Map(selected.map((candidate) => [notificationId(candidate.key), candidate]));
  const { confirmed, verified, cancellationAttempts } = await commitNativePlan(
    eventInventory,
    desired
  );
  if (!modes.singleEnabled) {
    for (const reminder of Object.values(state.singles)) {
      if (
        reminder.status === 'scheduled' &&
        getReminderTimestamp(reminder.occurrence, reminder.rule) > now
      ) {
        reminder.status = 'failed';
      }
    }
  }
  applyPlanStatus(
    state,
    now,
    candidates,
    modes,
    (key) => planningStatus(key, canSchedule, desired, confirmed),
    cancellationAttempts
  );
  if (!verified) throw new Error('Event reminder schedule could not be verified');
};

const updateEventReminders = async (
  state: EventReminderSettingsState,
  modes: EventReminderModes
) => {
  try {
    const inventory = await Notifications.getAllScheduledNotificationsAsync();
    await reconcileEventReminders(state, modes, inventory);
  } finally {
    // Persist explicit changes and the status of each verifiable request, even on partial failure.
    await writeEventReminders(state);
  }
};

export const refreshEventReminders = (modes = allEventReminderModes, isCurrent = () => true) =>
  runLocalNotificationUpdate(async () => {
    if (!isCurrent()) return;
    const state =
      modes.singleEnabled || modes.categoryEnabled
        ? await readEventReminderSettings()
        : await readStoredEventReminderSettings();
    if (state) await updateEventReminders(state, modes);
    else await replaceReminderDates('event', []);
  });

export const recordEventReminderDelivery = (data: Notifications.NotificationContent['data']) =>
  runLocalNotificationUpdate(async () => {
    if (!isEventReminderNotification(data) || data?.reminderScope === 'category') return;
    const state = await readStoredEventReminderSettings();
    if (!state) return;
    const reminder = state.singles[`${data?.id}:${data?.occurrenceId}`];
    if (!reminder || reminder.completedAt != null) return;
    if (getReminderTimestamp(reminder.occurrence, reminder.rule) !== data?.reminderAt) return;
    reminder.status = 'elapsed';
    reminder.completedAt = Date.now();
    await writeEventReminders(state);
  });

const hasOlderSourceTimestamp = (record: EventReminderRecord, occurrence: EventOccurrence) => {
  const updatedAt = parseEventRecordUpdateTime(record.updatedAt);
  return updatedAt !== undefined && updatedAt < (occurrence.sourceUpdatedAt ?? -Infinity);
};

const rememberSourceRemoval = (
  removals: ReminderSourceRemovals,
  record: EventReminderRecord,
  occurrence: EventOccurrence
) => {
  const previous = removals[occurrence.eventId];
  const now = Date.now();
  removals[occurrence.eventId] = {
    sourceUpdatedAt: Math.max(
      previous?.sourceUpdatedAt ?? 0,
      parseEventRecordUpdateTime(record.updatedAt) ?? now
    ),
    retainUntil: Math.max(
      now + recentOccurrenceLookback,
      previous?.retainUntil ?? 0,
      occurrenceEndForReminders(occurrence) + recentOccurrenceLookback
    )
  };
};

const updateReminderOccurrence = (reminder: SingleEventReminder, occurrence: EventOccurrence) => {
  const previous = reminder.occurrence;
  const moved = previous.date !== occurrence.date || previous.time !== occurrence.time;
  if (
    !moved &&
    previous.title === occurrence.title &&
    previous.sourceUpdatedAt === occurrence.sourceUpdatedAt
  ) {
    return false;
  }
  if (moved && reminder.rule.kind === 'absolute') {
    reminder.requiresReview = !isValidReminderTimestamp(occurrence, reminder.rule.timestamp);
  }
  reminder.occurrence = occurrence;
  return true;
};

const byOccurrenceKey = (records: EventReminderRecord[]) =>
  new Map(
    records
      .flatMap(getEventOccurrences)
      .map((occurrence) => [eventOccurrenceKey(occurrence), occurrence])
  );

const isRemovedFromCategory = (record: EventReminderRecord, categoryId: string) =>
  record.visible === false ||
  (Array.isArray(record.categories) &&
    !getEventReminderCategories(record).some(({ id }) => id === categoryId));

const rememberCategoryRemoval = (
  state: EventReminderSettingsState,
  subscription: CategorySubscription,
  record: EventReminderRecord,
  occurrence: EventOccurrence
) => {
  if (record.visible === false) {
    state.sourceCancellations ??= {};
    rememberSourceRemoval(state.sourceCancellations, record, occurrence);
  } else {
    subscription.sourceRemovals ??= {};
    rememberSourceRemoval(subscription.sourceRemovals, record, occurrence);
  }
};

const updateKnownCategoryOccurrences = (
  state: EventReminderSettingsState,
  records: EventReminderRecord[]
) => {
  const byEvent = new Map(records.map((record) => [String(record.id), record]));
  const byKey = byOccurrenceKey(records);
  let changed = false;
  for (const subscription of Object.values(state.subscriptions)) {
    for (const [key, existing] of Object.entries(subscription.occurrences)) {
      const record = byEvent.get(existing.eventId);
      if (!record || hasOlderSourceTimestamp(record, existing)) continue;
      if (isRemovedFromCategory(record, subscription.category.id)) {
        rememberCategoryRemoval(state, subscription, record, existing);
        delete subscription.occurrences[key];
        changed = true;
        continue;
      }
      const latest = byKey.get(key);
      if (
        !latest ||
        isBlockedBySourceRemoval(latest, state.sourceCancellations, subscription.sourceRemovals)
      ) {
        continue;
      }
      subscription.occurrences[key] = latest;
      changed = true;
    }
  }
  return changed;
};

const updateKnownSingleOccurrences = (
  state: EventReminderSettingsState,
  records: EventReminderRecord[]
) => {
  const byEvent = new Map(records.map((record) => [String(record.id), record]));
  const occurrences = byOccurrenceKey(records);
  let changed = false;
  for (const [key, reminder] of Object.entries(state.singles)) {
    const record = byEvent.get(reminder.occurrence.eventId);
    const occurrence = occurrences.get(key);
    if (!record || hasOlderSourceTimestamp(record, reminder.occurrence)) continue;

    // An absent or replaced ID is not an authoritative cancellation.
    if (record.visible === false) {
      state.sourceCancellations ??= {};
      rememberSourceRemoval(state.sourceCancellations, record, reminder.occurrence);
      delete state.singles[key];
      changed = true;
    } else if (occurrence && reminder.completedAt == null) {
      changed = updateReminderOccurrence(reminder, occurrence) || changed;
      const details = getEventReminderListDetails(record);
      if (JSON.stringify(details) !== JSON.stringify(reminder.details ?? {})) {
        reminder.details = details;
        changed = true;
      }
    }
  }
  return changed;
};

export const applyEventReminderUpdates = (
  records: EventReminderRecord[],
  modes = allEventReminderModes
) =>
  runLocalNotificationUpdate(async () => {
    const state = await readEventReminderSettings();
    const changed = modes.singleEnabled && updateKnownSingleOccurrences(state, records);
    const updatedCategories =
      modes.categoryEnabled && updateKnownCategoryOccurrences(state, records);
    if (changed || updatedCategories) {
      await writeEventReminders(state);
      await updateEventReminders(state, modes);
    }
  });

const resolveEditedEvent = (
  occurrence: EventOccurrence,
  details: EventReminderListDetails | undefined,
  existing: SingleEventReminder | undefined
) => {
  // An open editor can outlive a source refresh for the same occurrence.
  if (existing && (existing.occurrence.sourceUpdatedAt ?? 0) >= (occurrence.sourceUpdatedAt ?? 0)) {
    return { occurrence: existing.occurrence, details: existing.details ?? details };
  }
  return { occurrence, details: details ?? existing?.details };
};

const statusAfterEditing = (previous: SingleEventReminder | undefined, when: number) =>
  previous?.status === 'scheduled' &&
  getReminderTimestamp(previous.occurrence, previous.rule) === when
    ? 'scheduled'
    : 'failed';

export const saveEventReminder = (
  occurrence: EventOccurrence,
  rule: EventReminderRule,
  modes = allEventReminderModes,
  details?: EventReminderListDetails
) =>
  runLocalNotificationUpdate(async () => {
    if (!modes.singleEnabled) return 'invalid';
    const state = await readEventReminderSettings();
    if (isBlockedBySourceRemoval(occurrence, state.sourceCancellations)) return 'invalid';
    const key = eventOccurrenceKey(occurrence);
    const previous = state.singles[key];
    const event = resolveEditedEvent(occurrence, details, previous);
    const when = getReminderTimestamp(event.occurrence, rule);
    if (!isValidReminderTimestamp(event.occurrence, when)) return 'invalid';
    if ((await getEventReminderPermission()) !== 'allowed') return 'permission';

    state.singles[key] = {
      ...event,
      rule,
      status: statusAfterEditing(previous, when)
    };
    await writeEventReminders(state);
    await updateEventReminders(state, modes);
    return state.singles[key]?.status ?? 'elapsed';
  });

const pauseSingleEventReminders = (
  matches: (reminder: SingleEventReminder) => boolean,
  modes: EventReminderModes
) =>
  runLocalNotificationUpdate(async () => {
    if (!modes.singleEnabled) return;
    const state = await readEventReminderSettings();
    const reminders = Object.values(state.singles).filter(matches);
    if (!reminders.length) return;
    for (const reminder of reminders) {
      if (reminder.completedAt == null) reminder.status = 'paused';
    }
    await writeEventReminders(state);
    await updateEventReminders(state, modes);
  });

export const pauseEventReminder = (occurrence: EventOccurrence, modes = allEventReminderModes) =>
  pauseSingleEventReminders(
    (reminder) => eventOccurrenceKey(reminder.occurrence) === eventOccurrenceKey(occurrence),
    modes
  );

export const pauseEventRemindersForEvent = (eventId: string, modes: EventReminderModes) =>
  pauseSingleEventReminders(({ occurrence }) => occurrence.eventId === eventId, modes);

const discardUnconfirmedNewlyCovered = (
  subscription: CategorySubscription,
  newlyCovered: [string, EventOccurrence][],
  records: EventReminderRecord[]
) => {
  if (!newlyCovered.length) return;
  const confirmed = byOccurrenceKey(records);
  for (const [key, cached] of newlyCovered) {
    const occurrence = confirmed.get(key);
    if (!occurrence || (occurrence.sourceUpdatedAt ?? 0) < (cached.sourceUpdatedAt ?? 0)) {
      delete subscription.occurrences[key];
    }
  }
};

const mergeCategorySnapshot = (
  subscription: CategorySubscription,
  snapshot: CategorySourceSnapshot,
  sourceCancellations: ReminderSourceRemovals | undefined,
  verifiedRecords: EventReminderRecord[] = []
) => {
  if ((subscription.syncedAt ?? 0) > snapshot.syncedAt) return;

  const matchesCategory = (record: EventReminderRecord) =>
    record.visible !== false &&
    getEventReminderCategories(record).some(({ id }) => id === subscription.category.id);
  const matched = snapshot.records.filter(matchesCategory);
  const newlyCovered = newlyCoveredCategoryOccurrences(
    subscription,
    snapshot.coverageThrough,
    Date.now()
  );
  for (const occurrence of matched.flatMap(getEventOccurrences)) {
    if (isBlockedBySourceRemoval(occurrence, sourceCancellations, subscription.sourceRemovals))
      continue;
    const key = eventOccurrenceKey(occurrence);
    const prior = subscription.occurrences[key];
    if (prior && (prior.sourceUpdatedAt ?? 0) > (occurrence.sourceUpdatedAt ?? 0)) continue;
    subscription.occurrences[key] = occurrence;
  }
  // Extending coverage must not make unverified cached occurrences eligible for the first time.
  discardUnconfirmedNewlyCovered(subscription, newlyCovered, [
    ...matched,
    ...verifiedRecords.filter(matchesCategory)
  ]);
  subscription.syncStatus = 'synced';
  subscription.syncedAt = snapshot.syncedAt;
  subscription.sourceCoverageThrough = snapshot.coverageThrough;
};

export const applyEventCategorySourceResults = (
  results: CategorySourceResult[],
  modes = allEventReminderModes,
  verifiedRecords: EventReminderRecord[] = []
) =>
  runLocalNotificationUpdate(async () => {
    if (!modes.categoryEnabled) return;
    const state = await readEventReminderSettings();
    let changed = false;
    const records: EventReminderRecord[] = [];
    for (const { categoryId, revision, snapshot } of results) {
      const subscription = state.subscriptions[categoryId];
      if (subscription?.revision !== revision) continue;
      if (snapshot) {
        if ((subscription.syncedAt ?? 0) > snapshot.syncedAt) continue;
        mergeCategorySnapshot(subscription, snapshot, state.sourceCancellations, verifiedRecords);
        records.push(...snapshot.records);
      } else subscription.syncStatus = 'failed';
      changed = true;
    }
    const singlesChanged =
      modes.singleEnabled && updateKnownSingleOccurrences(state, verifiedRecords);
    const categoriesChanged = updateKnownCategoryOccurrences(state, [
      ...records,
      ...verifiedRecords
    ]);
    if (changed || singlesChanged || categoriesChanged) {
      await writeEventReminders(state);
      await updateEventReminders(state, modes);
    }
  });

export const saveEventCategorySubscription = (
  category: EventReminderCategory,
  rule: RelativeEventReminderRule,
  snapshot?: CategorySourceSnapshot,
  modes = allEventReminderModes,
  { paused = false } = {}
) =>
  runLocalNotificationUpdate(async () => {
    if (!modes.categoryEnabled) return 'invalid';
    if (!paused && (await getEventReminderPermission()) !== 'allowed') return 'permission';
    const state = await readEventReminderSettings();
    const revision = ++state.revision;
    const existing = state.subscriptions[category.id];
    const subscription: CategorySubscription = {
      ...existing,
      category,
      rule,
      revision,
      paused,
      occurrences: existing?.occurrences ?? {},
      syncStatus: 'pending'
    };
    if (snapshot) mergeCategorySnapshot(subscription, snapshot, state.sourceCancellations);
    state.subscriptions[category.id] = subscription;
    await writeEventReminders(state);
    try {
      await updateEventReminders(state, modes);
    } finally {
      DeviceEventEmitter.emit(EVENT_REMINDER_SUBSCRIPTIONS_CHANGED);
    }
    return 'saved';
  });

export const pauseEventCategorySubscription = (categoryId: string, modes = allEventReminderModes) =>
  runLocalNotificationUpdate(async () => {
    if (!modes.categoryEnabled) return;
    const state = await readEventReminderSettings();
    const subscription = state.subscriptions[categoryId];
    if (!subscription) return;
    if (!subscription.paused) {
      subscription.paused = true;
      subscription.revision = ++state.revision;
      await writeEventReminders(state);
    }
    await updateEventReminders(state, modes);
  });

export const setEventCategoryExclusion = (
  occurrence: EventOccurrence,
  excluded: boolean,
  modes = allEventReminderModes
) =>
  runLocalNotificationUpdate(async () => {
    if (!modes.categoryEnabled) return;
    const state = await readEventReminderSettings();
    const key = eventOccurrenceKey(occurrence);
    if (excluded) state.exclusions[key] = true;
    else delete state.exclusions[key];
    await writeEventReminders(state);
    await updateEventReminders(state, modes);
  });
