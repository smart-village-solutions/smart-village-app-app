import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  addGiftSeries,
  configureGiftSeries,
  deleteGiftSeries,
  refreshGiftSeries,
  updateGiftSeriesTiming
} from '../../src/giftSeries/reminders';
import { defaultGiftSeriesConfig } from '../../src/giftSeries/settings';
import { reconcileReminderDates } from '../../src/pushNotifications/LocalReminderQueue';
import {
  getLocalNotificationPermission,
  requestLocalNotificationPermission
} from '../../src/pushNotifications/PermissionHandling';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'id-' + ++mockSequence) }));
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { NONE: 0 },
  getNotificationChannelAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockPending.values()]),
  scheduleNotificationAsync: jest.fn(async (request) => {
    mockPending.set(request.identifier, request);
    return request.identifier;
  }),
  cancelScheduledNotificationAsync: jest.fn(async (id) => mockPending.delete(id))
}));
jest.mock('../../src/pushNotifications/PermissionHandling', () => ({
  getLocalNotificationPermission: jest.fn(),
  requestLocalNotificationPermission: jest.fn()
}));

let mockSequence = 0;
const mockPending = new Map();
const foreign = { identifier: 'waste-1', content: { title: 'Waste' } };

beforeEach(async () => {
  configureGiftSeries(defaultGiftSeriesConfig);
  await AsyncStorage.clear();
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  mockPending.clear();
  mockPending.set(foreign.identifier, foreign);
  getLocalNotificationPermission.mockResolvedValue(true);
  requestLocalNotificationPermission.mockResolvedValue(true);
});
afterEach(() => jest.useRealTimers());

it('serializes independent records, repairs only a changed plan and cancels a deleted child', async () => {
  await Promise.all([addGiftSeries('  Ada ', '2010-06-15'), addGiftSeries('Ada', '2010-06-15')]);
  const {
    children: [one, two]
  } = await refreshGiftSeries();
  const idsFor = (child) =>
    [...mockPending.keys()].filter((id) => id.startsWith('gift-series:' + child.id + ':'));
  const first = idsFor(one),
    second = idsFor(two);
  expect(one.firstName).toBe('Ada');
  expect(first).toHaveLength(4);
  expect(second).toHaveLength(4);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(8);
  expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  mockPending.delete(first[0]);
  await refreshGiftSeries();
  expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  expect(new Set(idsFor(one))).toEqual(new Set(first));
  await deleteGiftSeries(one.id);
  await refreshGiftSeries();
  expect([...mockPending.keys()]).toEqual([foreign.identifier, ...second]);
  expect((await refreshGiftSeries()).children).toEqual([two]);
  for (const id of second) {
    const { content } = mockPending.get(id);
    expect(Object.keys(content).sort()).toEqual(['body', 'title']);
    expect(JSON.stringify(content)).not.toContain(one.firstName);
  }
});

it('preserves data after permission denial, failures, and retries', async () => {
  requestLocalNotificationPermission.mockResolvedValue(false);
  const { children, status } = await addGiftSeries('Ada', '2008-06-15');
  expect(status).toBe('permission');
  expect(mockPending.size).toBe(1);
  Notifications.scheduleNotificationAsync.mockRejectedValueOnce(new Error('native failure'));
  expect(await refreshGiftSeries()).toEqual({ children, status: 'failed' });
  expect(await refreshGiftSeries()).toEqual({ children, status: 'ready' });
  Notifications.cancelScheduledNotificationAsync.mockRejectedValueOnce(new Error('cancel failure'));
  await expect(deleteGiftSeries(children[0].id)).rejects.toThrow();
  expect((await refreshGiftSeries()).children).toEqual(children);
  getLocalNotificationPermission.mockResolvedValue(false);
  expect((await refreshGiftSeries()).status).toBe('permission');
  expect([...mockPending.values()]).toEqual([foreign]);
  expect(requestLocalNotificationPermission).toHaveBeenCalledTimes(1);
});

