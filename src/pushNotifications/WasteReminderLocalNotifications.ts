import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { texts } from '../config';
import { forEachSequential } from '../helpers/forEachSequential';
import { WasteTypeData } from '../types';

import {
  buildPendingWasteReminderState,
  getWasteReminderOwnerKey,
  readWasteReminderLocalState,
  readWasteReminderPendingCancellationIds,
  removeWasteReminderServerStoreIds,
  WasteReminderLocalState,
  WasteReminderSchedulingErrorClass,
  WasteReminderSchedulingState,
  WasteReminderServerSyncPayload,
  writeWasteReminderLocalState,
  writeWasteReminderPendingCancellationIds
} from './WasteReminderLocalStorage';
import {
  buildWasteReminderSchedule,
  WasteLocationTypeReminderData,
  WasteReminderOccurrence,
  WasteReminderRegistration,
  WasteReminderScheduleReason
} from './WasteReminderScheduler';
import {
  classifyWasteReminderError,
  reportWasteReminderOwnerMigration,
  reportWasteReminderSchedulingTransition
} from './WasteReminderDiagnostics';
import {
  assertRoomForNotifications,
  refreshCompetingReminders,
  reserveWasteSlots,
  runLocalNotificationUpdate,
  runWasteNotificationUpdate,
  selectWasteNotifications
} from './LocalNotificationCapacity';
import {
  nativeReminderDate,
  readLocalReminderDates,
  ReminderDate,
  replaceReminderDates
} from './LocalReminderQueue';

const WASTE_REMINDER_COVERAGE_ONE_MONTH_KEY = 'waste-sync:one-month-before';
const WASTE_REMINDER_COVERAGE_ONE_WEEK_KEY = 'waste-sync:one-week-before';

type ScheduleWasteReminderNotificationsParams = {
  queuedDates?: ReminderDate[];
  hasMoreReminders?: boolean;
  localCoverageUntil?: Date;
  now?: Date;
  reminders: WasteReminderOccurrence[];
  scheduleReason?: WasteReminderScheduleReason;
  serverSyncPayload: WasteReminderServerSyncPayload;
  serverSyncStatus?: NonNullable<WasteReminderLocalState['serverSyncStatus']>;
  streetName?: string;
  wasteTypesData?: WasteTypeData;
};

export type WasteReminderSchedulingResult =
  | { actualCount: number; expectedCount: number; status: 'scheduled' }
  | { reason: WasteReminderScheduleReason; status: 'inactive' | 'no-future-reminders' }
  | { status: 'permission-required' }
  | { status: 'waiting-for-data' }
  | { errorClass: WasteReminderSchedulingErrorClass; status: 'failed' };

const getUnavailableSchedulingResult = (
  availability: Extract<Awaited<ReturnType<typeof getSchedulingAvailability>>, { available: false }>
): WasteReminderSchedulingResult => {
  if (availability.status === 'permission-required') {
    return { status: 'permission-required' };
  }

  return { errorClass: availability.errorClass, status: 'failed' };
};

const getSchedulingErrorFallback = (error: unknown): WasteReminderSchedulingErrorClass => {
  if (error instanceof WasteReminderVerificationError) return error.errorClass;
  if (error instanceof WasteReminderStorageError) return 'storage-error';

  return 'native-schedule-error';
};

// New requests carry their absolute fire time. Older installs encoded it in the
// pickup key, or derived the two coverage warnings from localCoverageUntil.
const previousWasteRequest = (
  { identifier, content }: Notifications.NotificationRequest,
  state?: WasteReminderLocalState
) => {
  const data = content.data;
  if (data?.query_type !== 'WasteAddresses' || typeof data.reminderKey !== 'string') return;
  let when = Number(data.reminderAt);
  if (!Number.isFinite(when)) {
    const match = /^waste:(.+?Z):/.exec(data.reminderKey);
    const coverage = state?.localCoverageUntil && new Date(state.localCoverageUntil);
    if (match) when = Date.parse(match[1]);
    else if (coverage && data.reminderKey === WASTE_REMINDER_COVERAGE_ONE_MONTH_KEY)
      when = subtractOneMonthClamped(coverage).getTime();
    else if (coverage && data.reminderKey === WASTE_REMINDER_COVERAGE_ONE_WEEK_KEY)
      when = subtractDays(coverage, 7).getTime();
  }
  if (!Number.isFinite(when)) return;
  return {
    identifier,
    content: { title: content.title, body: content.body, data },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE as const, date: when }
  };
};

type WasteBackup = NonNullable<ReturnType<typeof previousWasteRequest>>;
type WasteBatchUndo = { added: string[]; released: string[]; backups: Map<string, WasteBackup> };
type WasteRequest =
  | ReturnType<typeof buildWasteRequest>
  | ReturnType<typeof buildWasteCoverageRequest>;

const clearExpiredWastePlan = async (
  inventory: Notifications.NotificationRequest[],
  previousState: WasteReminderLocalState | undefined,
  delayedIds: Set<string>
) => {
  const oldIds = new Set(previousState?.scheduledNotificationIds);
  for (const request of inventory) {
    if (request.content.data?.query_type === 'WasteAddresses' && request.content.data.reminderKey)
      oldIds.add(request.identifier);
  }
  await cancelNotificationsBestEffort([...oldIds].filter((id) => !delayedIds.has(id))).catch(
    () => undefined
  );
};

