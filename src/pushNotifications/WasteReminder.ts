import * as SecureStore from 'expo-secure-store';

import * as appJson from '../../app.json';
import { device, secrets, staticRestSuffix, texts } from '../config';
import { formatWasteReminderTime } from '../helpers/wasteReminderTimeHelper';
import { areValidReminderSettings } from '../jsonValidation/reminderSettingsValidation';
import { WasteReminderSettingJson } from '../types';

import {
  enqueuePushOperation,
  ensurePushNotificationToken,
  getInAppPermission
} from './PermissionHandling';
import {
  getPushTokenFromStorage,
  PushNotificationStorageKeys,
  serverConnectionAlert
} from './TokenHandling';
import {
  enqueueWasteReminderStateOperation,
  getWasteReminderOwnerKey,
  markWasteReminderServerSyncSynced,
  matchesWasteReminderServerSync,
  preserveWasteReminderStoreIds,
  readWasteReminderLocalState,
  readWasteReminderPendingServerDeletions,
  WasteReminderCoverage,
  WasteReminderLocalState,
  WasteReminderServerSyncPayload,
  writeWasteReminderLocalState,
  writeWasteReminderPendingServerDeletions
} from './WasteReminderLocalStorage';

const namespace = appJson.expo.slug as keyof typeof secrets;
const DEV_WASTE_REMINDER_PUSH_TOKEN = 'ExponentPushToken[dev-waste-reminder]';

type LocationData = NonNullable<WasteReminderServerSyncPayload['locationData']>;

type SettingInfo = {
  localCoverageUntil?: Date | null;
  notifyDaysBefore?: number;
  reminderSlotId?: string;
  reminderTime: Date;
  wasteType?: string;
} & Partial<LocationData>;

type SyncActiveTypes = {
  [key: string]: {
    active: boolean;
    storeId?: string | number;
  };
};

type UpdateWasteReminderSettingsParams = {
  isActive: boolean;
  localCoverageUntil?: Date | null;
  locationData?: LocationData;
  onDayBefore?: boolean | number;
  reminderSlotId?: string;
  reminderTime: Date;
  storeId?: number | string;
  typeKey?: string;
};

type ReminderSyncResult = string | number | boolean | undefined;

type WasteReminderServerSyncActiveRegistration = NonNullable<
  WasteReminderServerSyncPayload['activeReminderRegistrations']
>[number];

type WasteReminderServerDebugDetails = {
  activeReminderRegistrationsCount?: number;
  hasAccessToken?: boolean;
  hasLocalCoverageUntil?: boolean;
  hasPushToken?: boolean;
  mode?: 'flexible' | 'legacy';
};

const logWasteReminderServerRequest = (method: 'DELETE' | 'POST') => {
  if (!__DEV__) {
    return;
  }

  // eslint-disable-next-line no-console
  console.info(`[WasteReminder][server ${method}]`, { outcome: 'started' });
};

const logWasteReminderServerDebug = (
  message: string,
  details?: WasteReminderServerDebugDetails
) => {
  if (!__DEV__) {
    return;
  }

  // eslint-disable-next-line no-console
  console.info(`[WasteReminder][server] ${message}`, details ?? {});
};

const getStoredWasteReminderPushToken = () => getPushTokenFromStorage();

const getWasteReminderPushToken = async () => {
  const pushToken = await getPushTokenFromStorage();

  if (pushToken) {
    return pushToken;
  }

  const registeredToken = await ensurePushNotificationToken();

  if (registeredToken) {
    return registeredToken;
  }

  if (__DEV__) {
    logWasteReminderServerDebug('using generated DEV push token fallback');

    return DEV_WASTE_REMINDER_PUSH_TOKEN;
  }

  return undefined;
};

export type WasteReminderSettingsFetchResult =
  | { status: 'ok'; settings: WasteReminderSettingJson[] }
  | { status: 'unavailable' }
  | { status: 'invalid' };

