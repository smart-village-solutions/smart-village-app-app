import { randomUUID } from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { forEachSequential } from '../helpers/forEachSequential';
import { addToStore, readFromStore, removeFromStore } from '../helpers/storageHelper';
import {
  getLocalNotificationPermission,
  requestLocalNotificationPermission
} from '../pushNotifications/PermissionHandling';
import {
  assertRoomForNotifications,
  refreshCompetingReminders,
  runLocalNotificationUpdate,
  selectTimedNotifications
} from '../pushNotifications/LocalNotificationCapacity';
import { nativeReminderDate, replaceReminderDates } from '../pushNotifications/LocalReminderQueue';

import { giftStorageKey, isGiftNotification, legacyGiftStorageKey } from './keys';
import {
  GiftReminderTiming,
  GiftSeries,
  giftNotificationPlan,
  matchesGiftReminderTime,
  nextBirthday,
  parseBirthDate
} from './plan';
import type { GiftSeriesConfig } from './settings';

// Authoritative for queued operations, including callbacks from a screen that just closed.
let currentConfig: GiftSeriesConfig | null = null;
export const configureGiftSeries = (config: GiftSeriesConfig | null) => {
  currentConfig = config;
};

const readChildren = async (): Promise<GiftSeries[]> => {
  const [current, legacy] = await Promise.all([
    readFromStore(giftStorageKey),
    readFromStore(legacyGiftStorageKey)
  ]);
  if (legacy != null) {
    if (current == null) await addToStore(giftStorageKey, legacy);
    await removeFromStore(legacyGiftStorageKey);
  }
  return current ?? legacy ?? [];
};
type Status = 'ready' | 'permission' | 'limited' | 'failed';
export type GiftSeriesState = { children: GiftSeries[]; status: Status };

const cancelRequests = (requests: Notifications.NotificationRequest[]) =>
  forEachSequential(requests, ({ identifier }) =>
    Notifications.cancelScheduledNotificationAsync(identifier)
  );

const permissionAvailable = async (request: boolean) => {
  const granted = await (request
    ? requestLocalNotificationPermission()
    : getLocalNotificationPermission());
  if (!granted || Platform.OS !== 'android') return granted;
  const channel = await Notifications.getNotificationChannelAsync('default');
  return !!channel && channel.importance !== Notifications.AndroidImportance.NONE;
};

const replaceChangedPlans = async (
  ours: Notifications.NotificationRequest[],
  desired: ReturnType<typeof giftNotificationPlan>
) => {
  const byId = new Map(desired.map((entry) => [entry.identifier, entry]));
  const retained = new Set<string>();
  const obsolete = ours.filter(({ identifier, content }) => {
    const entry = byId.get(identifier);
    if (!entry || content.title !== entry.title || content.body !== entry.body) return true;
    retained.add(identifier);
    return false;
  });
  await cancelRequests(obsolete);
  if (obsolete.length) refreshCompetingReminders('gift');
  const additions = desired.filter((entry) => !retained.has(entry.identifier));
  await assertRoomForNotifications(additions.length);
  await forEachSequential(additions, async (entry) => {
    if (entry.date.getTime() <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: entry.identifier,
      content: { title: entry.title, body: entry.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: entry.date,
        channelId: 'default'
      }
    });
  });

  return obsolete.length > 0 || additions.length > 0;
};

const pendingGiftDeliveries = (
  ours: Notifications.NotificationRequest[],
  children: GiftSeries[],
  config: GiftSeriesConfig,
  now: Date
) => {
  // Android can still be holding an inexact alarm after its due time.
  const delayed: ReturnType<typeof giftNotificationPlan> = [];
  const childrenById = new Map(children.map((child) => [child.id, child]));
  for (const request of ours) {
    const date = nativeReminderDate(request);
    const [, childId, age, leadDays] = request.identifier.split(':');
    const child = childrenById.get(childId);
    if (
      child &&
      date &&
      date.when <= now.getTime() &&
      matchesGiftReminderTime(
        child,
        { age: Number(age), leadDays: Number(leadDays), when: date.when },
        config
      ) &&
      request.content.title != null &&
      request.content.body != null
    ) {
      delayed.push({
        identifier: request.identifier,
        childId,
        date: new Date(date.when),
        title: request.content.title,
        body: request.content.body
      });
    }
  }
  return delayed;
};