it('uses the earliest available iOS slots and replenishes them without cancelling other reminders', async () => {
  for (let i = 0; i < 58; i++)
    mockPending.set('other-' + i, { identifier: 'other-' + i, content: {} });
  const saved = await addGiftSeries('Ada', '2008-06-15');
  expect(saved.status).toBe('limited');
  expect(Notifications.scheduleNotificationAsync.mock.calls[0][0].trigger.date).toEqual(
    new Date(2026, 5, 1, 9)
  );
  mockPending.delete('other-0');
  expect((await refreshGiftSeries()).status).toBe('ready');
  expect(mockPending.get(foreign.identifier)).toEqual(foreign);
});

it('rejects invalid data before writing or requesting permission', async () => {
  for (const args of [
    ['  ', '2025-02-28'],
    ['Ada', '2025-02-29'],
    ['Ada', '2026-06-02']
  ]) {
    await expect(addGiftSeries(...args)).rejects.toThrow();
  }
  expect((await refreshGiftSeries()).children).toEqual([]);
  expect(requestLocalNotificationPermission).not.toHaveBeenCalled();
});

it('honors the Android default channel independently of OS permission', async () => {
  const originalPlatform = Platform.OS;
  try {
    Platform.OS = 'android';
    Notifications.getNotificationChannelAsync.mockResolvedValue({ importance: 0 });
    expect((await addGiftSeries('Ada', '2008-06-15')).status).toBe('permission');
    expect(mockPending.size).toBe(1);

    Notifications.getNotificationChannelAsync.mockResolvedValue({ importance: 3 });
    expect((await refreshGiftSeries()).status).toBe('ready');
    expect(Notifications.getNotificationChannelAsync).toHaveBeenCalledWith('default');
    expect(Notifications.scheduleNotificationAsync.mock.calls[0][0].trigger.channelId).toBe(
      'default'
    );
  } finally {
    Platform.OS = originalPlatform;
  }
});

it.each([9, 11])(
  'keeps only the current birthday request when the campaign hour is %s',
  async (hour) => {
    await addGiftSeries('Ada', '2008-06-15');
    const birthdayRequests = () =>
      [...mockPending.values()].filter(({ identifier }) => identifier.includes(':18:0:'));
    const [original] = birthdayRequests();
    expect(original.trigger.date).toEqual(new Date(2026, 5, 15, 9));

    jest.setSystemTime(new Date(2026, 5, 15, 10));
    configureGiftSeries({ ...defaultGiftSeriesConfig, hour });
    expect((await refreshGiftSeries()).status).toBe('ready');

    expect(birthdayRequests()).toHaveLength(1);
    expect(birthdayRequests()[0].trigger.date).toEqual(new Date(2026, 5, 15, hour));
    expect(mockPending.has(original.identifier)).toBe(hour === 9);
  }
);

it('does not show a capacity warning for a reminder already delivered at the old hour', async () => {
  await addGiftSeries('Ada', '2008-06-15', { leadDays: 0 });
  const delivered = [...mockPending.values()].find(({ identifier }) =>
    identifier.startsWith('gift-series:')
  );
  mockPending.delete(delivered.identifier);
  jest.setSystemTime(new Date(2026, 5, 15, 10));
  await reconcileReminderDates([...mockPending.values()], [delivered]);

  configureGiftSeries({ ...defaultGiftSeriesConfig, hour: 11 });
  expect((await refreshGiftSeries()).status).toBe('ready');
  expect([...mockPending.values()]).toEqual([foreign]);
});

it('removes orphaned gift requests after a local reset while preserving unrelated requests', async () => {
  await addGiftSeries('Ada', '2008-06-15');
  await AsyncStorage.clear();
  expect((await refreshGiftSeries()).children).toEqual([]);
  expect([...mockPending.values()]).toEqual([foreign]);
});