export const getReminderSettings = async (): Promise<WasteReminderSettingsFetchResult> => {
  const accessToken = await SecureStore.getItemAsync(PushNotificationStorageKeys.ACCESS_TOKEN);
  const pushToken = await getStoredWasteReminderPushToken();

  if (!accessToken || !pushToken) {
    return { status: 'unavailable' };
  }

  const requestPath =
    secrets[namespace].serverUrl + staticRestSuffix.wasteReminderRegister + `?token=${pushToken}`;

  try {
    const response = await fetch(requestPath, {
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json'
      },
      cache: 'no-cache'
    });

    if (!response.ok) {
      return { status: 'unavailable' };
    }

    const settings: unknown = await response.json();

    return areValidReminderSettings(settings) ? { status: 'ok', settings } : { status: 'invalid' };
  } catch {
    return { status: 'unavailable' };
  }
};

const updateReminderSettings = async ({
  localCoverageUntil,
  notifyDaysBefore = 0,
  reminderSlotId,
  reminderTime,
  wasteType,
  city,
  street,
  zip
}: SettingInfo) => {
  const accessToken = await SecureStore.getItemAsync(PushNotificationStorageKeys.ACCESS_TOKEN);
  const pushToken = await getWasteReminderPushToken();
  const requestPath = secrets[namespace].serverUrl + staticRestSuffix.wasteReminderRegister;
  const os =
    device.platform === 'ios' || device.platform === 'android' ? device.platform : 'undefined';
  const requestBody = {
    waste_registration: {
      ...(localCoverageUntil !== undefined
        ? { local_coverage_until: localCoverageUntil?.toISOString() ?? null }
        : {}),
      ...(reminderSlotId ? { reminder_slot_id: reminderSlotId } : {}),
      notify_at: formatTimeOfDay(reminderTime),
      notify_for_waste_type: wasteType,
      street,
      city,
      zip,
      notify_days_before: `${notifyDaysBefore}`
    },
    notification_device: {
      token: pushToken,
      device_type: os
    }
  };

  const fetchObj: RequestInit = {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody),
    cache: 'no-cache'
  };

  if (accessToken && pushToken) {
    logWasteReminderServerRequest('POST');

    try {
      const response = await fetch(requestPath, fetchObj);
      if (!response.ok) {
        serverConnectionAlert(false);
        return;
      }
      const json = await response.json();

      return json?.id as number | undefined;
    } catch {
      serverConnectionAlert(false);
      return undefined;
    }
  }

  logWasteReminderServerDebug('POST skipped: missing credentials', {
    hasAccessToken: !!accessToken,
    hasPushToken: !!pushToken
  });
};

const deleteReminderSetting = async (id: number | string) => {
  const accessToken = await SecureStore.getItemAsync(PushNotificationStorageKeys.ACCESS_TOKEN);
  const pushToken = await getWasteReminderPushToken();
  const requestPath =
    secrets[namespace].serverUrl +
    staticRestSuffix.wasteReminderDelete +
    `${id}.json?token=${pushToken}`;

  const fetchObj: RequestInit = {
    method: 'DELETE',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    cache: 'no-cache'
  };

  if (accessToken && pushToken) {
    logWasteReminderServerRequest('DELETE');

    try {
      const response = await fetch(requestPath, fetchObj);
      const isSuccess = response.ok || response.status === 404;

      if (!isSuccess) {
        serverConnectionAlert(isSuccess);
      }

      return isSuccess;
    } catch (error) {
      console.warn('An error occurred while deleting a reminder setting:', error);

      serverConnectionAlert(false, texts.errors.noData);
    }
  }

  logWasteReminderServerDebug('DELETE skipped: missing credentials', {
    hasAccessToken: !!accessToken,
    hasPushToken: !!pushToken
  });

  return false;
};

export const updateWasteReminderSettings = async ({
  isActive,
  localCoverageUntil,
  locationData,
  onDayBefore,
  reminderSlotId,
  reminderTime,
  storeId,
  typeKey
}: UpdateWasteReminderSettingsParams) => {
  if (!isActive && storeId) {
    return await deleteReminderSetting(storeId);
  }

  if (isActive) {
    return await updateReminderSettings({
      localCoverageUntil,
      notifyDaysBefore: getNotifyDaysBefore(onDayBefore),
      reminderSlotId,
      reminderTime,
      wasteType: typeKey,
      ...locationData
    });
  }
};

const getServerRegistrationIdentity = (
  payload: WasteReminderServerSyncPayload,
  typeKey: string,
  slotId?: string
) => {
  const { city, street, zip } = payload.locationData ?? {};
  return JSON.stringify([city, street, zip, typeKey, slotId]);
};

