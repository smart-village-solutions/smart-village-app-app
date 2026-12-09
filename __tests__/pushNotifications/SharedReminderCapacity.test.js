import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { reconcileReminderDates } from '../../src/pushNotifications/LocalReminderQueue';
import { readReminderQueueFile } from '../../src/pushNotifications/reminderQueueFile';
import {
  addGiftSeries,
  configureGiftSeries,
  refreshGiftSeries
} from '../../src/giftSeries/reminders';
import { defaultGiftSeriesConfig } from '../../src/giftSeries/settings';
import {
  pauseEventReminder,
  refreshEventReminders,
  saveEventReminder
} from '../../src/pushNotifications/EventReminderLocalNotifications';
import {
  LOCAL_NOTIFICATION_BUDGET,
  registerReminderRestoration
} from '../../src/pushNotifications/LocalNotificationCapacity';
import {
  clearWasteReminderLocalNotifications,
  restoreCoveredWasteReminders,
  scheduleWasteReminderNotifications
} from '../../src/pushNotifications/WasteReminderLocalNotifications';

jest.mock('../../src/config', () => jest.requireActual('../../src/config/texts'));
jest.mock('../../src/pushNotifications/TokenHandling', () => ({
  PushNotificationStorageKeys: { PUSH_TOKEN: 'token' }
}));
jest.mock('../../src/pushNotifications/WasteReminderDiagnostics', () => ({
  classifyWasteReminderError: (_error, fallback) => fallback,
  reportWasteReminderSchedulingTransition: jest.fn()
}));
jest.mock('../../src/pushNotifications/PermissionHandling', () => ({
  getInAppPermission: async () => true,
  getLocalNotificationPermission: async () => true,
  requestLocalNotificationPermission: async () => true
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-child' }));
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null }));
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 3, NONE: 0 },
  getNotificationChannelAsync: async () => ({ importance: 3 }),
  setNotificationChannelAsync: async () => ({ importance: 3 }),
  getPermissionsAsync: async () => ({ granted: true }),
  getAllScheduledNotificationsAsync: async () => [...mockInventory.values()],
  cancelScheduledNotificationAsync: jest.fn(async (id) => mockInventory.delete(id)),
  scheduleNotificationAsync: jest.fn(async (request) => {
    const identifier = request.identifier ?? 'waste-' + ++mockSequence;
    mockInventory.set(identifier, { ...request, identifier });
    mockPeak = Math.max(mockPeak, mockInventory.size);
    return identifier;
  })
}));

const mockInventory = new Map();
let mockSequence = 0;
let mockPeak = 0;
const originalOS = Platform.OS;
const venue = { eventId: 'e', occurrenceId: 'd', title: 'Fest', date: '2026-06-10', time: '12:00' };
const wasteBatch = (year, count = 50) => {
  const reminders = Array.from({ length: count }, (_, index) => {
    const reminderAt = new Date(year, 7, index + 1, 9);
    const pickupDates = [reminderAt.toISOString().slice(0, 10)];
    return {
      id: 'waste:' + reminderAt.toISOString() + ':paper:' + pickupDates[0],
      reminderAt,
      pickupDates,
      wasteTypes: ['paper']
    };
  });
  return {
    reminders,
    localCoverageUntil: reminders[count - 1].reminderAt,
    hasMoreReminders: true,
    serverSyncPayload: {
      activeTypes: {},
      usedTypeKeys: [],
      notificationSettings: {},
      reminderTime: new Date()
    }
  };
};
const foreign = (count) => {
  for (let i = 0; i < count; i++)
    mockInventory.set('foreign-' + i, { identifier: 'foreign-' + i, content: {} });
};
const giftDates = () =>
  [...mockInventory.values()]
    .filter((req) => req.identifier.startsWith('gift-series:'))
    .map((req) => req.trigger.date);
beforeEach(async () => {
  await AsyncStorage.clear();
  mockInventory.clear();
  mockPeak = 0;
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  configureGiftSeries(defaultGiftSeriesConfig);
});
afterEach(() => {
  Platform.OS = originalOS;
  configureGiftSeries(null);
  jest.useRealTimers();
});