const applyWasteBatch = async (
  requests: WasteRequest[],
  previousState: WasteReminderLocalState | undefined,
  undo: WasteBatchUndo,
  inventory: Notifications.NotificationRequest[],
  delayedIds: Set<string>,
  displaced: ReadonlySet<string>
) => {
  const oldIds = new Set(previousState?.scheduledNotificationIds);
  const pendingCancellation = new Set(await readWasteReminderPendingCancellationIds());
  const reusable = new Map<string, WasteBackup>();
  for (const request of inventory) {
    if (request.content.data?.query_type !== 'WasteAddresses' || !request.content.data.reminderKey)
      continue;
    // Adopt native requests from a batch interrupted before its IDs were persisted.
    if (delayedIds.has(request.identifier)) {
      oldIds.delete(request.identifier);
      continue;
    }
    oldIds.add(request.identifier);
    const backup = previousWasteRequest(request, previousState);
    if (backup) {
      undo.backups.set(request.identifier, backup);
      if (!pendingCancellation.has(request.identifier))
        reusable.set(String(backup.content.data.reminderKey), backup);
    }
  }

  const retained = requests.map((request) => {
    const old = reusable.get(request.content.data.reminderKey);
    if (
      old?.trigger.date !== request.trigger.date.getTime() ||
      old.content.body !== request.content.body ||
      old.content.title !== request.content.title
    )
      return;
    undo.backups.delete(old.identifier);
    return old.identifier;
  });
  await reserveWasteSlots(
    requests.length - retained.filter(Boolean).length,
    inventory,
    [...undo.backups.keys()],
    undo.released,
    displaced
  );
  const scheduledNotificationIds: string[] = [];
  await forEachSequential(requests.entries(), async ([index, request]) => {
    const id = retained[index] ?? (await Notifications.scheduleNotificationAsync(request));
    if (!retained[index]) undo.added.push(id);
    scheduledNotificationIds.push(id);
  });
  return { oldIds, scheduledNotificationIds };
};

const rollBackWasteBatch = async (
  { added, released, backups }: WasteBatchUndo,
  previousDates?: ReminderDate[]
) => {
  if (previousDates) await replaceReminderDates('waste', previousDates).catch(() => undefined);
  await cancelNotificationsBestEffort(added).catch(() => undefined);
  // Restore displaced waste requests with their original IDs on a failed replacement.
  await forEachSequential(released, async (identifier) => {
    const backup = backups.get(identifier);
    if (backup && backup.trigger.date > Date.now()) {
      try {
        await assertRoomForNotifications(1);
        await Notifications.scheduleNotificationAsync(backup);
      } catch {
        // The persisted failed state drives the existing waste retry.
        return;
      }
    }
  });
};

const syncWasteQueue = async (
  inventory: Notifications.NotificationRequest[],
  calendar: ReminderDate[] | undefined,
  window: { id: string; reminderAt: Date }[],
  now: Date
) => {
  const pending = inventory.flatMap((request) => {
    const date = nativeReminderDate(request);
    return date?.source === 'waste' ? [{ ...date, nativeId: request.identifier }] : [];
  });
  const pendingDates = new Map(pending.map((entry) => [entry.identifier, entry.when]));
  const dates = (calendar ?? []).filter(
    (entry) => entry.when > now.getTime() || pendingDates.get(entry.identifier) === entry.when
  );
  const queue = await replaceReminderDates('waste', [
    ...dates,
    ...window.map((entry) => ({ identifier: entry.id, when: entry.reminderAt.getTime() }))
  ]);
  const eligible = new Map(
    queue.entries
      .filter((entry) => entry.source === 'waste')
      .map((entry) => [entry.identifier, entry.when])
  );
  const delayedIds = new Set(
    pending
      .filter(
        (entry) =>
          entry.when <= now.getTime() &&
          eligible.get(entry.identifier) === entry.when &&
          !window.some((request) => request.id === entry.identifier)
      )
      .map((entry) => entry.nativeId)
  );
  return { eligible, delayedIds, entries: queue.entries, previous: queue.previous };
};

