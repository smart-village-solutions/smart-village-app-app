import * as Notifications from 'expo-notifications';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';

import { refreshCachedGiftSeries } from '../giftSeries/reminders';
import { getGiftSeriesConfig } from '../giftSeries/settings';
import { forEachSequential } from '../helpers/forEachSequential';
import { storageHelper } from '../helpers/storageHelper';
import {
  getEventReminderModes,
  recordEventReminderDelivery,
  refreshEventReminders
} from '../pushNotifications/EventReminderLocalNotifications';
import {
  refreshTimedReminders,
  registerReminderRestoration,
  runLocalNotificationUpdate
} from '../pushNotifications/LocalNotificationCapacity';
import {
  nativeReminderDate,
  reconcileReminderDates,
  WASTE_REMINDER_DELIVERED_EVENT
} from '../pushNotifications/LocalReminderQueue';
import {
  readConfirmedWasteDates,
  restoreCoveredWasteReminders
} from '../pushNotifications/WasteReminderLocalNotifications';
import { getInAppPermission } from '../pushNotifications/PermissionHandling';

// Before CMS startup completes (including an offline cold launch), restore locally saved rules.
const refreshCachedRules = async (stillStarting: () => boolean) => {
  if (!stillStarting()) return;
  const settings = await storageHelper.globalSettings();
  if (!settings || !stillStarting()) return;
  await Promise.all([
    refreshEventReminders(getEventReminderModes(settings), stillStarting),
    refreshCachedGiftSeries(getGiftSeriesConfig(settings.settings?.giftSeries), stillStarting)
  ]);
};

const reconcile = async (
  stillStarting: () => boolean,
  isActive: () => boolean,
  received?: Notifications.NotificationRequest
) => {
  const confirmations = await runLocalNotificationUpdate(async () => {
    const response =
      !received &&
      (await Promise.resolve()
        .then(() => Notifications.getLastNotificationResponse())
        .catch(() => null));
    const notifications = received
      ? []
      : await Notifications.getPresentedNotificationsAsync().catch(() => []);
    const requests = notifications.map(({ request }) => request);
    if (response) requests.push(response.notification.request);
    if (received) requests.push(received);
    const local = requests.filter((request) => !!nativeReminderDate(request));
    const pending = await Notifications.getAllScheduledNotificationsAsync().catch(() => undefined);
    await reconcileReminderDates(pending, local, readConfirmedWasteDates);
    return local;
  });
  await forEachSequential(confirmations, async (request) => {
    if (nativeReminderDate(request)?.source === 'event')
      await recordEventReminderDelivery(request.content.data);
  });
  await Promise.all([
    refreshCachedRules(stillStarting),
    restoreCoveredWasteReminders(isActive, getInAppPermission).catch(() => undefined)
  ]);
  if (received) {
    if (nativeReminderDate(received)?.source === 'waste')
      DeviceEventEmitter.emit(WASTE_REMINDER_DELIVERED_EVENT);
    refreshTimedReminders();
  }
};

export const useLocalReminderQueue = (starting: boolean) => {
  const bootstrap = useRef(starting);
  useLayoutEffect(() => {
    bootstrap.current = starting;
    return () => {
      bootstrap.current = false;
    };
  }, [starting]);
  useEffect(() => {
    let active = true;
    const isActive = () => active;
    const restoreWaste = () =>
      void restoreCoveredWasteReminders(isActive, getInAppPermission).catch(() => undefined);
    const unregister = registerReminderRestoration('waste', restoreWaste);
    const refresh = () => {
      void reconcile(() => bootstrap.current, isActive).catch(() => undefined);
    };
    const received = (request: Notifications.NotificationRequest) => {
      if (nativeReminderDate(request))
        void reconcile(() => bootstrap.current, isActive, request).catch(() => undefined);
    };
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const delivery = Notifications.addNotificationReceivedListener(({ request }) =>
      received(request)
    );
    const response = Notifications.addNotificationResponseReceivedListener(({ notification }) =>
      received(notification.request)
    );
    refresh();
    return () => {
      active = false;
      unregister();
      delivery.remove();
      response.remove();
      foreground.remove();
    };
  }, []);
};