it.each(['ios', 'android'])(
  'coordinates three concurrent producers and refills released slots on %s',
  async (os) => {
    Platform.OS = os;
    foreign(6);
    const refreshes = [];
    const unregisterEvent = registerReminderRestoration('event', () =>
      refreshes.push(refreshEventReminders())
    );
    const unregisterGift = registerReminderRestoration('gift', () =>
      refreshes.push(refreshGiftSeries())
    );
    const settle = async () => {
      while (refreshes.length) await Promise.all(refreshes.splice(0));
    };
    try {
      const [, , waste] = await Promise.all([
        addGiftSeries('Ada', '2016-06-16'),
        saveEventReminder(venue, { kind: 'relative', leadDays: 0, time: '10:00' }),
        scheduleWasteReminderNotifications(wasteBatch(2026))
      ]);
      await settle();
      expect(waste).toMatchObject({ status: 'scheduled', actualCount: 52 });
      expect(giftDates()).toEqual([new Date(2026, 5, 2, 9)]);
      expect(mockInventory.has('event-reminder:e:d')).toBe(true);
      expect(mockInventory.size).toBe(LOCAL_NOTIFICATION_BUDGET);
      const queue = JSON.parse(await readReminderQueueFile()).entries;
      expect(queue.filter((entry) => entry.source === 'gift')).toHaveLength(10);
      expect(queue.filter((entry) => entry.source === 'waste')).toHaveLength(52);
      expect(queue.map((entry) => entry.when)).toEqual(
        [...queue.map((entry) => entry.when)].sort((a, b) => a - b)
      );

      expect(await scheduleWasteReminderNotifications(wasteBatch(2027))).toMatchObject({
        status: 'scheduled',
        actualCount: 52
      });
      await settle();
      await pauseEventReminder(venue);
      await settle();
      expect(giftDates()).toEqual([new Date(2026, 5, 2, 9), new Date(2026, 5, 16, 9)]);
      await clearWasteReminderLocalNotifications();
      await settle();
      expect(giftDates()).toHaveLength(10);
      expect([...mockInventory.keys()].filter((id) => id.startsWith('foreign-'))).toHaveLength(6);
      expect(mockPeak).toBe(LOCAL_NOTIFICATION_BUDGET);
    } finally {
      unregisterEvent();
      unregisterGift();
    }
  }
);

it('restores the old full waste batch after a replacement fails under capacity pressure', async () => {
  foreign(8);
  await scheduleWasteReminderNotifications(wasteBatch(2026));
  const original = [...mockInventory.keys()].sort();
  const removedId = original.find((id) => id.startsWith('waste-'));
  const previousRequest = mockInventory.get(removedId);
  const queueBefore = JSON.parse(await readReminderQueueFile()).entries;
  expect(original).toHaveLength(LOCAL_NOTIFICATION_BUDGET);
  Notifications.scheduleNotificationAsync.mockRejectedValueOnce(
    new Error('native scheduling failed')
  );
  expect(await scheduleWasteReminderNotifications(wasteBatch(2027))).toMatchObject({
    status: 'failed'
  });
  expect([...mockInventory.keys()].sort()).toEqual(original);
  expect(mockPeak).toBe(LOCAL_NOTIFICATION_BUDGET);
  expect(JSON.parse(await readReminderQueueFile()).entries).toEqual(queueBefore);

  mockInventory.delete(removedId);
  await restoreCoveredWasteReminders(
    () => true,
    async () => true
  );
  expect(mockInventory.get(removedId)).toEqual(
    expect.objectContaining({ content: previousRequest.content })
  );
  expect(Number(mockInventory.get(removedId).trigger.date)).toBe(
    Number(previousRequest.trigger.date)
  );
  expect(mockPeak).toBe(LOCAL_NOTIFICATION_BUDGET);
});

it('keeps foreign requests when a waste batch cannot fit and checks a silent cancellation', async () => {
  foreign(LOCAL_NOTIFICATION_BUDGET);
  expect(await scheduleWasteReminderNotifications(wasteBatch(2026))).toMatchObject({
    status: 'failed'
  });
  expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('foreign-0');
  mockInventory.delete('foreign-0');
  const gift = await addGiftSeries('Ada', '2016-06-16');
  expect(gift.status).toBe('limited');
  Notifications.cancelScheduledNotificationAsync.mockImplementationOnce(async () => undefined);
  const earlier = { ...venue, date: '2026-06-01', time: '12:00' };
  await expect(
    saveEventReminder(earlier, { kind: 'relative', leadDays: 0, time: '10:00' })
  ).rejects.toThrow();
  expect(mockInventory.size).toBe(LOCAL_NOTIFICATION_BUDGET);
  expect(mockPeak).toBe(LOCAL_NOTIFICATION_BUDGET);
});