const reconcile = async (
  children: GiftSeries[],
  config: GiftSeriesConfig,
  requestPermission = false
): Promise<Status> => {
  const now = new Date();
  const plan = children
    .flatMap((child) => giftNotificationPlan(child, now, config))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const ours = pending.filter(({ identifier }) => isGiftNotification(identifier));
  plan.push(...pendingGiftDeliveries(ours, children, config, now));
  const available = !plan.length || (await permissionAvailable(requestPermission));
  const { selected: desired, eligibleCount } = await selectTimedNotifications(
    'gift',
    pending,
    available ? plan : [],
    (entry) => ({
      identifier: entry.identifier,
      when: entry.date.getTime()
    })
  );
  const changed = await replaceChangedPlans(ours, desired);

  if (!available) return 'permission';
  if (changed) {
    const registered = new Set(
      (await Notifications.getAllScheduledNotificationsAsync()).map((entry) => entry.identifier)
    );
    if (
      desired.some(
        (entry) => entry.date.getTime() > Date.now() && !registered.has(entry.identifier)
      )
    )
      return 'failed';
  }
  return desired.length < eligibleCount ? 'limited' : 'ready';
};

const snapshot = async (
  children: GiftSeries[],
  config: GiftSeriesConfig,
  requestPermission = false
): Promise<GiftSeriesState> => {
  // A saved record survives a scheduling failure. A retry must never insert the child twice.
  try {
    return { children, status: await reconcile(children, config, requestPermission) };
  } catch {
    return { children, status: 'failed' };
  }
};

const refreshWithConfig = async (config: GiftSeriesConfig | null): Promise<GiftSeriesState> => {
  const children = await readChildren();
  if (config) return snapshot(children, config);
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const ours = pending.filter(({ identifier }) => isGiftNotification(identifier));
  await replaceReminderDates('gift', []);
  await cancelRequests(ours);
  if (ours.length) refreshCompetingReminders('gift');
  return { children: [], status: 'ready' };
};
export const refreshGiftSeries = () =>
  runLocalNotificationUpdate(() => refreshWithConfig(currentConfig));

export const refreshCachedGiftSeries = (
  config: GiftSeriesConfig | null,
  isCurrent: () => boolean
) =>
  runLocalNotificationUpdate(async () => {
    if (isCurrent()) await refreshWithConfig(config);
  });

const validateTiming = (timing?: GiftReminderTiming) => {
  const days = timing?.leadDays;
  if (days !== undefined && (!Number.isInteger(days) || days < 0 || days > 365))
    throw new Error('Invalid gift reminder lead time');
  if (timing?.onBirthday !== undefined && typeof timing.onBirthday !== 'boolean')
    throw new Error('Invalid birthday reminder setting');
};

export const addGiftSeries = (name: string, birthDate: string, timing?: GiftReminderTiming) =>
  runLocalNotificationUpdate(async () => {
    const children = await readChildren();
    const config = currentConfig;
    if (!config) throw new Error('Gift series disabled');
    const now = new Date();
    const firstName = name.trim();
    const birth = parseBirthDate(birthDate);
    if (!firstName || !birth.isValid() || birth.isAfter(now, 'day'))
      throw new Error('Invalid child');
    validateTiming(timing);
    const firstGiftAge = nextBirthday(birthDate, now, config.hour).age;
    const next = [...children, { id: randomUUID(), firstName, birthDate, firstGiftAge, timing }];
    await addToStore(giftStorageKey, next);
    return snapshot(next, config, firstGiftAge <= config.maxAge);
  });

export const updateGiftSeriesTiming = (id: string, change: GiftReminderTiming) =>
  runLocalNotificationUpdate(async () => {
    const config = currentConfig;
    if (!config) throw new Error('Gift series disabled');
    validateTiming(change);
    const children = await readChildren();
    if (!children.some((child) => child.id === id)) throw new Error('Unknown gift series');
    const next = children.map((child) =>
      child.id === id ? { ...child, timing: { ...child.timing, ...change } } : child
    );
    await addToStore(giftStorageKey, next);
    return snapshot(next, config);
  });

export const deleteGiftSeries = (id: string) =>
  runLocalNotificationUpdate(async () => {
    const children = await readChildren();
    const config = currentConfig;
    if (!config) throw new Error('Gift series disabled');
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    // Keep the record until all its alarms are cancelled, so a failed deletion can be retried.
    await cancelRequests(
      pending.filter(
        ({ identifier }) => isGiftNotification(identifier) && identifier.split(':')[1] === id
      )
    );
    refreshCompetingReminders('gift');
    const next = children.filter((child) => child.id !== id);
    await addToStore(giftStorageKey, next);
    return snapshot(next, config);
  });
