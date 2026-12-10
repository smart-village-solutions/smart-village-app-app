import type { NotificationRequest } from 'expo-notifications';

import {
  reconcileReminderDates,
  replaceReminderDates
} from '../../src/pushNotifications/LocalReminderQueue';
import {
  readReminderQueueFile,
  writeReminderQueueFile
} from '../../src/pushNotifications/reminderQueueFile';

const event = (identifier: string, when: number) =>
  ({
    identifier,
    content: { data: { notificationKind: 'event-reminder', reminderAt: when } },
    trigger: { type: 'date' }
  } as unknown as NotificationRequest);
const read = async () => JSON.parse((await readReminderQueueFile())!);
const now = Date.UTC(2026, 11, 1, 9);

beforeEach(async () => {
  jest.useFakeTimers().setSystemTime(now);
  await writeReminderQueueFile(JSON.stringify({ version: 1, entries: [], receipts: [] }));
});
afterEach(() => jest.useRealTimers());

it('moves only the edited occurrence, keeps simultaneous reminders, and handles a stale delivery after restart', async () => {
  const a = { identifier: 'event-reminder:a', when: now + 1000 };
  const b = { identifier: 'event-reminder:b', when: now + 2000 };
  const gift = { identifier: 'gift-series:id:2:0:' + b.when, when: b.when };
  await replaceReminderDates('event', [a, b]);
  await replaceReminderDates('gift', [gift]);
  const moved = { ...a, when: b.when };
  await replaceReminderDates('event', [b, moved, b]);
  await reconcileReminderDates([event(a.identifier, a.when)], [event(a.identifier, a.when)]);
  expect((await read()).entries).toEqual([
    { source: 'event', ...moved },
    { source: 'event', ...b },
    { source: 'gift', ...gift }
  ]);
  // A duplicate receipt and another source refresh must not recreate a delivered occurrence.
  await reconcileReminderDates(
    [],
    [event(a.identifier, moved.when), event(a.identifier, moved.when)]
  );
  await replaceReminderDates('event', [moved, b]);
  expect((await read()).entries.map((entry: typeof a) => entry.identifier)).toEqual([
    b.identifier,
    gift.identifier
  ]);
  await replaceReminderDates('event', [{ ...a, when: now + 3000 }]);
  expect((await read()).entries.map((entry: typeof a) => entry.identifier)).toEqual([
    gift.identifier,
    a.identifier
  ]);
});

it('adopts existing requests, retains delayed native deliveries and retires overdue absent dates on restart', async () => {
  const due = event('event-reminder:due', now - 10);
  const upcoming = { identifier: 'event-reminder:waiting', when: now + 1000 };
  const foreign = { ...due, trigger: { type: 'push' } } as NotificationRequest;
  await replaceReminderDates('event', [upcoming]);
  await reconcileReminderDates([due, foreign], []);
  expect((await read()).entries).toHaveLength(2);
  await reconcileReminderDates(undefined, []);
  expect((await read()).entries).toHaveLength(2);
  await reconcileReminderDates([], []);
  expect((await read()).entries).toEqual([{ source: 'event', ...upcoming }]);
});

it('does not recreate a delivered gift reminder when its local time moves west', async () => {
  const originalTime = now - 60 * 60 * 1000;
  const delivered = {
    identifier: 'detmold-gift:child:12:0:' + originalTime,
    content: {},
    trigger: { type: 'date' }
  } as unknown as NotificationRequest;
  await reconcileReminderDates([], [delivered]);
  await reconcileReminderDates([], []);

  const westwardTime = now + 8 * 60 * 60 * 1000;
  const reminders = [
    { identifier: 'gift-series:child:12:0:' + westwardTime, when: westwardTime },
    { identifier: 'gift-series:child:12:1:' + westwardTime, when: westwardTime },
    { identifier: 'gift-series:other:12:0:' + westwardTime, when: westwardTime }
  ];
  await replaceReminderDates('gift', reminders);
  expect((await read()).entries).toEqual(
    reminders.slice(1).map((reminder) => ({ source: 'gift', ...reminder }))
  );

  jest.setSystemTime(now + 4 * 24 * 60 * 60 * 1000);
  await reconcileReminderDates([], []);
  expect((await read()).receipts).toEqual([]);
});

it('keeps the prior snapshot on a write error and retries the same change without duplicates', async () => {
  const old = { identifier: 'event-reminder:a', when: now + 1 };
  const moved = { ...old, when: now + 2 };
  await replaceReminderDates('event', [old]);
  jest.mocked(writeReminderQueueFile).mockRejectedValueOnce(new Error('storage unavailable'));
  await expect(replaceReminderDates('event', [moved])).rejects.toThrow();
  expect((await read()).entries).toEqual([{ source: 'event', ...old }]);
  await replaceReminderDates('event', [moved]);
  expect((await read()).entries).toEqual([{ source: 'event', ...moved }]);
});

it('recovers a verified future waste date on first launch even if the OS inventory is empty', async () => {
  const pickup = { source: 'waste' as const, identifier: 'pickup', when: now + 1000 };
  const recover = jest.fn(async () => [pickup]);
  jest.mocked(readReminderQueueFile).mockResolvedValueOnce(null);
  await reconcileReminderDates([], [], recover);
  expect((await read()).entries).toEqual([pickup]);
  await replaceReminderDates('waste', []);
  await reconcileReminderDates([], [], recover);
  expect((await read()).entries).toEqual([]);
  expect(recover).toHaveBeenCalledTimes(1);
});