const scheduleWasteReminderBatchWithVerification = async ({
  queuedDates,
  hasMoreReminders = false,
  localCoverageUntil,
  now = new Date(),
  reminders,
  scheduleReason = reminders.length ? 'has-reminders' : 'no-active-types',
  serverSyncPayload,
  serverSyncStatus = 'pending',
  streetName,
  wasteTypesData = {}
}: ScheduleWasteReminderNotificationsParams): Promise<WasteReminderSchedulingResult> => {
  const previousState = await readWasteReminderLocalState();
  const ownerKey = await getWasteReminderOwnerKey();
  const undo: WasteBatchUndo = { added: [], released: [], backups: new Map() };
  const coverageReminders = buildCoverageReminderNotifications({
    hasMoreReminders,
    localCoverageUntil,
    now
  });
  let expectedCount = reminders.length + coverageReminders.length;
  let previousDates: ReminderDate[] | undefined;

  try {
    const inventory = await Notifications.getAllScheduledNotificationsAsync();
    const { eligible, delayedIds, entries, previous } = await syncWasteQueue(
      inventory,
      queuedDates,
      [...reminders, ...coverageReminders],
      now
    );
    previousDates = previous;
    if (expectedCount === 0) {
      const status = scheduleReason === 'no-active-types' ? 'inactive' : 'no-future-reminders';
      const scheduling = buildSchedulingState({
        expectedCount,
        now,
        reason: scheduleReason,
        status
      });
      await writeWasteReminderLocalState(
        buildPendingWasteReminderState({
          localCoverageUntil,
          ownerKey,
          reminders,
          scheduledNotificationIds: [],
          scheduling,
          serverSyncPayload,
          serverSyncStatus
        })
      );

      await clearExpiredWastePlan(inventory, previousState, delayedIds);
      return { reason: scheduleReason, status };
    }

    const availability = await getSchedulingAvailability();

    if (!availability.available) {
      await replaceReminderDates('waste', previousDates);
      const scheduling = buildSchedulingState({
        errorClass: availability.errorClass,
        expectedCount,
        now,
        previousState,
        status: availability.status
      });
      await persistUnsuccessfulReplacement({
        previousState,
        scheduling,
        serverSyncPayload,
        serverSyncStatus
      });
      reportSchedulingTransition(scheduling, previousState?.scheduling);

      return getUnavailableSchedulingResult(availability);
    }

    const candidates = [
      ...reminders.map((reminder) => buildWasteRequest({ reminder, streetName, wasteTypesData })),
      ...coverageReminders.map(buildWasteCoverageRequest)
    ].filter(
      (request) => eligible.get(request.content.data.reminderKey) === request.trigger.date.getTime()
    );
    const { desired, displaced } = selectWasteNotifications(
      inventory,
      candidates.map(({ content, trigger }) => ({
        identifier: content.data.reminderKey,
        when: trigger.date.getTime()
      })),
      entries,
      delayedIds.size
    );
    const requests = candidates.filter(({ content }) => desired.has(content.data.reminderKey));
    expectedCount = requests.length;
    const { oldIds, scheduledNotificationIds } = await applyWasteBatch(
      requests,
      previousState,
      undo,
      inventory,
      delayedIds,
      new Set(displaced.map(({ nativeId }) => nativeId))
    );
    const nativeIdsByKey = new Map(
      requests.map(({ content }, index) => [
        content.data.reminderKey,
        scheduledNotificationIds[index]
      ])
    );
    const previousIdsByKey = new Map(
      previousState?.coveredRequests?.map(({ identifier, content }) => [
        content.data.reminderKey,
        identifier
      ])
    );
    const coverageKeys = new Set(coverageReminders.map(({ id }) => id));
    const scheduledCoverageReminderNotificationIds = scheduledNotificationIds.filter((_, index) =>
      coverageKeys.has(requests[index].content.data.reminderKey)
    );
    const actualCount = await verifyScheduledWasteReminders(scheduledNotificationIds);
    const scheduling = buildSchedulingState({
      actualCount,
      expectedCount,
      now,
      status: 'scheduled'
    });

    const nextState = buildPendingWasteReminderState({
      localCoverageUntil,
      ownerKey,
      reminders,
      scheduledCoverageReminderNotificationIds,
      scheduledNotificationIds,
      scheduling,
      serverSyncPayload,
      serverSyncStatus
    });

    try {
      await writeWasteReminderLocalState({
        ...nextState,
        coveredRequests: candidates.map(({ content, trigger }) => ({
          identifier:
            nativeIdsByKey.get(content.data.reminderKey) ??
            previousIdsByKey.get(content.data.reminderKey) ??
            content.data.reminderKey,
          when: trigger.date.getTime(),
          content
        }))
      });
    } catch {
      throw new WasteReminderStorageError();
    }

    await cancelNotificationsBestEffort(
      [...oldIds].filter((notificationId) => !scheduledNotificationIds.includes(notificationId))
    ).catch(() => undefined);
    if (previousState?.scheduling) {
      reportSchedulingTransition(scheduling, previousState.scheduling);
    }

    return { actualCount, expectedCount, status: 'scheduled' };
  } catch (error) {
    await rollBackWasteBatch(undo, previousDates);
    const errorClass = classifyWasteReminderError(error, getSchedulingErrorFallback(error));
    const scheduling = buildSchedulingState({
      actualCount: error instanceof WasteReminderVerificationError ? error.actualCount : undefined,
      errorClass,
      expectedCount,
      now,
      previousState,
      status: 'failed'
    });

    await persistUnsuccessfulReplacement({
      previousState,
      scheduling,
      serverSyncPayload,
      serverSyncStatus
    });
    reportSchedulingTransition(scheduling, previousState?.scheduling);

    return { errorClass, status: 'failed' };
  }
};

// The first launch after upgrading can encounter an empty OS inventory after a reboot.
export const readConfirmedWasteDates = async () => {
  const state = await readWasteReminderLocalState();
  if (state?.coveredRequests)
    return state.coveredRequests.map(({ content, when }) => ({
      source: 'waste' as const,
      identifier: content.data.reminderKey,
      when
    }));
  if (state?.scheduling?.status !== 'scheduled') return [];
  const pickups = state.scheduledReminderKeys.flatMap((identifier) => {
    const when = Date.parse(/^waste:(.+?Z):/.exec(identifier)?.[1] ?? '');
    return Number.isFinite(when) ? [{ source: 'waste' as const, identifier, when }] : [];
  });
  const coverage = buildCoverageReminderNotifications({
    hasMoreReminders: !!state.scheduledCoverageReminderNotificationIds?.length,
    localCoverageUntil: state.localCoverageUntil ? new Date(state.localCoverageUntil) : undefined,
    now: new Date()
  });
  return [
    ...pickups,
    ...coverage.map(({ id, reminderAt }) => ({
      source: 'waste' as const,
      identifier: id,
      when: reminderAt.getTime()
    }))
  ];
};

