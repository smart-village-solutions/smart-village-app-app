import * as Notifications from 'expo-notifications';

import { forEachSequential } from '../helpers/forEachSequential';

import {
  QueuedReminder,
  ReminderSource,
  compareReminderDates,
  nativeReminderDate,
  replaceReminderDates
} from './LocalReminderQueue';
import { getWasteReminderOwnerKey, readWasteReminderLocalState } from './WasteReminderLocalStorage';

// One conservative application budget on both platforms, including unrelated native requests.
export const LOCAL_NOTIFICATION_BUDGET = 60;
type TimedOwner = Exclude<ReminderSource, 'waste'>;
type NativeRequest = Notifications.NotificationRequest;
type TimedSlot = { identifier: string; when: number };
type NativeSlot = QueuedReminder & { nativeId: string };

let updateQueue: Promise<void> = Promise.resolve();
const restorations = new Map<ReminderSource, () => void>();

export const runLocalNotificationUpdate = <T>(update: () => Promise<T>): Promise<T> => {
  const result = updateQueue.then(update);
  updateQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

export const registerReminderRestoration = (owner: ReminderSource, restore: () => void) => {
  restorations.set(owner, restore);
  return () => {
    if (restorations.get(owner) === restore) restorations.delete(owner);
  };
};

export const refreshCompetingReminders = (owner: ReminderSource) => {
  for (const [source, restore] of restorations) {
    if (source !== owner) restore();
  }
};

export const runWasteNotificationUpdate = <T>(update: () => Promise<T>) =>
  runLocalNotificationUpdate(async () => {
    try {
      return await update();
    } finally {
      refreshCompetingReminders('waste');
    }
  });

const timedRequest = (request: NativeRequest) => {
  const entry = nativeReminderDate(request);
  if (entry && entry.source !== 'waste') return entry;
};

export const isWasteSyncReminder = (identifier: string) => identifier.startsWith('waste-sync:');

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

const rankReminderWindow = (
  owner: ReminderSource,
  peers: NativeSlot[],
  entries: QueuedReminder[],
  reserved: number
) => {
  const rankedById = new Map<string, QueuedReminder>(peers.map((slot) => [slot.identifier, slot]));
  const now = Date.now();
  for (const entry of entries) {
    if (entry.source === owner || (restorations.has(entry.source) && entry.when > now)) {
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

const splitNativeInventory = (
  owner: ReminderSource,
  inventory: NativeRequest[],
  recoverableWaste: ReadonlyMap<string, number> = new Map()
) => {
  const peers: NativeSlot[] = [];
  let reserved = 0;
  for (const request of inventory) {
    const slot = nativeReminderDate(request);
    if (slot?.source === owner) continue;
    const isProtectedWaste =
      slot?.source === 'waste' &&
      (isWasteSyncReminder(slot.identifier) || recoverableWaste.get(slot.identifier) !== slot.when);
    if (slot && Number.isFinite(slot.when) && !isProtectedWaste) {
      peers.push({ ...slot, nativeId: request.identifier });
    } else reserved++;
  }
  return { peers, reserved };
};

// Called under the shared queue. Unknown native requests and waste sync notices reserve a slot.
export const selectTimedNotifications = async <T>(
  owner: TimedOwner,
  inventory: NativeRequest[],
  candidates: T[],
  toSlot: (candidate: T) => TimedSlot
): Promise<{ selected: T[]; eligibleCount: number }> => {
  const queue = await replaceReminderDates(owner, candidates.map(toSlot));
  const wasteDates = new Map(
    queue.entries
      .filter(({ source }) => source === 'waste')
      .map(({ identifier, when }) => [identifier, when])
  );
  const wasteState = wasteDates.size
    ? await readWasteReminderLocalState().catch(() => undefined)
    : undefined;
  const covered =
    wasteState?.coveredRequests &&
    wasteState.ownerKey === (await getWasteReminderOwnerKey().catch(() => null))
      ? wasteState.coveredRequests
      : [];
  const recoverableWaste = new Map(
    covered.flatMap(({ content, when }) => {
      const key = content.data.reminderKey;
      return wasteDates.get(key) === when && !isWasteSyncReminder(key)
        ? [[key, when] as const]
        : [];
    })
  );
  const { peers, reserved } = splitNativeInventory(owner, inventory, recoverableWaste);
  const eligible = queue.entries.filter(
    ({ source, identifier, when }) =>
      source !== 'waste' || recoverableWaste.get(identifier) === when
  );
  const selected = rankReminderWindow(owner, peers, eligible, reserved);
  const displaced = peers.filter((slot) => !selected.has(slot.identifier));
  let released = false;
  try {
    await forEachSequential(displaced, async ({ nativeId }) => {
      await Notifications.cancelScheduledNotificationAsync(nativeId);
      released = true;
    });
  } finally {
    if (queue.changed || released) refreshCompetingReminders(owner);
  }
  return {
    selected: candidates.filter((candidate) => selected.has(toSlot(candidate).identifier)),
    eligibleCount: eligible.filter((entry) => entry.source === owner).length
  };
};

export const selectWasteNotifications = (
  inventory: NativeRequest[],
  candidates: TimedSlot[],
  entries: QueuedReminder[],
  retainedWasteCount = 0
) => {
  const { peers, reserved } = splitNativeInventory('waste', inventory);
  const protectedSlots = candidates.filter(({ identifier }) => isWasteSyncReminder(identifier));
  const reservedCount = reserved + protectedSlots.length + retainedWasteCount;
  if (reservedCount > LOCAL_NOTIFICATION_BUDGET) {
    throw new Error('Insufficient local notification capacity for waste sync reminders');
  }
  const regular = candidates.filter(({ identifier }) => !isWasteSyncReminder(identifier));
  const selected = rankReminderWindow(
    'waste',
    peers,
    [
      ...entries.filter(({ source }) => source !== 'waste'),
      ...regular.map((slot) => ({
        ...slot,
        source: 'waste' as const
      }))
    ],
    reservedCount
  );
  return {
    desired: new Set([...selected, ...protectedSlots.map(({ identifier }) => identifier)]),
    displaced: peers.filter((slot) => !selected.has(slot.identifier))
  };
};

// Waste can stage a replacement using its own obsolete requests and lower-priority peer slots.
export const reserveWasteSlots = async (
  count: number,
  inventory: NativeRequest[],
  replaceable: string[],
  released: string[],
  displaced?: ReadonlySet<string>
) => {
  const shortage = inventory.length + count - LOCAL_NOTIFICATION_BUDGET;
  if (shortage <= 0) return;
  const peers = inventory
    .flatMap((request) => {
      const slot = (!displaced || displaced.has(request.identifier)) && timedRequest(request);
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
