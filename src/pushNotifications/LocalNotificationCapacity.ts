import * as Notifications from 'expo-notifications';

import { forEachSequential } from '../helpers/forEachSequential';

import {
  QueuedReminder,
  compareReminderDates,
  nativeReminderDate,
  replaceReminderDates
} from './LocalReminderQueue';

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
      refreshTimedReminders();
    }
  });

const timedRequest = (request: NativeRequest) => {
  const entry = nativeReminderDate(request);
  if (entry && entry.source !== 'waste') return entry;
};

export const refreshTimedReminders = () => {
  for (const restore of restorations.values()) restore();
};

export const assertRoomForNotifications = async (count: number) => {
  if (count < 1) return;
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  if (pending.length + count > LOCAL_NOTIFICATION_BUDGET) {
    throw new Error('Insufficient local notification capacity');
  }
};

const selectReminderWindow = (
  owner: Owner,
  peers: TimedSlot[],
  entries: QueuedReminder[],
  reserved: number
) => {
  const peer = otherOwner(owner);
  const rankedById = new Map(peers.map((slot) => [slot.identifier, slot]));
  for (const entry of entries) {
    if (
      entry.source === owner ||
      (entry.source === peer && restorations.has(peer) && entry.when > Date.now())
    ) {
      rankedById.set(entry.identifier, entry);
    }
  }
  const ranked = [...rankedById.values()].sort(compareReminderDates);
  return new Set(
    ranked
      .slice(0, Math.max(0, LOCAL_NOTIFICATION_BUDGET - reserved))
      .map((slot) => slot.identifier)
  );
};

// Called under the shared queue. Unknown requests reserve a place and are never cancelled.
export const selectTimedNotifications = async <T>(
  owner: Owner,
  inventory: NativeRequest[],
  candidates: T[],
  toSlot: (candidate: T) => TimedSlot
): Promise<{ selected: T[]; eligibleCount: number }> => {
  const peers: TimedSlot[] = [];
  let reserved = 0;
  for (const request of inventory) {
    const slot = timedRequest(request);
    if (slot?.source === owner) continue;
    if (slot && Number.isFinite(slot.when)) peers.push(slot);
    else reserved++;
  }
  const queue = await replaceReminderDates(owner, candidates.map(toSlot));
  const selected = selectReminderWindow(owner, peers, queue.entries, reserved);
  const displaced = peers.filter((slot) => !selected.has(slot.identifier));
  try {
    await forEachSequential(displaced, ({ identifier }) =>
      Notifications.cancelScheduledNotificationAsync(identifier)
    );
  } finally {
    if (queue.changed || displaced.length) refreshCompetingReminders(owner);
  }
  return {
    selected: candidates.filter((candidate) => selected.has(toSlot(candidate).identifier)),
    eligibleCount: queue.entries.filter((entry) => entry.source === owner).length
  };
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
    .sort((left, right) => -compareReminderDates(left, right));
  if (shortage > replaceable.length + peers.length) {
    throw new Error('Insufficient local notification capacity for waste reminders');
  }
  await forEachSequential(replaceable.slice(0, shortage), async (identifier) => {
    await Notifications.cancelScheduledNotificationAsync(identifier);
    released.push(identifier);
  });
  await forEachSequential(
    peers.slice(0, Math.max(0, shortage - released.length)),
    ({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)
  );
  await assertRoomForNotifications(count);
};