type CoveredWasteRequest = NonNullable<WasteReminderLocalState['coveredRequests']>[number];

const recoverCoveredWasteRequests = (
  state: WasteReminderLocalState,
  pending: ReadonlyMap<string, Notifications.NotificationRequest>
): CoveredWasteRequest[] =>
  state.scheduledNotificationIds.flatMap((identifier) => {
    const request = pending.get(identifier);
    const backup = request && previousWasteRequest(request, state);
    if (!backup?.content.title || !backup.content.body) return [];
    const { title, body, data } = backup.content;
    return [
      {
        identifier,
        when: backup.trigger.date,
        content: { title, body, data: { ...data, reminderKey: String(data.reminderKey) } }
      }
    ];
  });

const selectCoveredWasteWindow = async (
  covered: CoveredWasteRequest[],
  inventory: Notifications.NotificationRequest[]
) => {
  const entries = await readLocalReminderDates();
  const dates = new Map(
    entries
      .filter(({ source }) => source === 'waste')
      .map(({ identifier, when }) => [identifier, when])
  );
  const managed = new Set(covered.map((request) => request.identifier));
  const pending = new Map(inventory.map((request) => [request.identifier, request]));
  const retainedWasteCount = inventory.filter(
    (request) => nativeReminderDate(request)?.source === 'waste' && !managed.has(request.identifier)
  ).length;
  const now = Date.now();
  const live = covered.filter(({ identifier }) => pending.has(identifier));
  const missing = covered.filter(
    ({ identifier, when, content }) =>
      when > now && !pending.has(identifier) && dates.get(content.data.reminderKey) === when
  );
  const { desired, displaced } = selectWasteNotifications(
    inventory,
    [...live, ...missing].map(({ content, when }) => ({
      identifier: content.data.reminderKey,
      when
    })),
    entries,
    retainedWasteCount
  );
  return {
    selected: [...live, ...missing].filter(({ content }) => desired.has(content.data.reminderKey)),
    replaceable: live.filter(({ content }) => !desired.has(content.data.reminderKey)),
    displaced
  };
};

const restoreMissingWasteRequests = async (
  state: WasteReminderLocalState,
  covered: CoveredWasteRequest[],
  inventory: Notifications.NotificationRequest[],
  isCurrent: () => boolean
) => {
  const pending = new Map(inventory.map((request) => [request.identifier, request]));
  const { selected, replaceable, displaced } = await selectCoveredWasteWindow(covered, inventory);
  const missing = selected.filter(({ identifier }) => !pending.has(identifier));
  if (!missing.length || !isCurrent()) return;

  const undo: WasteBatchUndo = { added: [], backups: new Map(), released: [] };
  for (const { identifier } of replaceable) {
    const request = pending.get(identifier);
    const backup = request && previousWasteRequest(request, state);
    if (backup) undo.backups.set(identifier, backup);
  }
  try {
    await reserveWasteSlots(
      missing.length,
      inventory,
      [...undo.backups.keys()],
      undo.released,
      new Set(displaced.map(({ nativeId }) => nativeId))
    );
    await forEachSequential(missing, async ({ identifier, content, when }) => {
      if (when > Date.now()) {
        undo.added.push(
          await Notifications.scheduleNotificationAsync({
            identifier,
            content,
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when }
          })
        );
      }
    });
    await verifyScheduledWasteReminders(undo.added);
  } catch (error) {
    await rollBackWasteBatch(undo);
    throw error;
  } finally {
    if (undo.released.length || undo.added.length || displaced.length) {
      refreshCompetingReminders('waste');
    }
  }
};

// Refill the stored waste window offline, including requests deferred by another reminder source.
export const restoreCoveredWasteReminders = (
  isCurrent: () => boolean,
  inAppPermission: () => Promise<boolean>
) =>
  runLocalNotificationUpdate(async () => {
    if (!isCurrent()) return;
    const state = await readWasteReminderLocalState();
    if (
      !state ||
      state.ownerKey !== (await getWasteReminderOwnerKey()) ||
      !(await inAppPermission())
    )
      return;
    if (!(await getSchedulingAvailability()).available) return;

    const inventory = await Notifications.getAllScheduledNotificationsAsync();
    const covered =
      state.coveredRequests ??
      recoverCoveredWasteRequests(
        state,
        new Map(inventory.map((request) => [request.identifier, request]))
      );
    if (!covered.length || !isCurrent()) return;
    if (!state.coveredRequests) {
      await writeWasteReminderLocalState({ ...state, coveredRequests: covered });
    }
    await restoreMissingWasteRequests(state, covered, inventory, isCurrent);
  });

export const scheduleWasteReminderNotifications = (
  params: ScheduleWasteReminderNotificationsParams
) => runWasteNotificationUpdate(() => scheduleWasteReminderBatchWithVerification(params));

class WasteReminderVerificationError extends Error {
  actualCount?: number;
  errorClass: WasteReminderSchedulingErrorClass;

  constructor(errorClass: WasteReminderSchedulingErrorClass, actualCount?: number) {
    super(errorClass);
    this.actualCount = actualCount;
    this.errorClass = errorClass;
  }
}

class WasteReminderStorageError extends Error {}

