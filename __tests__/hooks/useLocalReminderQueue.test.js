import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';

import { refreshCachedGiftSeries } from '../../src/giftSeries/reminders';
import { useLocalReminderQueue } from '../../src/hooks/useLocalReminderQueue';
import { readReminderQueueFile } from '../../src/pushNotifications/reminderQueueFile';
import { recordEventReminderDelivery } from '../../src/pushNotifications/EventReminderLocalNotifications';

jest.mock('../../src/helpers/storageHelper', () => ({
  storageHelper: { globalSettings: async () => ({ settings: { giftSeries: { enabled: true } } }) }
}));
jest.mock('../../src/giftSeries/reminders', () => ({ refreshCachedGiftSeries: jest.fn() }));
jest.mock('../../src/pushNotifications/EventReminderLocalNotifications', () => ({
  getEventReminderModes: () => ({}),
  refreshEventReminders: jest.fn(),
  recordEventReminderDelivery: jest.fn()
}));
jest.mock('../../src/pushNotifications/WasteReminderLocalNotifications', () => ({
  restoreCoveredWasteReminders: jest.fn(async () => undefined)
}));
jest.mock('../../src/pushNotifications/PermissionHandling', () => ({
  getInAppPermission: jest.fn()
}));
jest.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: jest.fn(async () => []),
  getLastNotificationResponse: jest.fn(() => null),
  getAllScheduledNotificationsAsync: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() }))
}));

const entries = async () => JSON.parse(await readReminderQueueFile()).entries;
it('reconciles on cold launch and resume, acknowledges delivery and tap by occurrence, and unsubscribes', async () => {
  const subscription = { remove: jest.fn() };
  const state = jest.spyOn(AppState, 'addEventListener').mockReturnValue(subscription);
  const when = Date.now() + 60000;
  const pending = ['one', 'two'].map((id) => ({
    identifier: 'event-reminder:' + id,
    content: { data: { notificationKind: 'event-reminder', reminderAt: when } }
  }));
  const delivered = pending[0];
  const coldStartResponse = {
    notification: { request: { content: { data: { query_type: 'NewsItem' } } } }
  };
  Notifications.getLastNotificationResponse.mockReturnValueOnce(coldStartResponse);
  Notifications.getAllScheduledNotificationsAsync.mockImplementation(async () => pending.slice());
  try {
    const hook = renderHook(({ starting }) => useLocalReminderQueue(starting), {
      initialProps: { starting: true }
    });
    await waitFor(() => expect(refreshCachedGiftSeries).toHaveBeenCalled());
    expect(await entries()).toHaveLength(2);
    expect(() =>
      act(() =>
        Notifications.addNotificationResponseReceivedListener.mock.calls[0][0](coldStartResponse)
      )
    ).not.toThrow();
    hook.rerender({ starting: false });
    pending.shift();
    act(() =>
      Notifications.addNotificationReceivedListener.mock.calls[0][0]({ request: delivered })
    );
    await waitFor(() =>
      expect(recordEventReminderDelivery).toHaveBeenCalledWith(delivered.content.data)
    );
    expect((await entries()).map((r) => r.identifier)).toEqual([pending[0].identifier]);
    const second = pending.shift();
    act(() =>
      Notifications.addNotificationResponseReceivedListener.mock.calls[0][0]({
        notification: { request: second }
      })
    );
    await waitFor(async () => expect(await entries()).toEqual([]));
    act(() => state.mock.calls[0][1]('active'));
    await waitFor(() =>
      expect(Notifications.getPresentedNotificationsAsync).toHaveBeenCalledTimes(2)
    );
    expect(refreshCachedGiftSeries).toHaveBeenCalledTimes(1);
    hook.unmount();
    expect(subscription.remove).toHaveBeenCalledTimes(1);
    expect(
      Notifications.addNotificationReceivedListener.mock.results[0].value.remove
    ).toHaveBeenCalledTimes(1);
    expect(
      Notifications.addNotificationResponseReceivedListener.mock.results[0].value.remove
    ).toHaveBeenCalledTimes(1);
  } finally {
    state.mockRestore();
  }
});
