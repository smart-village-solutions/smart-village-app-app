import * as Notifications from 'expo-notifications';
import _isEqual from 'lodash/isEqual';
import { DeviceEventEmitter, Platform } from 'react-native';

import { texts } from '../config';
import { formatWasteReminderTime } from '../helpers/wasteReminderTimeHelper';
import { WasteTypeData } from '../types';

import {
  buildPendingWasteReminderState,
  enqueueWasteReminderStateOperation,
  getWasteReminderCoverage,
  getWasteReminderOwnerKey,
  matchesWasteReminderServerSync,
  preserveWasteReminderStoreIds,
  readWasteReminderLocalState,
  readWasteReminderPendingCancellationIds,
  removeWasteReminderServerStoreIds,
  WasteReminderCoverage,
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

export const WASTE_REMINDER_NOTIFICATION_INVENTORY_CHANGED_EVENT =
  'wasteReminderNotificationInventoryChanged';

const WASTE_REMINDER_CHANNEL_ID = 'default';
const WASTE_REMINDER_COVERAGE_ONE_MONTH_KEY = 'waste-sync:one-month-before';
const WASTE_REMINDER_COVERAGE_ONE_WEEK_KEY = 'waste-sync:one-week-before';

type ScheduleWasteReminderNotificationsParams = {
  hasInAppPermission?: () => Promise<boolean>;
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
  | { localCoverageUntil?: WasteReminderCoverage; status: 'permission-required' }
  | { localCoverageUntil?: WasteReminderCoverage; status: 'waiting-for-data' }
  | {
      errorClass: WasteReminderSchedulingErrorClass;
      localCoverageUntil?: WasteReminderCoverage;
      status: 'failed';
    };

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

const scheduleWasteReminderBatch = async ({
  coverageReminders,
  reminders,
  scheduledCoverageReminderNotificationIds,
  scheduledNotificationIds,
  streetName,
  wasteTypesData
}: {
  coverageReminders: ReturnType<typeof buildCoverageReminderNotifications>;
  reminders: WasteReminderOccurrence[];
  scheduledCoverageReminderNotificationIds: string[];
  scheduledNotificationIds: string[];
  streetName?: string;
  wasteTypesData: WasteTypeData;
}) => {
  for (const reminder of reminders) {
    const notificationId = await scheduleWasteReminderNotification({
      reminder,
      reminderAt: reminder.reminderAt,
      streetName,
      wasteTypesData
    });
    scheduledNotificationIds.push(notificationId);
  }

  for (const reminder of coverageReminders) {
    const notificationId = await scheduleWasteReminderCoverageNotification(reminder);
    scheduledNotificationIds.push(notificationId);
    scheduledCoverageReminderNotificationIds.push(notificationId);
  }
};

export const scheduleWasteReminderNotifications = (
  params: ScheduleWasteReminderNotificationsParams
) =>
  enqueueWasteReminderStateOperation(async (): Promise<WasteReminderSchedulingResult> => {
    if (params.hasInAppPermission && !(await params.hasInAppPermission())) {
      await storeLocalWasteReminderSettings(params.serverSyncPayload, params.serverSyncStatus);
      return { status: 'permission-required' };
    }

    return replaceWasteReminderSchedule(params);
  });

const replaceWasteReminderSchedule = async (
  params: ScheduleWasteReminderNotificationsParams
): Promise<WasteReminderSchedulingResult> => {
  const { scheduleReason, serverSyncPayload, now = new Date() } = params;
  const incomplete =
    scheduleReason === 'no-matching-waste-types' || scheduleReason === 'no-pickup-dates';
  const previousState = await readWasteReminderLocalState();
  if (
    previousState &&
    hasConflictingWasteReminderLocation(
      serverSyncPayload.locationData,
      previousState.serverSyncPayload?.locationData
    )
  ) {
    const nativeIds = await getScheduledWasteReminderNotificationIds();
    await persistUnsuccessfulReplacement({
      discardPreviousNotifications: true,
      previousState,
      scheduling: buildSchedulingState({
        expectedCount: 0,
        now,
        reason: scheduleReason,
        status: 'waiting-for-data'
      }),
      serverSyncPayload,
      serverSyncStatus: 'pending'
    });
    await cancelNotificationsBestEffort([
      ...previousState.scheduledNotificationIds,
      ...nativeIds
    ]).catch(() => undefined);

    if (incomplete) {
      return params.reminders.length
        ? applyWasteReminderSchedule({ ...params, hasMoreReminders: false }, true)
        : { status: 'waiting-for-data' };
    }
    return applyWasteReminderSchedule(params);
  }

  if (incomplete) {
    return retainWasteReminderSchedule(params, scheduleReason);
  }

  return applyWasteReminderSchedule(params);
};

const retainWasteReminderSchedule = async (
  params: ScheduleWasteReminderNotificationsParams,
  reason: WasteReminderScheduleReason
): Promise<WasteReminderSchedulingResult> => {
  const {
    now = new Date(),
    serverSyncPayload,
    serverSyncStatus = 'pending',
    streetName,
    wasteTypesData = {}
  } = params;
  const previousState = await readWasteReminderLocalState();
  const enabledTypes = getEnabledWasteReminderTypes(serverSyncPayload);
  const disabledTypes = new Set(
    [
      ...Object.keys(serverSyncPayload.notificationSettings).filter(
        (type) => serverSyncPayload.notificationSettings[type] === false
      ),
      ...(serverSyncPayload.activeReminderRegistrations ?? [])
        .filter(({ active }) => !active)
        .map(({ typeKey }) => typeKey)
    ].filter((type) => !enabledTypes.has(type))
  );
  const nativeReminders =
    disabledTypes.size || getWasteReminderCoverage(previousState) || params.reminders.length
      ? await readScheduledWasteReminderNotifications()
      : [];
  const scheduling = buildSchedulingState({
    expectedCount: 0,
    now,
    reason,
    status: 'waiting-for-data'
  });
  const persistRetainedState = async (
    state: WasteReminderLocalState | undefined,
    nativeInventory: Notifications.NotificationRequest[]
  ) => {
    const coverage = await getRetainedWasteReminderCoverage({
      nativeReminders: nativeInventory,
      now,
      previousState: state,
      serverSyncPayload
    });
    return persistUnsuccessfulReplacement({
      ...coverage,
      previousState: state,
      scheduling,
      serverSyncPayload,
      serverSyncStatus
    });
  };
  const retainedState = await applyDisabledWasteReminderTypes({
    disabledTypes,
    nativeReminders,
    now,
    persistBeforeCancellation: async (state) =>
      persistRetainedState(state, await readScheduledWasteReminderNotifications().catch(() => [])),
    previousState,
    streetName,
    wasteTypesData
  });
  const retainedNativeReminders =
    retainedState === previousState
      ? nativeReminders
      : await readScheduledWasteReminderNotifications().catch(() => undefined);
  if (params.reminders.length && retainedNativeReminders) {
    const pendingCancellation = new Set(await readWasteReminderPendingCancellationIds());
    const hasPickupReminders = retainedNativeReminders.some(
      (request) => !pendingCancellation.has(request.identifier) && isPickupReminderRequest(request)
    );
    if (!hasPickupReminders) {
      return applyWasteReminderSchedule({ ...params, hasMoreReminders: false }, true);
    }
  }

  const savedState =
    retainedState === previousState
      ? await persistRetainedState(retainedState, nativeReminders)
      : retainedState;
  const localCoverageUntil = getWasteReminderCoverage(savedState);
  return {
    ...(localCoverageUntil ? { localCoverageUntil } : {}),
    status: 'waiting-for-data'
  };
};

const applyWasteReminderSchedule = async (
  {
    hasMoreReminders = false,
    localCoverageUntil,
    now = new Date(),
    reminders,
    scheduleReason = reminders.length ? 'has-reminders' : 'no-active-types',
    serverSyncPayload,
    serverSyncStatus = 'pending',
    streetName,
    wasteTypesData = {}
  }: ScheduleWasteReminderNotificationsParams,
  partial = false
): Promise<WasteReminderSchedulingResult> => {
  const previousState = await readWasteReminderLocalState();
  const ownerKey = await getWasteReminderOwnerKey();
  const scheduledNotificationIds: string[] = [];
  const scheduledCoverageReminderNotificationIds: string[] = [];
  const coverageReminders = buildCoverageReminderNotifications({
    hasMoreReminders,
    localCoverageUntil,
    now
  });
  const expectedCount = reminders.length + coverageReminders.length;

  if (expectedCount === 0) {
    const status = scheduleReason === 'no-active-types' ? 'inactive' : 'no-future-reminders';
    const scheduling = buildSchedulingState({
      expectedCount,
      now,
      reason: scheduleReason,
      status
    });
    const nativeIds = await getScheduledWasteReminderNotificationIds();
    await cancelNotificationsBestEffort([
      ...(previousState?.scheduledNotificationIds ?? []),
      ...nativeIds
    ]).catch(() => undefined);
    await writeReconciledWasteReminderLocalState(
      buildPendingWasteReminderState({
        ownerKey,
        reminders,
        scheduledNotificationIds: [],
        scheduling,
        serverSyncPayload,
        serverSyncStatus
      }),
      previousState
    );

    return { reason: scheduleReason, status };
  }

  try {
    const availability = await getSchedulingAvailability();

    if (!availability.available) {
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

    await scheduleWasteReminderBatch({
      coverageReminders,
      reminders,
      scheduledCoverageReminderNotificationIds,
      scheduledNotificationIds,
      streetName,
      wasteTypesData
    });
    const { actualCount, staleIds } = await inspectScheduledWasteReminders(
      scheduledNotificationIds
    );
    assertScheduledWasteReminderCount(actualCount, scheduledNotificationIds.length);
    const plan = getAppliedWasteReminderPlan(partial, serverSyncStatus);
    const scheduling = buildSchedulingState({
      actualCount,
      expectedCount,
      now,
      reason: plan.reason,
      status: plan.status
    });

    const coverage = buildAppliedWasteReminderCoverage(partial, localCoverageUntil, reminders);
    const nextState = buildPendingWasteReminderState({
      ...coverage,
      ownerKey,
      reminders,
      scheduledCoverageReminderNotificationIds,
      scheduledNotificationIds,
      scheduling,
      serverSyncPayload,
      serverSyncStatus: plan.serverSyncStatus
    });

    try {
      await writeReconciledWasteReminderLocalState(nextState, previousState);
    } catch {
      throw new WasteReminderStorageError();
    }

    await cancelNotificationsBestEffort(
      [...staleIds, ...(previousState?.scheduledNotificationIds ?? [])].filter(
        (notificationId) => !scheduledNotificationIds.includes(notificationId)
      )
    ).catch(() => undefined);
    if (previousState?.scheduling) {
      reportSchedulingTransition(scheduling, previousState.scheduling);
    }

    return getAppliedWasteReminderResult(partial, nextState, actualCount, expectedCount);
  } catch (error) {
    await cancelNotificationsBestEffort(scheduledNotificationIds).catch(() => undefined);
    const errorClass = classifyWasteReminderError(error, getSchedulingErrorFallback(error));
    const scheduling = buildSchedulingState({
      actualCount: error instanceof WasteReminderVerificationError ? error.actualCount : undefined,
      errorClass,
      expectedCount,
      now,
      previousState,
      status: 'failed'
    });

    return persistFailedWasteReminderReplacement({
      errorClass,
      now,
      previousState,
      scheduling,
      serverSyncPayload,
      serverSyncStatus
    });
  }
};

const getAppliedWasteReminderPlan = (
  partial: boolean,
  serverSyncStatus: NonNullable<WasteReminderLocalState['serverSyncStatus']>
) =>
  partial
    ? ({ reason: 'no-pickup-dates', serverSyncStatus, status: 'waiting-for-data' } as const)
    : ({ reason: undefined, serverSyncStatus, status: 'scheduled' } as const);

const buildAppliedWasteReminderCoverage = (
  partial: boolean,
  localCoverageUntil: Date | undefined,
  reminders: WasteReminderOccurrence[]
) => {
  if (!partial || !localCoverageUntil) return { localCoverageUntil };

  // Reminders are sorted by trigger time, so each type ends at its last scheduled reminder.
  const localCoverageUntilByType = Object.fromEntries(
    reminders.flatMap(({ reminderAt, wasteTypes }) =>
      wasteTypes.map((type) => [type, reminderAt.toISOString()])
    )
  );
  return { localCoverageUntilByType };
};

const getAppliedWasteReminderResult = (
  partial: boolean,
  state: WasteReminderLocalState,
  actualCount: number,
  expectedCount: number
): WasteReminderSchedulingResult =>
  partial
    ? { localCoverageUntil: getWasteReminderCoverage(state), status: 'waiting-for-data' }
    : { actualCount, expectedCount, status: 'scheduled' };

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

const inspectScheduledWasteReminders = async (expectedIds: string[]) => {
  const scheduledIds = await readScheduledWasteReminderNotificationIds().catch(() => {
    throw new WasteReminderVerificationError('native-verification-error');
  });
  const expectedIdSet = new Set(expectedIds);
  const registeredIds = new Set(scheduledIds.filter((identifier) => expectedIdSet.has(identifier)));

  return {
    actualCount: registeredIds.size,
    staleIds: scheduledIds.filter((identifier) => !expectedIdSet.has(identifier))
  };
};

const assertScheduledWasteReminderCount = (actualCount: number, expectedCount: number) => {
  if (actualCount !== expectedCount) {
    throw new WasteReminderVerificationError('native-verification-mismatch', actualCount);
  }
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
    const channel = await Notifications.getNotificationChannelAsync(WASTE_REMINDER_CHANNEL_ID);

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

const writeReconciledWasteReminderLocalState = async (
  nextState: WasteReminderLocalState,
  previousState?: WasteReminderLocalState
) => {
  const coverageChanged = !_isEqual(
    getWasteReminderCoverage(previousState),
    getWasteReminderCoverage(nextState)
  );
  const serverSyncStatus = coverageChanged ? 'pending' : nextState.serverSyncStatus;
  const serverSyncMode = getWasteReminderSyncMode(nextState, previousState, coverageChanged);
  const serverSyncPayload =
    nextState.serverSyncPayload && nextState.ownerKey === previousState?.ownerKey
      ? preserveWasteReminderStoreIds(nextState.serverSyncPayload, previousState?.serverSyncPayload)
      : nextState.serverSyncPayload;

  const reconciledState = {
    ...nextState,
    serverSyncPayload,
    serverSyncStatus,
    serverSyncMode
  };
  await writeWasteReminderLocalState(reconciledState);
  return reconciledState;
};

const getWasteReminderSyncMode = (
  nextState: WasteReminderLocalState,
  previousState: WasteReminderLocalState | undefined,
  coverageChanged: boolean
): WasteReminderLocalState['serverSyncMode'] => {
  const payload = nextState.serverSyncPayload;
  if (!payload || !matchesWasteReminderServerSync(previousState, payload, nextState.ownerKey)) {
    return;
  }

  if (
    previousState?.serverSyncMode ||
    (coverageChanged && previousState?.serverSyncStatus === 'synced')
  ) {
    return 'coverage-only';
  }
};

type WasteReminderReplacementState = {
  previousState?: WasteReminderLocalState;
  scheduling: WasteReminderSchedulingState;
  serverSyncPayload: WasteReminderServerSyncPayload;
  serverSyncStatus: NonNullable<WasteReminderLocalState['serverSyncStatus']>;
};

const persistFailedWasteReminderReplacement = async ({
  errorClass,
  now,
  previousState,
  scheduling,
  serverSyncPayload,
  serverSyncStatus
}: WasteReminderReplacementState & {
  errorClass: WasteReminderSchedulingErrorClass;
  now: Date;
}): Promise<WasteReminderSchedulingResult> => {
  const coverage = getWasteReminderCoverage(previousState)
    ? await getRetainedWasteReminderCoverage({
        nativeReminders: await readScheduledWasteReminderNotifications().catch(() => []),
        now,
        previousState,
        serverSyncPayload
      })
    : undefined;
  await persistUnsuccessfulReplacement({
    ...coverage,
    previousState,
    scheduling,
    serverSyncPayload,
    serverSyncStatus
  });
  reportSchedulingTransition(scheduling, previousState?.scheduling);

  const localCoverageUntil = getWasteReminderCoverage(coverage);
  return {
    errorClass,
    ...(localCoverageUntil ? { localCoverageUntil } : {}),
    status: 'failed'
  };
};

const persistUnsuccessfulReplacement = async ({
  discardPreviousNotifications = false,
  localCoverageUntil,
  localCoverageUntilByType,
  previousState,
  scheduling,
  serverSyncPayload,
  serverSyncStatus
}: WasteReminderReplacementState & {
  discardPreviousNotifications?: boolean;
  localCoverageUntil?: string;
  localCoverageUntilByType?: Record<string, string>;
}) => {
  const ownerKey = await getWasteReminderOwnerKey();
  const retained = discardPreviousNotifications ? undefined : previousState;

  try {
    return await writeReconciledWasteReminderLocalState(
      {
        localCoverageUntil,
        localCoverageUntilByType,
        ownerKey,
        scheduledCoverageReminderNotificationIds:
          retained?.scheduledCoverageReminderNotificationIds ?? [],
        scheduledNotificationIds: retained?.scheduledNotificationIds ?? [],
        scheduledReminderKeys: retained?.scheduledReminderKeys ?? [],
        scheduling,
        serverSyncPayload,
        serverSyncStatus
      },
      previousState
    );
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

      if (failedCancellationIds.length < idsToCancel.length) {
        DeviceEventEmitter.emit(WASTE_REMINDER_NOTIFICATION_INVENTORY_CHANGED_EVENT);
      }
      await writeWasteReminderPendingCancellationIds(failedCancellationIds);

      return failedCancellationIds;
    });

  return cancellationMaintenanceQueue;
};

export const retryPendingWasteReminderNotificationCancellations = () =>
  cancelNotificationsBestEffort([]);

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

export const clearWasteReminderLocalNotifications = () =>
  enqueueWasteReminderStateOperation(clearLocalWasteReminderSchedule);

const clearLocalWasteReminderSchedule = async () => {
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

  if (notificationIds.length) {
    DeviceEventEmitter.emit(WASTE_REMINDER_NOTIFICATION_INVENTORY_CHANGED_EVENT);
  }
  if (!localState) {
    return;
  }

  await writeReconciledWasteReminderLocalState(
    {
      ...localState,
      localCoverageUntil: undefined,
      localCoverageUntilByType: undefined,
      scheduledCoverageReminderNotificationIds: [],
      scheduledNotificationIds: [],
      scheduledReminderKeys: []
    },
    localState
  );
};

export const storeWasteReminderSettingsWithoutScheduling = (
  serverSyncPayload: WasteReminderServerSyncPayload,
  serverSyncStatus: NonNullable<WasteReminderLocalState['serverSyncStatus']> = 'pending'
) =>
  enqueueWasteReminderStateOperation(() =>
    storeLocalWasteReminderSettings(serverSyncPayload, serverSyncStatus)
  );

const storeLocalWasteReminderSettings = async (
  serverSyncPayload: WasteReminderServerSyncPayload,
  serverSyncStatus: NonNullable<WasteReminderLocalState['serverSyncStatus']> = 'pending'
) => {
  await clearLocalWasteReminderSchedule();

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

export const migrateWasteReminderLocalStateToCurrentOwner = () =>
  enqueueWasteReminderStateOperation(async (): Promise<WasteReminderOwnerMigrationResult> => {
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
      serverSyncMode: undefined,
      serverSyncStatus: 'pending'
    });
    reportWasteReminderOwnerMigration('migrated');

    return 'migrated' as const;
  });

type RescheduleWasteReminderParams = {
  hasInAppPermission?: () => Promise<boolean>;
  locationData?: NonNullable<WasteReminderServerSyncPayload['locationData']>;
  now?: Date;
  streetName?: string;
  wasteLocationTypes?: WasteLocationTypeReminderData[];
  wasteTypesData?: WasteTypeData;
};

export const rescheduleWasteReminderNotificationsFromLocalState = (
  params: RescheduleWasteReminderParams
) => enqueueWasteReminderStateOperation(() => rescheduleCurrentWasteReminderSchedule(params));

const rescheduleCurrentWasteReminderSchedule = async ({
  hasInAppPermission,
  locationData,
  now = new Date(),
  streetName,
  wasteLocationTypes,
  wasteTypesData = {}
}: RescheduleWasteReminderParams) => {
  if (hasInAppPermission && !(await hasInAppPermission())) {
    return { status: 'inactive' } as const;
  }

  const localState = await readWasteReminderLocalState();
  const serverSyncPayload = localState?.serverSyncPayload;

  if (!localState || !serverSyncPayload) {
    return { status: 'waiting-for-data' } as const;
  }

  if (hasConflictingWasteReminderLocation(locationData, serverSyncPayload.locationData)) {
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

  return replaceWasteReminderSchedule({
    hasMoreReminders: schedule.hasMoreReminders,
    localCoverageUntil: schedule.localCoverageUntil,
    now,
    reminders: schedule.reminders,
    scheduleReason: schedule.reason,
    serverSyncPayload,
    serverSyncStatus: localState.serverSyncStatus,
    streetName,
    wasteTypesData
  });
};

const WASTE_REMINDER_FOREGROUND_VERIFICATION_INTERVAL_MS = 6 * 60 * 60 * 1000;

export const verifyWasteReminderNotificationsFromLocalState = (
  options: { force?: boolean; now?: Date } = {}
) => enqueueWasteReminderStateOperation(() => verifyLocalWasteReminderSchedule(options));

const verifyLocalWasteReminderSchedule = async ({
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
      await writeReconciledWasteReminderLocalState(
        {
          ...localState,
          localCoverageUntil: undefined,
          localCoverageUntilByType: undefined,
          scheduling
        },
        localState
      );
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

    const expectedIds = localState.scheduledNotificationIds;
    const { actualCount, staleIds } = await inspectScheduledWasteReminders(expectedIds);
    if (staleIds.length) {
      await cancelNotificationsBestEffort(staleIds).catch(() => undefined);
    }
    assertScheduledWasteReminderCount(actualCount, expectedIds.length);
    const scheduling = buildSchedulingState({
      actualCount,
      expectedCount: localState.scheduledNotificationIds.length,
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

const scheduleWasteReminderNotification = ({
  reminder,
  reminderAt,
  streetName,
  wasteTypesData
}: {
  reminder: WasteReminderOccurrence;
  reminderAt?: Date;
  streetName?: string;
  wasteTypesData: WasteTypeData;
}) =>
  Notifications.scheduleNotificationAsync({
    content: {
      body: buildReminderBody({ reminder, streetName, wasteTypesData }),
      data: {
        pickupDates: reminder.pickupDates,
        pickupDatesByType: reminder.pickupDatesByType,
        query_type: 'WasteAddresses',
        reminderKey: reminder.id,
        wasteTypes: reminder.wasteTypes
      },
      title: texts.wasteCalendar.localReminderNotificationTitle
    },
    trigger: {
      channelId: WASTE_REMINDER_CHANNEL_ID,
      date: reminderAt as Date,
      type: Notifications.SchedulableTriggerInputTypes.DATE
    }
  });

type WasteReminderCoverageNotification = {
  id: string;
  reminderAt: Date;
};

const scheduleWasteReminderCoverageNotification = ({
  id,
  reminderAt
}: WasteReminderCoverageNotification) =>
  Notifications.scheduleNotificationAsync({
    content: {
      body: texts.wasteCalendar.localReminderCoverageNotificationBody,
      data: {
        query_type: 'WasteAddresses',
        reminderKey: id
      },
      title: texts.wasteCalendar.localReminderCoverageNotificationTitle
    },
    trigger: {
      channelId: WASTE_REMINDER_CHANNEL_ID,
      date: reminderAt,
      type: Notifications.SchedulableTriggerInputTypes.DATE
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

const hasConflictingWasteReminderLocation = (
  loadedLocation: WasteReminderServerSyncPayload['locationData'],
  savedLocation: WasteReminderServerSyncPayload['locationData']
) =>
  (['city', 'street', 'zip'] as const).some((key) => {
    const savedValue = savedLocation?.[key];
    const loadedValue = loadedLocation?.[key];
    return !!savedValue && !!loadedValue && savedValue !== loadedValue;
  });

const buildPickupPlanRegistrations = (
  payload: WasteReminderServerSyncPayload
): WasteReminderRegistration[] =>
  buildActiveReminderRegistrations(payload) ??
  buildSelectedReminderTypeKeys(payload).map((typeKey) => ({
    leadDays: payload.onDayBefore ?? true ? 1 : 0,
    slotId: 'default',
    time: formatWasteReminderTime(buildReminderTimeDate(payload.reminderTime)),
    typeKey
  }));

const getEnabledWasteReminderTypes = (payload: WasteReminderServerSyncPayload) =>
  new Set(buildPickupPlanRegistrations(payload).map(({ typeKey }) => typeKey));

const readPickupReminderKey = (key: unknown) =>
  typeof key === 'string' ? /^waste:(.{24}):([^:]+):/.exec(key) : null;

const getPickupReminderDate = (key: unknown) => new Date(readPickupReminderKey(key)?.[1] ?? '');

const getStringValues = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const getStoredPickupReminderIds = (state: WasteReminderLocalState) => {
  const coverageIds = new Set(state.scheduledCoverageReminderNotificationIds);
  return state.scheduledNotificationIds.filter((identifier) => !coverageIds.has(identifier));
};

const getMissingFuturePickupTypes = (
  state: WasteReminderLocalState,
  nativeIds: Set<string>,
  now: Date
) => {
  const pickupIds = getStoredPickupReminderIds(state);
  if (!pickupIds.length || pickupIds.length !== state.scheduledReminderKeys.length) return;

  const missingTypes = new Set<string>();
  for (const [index, identifier] of pickupIds.entries()) {
    if (nativeIds.has(identifier)) continue;

    const key = readPickupReminderKey(state.scheduledReminderKeys[index]);
    // Unknown legacy keys cannot establish which type was affected.
    if (!key || !Number.isFinite(Date.parse(key[1]))) return;
    if (new Date(key[1]) <= now) continue;

    for (const type of key[2].split(',')) {
      missingTypes.add(type);
    }
  }
  return missingTypes;
};

const getChangedPickupTypes = (
  previousPayload: WasteReminderServerSyncPayload,
  currentPayload: WasteReminderServerSyncPayload
) => {
  const previous = buildPickupPlanRegistrations(previousPayload);
  return new Set(
    buildPickupPlanRegistrations(currentPayload)
      .filter(
        ({ typeKey, slotId, time, leadDays }) =>
          !previous.some(
            (old) =>
              old.typeKey === typeKey &&
              old.slotId === slotId &&
              old.time === time &&
              old.leadDays === leadDays
          )
      )
      .map(({ typeKey }) => typeKey)
  );
};

const getRetainedWasteReminderCoverage = async ({
  nativeReminders,
  now,
  previousState,
  serverSyncPayload
}: {
  nativeReminders: Notifications.NotificationRequest[];
  now: Date;
  previousState?: WasteReminderLocalState;
  serverSyncPayload: WasteReminderServerSyncPayload;
}) => {
  if (!previousState || !getWasteReminderCoverage(previousState)) return;

  const oldPayload = previousState.serverSyncPayload;
  if (!oldPayload || !_isEqual(oldPayload.locationData, serverSyncPayload.locationData)) return;

  const availability = await getSchedulingAvailability().catch(() => undefined);
  if (availability?.available === false) return;

  const cancellationIds = await readWasteReminderPendingCancellationIds().catch(() => undefined);
  if (!cancellationIds) return;

  const pendingCancellation = new Set(cancellationIds);
  const nativeIds = new Set(
    nativeReminders
      .map(({ identifier }) => identifier)
      .filter((identifier) => !pendingCancellation.has(identifier))
  );
  const missingTypes = getMissingFuturePickupTypes(previousState, nativeIds, now);
  if (!missingTypes) return;

  const changedTypes = getChangedPickupTypes(oldPayload, serverSyncPayload);
  const enabledTypes = getEnabledWasteReminderTypes(serverSyncPayload);
  const { localCoverageUntil, localCoverageUntilByType } = previousState;
  const retained = [...enabledTypes].flatMap((type) => {
    const until = localCoverageUntil ?? localCoverageUntilByType?.[type];
    return until && new Date(until) > now && !changedTypes.has(type) && !missingTypes.has(type)
      ? [[type, until] as const]
      : [];
  });
  if (!retained.length) return;

  return localCoverageUntil && retained.length === enabledTypes.size
    ? { localCoverageUntil }
    : { localCoverageUntilByType: Object.fromEntries(retained) };
};

const retainMixedWasteReminder = async ({
  data,
  now,
  findExistingReplacement,
  replacements,
  retainedTypes,
  streetName,
  wasteTypesData
}: {
  data: Notifications.NotificationContent['data'];
  now: Date;
  findExistingReplacement: (reminder: WasteReminderOccurrence) => string | undefined;
  replacements: Map<string, string>;
  retainedTypes: string[];
  streetName?: string;
  wasteTypesData: WasteTypeData;
}) => {
  const reminderAt = getPickupReminderDate(data?.reminderKey);
  if (Number.isNaN(reminderAt.getTime()) || reminderAt <= now) return false;

  const oldDates = getStringValues(data?.pickupDates);
  const oldDatesByType = data?.pickupDatesByType as Record<string, unknown> | undefined;
  const sharedPickupDates = oldDates.length === 1 ? oldDates : [];
  const pickupDatesByType = Object.fromEntries(
    retainedTypes.map((type) => [
      type,
      oldDatesByType ? getStringValues(oldDatesByType[type]) : sharedPickupDates
    ])
  );
  const pickupDates = [...new Set(Object.values(pickupDatesByType).flat())].sort((first, second) =>
    first.localeCompare(second)
  );
  const reminder = {
    id: `waste:${reminderAt.toISOString()}:${retainedTypes.join(',')}:${pickupDates.join(',')}`,
    pickupDates,
    pickupDatesByType,
    reminderAt,
    wasteTypes: retainedTypes
  };
  if (replacements.has(reminder.id)) return true;

  const existingId = findExistingReplacement(reminder);
  if (existingId) {
    replacements.set(reminder.id, existingId);
    return true;
  }

  const id = await scheduleWasteReminderNotification({
    reminder,
    reminderAt,
    streetName,
    wasteTypesData
  }).catch(() => undefined);
  if (!id) return false;

  const observed = await readScheduledWasteReminderNotificationIds().catch(() => undefined);
  if (!observed?.includes(id)) {
    await cancelNotificationsBestEffort([id]);
    return false;
  }

  replacements.set(reminder.id, id);
  return true;
};

const getExistingMixedReminderReplacement = ({
  candidates,
  reminder,
  streetName,
  trackedIds,
  wasteTypesData
}: {
  candidates: Notifications.NotificationRequest[];
  reminder: WasteReminderOccurrence;
  streetName?: string;
  trackedIds: Set<string>;
  wasteTypesData: WasteTypeData;
}) => {
  const matchingReminders = candidates.filter(({ content }) => {
    if (content.data?.reminderKey !== reminder.id) return false;

    const storedPickupDatesByType = content.data.pickupDatesByType;
    return storedPickupDatesByType == null
      ? reminder.pickupDates.length === 1
      : _isEqual(storedPickupDatesByType, reminder.pickupDatesByType);
  });
  const trackedReminder = matchingReminders.find(({ identifier }) => trackedIds.has(identifier));
  if (trackedReminder) return trackedReminder.identifier;

  const body = buildReminderBody({ reminder, streetName, wasteTypesData });
  return matchingReminders.find(({ content }) => content.body === body)?.identifier;
};

const mergeRetainedPickupReminders = ({
  nativeReminders,
  previousState,
  removedIds,
  replacements
}: {
  nativeReminders: Notifications.NotificationRequest[];
  previousState: WasteReminderLocalState;
  removedIds: Set<string>;
  replacements: Map<string, string>;
}) => {
  const nativeKeys = new Map(
    nativeReminders.map(({ content, identifier }) => [identifier, content.data?.reminderKey])
  );
  const pickupKeys = new Map<string, string>();
  const unknownIds = new Set<string>();
  getStoredPickupReminderIds(previousState).forEach((id, index) => {
    if (removedIds.has(id)) return;

    const key = nativeKeys.get(id) ?? previousState.scheduledReminderKeys[index];
    if (typeof key === 'string') {
      pickupKeys.set(id, key);
    } else {
      unknownIds.add(id);
    }
  });
  replacements.forEach((id, key) => pickupKeys.set(id, key));
  const scheduledCoverageReminderNotificationIds = (
    previousState.scheduledCoverageReminderNotificationIds ?? []
  ).filter((id) => !removedIds.has(id));

  return {
    scheduledCoverageReminderNotificationIds,
    scheduledNotificationIds: Array.from(
      new Set([...pickupKeys.keys(), ...unknownIds, ...scheduledCoverageReminderNotificationIds])
    ),
    scheduledReminderKeys: [...pickupKeys.values()]
  };
};

const applyDisabledWasteReminderTypes = async ({
  disabledTypes,
  nativeReminders,
  now,
  persistBeforeCancellation,
  previousState,
  streetName,
  wasteTypesData
}: {
  disabledTypes: Set<string>;
  nativeReminders: Notifications.NotificationRequest[];
  now: Date;
  persistBeforeCancellation: (state: WasteReminderLocalState) => Promise<WasteReminderLocalState>;
  previousState?: WasteReminderLocalState;
  streetName?: string;
  wasteTypesData: WasteTypeData;
}) => {
  if (!disabledTypes.size) return previousState;

  const fullyDisabledIds: string[] = [];
  const replacements = new Map<string, string>();
  let retainedState = previousState;
  const trackedIds = new Set(previousState?.scheduledNotificationIds);
  const pendingCancellationIds = new Set(await readWasteReminderPendingCancellationIds());
  const candidates = nativeReminders.filter(
    ({ identifier }) => !pendingCancellationIds.has(identifier)
  );
  const retireReminders = async (ids: string[]) => {
    const state = retainedState ?? { scheduledNotificationIds: [], scheduledReminderKeys: [] };
    retainedState = await persistBeforeCancellation({
      ...state,
      ...mergeRetainedPickupReminders({
        nativeReminders,
        previousState: state,
        removedIds: new Set([...pendingCancellationIds, ...ids]),
        replacements
      })
    });
    await cancelNotificationsBestEffort(ids).catch(() => undefined);
  };

  const reconcileReminder = async ({
    content: { data },
    identifier
  }: Notifications.NotificationRequest) => {
    const types = getStringValues(data?.wasteTypes);
    if (!types.some((type) => disabledTypes.has(type))) return;

    const retainedTypes = types.filter((type) => !disabledTypes.has(type));
    if (!retainedTypes.length) {
      fullyDisabledIds.push(identifier);
      return;
    }

    const replaced = await retainMixedWasteReminder({
      data,
      now,
      findExistingReplacement: (reminder) =>
        getExistingMixedReminderReplacement({
          candidates,
          reminder,
          streetName,
          trackedIds,
          wasteTypesData
        }),
      replacements,
      retainedTypes,
      streetName,
      wasteTypesData
    });
    if (replaced) await retireReminders([identifier]);
  };

  // Finish each replacement before scheduling the next to limit extra native alarms.
  await candidates.reduce(
    (previous, reminder) => previous.then(() => reconcileReminder(reminder)),
    Promise.resolve()
  );

  if (fullyDisabledIds.length) await retireReminders(fullyDisabledIds);
  return retainedState;
};

const isPickupReminderRequest = ({ content }: Notifications.NotificationRequest) => {
  const key = content.data?.reminderKey;
  return typeof key === 'string' && !key.startsWith('waste-sync:');
};

const readScheduledWasteReminderNotifications = async () => {
  const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();

  return scheduledNotifications.filter(
    ({ content }) => content.data?.query_type === 'WasteAddresses' && !!content.data?.reminderKey
  );
};

const readScheduledWasteReminderNotificationIds = async () =>
  (await readScheduledWasteReminderNotifications()).map(({ identifier }) => identifier);

const getScheduledWasteReminderNotificationIds = () =>
  readScheduledWasteReminderNotificationIds().catch(() => []);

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
  if (!reminder.pickupDates.length) {
    return texts.wasteCalendar.localReminderCoverageNotificationBody;
  }

  const locationPrefix = streetName ? `${streetName}: ` : '';
  const dates = reminder.pickupDatesByType
    ? reminder.pickupDates
    : reminder.pickupDates.slice(0, 1);
  const pickupMessages = dates.map((date) => {
    const wasteTypeLabels = reminder.wasteTypes
      .filter(
        (type) => !reminder.pickupDatesByType || reminder.pickupDatesByType[type]?.includes(date)
      )
      .map((type) => wasteTypesData[type]?.label ?? type);
    return `Am ${formatPickupDateForNotification(date)} wird ${wasteTypeLabels.join(
      ', '
    )} abgeholt.`;
  });

  return locationPrefix + pickupMessages.join(' ');
};

const formatPickupDateForNotification = (pickupDate: string) => {
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(pickupDate);

  if (!isoDateMatch) {
    return pickupDate;
  }

  const [, year, month, day] = isoDateMatch;

  return `${day}.${month}.${year}`;
};