const verifyScheduledWasteReminders = async (expectedIds: string[]) => {
  let scheduledNotifications: Notifications.NotificationRequest[];

  try {
    scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
  } catch {
    throw new WasteReminderVerificationError('native-verification-error');
  }

  const registeredIds = new Set(
    scheduledNotifications
      .filter(
        ({ content, identifier }) =>
          expectedIds.includes(identifier) &&
          content.data?.query_type === 'WasteAddresses' &&
          !!content.data?.reminderKey
      )
      .map(({ identifier }) => identifier)
  );

  if (registeredIds.size !== expectedIds.length) {
    throw new WasteReminderVerificationError('native-verification-mismatch', registeredIds.size);
  }

  return registeredIds.size;
};

const getSchedulingAvailability = async (): Promise<
  | { available: true }
  | {
      available: false;
      errorClass: 'channel-unavailable' | 'permission-denied';
      status: 'failed' | 'permission-required';
    }
> => {
  const permission = await Notifications.getPermissionsAsync();

  if (
    !permission.granted &&
    permission.status !== 'granted' &&
    permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return {
      available: false,
      errorClass: 'permission-denied',
      status: 'permission-required'
    };
  }

  if (Platform.OS === 'android') {
    const channel = await Notifications.getNotificationChannelAsync('default');

    if (!channel || channel.importance === Notifications.AndroidImportance.NONE) {
      return {
        available: false,
        errorClass: 'channel-unavailable',
        status: 'failed'
      };
    }
  }

  return { available: true };
};

const RETRY_DELAYS_MS = [60_000, 300_000, 1_800_000, 21_600_000];

const buildSchedulingState = ({
  actualCount,
  errorClass,
  expectedCount,
  now,
  previousState,
  reason,
  status
}: {
  actualCount?: number;
  errorClass?: WasteReminderSchedulingErrorClass;
  expectedCount: number;
  now: Date;
  previousState?: WasteReminderLocalState;
  reason?: WasteReminderScheduleReason;
  status: WasteReminderSchedulingState['status'];
}): WasteReminderSchedulingState => {
  const attemptCount =
    status === 'failed' || status === 'permission-required'
      ? (previousState?.scheduling?.attemptCount ?? 0) + 1
      : 0;
  const retryDelay = RETRY_DELAYS_MS[Math.min(Math.max(attemptCount - 1, 0), 3)];

  return {
    ...(actualCount === undefined ? {} : { actualCount }),
    attemptCount,
    ...(errorClass ? { errorClass } : {}),
    expectedCount,
    lastAttemptAt: now.toISOString(),
    ...(retryDelay && attemptCount
      ? { nextRetryAt: new Date(now.getTime() + retryDelay).toISOString() }
      : {}),
    ...(reason ? { reason } : {}),
    status
  };
};

const persistUnsuccessfulReplacement = async ({
  previousState,
  scheduling,
  serverSyncPayload,
  serverSyncStatus
}: {
  previousState?: WasteReminderLocalState;
  scheduling: WasteReminderSchedulingState;
  serverSyncPayload: WasteReminderServerSyncPayload;
  serverSyncStatus: NonNullable<WasteReminderLocalState['serverSyncStatus']>;
}) => {
  const ownerKey = await getWasteReminderOwnerKey();
  // A failed calendar replacement leaves the previously confirmed native alarms in place.
  // Keep their server cutoff until the replacement succeeds.
  const retainedPlan =
    previousState?.ownerKey === ownerKey &&
    JSON.stringify(previousState.serverSyncPayload) === JSON.stringify(serverSyncPayload);

  try {
    await writeWasteReminderLocalState({
      ownerKey,
      localCoverageUntil: retainedPlan ? previousState.localCoverageUntil : undefined,
      scheduledCoverageReminderNotificationIds:
        previousState?.scheduledCoverageReminderNotificationIds ?? [],
      scheduledNotificationIds: previousState?.scheduledNotificationIds ?? [],
      scheduledReminderKeys: previousState?.scheduledReminderKeys ?? [],
      coveredRequests:
        previousState?.ownerKey === ownerKey ? previousState?.coveredRequests : undefined,
      scheduling,
      serverSyncPayload,
      serverSyncStatus: retainedPlan
        ? previousState.serverSyncStatus ?? serverSyncStatus
        : serverSyncStatus
    });
  } catch (error) {
    reportWasteReminderSchedulingTransition({
      actualCount: scheduling.actualCount,
      errorClass: 'storage-error',
      expectedCount: scheduling.expectedCount,
      schedulingStatus: 'failed'
    });
    throw error;
  }
};

let cancellationMaintenanceQueue: Promise<string[]> = Promise.resolve([]);

const cancelNotificationsBestEffort = (notificationIds: string[]) => {
  cancellationMaintenanceQueue = cancellationMaintenanceQueue
    .catch(() => [])
    .then(async () => {
      const pendingCancellationIds = await readWasteReminderPendingCancellationIds();
      const idsToCancel = Array.from(new Set([...pendingCancellationIds, ...notificationIds]));
      const results = await Promise.allSettled(
        idsToCancel.map((notificationId) =>
          Notifications.cancelScheduledNotificationAsync(notificationId)
        )
      );
      const failedCancellationIds = idsToCancel.filter(
        (_, index) => results[index].status === 'rejected'
      );

      await writeWasteReminderPendingCancellationIds(failedCancellationIds);

      return failedCancellationIds;
    });

  return cancellationMaintenanceQueue;
};

export const retryPendingWasteReminderNotificationCancellations = () =>
  runWasteNotificationUpdate(() => cancelNotificationsBestEffort([]));