const activeServerRegistrations = (payload?: WasteReminderServerSyncPayload) => {
  if (!payload) return [];

  const active = payload.activeReminderRegistrations
    ? payload.activeReminderRegistrations.filter(({ active }) => active)
    : payload.usedTypeKeys
        .filter((typeKey) => payload.notificationSettings[typeKey])
        .map((typeKey) => ({
          typeKey,
          slotId: undefined,
          storeId: payload.activeTypes[typeKey]?.storeId
        }));

  return active.map(({ typeKey, slotId, storeId }) => ({
    identity: getServerRegistrationIdentity(payload, typeKey, slotId),
    storeId
  }));
};

const retryWasteReminderServerDeletions = async (
  ownerKey: string,
  ids: (string | number)[],
  deferred: (string | number)[] = []
) => {
  const deleted = await Promise.all(ids.map(deleteReminderSetting));
  const remaining = ids.filter((_id, index) => !deleted[index]);
  await writeWasteReminderPendingServerDeletions(ownerKey, [...deferred, ...remaining]);
  return remaining;
};

type WasteReminderServerSyncResult = Awaited<
  ReturnType<typeof syncWasteReminderSettingsWithServer>
>;

const recordWasteReminderRegistrationReceipts = (
  result: WasteReminderServerSyncResult,
  receiptOwner: string,
  expectedOwner: string | undefined
) =>
  enqueueWasteReminderStateOperation(async () => {
    const state = await readWasteReminderLocalState();
    const payload = state?.serverSyncPayload;
    if (!payload || !state) return [];
    const sameUnmigratedOwner =
      !expectedOwner?.startsWith('push:') && state.ownerKey === expectedOwner;
    if (state.ownerKey !== receiptOwner && !sameUnmigratedOwner) return [];

    const currentRegistrations = activeServerRegistrations(payload);
    const currentIds = new Map(
      currentRegistrations.map(({ identity, storeId }) => [identity, storeId])
    );
    const newIds = new Map(
      result.acknowledgedActiveRegistrations
        .filter(
          ({ identity, storeId }) =>
            currentIds.has(identity) && currentIds.get(identity) !== storeId
        )
        .map(({ identity, storeId }) => [identity, storeId])
    );
    if (!newIds.size) return currentRegistrations;

    const nextPayload = { ...payload };
    if (payload.activeReminderRegistrations) {
      nextPayload.activeReminderRegistrations = payload.activeReminderRegistrations.map(
        (registration) => {
          const storeId = newIds.get(
            getServerRegistrationIdentity(payload, registration.typeKey, registration.slotId)
          );
          return registration.active && storeId != null
            ? { ...registration, storeId }
            : registration;
        }
      );
    } else {
      nextPayload.activeTypes = { ...payload.activeTypes };
      for (const typeKey of payload.usedTypeKeys) {
        const storeId = newIds.get(getServerRegistrationIdentity(payload, typeKey));
        if (storeId != null) nextPayload.activeTypes[typeKey] = { active: true, storeId };
      }
    }

    // The receipt identifies the server record. Its settings and coverage can be stale.
    await writeWasteReminderLocalState({ ...state, serverSyncPayload: nextPayload });
    return activeServerRegistrations(nextPayload);
  });

const reconcileWasteReminderServerDeletions = async (
  currentOwner: string,
  expectedOwner: string | undefined,
  remainingDeletions: (string | number)[],
  result: WasteReminderServerSyncResult
) => {
  const owner = await getWasteReminderOwnerKey();
  const latest = await recordWasteReminderRegistrationReceipts(result, owner, expectedOwner);
  const desired = new Set(latest.map(({ identity }) => identity));
  const protectedIds = new Set(latest.map(({ storeId }) => String(storeId)));
  const idsToDelete = activeServerRegistrations(result.serverSyncPayload).flatMap(
    ({ identity, storeId }) =>
      storeId && !desired.has(identity) && !protectedIds.has(String(storeId)) ? [storeId] : []
  );

  const deferred =
    owner === currentOwner
      ? remainingDeletions.filter((id) => !protectedIds.has(String(id)))
      : await readWasteReminderPendingServerDeletions(owner);
  if (idsToDelete.length) {
    await writeWasteReminderPendingServerDeletions(owner, [...deferred, ...idsToDelete]);
    await retryWasteReminderServerDeletions(owner, idsToDelete, deferred);
  } else if (owner === currentOwner && deferred.length !== remainingDeletions.length) {
    await writeWasteReminderPendingServerDeletions(owner, deferred);
  }
};

