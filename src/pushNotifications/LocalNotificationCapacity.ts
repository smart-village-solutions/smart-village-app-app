import * as Notifications from 'expo-notifications';

import { isGiftNotification } from '../giftSeries/keys';
import { isEventReminderNotification } from '../helpers/notificationHelper';

// One conservative application budget on both platforms, including unrelated native requests.
export const LOCAL_NOTIFICATION_BUDGET = 60;
type Owner = 'event' | 'gift';
type NativeRequest = Notifications.NotificationRequest;
type TimedSlot = { identifier: string; when: number };

let updateQueue: Promise<void> = Promise.resolve();
const restorations = new Map<Owner, () => void>();

export const runLocalNotificationUpdate = <T>(update: () => Promise<T>): Promise<T> => {
  const result = updateQueue.then(update);
  updateQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

export const registerReminderRestoration = (owner: Owner, restore: () => void) => {
  restorations.set(owner, restore);
  return () => {
    if (restorations.get(owner) === restore) restorations.delete(owner);
  };
};

const otherOwner = (owner: Owner) => (owner === 'gift' ? 'event' : 'gift');
export const refreshCompetingReminders = (owner: Owner) => restorations.get(otherOwner(owner))?.();

export const runWasteNotificationUpdate = <T>(update: () => Promise<T>) =>
  runLocalNotificationUpdate(async () => {
    try {
      return await update();
    } finally {
      for (const restore of restorations.values()) restore();
    }
  });

const timedRequest = ({ identifier, content }: NativeRequest) => {
  if (isEventReminderNotification(content.data)) {
    return { owner: 'event', identifier, when: Number(content.data?.reminderAt) };
  }
  if (isGiftNotification(identifier)) {
    // The timestamp is part of both the current and the legacy gift identifier.
    return { owner: 'gift', identifier, when: Number(identifier.split(':').pop()) };
  }
};

// Stable tie-break across runs and producers (event before gift for coincident times).
const compareSlots = (left: TimedSlot, right: TimedSlot) =>
  left.when - right.when || left.identifier.localeCompare(right.identifier);

export const assertRoomForNotifications = async (count: number) => {
  if (count < 1) return;
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  if (pending.length + count > LOCAL_NOTIFICATION_BUDGET) {
    throw new Error('Insufficient local notification capacity');
  }
};

// Called under the shared queue. Unknown requests reserve a place and are never cancelled.
export const selectTimedNotifications = async <T>(
  owner: Owner,
  inventory: NativeRequest[],
  candidates: T[],
  toSlot: (candidate: T) => TimedSlot
): Promise<T[]> => {
  const peers: TimedSlot[] = [];
  let reserved = 0;
  for (const request of inventory) {
    const slot = timedRequest(request);
    if (slot?.owner === owner) continue;
    if (slot && Number.isFinite(slot.when)) peers.push(slot);
    else reserved++;
  }
  const ranked = [...peers, ...candidates.map(toSlot)].sort(compareSlots);
  const selected = new Set(
    ranked
      .slice(0, Math.max(0, LOCAL_NOTIFICATION_BUDGET - reserved))
      .map((slot) => slot.identifier)
  );
  const displaced = peers.filter((slot) => !selected.has(slot.identifier));
  try {
    for (const slot of displaced)
      await Notifications.cancelScheduledNotificationAsync(slot.identifier);
  } finally {
    if (displaced.length) refreshCompetingReminders(owner);
  }
  return candidates.filter((candidate) => selected.has(toSlot(candidate).identifier));
};

// Waste retains priority. Replace previous waste slots only when staging both batches
// would overflow. The caller can reconstruct those exact requests if replacement fails.
export const reserveWasteSlots = async (
  count: number,
  inventory: NativeRequest[],
  replaceable: string[],
  released: string[]
) => {
  const shortage = inventory.length + count - LOCAL_NOTIFICATION_BUDGET;
  if (shortage <= 0) return;
  const peers = inventory
    .flatMap((request) => {
      const slot = timedRequest(request);
      return slot && Number.isFinite(slot.when) ? [slot] : [];
    })
    .sort((left, right) => compareSlots(right, left));
  if (shortage > replaceable.length + peers.length) {
    throw new Error('Insufficient local notification capacity for waste reminders');
  }
  for (const identifier of replaceable.slice(0, shortage)) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
    released.push(identifier);
  }
  for (const slot of peers.slice(0, Math.max(0, shortage - released.length))) {
    await Notifications.cancelScheduledNotificationAsync(slot.identifier);
  }
  await assertRoomForNotifications(count);
};