const reportSchedulingTransition = (
  scheduling: WasteReminderSchedulingState,
  previousScheduling?: WasteReminderSchedulingState
) => {
  if (
    previousScheduling?.status === scheduling.status &&
    previousScheduling.errorClass === scheduling.errorClass
  ) {
    return;
  }

  reportWasteReminderSchedulingTransition({
    actualCount: scheduling.actualCount,
    errorClass: scheduling.errorClass,
    expectedCount: scheduling.expectedCount,
    schedulingStatus: scheduling.status
  });
};

const clearScheduledWasteReminderNotifications = async () => {
  await replaceReminderDates('waste', []);
  const localState = await readWasteReminderLocalState();
  const storedNotificationIds = localState?.scheduledNotificationIds ?? [];
  const scheduledWasteNotificationIds = await getScheduledWasteReminderNotificationIds();
  const notificationIds = Array.from(
    new Set([...storedNotificationIds, ...scheduledWasteNotificationIds])
  );

  await Promise.all(
    notificationIds.map((notificationId) =>
      Notifications.cancelScheduledNotificationAsync(notificationId)
    )
  );

  if (!localState) {
    return;
  }

  await writeWasteReminderLocalState({
    ...localState,
    coveredRequests: [],
    scheduledCoverageReminderNotificationIds: [],
    scheduledNotificationIds: [],
    scheduledReminderKeys: []
  });
};

export const clearWasteReminderLocalNotifications = () =>
  runWasteNotificationUpdate(clearScheduledWasteReminderNotifications);

export const storeWasteReminderSettingsWithoutScheduling = (
  ...args: Parameters<typeof storeWithoutScheduling>
) => runWasteNotificationUpdate(() => storeWithoutScheduling(...args));

const storeWithoutScheduling = async (
  serverSyncPayload: WasteReminderServerSyncPayload,
  serverSyncStatus: NonNullable<WasteReminderLocalState['serverSyncStatus']> = 'pending'
) => {
  await clearScheduledWasteReminderNotifications();

  const ownerKey = await getWasteReminderOwnerKey();
  const nextState: WasteReminderLocalState = {
    ownerKey,
    scheduledCoverageReminderNotificationIds: [],
    scheduledNotificationIds: [],
    scheduledReminderKeys: [],
    serverSyncPayload,
    serverSyncStatus
  };

  await writeWasteReminderLocalState(nextState);
  logWasteReminderLocalState(nextState);
  logWasteReminderScheduledIds({ remindersCount: 0, scheduledNotificationIds: [] });
  await logScheduledWasteReminderNotifications();

  return nextState;
};

export type WasteReminderOwnerMigrationResult = 'unchanged' | 'migrated' | 'deferred-no-token';

export const migrateWasteReminderLocalStateToCurrentOwner =
  (): Promise<WasteReminderOwnerMigrationResult> =>
    runLocalNotificationUpdate(async () => {
      const localState = await readWasteReminderLocalState();

      if (!localState) {
        reportWasteReminderOwnerMigration('unchanged');
        return 'unchanged' as const;
      }

      const ownerKey = await getWasteReminderOwnerKey();

      if (ownerKey === 'anonymous') {
        reportWasteReminderOwnerMigration('deferred-no-token');
        return 'deferred-no-token' as const;
      }

      if (localState.ownerKey === ownerKey) {
        reportWasteReminderOwnerMigration('unchanged');
        return 'unchanged' as const;
      }

      await writeWasteReminderLocalState({
        ...localState,
        ownerKey,
        ...(localState.serverSyncPayload
          ? { serverSyncPayload: removeWasteReminderServerStoreIds(localState.serverSyncPayload) }
          : {}),
        serverSyncStatus: 'pending'
      });
      reportWasteReminderOwnerMigration('migrated');

      return 'migrated' as const;
    });

const hasConflictingWasteReminderLocation = (
  loadedLocation: WasteReminderServerSyncPayload['locationData'],
  savedLocation: WasteReminderServerSyncPayload['locationData']
) =>
  (['city', 'street', 'zip'] as const).some((key) => {
    const savedValue = savedLocation?.[key];
    const loadedValue = loadedLocation?.[key];
    return !!savedValue && !!loadedValue && savedValue !== loadedValue;
  });

export const rescheduleWasteReminderNotificationsFromLocalState = (
  params: Parameters<typeof rescheduleCurrentPlan>[0]
) => runWasteNotificationUpdate(() => rescheduleCurrentPlan(params));

