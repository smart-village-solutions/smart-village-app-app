import * as Notifications from 'expo-notifications';
import { useContext, useEffect, useMemo } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';

import {
  CategorySourceResult,
  EventReminderModes,
  EventReminderSettingsState,
  newlyCoveredCategoryOccurrences
} from './helpers/eventReminderPlan';
import { forEachSequential } from './helpers/forEachSequential';
import { NetworkContext } from './NetworkProvider';
import { SettingsContext } from './SettingsProvider';
import {
  EVENT_REMINDER_SUBSCRIPTIONS_CHANGED,
  applyEventCategorySourceResults,
  applyEventReminderUpdates,
  getEventReminderModes,
  readEventReminderSettings,
  recordEventReminderDelivery,
  refreshEventReminders
} from './pushNotifications/EventReminderLocalNotifications';
import { registerEventReminderRestoration } from './pushNotifications/LocalNotificationCapacity';
import {
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
  syncInAppPushRegistration
} from './pushNotifications/PermissionHandling';
import {
  fetchEventCategorySnapshot,
  fetchEventReminderRecords
} from './queries/eventReminderRecords';

const eventIdsToVerify = (
  { singles, categoryPlan, subscriptions }: EventReminderSettingsState,
  results: CategorySourceResult[],
  { singleEnabled, categoryEnabled }: EventReminderModes
) => {
  const coveredIds = new Set(
    results.flatMap(({ snapshot }) => snapshot?.records.map(({ id }) => String(id)) ?? [])
  );
  const ids = new Set(
    Object.values(singleEnabled ? singles : {})
      .filter(({ completedAt }) => completedAt == null)
      .map(({ occurrence }) => occurrence.eventId)
  );
  for (const { occurrence } of Object.values(categoryEnabled ? categoryPlan : {})) {
    if (!coveredIds.has(occurrence.eventId)) ids.add(occurrence.eventId);
  }
  const now = Date.now();
  for (const { categoryId, snapshot } of results) {
    if (!snapshot) continue;
    const categoryIds = new Set(snapshot.records.map(({ id }) => String(id)));
    for (const [, occurrence] of newlyCoveredCategoryOccurrences(
      subscriptions[categoryId],
      snapshot.coverageThrough,
      now
    )) {
      if (!categoryIds.has(occurrence.eventId)) ids.add(occurrence.eventId);
    }
  }
  return [...ids];
};

const synchronizeReminderSources = async (
  online: boolean,
  modes: EventReminderModes,
  canApply: () => boolean
) => {
  const settings = await readEventReminderSettings();
  const results: CategorySourceResult[] = [];
  const subscriptions = modes.categoryEnabled
    ? Object.values(settings.subscriptions).filter(({ paused }) => !paused)
    : [];
  await forEachSequential(subscriptions, async ({ category, revision }) => {
    if (!canApply()) return;
    const snapshot = online
      ? await fetchEventCategorySnapshot(category.id).catch(() => undefined)
      : undefined;
    results.push({ categoryId: category.id, revision, snapshot });
  });
  if (!canApply()) return;
  const records = online
    ? await fetchEventReminderRecords(eventIdsToVerify(settings, results, modes)).catch(() => [])
    : [];
  if (!canApply()) return;
  if (results.length) await applyEventCategorySourceResults(results, modes, records);
  else if (records.length) await applyEventReminderUpdates(records, modes);
};

export const EventReminderRuntime = () => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const { globalSettings } = useContext(SettingsContext);
  const { singleEnabled, categoryEnabled } = getEventReminderModes(globalSettings);
  const modes = useMemo(
    () => ({ singleEnabled, categoryEnabled }),
    [singleEnabled, categoryEnabled]
  );
  const enabled = singleEnabled || categoryEnabled;
  const settings = globalSettings?.settings;
  const shouldSyncPush =
    enabled && !!settings && 'pushNotifications' in settings && !!settings.pushNotifications;

  useEffect(() => {
    if (shouldSyncPush && isConnected && isMainserverUp) {
      void syncInAppPushRegistration().catch(() => undefined);
    }
  }, [isConnected, isMainserverUp, shouldSyncPush]);

  useEffect(() => {
    if (!singleEnabled) return;
    const subscription = Notifications.addNotificationReceivedListener(({ request }) => {
      void recordEventReminderDelivery(request.content.data).catch(() => undefined);
    });
    return () => subscription.remove();
  }, [singleEnabled]);

  useEffect(() => {
    const refresh = () => void refreshEventReminders(modes).catch(() => undefined);
    const unregister = enabled ? registerEventReminderRestoration(refresh) : undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const permissionChange = enabled
      ? DeviceEventEmitter.addListener(PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT, refresh)
      : undefined;
    refresh();
    return () => {
      unregister?.();
      subscription.remove();
      permissionChange?.remove();
    };
  }, [enabled, modes]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let syncing = false;
    let syncRequested = false;
    const online = !!isConnected && !!isMainserverUp;
    const sync = async () => {
      if (syncing) {
        syncRequested = true;
        return;
      }
      syncing = true;
      try {
        await synchronizeReminderSources(online, modes, () => active);
      } finally {
        syncing = false;
        if (syncRequested && active) {
          syncRequested = false;
          startSync();
        }
      }
    };
    const startSync = () => void sync().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') startSync();
    });
    const configuration = DeviceEventEmitter.addListener(
      EVENT_REMINDER_SUBSCRIPTIONS_CHANGED,
      startSync
    );
    if (AppState.currentState === 'active') startSync();
    return () => {
      active = false;
      subscription.remove();
      configuration.remove();
    };
  }, [enabled, isConnected, isMainserverUp, modes]);

  return null;
};
