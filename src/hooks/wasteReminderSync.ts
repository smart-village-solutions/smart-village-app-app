import _isEqual from 'lodash/isEqual';
import { useCallback, useContext, useEffect, useRef } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';

import { NetworkContext } from '../NetworkProvider';
import {
  enqueueWasteReminderStateOperation,
  migrateWasteReminderLocalStateToCurrentOwner,
  getReminderSettings,
  getWasteReminderCoverage,
  getWasteReminderOwnerKey,
  getInAppPermission,
  markWasteReminderServerSyncSynced,
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
  PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT,
  reportWasteReminderMaintenanceSync,
  readWasteReminderLocalState,
  readWasteReminderPendingServerDeletions,
  rescheduleWasteReminderNotificationsFromLocalState,
  retryPendingWasteReminderNotificationCancellations,
  syncWasteReminderSettingsWithServer,
  verifyWasteReminderNotificationsFromLocalState,
  WasteReminderLocalState,
  withCurrentWasteReminderServerSync,
  writeWasteReminderLocalState
} from '../pushNotifications';
import { getLocationData } from '../screens';
import { SettingsContext } from '../SettingsProvider';

import { useStreetString, useWasteStreet, useWasteTypes, useWasteUsedTypes } from './waste';

export const WASTE_REMINDER_MANUAL_RETRY_EVENT = 'wasteReminderManualRetry';
export const WASTE_REMINDER_SCHEDULING_STATUS_CHANGED_EVENT =
  'wasteReminderSchedulingStatusChanged';

export const requestWasteReminderManualRetry = () => {
  DeviceEventEmitter.emit(WASTE_REMINDER_MANUAL_RETRY_EVENT);
};

type WasteReminderMaintenanceTrigger =
  | 'startup'
  | 'data-ready'
  | 'foreground'
  | 'permission-change'
  | 'token-change'
  | 'manual-retry';

const shouldBypassMaintenanceBackoff = (
  trigger: WasteReminderMaintenanceTrigger,
  ownerWasMigrated: boolean,
  schedulingStatus?: string
) =>
  ['manual-retry', 'permission-change', 'token-change'].includes(trigger) ||
  ownerWasMigrated ||
  (trigger === 'foreground' && schedulingStatus === 'permission-required') ||
  (trigger === 'data-ready' && schedulingStatus === 'waiting-for-data');

const isMaintenanceRetryDeferred = (
  schedulingStatus: string | undefined,
  nextRetryAt: string | undefined,
  bypassBackoff: boolean
) =>
  schedulingStatus === 'failed' &&
  !!nextRetryAt &&
  new Date(nextRetryAt).getTime() > Date.now() &&
  !bypassBackoff;