const rescheduleCurrentPlan = async ({
  hasInAppPermission,
  locationData,
  now = new Date(),
  streetName,
  wasteLocationTypes,
  wasteTypesData = {}
}: {
  hasInAppPermission?: () => Promise<boolean>;
  locationData?: WasteReminderServerSyncPayload['locationData'];
  now?: Date;
  streetName?: string;
  wasteLocationTypes?: WasteLocationTypeReminderData[];
  wasteTypesData?: WasteTypeData;
}) => {
  if (hasInAppPermission && !(await hasInAppPermission())) {
    return { status: 'permission-required' } as const;
  }
  const localState = await readWasteReminderLocalState();
  const serverSyncPayload = localState?.serverSyncPayload;

  if (
    !localState ||
    !serverSyncPayload ||
    hasConflictingWasteReminderLocation(locationData, serverSyncPayload.locationData)
  ) {
    return { status: 'waiting-for-data' } as const;
  }

  if (!wasteLocationTypes) {
    await writeWasteReminderLocalState({
      ...localState,
      scheduling: buildSchedulingState({
        expectedCount: 0,
        now,
        reason: 'no-pickup-dates',
        status: 'waiting-for-data'
      })
    });

    return { status: 'waiting-for-data' } as const;
  }

  const activeReminderRegistrations = buildActiveReminderRegistrations(serverSyncPayload);
  const schedule = buildWasteReminderSchedule({
    activeReminderRegistrations,
    now,
    onDayBefore: serverSyncPayload.onDayBefore,
    reminderTime: buildReminderTimeDate(serverSyncPayload.reminderTime),
    selectedTypeKeys: buildSelectedReminderTypeKeys(serverSyncPayload),
    wasteLocationTypes
  });

  if (schedule.reason === 'no-matching-waste-types' || schedule.reason === 'no-pickup-dates') {
    return { status: 'waiting-for-data' } as const;
  }

  return scheduleWasteReminderBatchWithVerification({
    queuedDates: schedule.queuedDates,
    hasMoreReminders: schedule.hasMoreReminders,
    localCoverageUntil: schedule.localCoverageUntil,
    now,
    reminders: schedule.reminders,
    scheduleReason: schedule.reason,
    serverSyncPayload,
    serverSyncStatus:
      localState.localCoverageUntil === schedule.localCoverageUntil?.toISOString()
        ? localState.serverSyncStatus
        : 'pending',
    streetName,
    wasteTypesData
  });
};

const WASTE_REMINDER_FOREGROUND_VERIFICATION_INTERVAL_MS = 6 * 60 * 60 * 1000;

const expectedWasteNotifications = async (state: WasteReminderLocalState) => {
  if (!state.coveredRequests) return state.scheduledNotificationIds;
  const inventory = await Notifications.getAllScheduledNotificationsAsync();
  const { selected } = await selectCoveredWasteWindow(state.coveredRequests, inventory);
  return selected.map(({ identifier }) => identifier);
};

const verifyWasteReminderNotifications = async ({
  force = false,
  now = new Date()
}: {
  force?: boolean;
  now?: Date;
} = {}) => {
  const localState = await readWasteReminderLocalState();

  if (!localState?.serverSyncPayload || localState.scheduling?.status !== 'scheduled') {
    return { checked: false, status: localState?.scheduling?.status } as const;
  }

  try {
    const availability = await getSchedulingAvailability();
    if (!availability.available) {
      const scheduling = buildSchedulingState({
        errorClass: availability.errorClass,
        expectedCount: localState.scheduledNotificationIds.length,
        now,
        previousState: localState,
        status: availability.status
      });
      await writeWasteReminderLocalState({ ...localState, scheduling });
      reportSchedulingTransition(scheduling, localState.scheduling);

      return { checked: true, status: availability.status } as const;
    }

    const lastVerificationAt = new Date(localState.scheduling.lastAttemptAt).getTime();
    if (
      !force &&
      Number.isFinite(lastVerificationAt) &&
      now.getTime() - lastVerificationAt < WASTE_REMINDER_FOREGROUND_VERIFICATION_INTERVAL_MS
    ) {
      return { checked: false, status: 'scheduled' } as const;
    }

    const expectedIds = await expectedWasteNotifications(localState);
    const actualCount = await verifyScheduledWasteReminders(expectedIds);
    const scheduling = buildSchedulingState({
      actualCount,
      expectedCount: expectedIds.length,
      now,
      status: 'scheduled'
    });
    await writeWasteReminderLocalState({ ...localState, scheduling });

    return { checked: true, status: 'scheduled' } as const;
  } catch (error) {
    const errorClass =
      error instanceof WasteReminderVerificationError
        ? error.errorClass
        : 'native-verification-error';
    const scheduling = buildSchedulingState({
      actualCount: error instanceof WasteReminderVerificationError ? error.actualCount : undefined,
      errorClass,
      expectedCount: localState.scheduledNotificationIds.length,
      now,
      previousState: localState,
      status: 'failed'
    });
    await writeWasteReminderLocalState({ ...localState, scheduling });
    reportSchedulingTransition(scheduling, localState.scheduling);

    return { checked: true, errorClass, status: 'failed' } as const;
  }
};

export const verifyWasteReminderNotificationsFromLocalState = (
  options?: Parameters<typeof verifyWasteReminderNotifications>[0]
) => runLocalNotificationUpdate(() => verifyWasteReminderNotifications(options));

const buildActiveReminderRegistrations = ({
  activeReminderRegistrations
}: WasteReminderServerSyncPayload): WasteReminderRegistration[] | undefined =>
  activeReminderRegistrations
    ?.filter((registration) => registration.active)
    .map(({ leadDays, slotId, storeId, time, typeKey }) => ({
      leadDays,
      slotId,
      storeId,
      time,
      typeKey
    }));

const buildSelectedReminderTypeKeys = ({
  notificationSettings,
  usedTypeKeys
}: WasteReminderServerSyncPayload) =>
  usedTypeKeys.filter((typeKey) => !!notificationSettings[typeKey]);

const buildReminderTimeDate = (reminderTime: Date | string) =>
  reminderTime instanceof Date ? reminderTime : new Date(reminderTime);