it('migrates existing records and replaces only legacy gift notifications, retaining the enrollment age', async () => {
  const child = { id: 'old', firstName: 'Ada', birthDate: '2010-06-15', firstGiftAge: 16 };
  await AsyncStorage.setItem('@detmold/gift-series/v1', JSON.stringify([child]));
  mockPending.set('detmold-gift:old:16:0:123', {
    identifier: 'detmold-gift:old:16:0:123',
    content: {}
  });
  expect(await refreshGiftSeries()).toEqual({ children: [child], status: 'ready' });
  expect(await AsyncStorage.getItem('@detmold/gift-series/v1')).toBeNull();
  expect(JSON.parse(await AsyncStorage.getItem('@gift-series/v1'))).toEqual([child]);
  expect(Notifications.cancelScheduledNotificationAsync.mock.calls.flat()).toEqual([
    'detmold-gift:old:16:0:123'
  ]);
  await refreshGiftSeries();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(4);
});

it('suspends only gift alarms when disabled and restores records with the latest campaign text', async () => {
  const { children } = await addGiftSeries('Ada', '2008-06-15');
  configureGiftSeries(null);
  expect((await refreshGiftSeries()).children).toEqual([]);
  expect([...mockPending.values()]).toEqual([foreign]);
  await expect(addGiftSeries('Bea', '2010-01-01')).rejects.toThrow();
  await expect(deleteGiftSeries(children[0].id)).rejects.toThrow();
  configureGiftSeries({ ...defaultGiftSeriesConfig, messages: [{ fromAge: 1, body: 'Rathaus' }] });
  expect(await refreshGiftSeries()).toEqual({ children, status: 'ready' });
  expect([...mockPending.values()].slice(1).map((entry) => entry.content.body)).toEqual([
    'Rathaus',
    'Rathaus'
  ]);
  configureGiftSeries({
    ...defaultGiftSeriesConfig,
    messages: [{ fromAge: 1, body: 'Marktplatz' }]
  });
  await refreshGiftSeries();
  expect([...mockPending.values()].slice(1).map((entry) => entry.content.body)).toEqual([
    'Marktplatz',
    'Marktplatz'
  ]);
  expect(requestLocalNotificationPermission).toHaveBeenCalledTimes(1);
});

it('updates a single series under the shared budget, removing even overdue deselected alarms', async () => {
  const {
    children: [ada]
  } = await addGiftSeries('Ada', '2008-06-15');
  await addGiftSeries('Bea', '2008-06-15');
  const ids = (child) =>
    [...mockPending.keys()].filter((id) => id.startsWith(`gift-series:${child}:`));
  const other = [...mockPending.keys()].filter((id) => !ids(ada.id).includes(id));
  jest.setSystemTime(new Date(2026, 5, 1, 10));
  await updateGiftSeriesTiming(ada.id, { leadDays: 3 });
  expect(
    ids(ada.id)
      .map((id) => id.split(':')[3])
      .sort()
  ).toEqual(['0', '3']);
  await updateGiftSeriesTiming(ada.id, { onBirthday: false });
  expect(other.every((id) => mockPending.has(id))).toBe(true);
  configureGiftSeries({ ...defaultGiftSeriesConfig, leadDays: 7 });
  const { children } = await refreshGiftSeries();
  expect(children[0]).toMatchObject({
    id: ada.id,
    firstGiftAge: 18,
    timing: { leadDays: 3, onBirthday: false }
  });
  expect(ids(ada.id)).toHaveLength(1);
  expect(mockPending.get(ids(ada.id)[0]).trigger.date).toEqual(new Date(2026, 5, 12, 9));
  expect(mockPending.has(foreign.identifier)).toBe(true);
  expect(other.some((id) => id.includes(':14:') && mockPending.has(id))).toBe(false);
  const [, bea] = children;
  expect(
    ids(bea.id)
      .map((id) => id.split(':')[3])
      .sort()
  ).toEqual(['0', '7']);
  await expect(updateGiftSeriesTiming(ada.id, { leadDays: -1 })).rejects.toThrow();
  expect((await refreshGiftSeries()).children).toEqual(children);
});