export const withCurrentWasteReminderServerSync = (
  {
    payload,
    ownerKey,
    coverage
  }: {
    payload: WasteReminderServerSyncPayload;
    ownerKey: string | undefined;
    coverage?: WasteReminderCoverage;
  },
  operation: (
    mode: WasteReminderLocalState['serverSyncMode'],
    currentPayload: WasteReminderServerSyncPayload
  ) => Promise<WasteReminderServerSyncResult | void>
) =>
  enqueuePushOperation(async () => {
    if (!(await getInAppPermission())) return;

    const currentOwner = await getWasteReminderOwnerKey();
    if (ownerKey?.startsWith('push:') && currentOwner !== ownerKey) return;

    const pendingDeletions = await readWasteReminderPendingServerDeletions(currentOwner);
    const stateBeforeDeletions = await readWasteReminderLocalState();
    const activeIds = new Set(
      activeServerRegistrations(stateBeforeDeletions?.serverSyncPayload).map(({ storeId }) =>
        String(storeId)
      )
    );
    const remainingDeletions = pendingDeletions.length
      ? await retryWasteReminderServerDeletions(
          currentOwner,
          pendingDeletions.filter((id) => !activeIds.has(String(id)))
        )
      : [];

    const currentState = await readWasteReminderLocalState();
    const currentPayload = preserveWasteReminderStoreIds(payload, currentState?.serverSyncPayload);
    if (
      currentState?.serverSyncStatus !== 'pending' ||
      !matchesWasteReminderServerSync(currentState, currentPayload, ownerKey, { value: coverage })
    ) {
      return;
    }

    const result = await operation(currentState.serverSyncMode, currentPayload);
    if (!result?.serverSyncPayload) return result;

    if (!result.success) {
      await markWasteReminderServerSyncSynced(
        result.serverSyncPayload,
        currentPayload,
        ownerKey,
        {
          value: coverage
        },
        false
      );
    }

    await reconcileWasteReminderServerDeletions(currentOwner, ownerKey, remainingDeletions, result);
    return result;
  });

