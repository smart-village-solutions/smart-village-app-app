import type { NotificationRequest } from 'expo-notifications';

import { isGiftNotification } from '../giftSeries/keys';
import { isEventReminderNotification } from '../helpers/notificationHelper';

import { readReminderQueueFile, writeReminderQueueFile } from './reminderQueueFile';

export const WASTE_REMINDER_DELIVERED_EVENT = 'localWasteReminderDelivered';

export type ReminderSource = 'event' | 'gift' | 'waste';
export type ReminderDate = { identifier: string; when: number };
export type QueuedReminder = ReminderDate & { source: ReminderSource };

type Queue = { entries: QueuedReminder[]; receipts: QueuedReminder[] };

export const compareReminderDates = (left: ReminderDate, right: ReminderDate) =>
  left.when - right.when || left.identifier.localeCompare(right.identifier);

export const nativeReminderDate = ({
  identifier,
  content,
  trigger
}: NotificationRequest): QueuedReminder | undefined => {
  if (trigger && typeof trigger === 'object' && 'type' in trigger && trigger.type === 'push')
    return;
  const data = content.data;
  if (isGiftNotification(identifier)) {
    return { source: 'gift', identifier, when: Number(identifier.split(':').pop()) };
  }
  if (isEventReminderNotification(data)) {
    return { source: 'event', identifier, when: Number(data?.reminderAt) };
  }
  if (data?.query_type === 'WasteAddresses' && typeof data.reminderKey === 'string') {
    const legacyDate = /^waste:(.+?Z):/.exec(data.reminderKey)?.[1];
    return {
      source: 'waste',
      identifier: data.reminderKey,
      when: typeof data.reminderAt === 'number' ? data.reminderAt : Date.parse(legacyDate ?? '')
    };
  }
};

const key = (entry: QueuedReminder) => JSON.stringify([entry.source, entry.identifier]);
const occurrence = (entry: QueuedReminder) =>
  JSON.stringify([entry.source, entry.identifier, entry.when]);
const deliveryKey = (entry: QueuedReminder) => {
  if (entry.source !== 'gift') return occurrence(entry);
  // The same gift occurrence can have a different timestamp after a time-zone change.
  const [, childId, age, leadDays] = entry.identifier.split(':');
  return JSON.stringify([entry.source, childId, age, leadDays]);
};
const giftReceiptRetentionMs = 3 * 24 * 60 * 60 * 1000;

const keepsGiftReceipt = (entry: QueuedReminder, now: number) =>
  entry.source === 'gift' && entry.when > now - giftReceiptRetentionMs;

const validEntry = (entry: QueuedReminder) =>
  !!entry &&
  ['event', 'gift', 'waste'].includes(entry.source) &&
  typeof entry.identifier === 'string' &&
  Number.isFinite(entry.when);

const readQueue = async () => {
  const raw = await readReminderQueueFile();
  if (raw === null) return { raw, entries: [], receipts: [] };
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    // The queue is derived from the three local source stores and native inventory.
    if (error instanceof SyntaxError) return { raw, entries: [], receipts: [] };
    throw error;
  }
  if (data?.version !== 1) throw new Error('Unsupported local reminder queue version');
  if (
    ![data.entries, data.receipts].every((list) => Array.isArray(list) && list.every(validEntry))
  ) {
    return { raw, entries: [], receipts: [] };
  }
  return {
    raw,
    entries: data.entries as QueuedReminder[],
    receipts: data.receipts as QueuedReminder[]
  };
};

export const readWasteQueueDates = async () =>
  new Map(
    (await readQueue()).entries
      .filter((entry) => entry.source === 'waste')
      .map((entry) => [entry.identifier, entry.when])
  );

const saveQueue = async (raw: string | null, queue: Queue) => {
  queue.entries.sort(compareReminderDates);
  queue.receipts.sort(compareReminderDates);
  const serialized = JSON.stringify({ version: 1, ...queue });
  if (raw === serialized) return false;
  await writeReminderQueueFile(serialized);
  return true;
};

// Every caller holds the same lock as the native schedulers. Replace a complete source
// snapshot: moving one occurrence cannot overwrite a different one at the same time.
export const replaceReminderDates = async (source: ReminderSource, dates: ReminderDate[]) => {
  const { raw, entries, receipts } = await readQueue();
  const acknowledged = new Set(receipts.map(deliveryKey));
  const retained = entries.filter((entry) => entry.source !== source);
  const updated = new Map<string, QueuedReminder>();
  for (const date of dates) {
    const entry = { source, identifier: date.identifier, when: date.when };
    if (validEntry(entry) && !acknowledged.has(deliveryKey(entry)))
      updated.set(entry.identifier, entry);
  }
  const selected = [...updated.values()].sort(compareReminderDates);
  const queue = { entries: [...retained, ...selected], receipts };
  const changed = await saveQueue(raw, queue);
  return {
    entries: queue.entries,
    changed,
    previous: entries.filter((entry) => entry.source === source)
  };
};

// Presented and received notifications prove delivery. A missing, overdue request is
// retired without claiming delivery. Keep overdue requests while the OS still has them.
export const reconcileReminderDates = async (
  inventory: NotificationRequest[] | undefined,
  delivered: NotificationRequest[],
  recoverWasteDates?: () => Promise<QueuedReminder[]>
) => {
  const { raw, entries, receipts } = await readQueue();
  const now = Date.now();
  const pending = (inventory ?? [])
    .map(nativeReminderDate)
    .filter((entry): entry is QueuedReminder => !!entry && validEntry(entry));
  const pendingOccurrences = new Set(pending.map(occurrence));
  const confirmations = delivered
    .map(nativeReminderDate)
    .filter((entry): entry is QueuedReminder => !!entry && validEntry(entry));
  const acknowledged = new Map(
    [...receipts, ...confirmations].map((entry) => [deliveryKey(entry), entry])
  );
  // A stale native request or a late callback must never replace a newer date for the same key.
  const previous = raw === null && recoverWasteDates ? await recoverWasteDates() : entries;
  const surviving = previous.filter(
    (entry) => !inventory || entry.when > now || pendingOccurrences.has(occurrence(entry))
  );
  const candidates = new Map([...pending, ...surviving].map((entry) => [key(entry), entry]));
  const outstanding = [...candidates.values()].filter(
    (entry) => !acknowledged.has(deliveryKey(entry))
  );
  const activeReceipts = [...acknowledged.values()].filter(
    (entry) =>
      !inventory ||
      entry.when > now ||
      keepsGiftReceipt(entry, now) ||
      pendingOccurrences.has(occurrence(entry))
  );
  await saveQueue(raw, { entries: outstanding, receipts: activeReceipts });
};