export const useWasteReminderSync = () => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const { globalSettings } = useContext(SettingsContext);
  const selectedStreetId = globalSettings.waste?.streetId;
  const { data: streetData, loading: streetLoading } = useWasteStreet({ selectedStreetId });
  const { data: typesData, loading: typesLoading } = useWasteTypes();
  const usedTypes = useWasteUsedTypes({ streetData, typesData });
  const { getStreetString } = useStreetString();
  const hasRefreshedLocalNotificationsInitially = useRef(false);
  const maintenanceQueue = useRef(Promise.resolve());

  const syncPendingWasteReminderSettings = useCallback(async () => {
    if (!isConnected || !isMainserverUp) {
      return;
    }

    const localState = await readWasteReminderLocalState();

    if (!localState?.serverSyncPayload) {
      return;
    }
    if (
      localState.serverSyncStatus !== 'pending' &&
      (!localState.ownerKey ||
        !(await readWasteReminderPendingServerDeletions(localState.ownerKey)).length)
    ) {
      return;
    }

    const payload = localState.serverSyncPayload;
    const ownerKey = localState.ownerKey;
    const coverage = getWasteReminderCoverage(localState);

    await withCurrentWasteReminderServerSync(
      { payload, ownerKey, coverage },
      async (mode, currentPayload = payload) => {
        const result = await syncWasteReminderSettingsWithServer(currentPayload, coverage, mode);

        if (result.success) {
          await markWasteReminderServerSyncSynced(
            result.serverSyncPayload,
            currentPayload,
            ownerKey,
            {
              value: coverage
            }
          );
          reportWasteReminderMaintenanceSync('synced');
        } else {
          reportWasteReminderMaintenanceSync('failed-pending');
        }
        return result;
      }
    );
  }, [isConnected, isMainserverUp]);

  const refreshLocalWasteReminderNotifications = useCallback(async () => {
    if (streetLoading || typesLoading || !streetData || !usedTypes) {
      await rescheduleWasteReminderNotificationsFromLocalState({
        hasInAppPermission: getInAppPermission
      });

      return;
    }

    const locationData = getLocationData(streetData);
    const streetName = locationData ? getStreetString(locationData) : undefined;

    await rescheduleWasteReminderNotificationsFromLocalState({
      hasInAppPermission: getInAppPermission,
      locationData,
      streetName,
      wasteLocationTypes: streetData?.wasteAddresses?.[0]?.wasteLocationTypes,
      wasteTypesData: usedTypes
    });
  }, [getStreetString, streetData, streetLoading, typesLoading, usedTypes]);

  const reconstructCurrentOwnerSettings = useCallback(async () => {
    if (streetLoading || typesLoading || !streetData || !usedTypes) {
      return false;
    }

    const ownerKey = await getWasteReminderOwnerKey();
    const saveReconstructedState = (state: WasteReminderLocalState) =>
      enqueueWasteReminderStateOperation(async () => {
        const currentState = await readWasteReminderLocalState();
        if (
          currentState?.serverSyncPayload ||
          currentState?.scheduling?.status !== 'waiting-for-data' ||
          (currentState.ownerKey && currentState.ownerKey !== ownerKey)
        ) {
          return false;
        }
        await writeWasteReminderLocalState({ ...state, ownerKey });
        return true;
      });

    const fetchResult = await getReminderSettings();
    const locationData = getLocationData(streetData);

    if (fetchResult.status !== 'ok' || !locationData) {
      await saveReconstructedState({
        scheduledNotificationIds: [],
        scheduledReminderKeys: [],
        scheduling: {
          attemptCount: 0,
          expectedCount: 0,
          lastAttemptAt: new Date().toISOString(),
          reason: 'data-unavailable',
          status: 'waiting-for-data'
        }
      });
      return false;
    }

    const settings = fetchResult.settings.filter(
      ({ city, street, zip, notify_for_waste_type: typeKey }) =>
        city === locationData.city &&
        street === locationData.street &&
        zip === locationData.zip &&
        !!usedTypes[typeKey]
    );
    const registrations = settings.map((setting) => ({
      active: true,
      leadDays: setting.notify_days_before,
      slotId: setting.reminder_slot_id ?? 'default',
      storeId: setting.id,
      time: new Date(setting.notify_at).toLocaleTimeString('de-DE', {
        hour: '2-digit',
        hour12: false,
        minute: '2-digit'
      }),
      typeKey: setting.notify_for_waste_type
    }));
    const notificationSettings = Object.fromEntries(
      Object.keys(usedTypes).map((typeKey) => [
        typeKey,
        registrations.some((registration) => registration.typeKey === typeKey)
      ])
    );
    const activeTypes = Object.fromEntries(
      Object.keys(usedTypes).map((typeKey) => {
        const registration = registrations.find((item) => item.typeKey === typeKey);
        return [typeKey, { active: !!registration, storeId: registration?.storeId }];
      })
    );

    return saveReconstructedState({
      scheduledNotificationIds: [],
      scheduledReminderKeys: [],
      scheduling: {
        attemptCount: 0,
        expectedCount: 0,
        lastAttemptAt: new Date().toISOString(),
        status: registrations.length ? 'waiting-for-data' : 'inactive'
      },
      serverSyncPayload: {
        activeReminderRegistrations: registrations,
        activeTypes,
        locationData,
        notificationSettings,
        reminderTime: registrations[0]?.time ?? '2000-01-01T09:00:00.000+01:00',
        usedTypeKeys: Object.keys(usedTypes)
      },
      serverSyncStatus: 'synced'
    });
  }, [streetData, streetLoading, typesLoading, usedTypes]);

  // The branches mirror the persisted maintenance state machine and stay centralized so every
  // trigger observes the same ordering and backoff rules.
  // eslint-disable-next-line complexity
  const enqueueWasteReminderMaintenance = useCallback(
    (trigger: WasteReminderMaintenanceTrigger) => {
      maintenanceQueue.current = maintenanceQueue.current
        .catch(() => undefined)
        // eslint-disable-next-line complexity
        .then(async () => {
          await retryPendingWasteReminderNotificationCancellations().catch(() => undefined);
          const hasInAppPermission = await getInAppPermission();

          if (!hasInAppPermission) {
            return;
          }

          const ownerResult = await migrateWasteReminderLocalStateToCurrentOwner();
          if (ownerResult === 'deferred-no-token') {
            reportWasteReminderMaintenanceSync('skipped-no-token');
            return;
          }
          let stateBeforeAttempt = await readWasteReminderLocalState();
          if (
            !stateBeforeAttempt?.serverSyncPayload &&
            stateBeforeAttempt?.scheduling?.status === 'waiting-for-data'
          ) {
            const reconstructed = await reconstructCurrentOwnerSettings();
            if (!reconstructed) {
              return;
            }
            stateBeforeAttempt = await readWasteReminderLocalState();
          }

          const schedulingStatus = stateBeforeAttempt?.scheduling?.status;
          const bypassBackoff = shouldBypassMaintenanceBackoff(
            trigger,
            ownerResult === 'migrated',
            schedulingStatus
          );

          await syncPendingWasteReminderSettings();

          if (
            isMaintenanceRetryDeferred(
              schedulingStatus,
              stateBeforeAttempt?.scheduling?.nextRetryAt,
              bypassBackoff
            )
          ) {
            return;
          }

          if (trigger === 'foreground' || trigger === 'startup') {
            const currentState = await readWasteReminderLocalState();
            if (currentState?.scheduling?.status === 'scheduled') {
              const verificationResult = await verifyWasteReminderNotificationsFromLocalState({
                force: trigger === 'startup'
              });

              if (verificationResult.status === 'failed') {
                await refreshLocalWasteReminderNotifications();
              }
            } else {
              await refreshLocalWasteReminderNotifications();
            }
          } else {
            await refreshLocalWasteReminderNotifications();
          }

          const stateAfterAttempt = await readWasteReminderLocalState();
          if (
            stateAfterAttempt?.serverSyncStatus === 'pending' &&
            !_isEqual(
              getWasteReminderCoverage(stateAfterAttempt),
              getWasteReminderCoverage(stateBeforeAttempt)
            )
          ) {
            await syncPendingWasteReminderSettings();
          }
          if (stateAfterAttempt?.scheduling?.status !== stateBeforeAttempt?.scheduling?.status) {
            DeviceEventEmitter.emit(
              WASTE_REMINDER_SCHEDULING_STATUS_CHANGED_EVENT,
              stateAfterAttempt?.scheduling?.status
            );
          }
        });

      return maintenanceQueue.current;
    },
    [
      reconstructCurrentOwnerSettings,
      refreshLocalWasteReminderNotifications,
      syncPendingWasteReminderSettings
    ]
  );

  useEffect(() => {
    if (__DEV__) {
      void readWasteReminderLocalState().then((localState) => {
        // eslint-disable-next-line no-console
        console.info('[WasteReminder][app start]', {
          hasLocalState: !!localState,
          scheduledReminderCount: localState?.scheduledNotificationIds?.length ?? 0,
          schedulingStatus: localState?.scheduling?.status,
          serverSyncStatus: localState?.serverSyncStatus
        });
      });
    }
  }, []);

  useEffect(() => {
    enqueueWasteReminderMaintenance('startup');
  }, [enqueueWasteReminderMaintenance]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT, () =>
      enqueueWasteReminderMaintenance('token-change')
    );

    return () => subscription.remove();
  }, [enqueueWasteReminderMaintenance]);

  useEffect(() => {
    if (hasRefreshedLocalNotificationsInitially.current) {
      return;
    }

    if (streetLoading || typesLoading || !streetData || !usedTypes) {
      return;
    }

    hasRefreshedLocalNotificationsInitially.current = true;
    enqueueWasteReminderMaintenance('data-ready');
  }, [enqueueWasteReminderMaintenance, streetData, streetLoading, typesLoading, usedTypes]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        enqueueWasteReminderMaintenance('foreground');
      }
    });

    return () => subscription.remove();
  }, [enqueueWasteReminderMaintenance]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
      (isEnabled: boolean) => {
        if (isEnabled) {
          enqueueWasteReminderMaintenance('permission-change');
        }
      }
    );

    return () => subscription.remove();
  }, [enqueueWasteReminderMaintenance]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(WASTE_REMINDER_MANUAL_RETRY_EVENT, () => {
      enqueueWasteReminderMaintenance('manual-retry');
    });

    return () => subscription.remove();
  }, [enqueueWasteReminderMaintenance]);
};