export const syncWasteReminderSettingsWithServer = async (
  payload: WasteReminderServerSyncPayload,
  localCoverageUntil?: WasteReminderCoverage,
  mode?: WasteReminderLocalState['serverSyncMode']
) => {
  logWasteReminderServerDebug('sync started', {
    activeReminderRegistrationsCount: payload.activeReminderRegistrations?.length,
    hasLocalCoverageUntil: !!localCoverageUntil,
    mode: payload.activeReminderRegistrations ? 'flexible' : 'legacy'
  });

  const coverageForType = (typeKey: string) =>
    localCoverageUntil instanceof Date ? localCoverageUntil : localCoverageUntil?.[typeKey] ?? null;

  let errorOccurred = false;
  const resettedActiveTypes: SyncActiveTypes = {};
  const acknowledgedIds = new Set<string | number>();
  const acknowledgedActiveRegistrations = (resultPayload: WasteReminderServerSyncPayload) =>
    activeServerRegistrations(resultPayload).flatMap(({ identity, storeId }) =>
      storeId && acknowledgedIds.has(storeId) ? [{ identity, storeId }] : []
    );
  const legacyReminderTime =
    payload.reminderTime instanceof Date ? payload.reminderTime : new Date(payload.reminderTime);

  if (payload.activeReminderRegistrations) {
    const syncResults = await Promise.all(
      payload.activeReminderRegistrations.map((registration) =>
        syncFlexibleReminderRegistration(
          registration,
          payload.locationData,
          coverageForType(registration.typeKey),
          mode
        )
      )
    );
    const activeReminderRegistrations = syncResults.map(({ registration }) => registration);
    errorOccurred = syncResults.some((result) => result.errorOccurred);
    for (const { errorOccurred, registration } of syncResults) {
      if (!errorOccurred && registration.active && registration.storeId) {
        acknowledgedIds.add(registration.storeId);
      }
    }

    activeReminderRegistrations.forEach((registration) => {
      const currentTypeState = resettedActiveTypes[registration.typeKey];

      if (registration.active) {
        resettedActiveTypes[registration.typeKey] = {
          active: true,
          storeId: registration.storeId ?? currentTypeState?.storeId
        };

        return;
      }

      if (!currentTypeState) {
        resettedActiveTypes[registration.typeKey] = { active: false };
      }
    });

    const serverSyncPayload = { ...payload, activeReminderRegistrations };
    return {
      activeTypes: resettedActiveTypes,
      acknowledgedActiveRegistrations: acknowledgedActiveRegistrations(serverSyncPayload),
      serverSyncPayload,
      success: !errorOccurred
    };
  }

  await Promise.all(
    payload.usedTypeKeys.map(async (typeKey) => {
      const isActive = !!payload.notificationSettings[typeKey];
      const storeId = payload.activeTypes[typeKey]?.storeId;
      const newIdToStore = (await updateWasteReminderSettings({
        isActive,
        localCoverageUntil: coverageForType(typeKey),
        locationData: payload.locationData,
        onDayBefore: payload.onDayBefore,
        reminderTime: legacyReminderTime,
        storeId,
        typeKey
      })) as ReminderSyncResult;

      resettedActiveTypes[typeKey] = { active: isActive };

      if (isActive && newIdToStore) {
        const acknowledgedId = newIdToStore as string | number;
        resettedActiveTypes[typeKey].storeId = acknowledgedId;
        acknowledgedIds.add(acknowledgedId);
      }

      if (isActive && !newIdToStore) {
        resettedActiveTypes[typeKey].storeId = storeId;
        errorOccurred = true;
      }

      if (!isActive && storeId && newIdToStore !== true) {
        resettedActiveTypes[typeKey].storeId = storeId;
        errorOccurred = true;
      }
    })
  );

  const serverSyncPayload = { ...payload, activeTypes: resettedActiveTypes };
  return {
    activeTypes: resettedActiveTypes,
    acknowledgedActiveRegistrations: acknowledgedActiveRegistrations(serverSyncPayload),
    serverSyncPayload,
    success: !errorOccurred
  };
};

const syncFlexibleReminderRegistration = async (
  registration: WasteReminderServerSyncActiveRegistration,
  locationData?: LocationData,
  localCoverageUntil?: Date | null,
  mode?: WasteReminderLocalState['serverSyncMode']
) => {
  if (mode !== 'coverage-only' && registration.active && registration.storeId) {
    const deletedOldRegistration = await deleteReminderSetting(registration.storeId);

    if (!deletedOldRegistration) {
      return { errorOccurred: true, registration };
    }
  }

  const newIdToStore = (await updateWasteReminderSettings({
    isActive: registration.active,
    localCoverageUntil,
    locationData,
    onDayBefore: registration.leadDays,
    reminderSlotId: registration.slotId,
    reminderTime: buildReminderTimeDate(registration.time),
    storeId: registration.active ? undefined : registration.storeId,
    typeKey: registration.typeKey
  })) as ReminderSyncResult;

  return buildFlexibleReminderSyncResult(registration, newIdToStore);
};

const buildFlexibleReminderSyncResult = (
  registration: WasteReminderServerSyncActiveRegistration,
  newIdToStore: string | number | boolean | undefined
) => {
  const updatedRegistration = { ...registration };

  if (registration.active && newIdToStore) {
    updatedRegistration.storeId = newIdToStore as string | number;
  }

  if (!registration.active && newIdToStore === true) {
    delete updatedRegistration.storeId;
  }

  return {
    errorOccurred:
      (registration.active && !newIdToStore) ||
      (!registration.active && !!registration.storeId && newIdToStore !== true),
    registration: updatedRegistration
  };
};

const getNotifyDaysBefore = (onDayBefore?: boolean | number) => {
  if (typeof onDayBefore === 'number') {
    return Math.max(0, Math.floor(onDayBefore));
  }

  return onDayBefore ? 1 : 0;
};

const formatTimeOfDay = (date: Date) => formatWasteReminderTime(date);

const buildReminderTimeDate = (time: string) => {
  const [hours = '0', minutes = '0'] = time.split(':');
  const reminderTime = new Date('2000-01-01T00:00:00.000+01:00');

  reminderTime.setHours(Number(hours) || 0, Number(minutes) || 0, 0, 0);

  return reminderTime;
};