const buildWasteRequest = ({
  reminder,
  streetName,
  wasteTypesData
}: {
  reminder: WasteReminderOccurrence;
  streetName?: string;
  wasteTypesData: WasteTypeData;
}) => ({
  content: {
    body: buildReminderBody({ reminder, streetName, wasteTypesData }),
    channelId: 'default',
    data: {
      pickupDates: reminder.pickupDates,
      reminderAt: reminder.reminderAt.getTime(),
      query_type: 'WasteAddresses',
      reminderKey: reminder.id,
      wasteTypes: reminder.wasteTypes
    },
    title: texts.wasteCalendar.localReminderNotificationTitle
  },
  trigger: {
    date: reminder.reminderAt,
    type: Notifications.SchedulableTriggerInputTypes.DATE as const
  }
});

type WasteReminderCoverageNotification = {
  id: string;
  reminderAt: Date;
};

const buildWasteCoverageRequest = ({ id, reminderAt }: WasteReminderCoverageNotification) => ({
  content: {
    body: texts.wasteCalendar.localReminderCoverageNotificationBody,
    channelId: 'default',
    data: {
      query_type: 'WasteAddresses',
      reminderKey: id,
      reminderAt: reminderAt.getTime()
    },
    title: texts.wasteCalendar.localReminderCoverageNotificationTitle
  },
  trigger: {
    date: reminderAt,
    type: Notifications.SchedulableTriggerInputTypes.DATE as const
  }
});

const buildCoverageReminderNotifications = ({
  hasMoreReminders,
  localCoverageUntil,
  now
}: {
  hasMoreReminders: boolean;
  localCoverageUntil?: Date;
  now: Date;
}): WasteReminderCoverageNotification[] => {
  if (!hasMoreReminders || !localCoverageUntil) {
    return [];
  }

  return [
    {
      id: WASTE_REMINDER_COVERAGE_ONE_MONTH_KEY,
      reminderAt: subtractOneMonthClamped(localCoverageUntil)
    },
    {
      id: WASTE_REMINDER_COVERAGE_ONE_WEEK_KEY,
      reminderAt: subtractDays(localCoverageUntil, 7)
    }
  ].filter((reminder) => reminder.reminderAt > now);
};

const subtractOneMonthClamped = (date: Date) => {
  const result = new Date(date);
  const targetMonth = result.getMonth() - 1;
  const targetYear = result.getFullYear() + Math.floor(targetMonth / 12);
  const normalizedTargetMonth = (targetMonth + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, normalizedTargetMonth + 1, 0).getDate();

  result.setFullYear(
    targetYear,
    normalizedTargetMonth,
    Math.min(result.getDate(), lastDayOfTargetMonth)
  );

  return result;
};

const subtractDays = (date: Date, days: number) => {
  const result = new Date(date);

  result.setDate(result.getDate() - days);

  return result;
};

const getScheduledWasteReminderNotificationIds = async () => {
  try {
    const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();

    return scheduledNotifications
      .filter((notification) => {
        const data = notification.content.data;

        return data?.query_type === 'WasteAddresses' && !!data?.reminderKey;
      })
      .map((notification) => notification.identifier);
  } catch {
    return [];
  }
};

export const getScheduledWasteReminderNotificationCount = async () =>
  (await getScheduledWasteReminderNotificationIds()).length;

const logWasteReminderLocalState = (state: WasteReminderLocalState) => {
  if (!__DEV__) {
    return;
  }

  // eslint-disable-next-line no-console
  console.info('[WasteReminder][local state]', {
    activeRegistrationCount: state.serverSyncPayload?.activeReminderRegistrations?.length ?? 0,
    activeTypeCount: Object.values(state.serverSyncPayload?.activeTypes ?? {}).filter(
      ({ active }) => active
    ).length,
    scheduledCoverageReminderCount: state.scheduledCoverageReminderNotificationIds?.length ?? 0,
    scheduledReminderCount: state.scheduledNotificationIds.length,
    schedulingStatus: state.scheduling?.status,
    serverSyncStatus: state.serverSyncStatus
  });
};

const logWasteReminderScheduledIds = ({
  remindersCount,
  scheduledNotificationIds
}: {
  remindersCount: number;
  scheduledNotificationIds: string[];
}) => {
  if (!__DEV__) {
    return;
  }

  // eslint-disable-next-line no-console
  console.info('[WasteReminder][scheduled inventory]', {
    expectedCount: remindersCount,
    scheduledCount: scheduledNotificationIds.length
  });
};

const logScheduledWasteReminderNotifications = async () => {
  if (!__DEV__) {
    return;
  }

  const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();

  // eslint-disable-next-line no-console
  console.info('[WasteReminder][expo scheduled inventory]', {
    scheduledCount: scheduledNotifications.length
  });
};

const buildReminderBody = ({
  reminder,
  streetName,
  wasteTypesData
}: {
  reminder: WasteReminderOccurrence;
  streetName?: string;
  wasteTypesData: WasteTypeData;
}) => {
  const wasteTypeLabels = reminder.wasteTypes.map(
    (wasteType) => wasteTypesData[wasteType]?.label ?? wasteType
  );
  const pickupDate = formatPickupDateForNotification(reminder.pickupDates[0]);
  const locationPrefix = streetName ? `${streetName}: ` : '';

  return `${locationPrefix}Am ${pickupDate} wird ${wasteTypeLabels.join(', ')} abgeholt.`;
};

const formatPickupDateForNotification = (pickupDate: string) => {
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(pickupDate);

  if (!isoDateMatch) {
    return pickupDate;
  }

  const [, year, month, day] = isoDateMatch;

  return `${day}.${month}.${year}`;
};
