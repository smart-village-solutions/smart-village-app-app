import { useLayoutEffect } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';

import { registerReminderRestoration } from '../pushNotifications/LocalNotificationCapacity';
import { PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT } from '../pushNotifications/PermissionHandling';

import { configureGiftSeries, refreshGiftSeries } from './reminders';
import { useGiftSeriesConfig } from './useGiftSeriesConfig';

export const GIFT_SERIES_REFRESHED = 'giftSeriesRefreshed';

export const GiftSeriesRuntime = () => {
  const config = useGiftSeriesConfig();
  useLayoutEffect(() => {
    let active = true;
    let disabledCleanupComplete = false;
    configureGiftSeries(config);
    const refresh = () => {
      if (disabledCleanupComplete) return;
      void refreshGiftSeries().then(
        (state) => {
          if (!active) return;
          disabledCleanupComplete = !config;
          DeviceEventEmitter.emit(GIFT_SERIES_REFRESHED, state);
        },
        () => {
          if (active) DeviceEventEmitter.emit(GIFT_SERIES_REFRESHED, undefined);
        }
      );
    };
    const unregister = config ? registerReminderRestoration('gift', refresh) : undefined;
    refresh();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const permission = DeviceEventEmitter.addListener(
      PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
      refresh
    );
    return () => {
      unregister?.();
      active = false;
      configureGiftSeries(null);
      foreground.remove();
      permission.remove();
    };
  }, [config]);
  return null;
};