it.each(['gift', 'event'])(
  'keeps the earliest request and resolves a tie after %s enrolls first',
  async (first) => {
    foreign(LOCAL_NOTIFICATION_BUDGET - 1);
    const tied = { ...venue, date: '2026-06-02' };
    const event = () => saveEventReminder(tied, { kind: 'relative', leadDays: 0, time: '09:00' });
    const gift = () => addGiftSeries('Ada', '2016-06-16');
    if (first === 'gift') {
      await gift();
      await event();
    } else {
      await event();
      await gift();
    }
    expect(mockInventory.has('event-reminder:e:d')).toBe(true);
    expect(giftDates()).toEqual([]);
    await saveEventReminder(
      { ...venue, date: '2026-06-10', sourceUpdatedAt: Date.now() },
      { kind: 'relative', leadDays: 1 }
    );
    await refreshGiftSeries();
    expect(mockInventory.has('event-reminder:e:d')).toBe(false);
    expect(giftDates()).toEqual([new Date(2026, 5, 2, 9)]);
    expect(mockPeak).toBe(LOCAL_NOTIFICATION_BUDGET);
  }
);

it('adopts a full native waste batch when the local write was interrupted', async () => {
  foreign(8);
  expect(await scheduleWasteReminderNotifications(wasteBatch(2026))).toMatchObject({
    actualCount: 52
  });
  const nativeIds = [...mockInventory.keys()];
  await AsyncStorage.clear();
  Notifications.scheduleNotificationAsync.mockClear();
  expect(await scheduleWasteReminderNotifications(wasteBatch(2026))).toMatchObject({
    actualCount: 52
  });
  expect([...mockInventory.keys()]).toEqual(nativeIds);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('repairs missing covered waste alarms at offline startup and preserves the longer on-disk queue', async () => {
  const batch = wasteBatch(2026, 2);
  const later = { identifier: 'future-pickup', when: new Date(2027, 0, 1).getTime() };
  await scheduleWasteReminderNotifications({
    ...batch,
    queuedDates: [
      ...batch.reminders.map((r) => ({ identifier: r.id, when: r.reminderAt.getTime() })),
      later
    ]
  });
  const [id, request] = [...mockInventory.entries()][0];
  mockInventory.delete(id);
  await restoreCoveredWasteReminders(
    () => true,
    async () => false
  );
  expect(mockInventory.has(id)).toBe(false);
  await restoreCoveredWasteReminders(
    () => true,
    async () => true
  );
  expect(mockInventory.get(id).content).toEqual(request.content);
  expect(JSON.parse(await readReminderQueueFile()).entries).toContainEqual({
    source: 'waste',
    ...later
  });
  expect(
    [...mockInventory.values()].some((r) => r.content.data.reminderKey === later.identifier)
  ).toBe(false);
});

it('keeps a delayed native waste pickup until delivery and removes it when the calendar moves it', async () => {
  const batch = wasteBatch(2026, 1);
  batch.hasMoreReminders = false;
  const date = batch.reminders[0];
  const queuedDates = [{ identifier: date.id, when: date.reminderAt.getTime() }];
  await scheduleWasteReminderNotifications({ ...batch, queuedDates });
  const [nativeId] = mockInventory.keys();
  jest.setSystemTime(date.reminderAt.getTime() + 1000);
  await scheduleWasteReminderNotifications({ ...batch, reminders: [], queuedDates });
  expect(mockInventory.has(nativeId)).toBe(true);
  expect(JSON.parse(await readReminderQueueFile()).entries).toContainEqual({
    source: 'waste',
    ...queuedDates[0]
  });
  const moved = wasteBatch(2027, 1);
  await scheduleWasteReminderNotifications({
    ...moved,
    hasMoreReminders: false,
    queuedDates: moved.reminders.map((r) => ({ identifier: r.id, when: r.reminderAt.getTime() }))
  });
  expect(mockInventory.has(nativeId)).toBe(false);
  expect(
    JSON.parse(await readReminderQueueFile()).entries.some((r) => r.identifier === date.id)
  ).toBe(false);
});

it('moves a scheduled event onto a gift date, retaining both native alarms and both file entries', async () => {
  await addGiftSeries('Ada', '2016-06-16');
  const when = new Date(2026, 5, 2, 9).getTime();
  await saveEventReminder(venue, { kind: 'absolute', timestamp: when + 86400000 });
  const oldRequest = mockInventory.get('event-reminder:e:d');
  await saveEventReminder(venue, { kind: 'absolute', timestamp: when });
  await reconcileReminderDates([...mockInventory.values()], [oldRequest]);
  const atSameTime = JSON.parse(await readReminderQueueFile()).entries.filter(
    (entry) => entry.when === when
  );
  expect(atSameTime.map((entry) => entry.source)).toEqual(['event', 'gift']);
  for (const entry of atSameTime)
    expect(Number(mockInventory.get(entry.identifier).trigger.date)).toBe(when);
  expect(
    JSON.parse(await readReminderQueueFile()).entries.filter((entry) => entry.source === 'event')
  ).toHaveLength(1);
});
