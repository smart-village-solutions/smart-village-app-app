import * as Notifications from 'expo-notifications';

import { previewCategoryReminders } from '../../src/helpers/eventReminderPlan';
import { getEventOccurrences } from '../../src/helpers/eventReminderTime';
import { addToStore } from '../../src/helpers/storageHelper';
import {
  applyEventCategorySourceResults,
  applyEventReminderUpdates,
  getEventReminderModes,
  getEventRemindersEnabled,
  pauseEventCategorySubscription,
  pauseEventReminder,
  pauseEventRemindersForEvent,
  recordEventReminderDelivery,
  readEventReminders,
  readEventReminderSettings,
  refreshEventReminders,
  saveEventCategorySubscription,
  saveEventReminder,
  setEventCategoryExclusion
} from '../../src/pushNotifications/EventReminderLocalNotifications';
import {
  LOCAL_NOTIFICATION_BUDGET,
  registerReminderRestoration,
  reserveWasteSlots,
  runWasteNotificationUpdate
} from '../../src/pushNotifications/LocalNotificationCapacity';
import {
  getInAppPermission,
  getLocalNotificationPermission
} from '../../src/pushNotifications/PermissionHandling';

jest.mock('../../src/config', () => ({
  texts: {
    eventReminders: { title: 'Veranstaltungserinnerungen', notificationTitle: 'Erinnerung' }
  }
}));

jest.mock('../../src/helpers/storageHelper', () => {
  const stored = new Map<string, string>();
  return {
    addToStore: jest.fn(async (key, value) => {
      stored.set(key, JSON.stringify(value));
    }),
    readFromStore: jest.fn(async (key) => JSON.parse(stored.get(key) ?? 'null'))
  };
});

jest.mock('../../src/pushNotifications/PermissionHandling', () => ({
  getInAppPermission: jest.fn(),
  getLocalNotificationPermission: jest.fn()
}));

jest.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' }
}));

const venue = {
  eventId: 'e1',
  occurrenceId: 'd1',
  title: 'Bürgerfest',
  date: '2026-11-20',
  time: '19:00'
};
const rule = { kind: 'relative', leadDays: 3 } as const;

describe('event reminders scheduling', () => {
  let native: Map<string, Notifications.NotificationRequest>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-01T09:00:00Z'));
    (getLocalNotificationPermission as jest.Mock).mockResolvedValue(true);
    (getInAppPermission as jest.Mock).mockResolvedValue(true);
    native = new Map();
    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockImplementation(async () => [
      ...native.values()
    ]);
    (Notifications.scheduleNotificationAsync as jest.Mock).mockImplementation(async (input) => {
      native.set(input.identifier, input);
      return input.identifier;
    });
    (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockImplementation(async (id) => {
      native.delete(id);
    });
  });

  afterEach(async () => {
    await addToStore('@eventReminders:v1', null);
    await addToStore('@eventReminders:v2', null);
    jest.restoreAllMocks();
  });

  const singleOnly = { singleEnabled: true, categoryEnabled: false };
  const categoryOnly = { singleEnabled: false, categoryEnabled: true };
  const disabled = { singleEnabled: false, categoryEnabled: false };

  it('blocks new event reminders and cancels pending requests while in-app push is off', async () => {
    await expect(saveEventReminder(venue, rule)).resolves.toBe('scheduled');
    expect(native.size).toBe(1);
    jest.mocked(getInAppPermission).mockResolvedValue(false);
    await refreshEventReminders();
    expect(native.size).toBe(0);
    expect((await readEventReminders())['e1:d1']).toMatchObject({ rule, status: 'permission' });
    await expect(saveEventReminder(venue, rule)).resolves.toBe('permission');
    await expect(saveEventCategorySubscription({ id: 'a', name: 'Kultur' }, rule)).resolves.toBe(
      'permission'
    );
    expect((await readEventReminderSettings()).subscriptions).toEqual({});
    jest.mocked(getInAppPermission).mockResolvedValue(true);
    await refreshEventReminders();
    expect(native.size).toBe(1);
  });

  it('saves an inactive category rule without permission and schedules it only on activation', async () => {
    const snapshot = eventSnapshot();
    const customRule = { kind: 'relative', leadDays: 14 } as const;
    jest.mocked(getInAppPermission).mockResolvedValue(false);

    await expect(
      saveEventCategorySubscription(categories[0], customRule, snapshot, categoryOnly, {
        paused: true
      })
    ).resolves.toBe('saved');
    expect((await readEventReminderSettings()).subscriptions.a).toMatchObject({
      paused: true,
      rule: customRule
    });
    expect(native.size).toBe(0);
    await expect(
      saveEventCategorySubscription(categories[0], customRule, snapshot, categoryOnly)
    ).resolves.toBe('permission');

    jest.mocked(getInAppPermission).mockResolvedValue(true);
    await expect(
      saveEventCategorySubscription(categories[0], customRule, snapshot, categoryOnly)
    ).resolves.toBe('saved');
    expect((await readEventReminderSettings()).subscriptions.a.paused).toBe(false);
    expect(native.size).toBeGreaterThan(0);
  });

  it('uses event_record for category reminders and singleEnabled for individual reminders', () => {
    const globalSettings = (tagList: string[], eventReminders = {}) => ({
      settings: {
        personalizedPush: { categories: { queryVariables: { tagList } }, eventReminders }
      }
    });
    expect(getEventReminderModes(globalSettings(['news_item']))).toEqual(disabled);
    expect(getEventRemindersEnabled(globalSettings(['news_item'], { categoryEnabled: true }))).toBe(
      false
    );
    expect(getEventReminderModes(globalSettings([], { singleEnabled: true }))).toEqual(singleOnly);
    expect(
      getEventReminderModes(globalSettings(['event_record'], { categoryEnabled: false }))
    ).toEqual(categoryOnly);
    expect(getEventRemindersEnabled(globalSettings(['event_record']))).toBe(true);
  });

  it('migrates single reminders into the combined store', async () => {
    await addToStore('@eventReminders:v1', {
      'e1:d1': { occurrence: venue, rule, status: 'scheduled' }
    });
    await refreshEventReminders();
    expect((await readEventReminderSettings()).singles['e1:d1'].status).toBe('scheduled');
    await pauseEventReminder(venue);
    expect((await readEventReminders())['e1:d1']).toMatchObject({ rule, status: 'paused' });
  });

  const categories = [
    { id: 'a', name: 'Kultur' },
    { id: 'b', name: 'Familie' }
  ];
  const eventSnapshot = () => ({
    records: [
      {
        id: venue.eventId,
        title: venue.title,
        categories,
        visible: true,
        dates: [{ id: venue.occurrenceId, dateFrom: venue.date, timeFrom: venue.time }]
      }
    ],
    coverageThrough: '2027-01-30',
    syncedAt: Date.now()
  });

  it('pauses every single reminder for the unfavorited event and verifies native cancellation on retry', async () => {
    const otherDate = { ...venue, occurrenceId: 'd2' };
    const otherEvent = { ...venue, eventId: 'e2' };
    const both = { singleEnabled: true, categoryEnabled: true };
    await saveEventReminder(venue, rule);
    await saveEventReminder(otherDate, rule);
    await saveEventReminder(otherEvent, rule);
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    jest.mocked(Notifications.cancelScheduledNotificationAsync).mockRejectedValueOnce(new Error());

    await expect(pauseEventRemindersForEvent(venue.eventId, both)).rejects.toThrow();
    await pauseEventRemindersForEvent(venue.eventId, both);

    const { singles, subscriptions } = await readEventReminderSettings();
    expect(singles['e1:d1']).toMatchObject({ status: 'paused', rule });
    expect(singles['e1:d2']).toMatchObject({ status: 'paused', rule });
    expect(singles['e2:d1'].status).toBe('scheduled');
    expect(subscriptions.a.paused).toBe(false);
    expect([...native.values()].map(({ content }) => content.data.reminderScope)).toEqual(
      expect.arrayContaining(['single', 'category'])
    );
    expect(native.size).toBe(2);
  });

  it('keeps paused rules and subscriptions available for reactivation', async () => {
    const single = { ...venue, occurrenceId: 'single' };
    const categoryRule = { ...rule, leadDays: 7, time: '09:30' };
    await saveEventCategorySubscription(categories[0], categoryRule, eventSnapshot());
    await saveEventReminder(single, rule);

    await pauseEventReminder(single);
    await pauseEventCategorySubscription(categories[0].id);

    const paused = await readEventReminderSettings();
    expect(paused.singles['e1:single']).toMatchObject({ status: 'paused', rule });
    expect(paused.subscriptions.a).toMatchObject({ paused: true, rule: categoryRule });
    expect(native.size).toBe(0);

    await saveEventCategorySubscription(
      paused.subscriptions.a.category,
      paused.subscriptions.a.rule
    );
    await saveEventReminder(single, paused.singles['e1:single'].rule);
    expect(native.size).toBe(2);
    expect(native.get('event-reminder:e1:d1')?.content.data.reminderAt).toBe(
      Date.parse('2026-11-13T08:30:00Z')
    );
  });

  it('previews and schedules same-day category reminders before timed events', async () => {
    const snapshot = eventSnapshot();
    const record = {
      ...snapshot.records[0],
      dates: [
        ...snapshot.records[0].dates,
        { id: 'early', dateFrom: venue.date, timeFrom: '00:30' },
        { id: 'untimed', dateFrom: venue.date, timeFrom: undefined }
      ]
    };
    const sameDay = { kind: 'relative', leadDays: 0 } as const;
    const early = Date.parse('2026-11-19T22:30:00Z');
    const timed = Date.parse('2026-11-20T17:00:00Z');
    expect(previewCategoryReminders(getEventOccurrences(record), sameDay, Date.now())).toEqual({
      count: 3,
      next: early
    });
    expect(
      previewCategoryReminders(
        getEventOccurrences(record),
        { ...sameDay, time: '08:00' },
        Date.now()
      )
    ).toEqual({ count: 2, next: Date.parse('2026-11-20T07:00:00Z') });

    await saveEventCategorySubscription(categories[0], sameDay, { ...snapshot, records: [record] });
    expect(native.get('event-reminder:e1:early')?.content.data.reminderAt).toBe(early);
    expect(native.get('event-reminder:e1:untimed')?.content.data.reminderAt).toBe(
      Date.parse('2026-11-20T11:00:00Z')
    );
    const timedRequest = native.get('event-reminder:e1:d1');
    expect(timedRequest?.content.data.reminderAt).toBe(timed);

    jest.mocked(Date.now).mockReturnValue(timed + 60_000);
    await refreshEventReminders();
    expect(native.get('event-reminder:e1:d1')).toBe(timedRequest);
  });

  it('keeps delayed requests pending and never reschedules a delivered single reminder on source refresh', async () => {
    await saveEventReminder(venue, rule);
    const id = 'event-reminder:e1:d1';
    const deliveredData = native.get(id)?.content.data;
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    await refreshEventReminders();
    expect(native.has(id)).toBe(true);
    expect((await readEventReminderSettings()).singles['e1:d1'].status).toBe('scheduled');

    native.delete(id);
    await recordEventReminderDelivery(deliveredData);
    await applyEventReminderUpdates([
      {
        id: venue.eventId,
        title: venue.title,
        dates: [{ id: venue.occurrenceId, dateFrom: '2026-11-28', timeFrom: venue.time }]
      }
    ]);
    expect((await readEventReminderSettings()).singles['e1:d1']).toMatchObject({
      status: 'elapsed',
      completedAt: Date.now()
    });
    expect(native.size).toBe(0);
  });

  it('leaves native scheduling untouched without previously stored reminders', async () => {
    await refreshEventReminders(disabled);
    expect(Notifications.getAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  });

  it('suspends only event requests and restores saved rules after opting in again', async () => {
    const waste: Notifications.NotificationRequest = {
      identifier: 'waste',
      content: {
        title: null,
        subtitle: null,
        body: null,
        categoryIdentifier: null,
        sound: null,
        data: { query_type: 'WasteAddresses' }
      },
      trigger: null
    };
    native.set(waste.identifier, waste);
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    await saveEventReminder({ ...venue, occurrenceId: 'single' }, rule);

    await refreshEventReminders(disabled);

    expect([...native.keys()]).toEqual([waste.identifier]);
    const settings = await readEventReminderSettings();
    expect(settings.categoryPlan).toEqual({});
    expect(settings.subscriptions.a.rule).toEqual(rule);
    expect(settings.singles['e1:single'].rule).toEqual(rule);

    await refreshEventReminders();

    expect([...native.keys()].sort()).toEqual([
      'event-reminder:e1:d1',
      'event-reminder:e1:single',
      waste.identifier
    ]);
  });

  it('replaces a disabled single rule with the active category and preserves both saved rules', async () => {
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    await saveEventReminder(venue, { ...rule, leadDays: 1 });

    await refreshEventReminders(categoryOnly);
    expect((await readEventReminderSettings()).categoryPlan['e1:d1'].categoryId).toBe('a');
    expect(native.get('event-reminder:e1:d1')?.content.data?.reminderAt).toBe(
      Date.parse('2026-11-17T18:00:00Z')
    );
    expect(await saveEventReminder(venue, rule, categoryOnly)).toBe('invalid');

    await refreshEventReminders(singleOnly);
    expect((await readEventReminderSettings()).categoryPlan).toEqual({});
    expect(native.get('event-reminder:e1:d1')?.content.data?.reminderAt).toBe(
      Date.parse('2026-11-19T18:00:00Z')
    );
    expect(await saveEventCategorySubscription(categories[0], rule, undefined, singleOnly)).toBe(
      'invalid'
    );
    expect((await readEventReminderSettings()).subscriptions.a.rule).toEqual(rule);
  });

  it('shares one native request across overlapping subscriptions and an explicit reminder', async () => {
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    await saveEventCategorySubscription(categories[1], { ...rule, leadDays: 1 }, eventSnapshot());
    expect((await readEventReminderSettings()).categoryPlan['e1:d1'].categoryId).toBe('a');
    expect(native.size).toBe(1);

    await saveEventReminder(venue, { ...rule, leadDays: 2 });
    expect((await readEventReminderSettings()).categoryPlan).toEqual({});
    expect(native.get('event-reminder:e1:d1')?.content.data.reminderAt).toBe(
      Date.parse('2026-11-18T18:00:00Z')
    );
    await pauseEventCategorySubscription('a');
    expect(native.size).toBe(1);
    await pauseEventReminder(venue);
    expect((await readEventReminderSettings()).categoryPlan['e1:d1'].categoryId).toBe('b');
    expect(native.get('event-reminder:e1:d1')?.content.data.reminderAt).toBe(
      Date.parse('2026-11-19T18:00:00Z')
    );

    await setEventCategoryExclusion(venue, true);
    await refreshEventReminders();
    expect(native.size).toBe(0);
    await setEventCategoryExclusion(venue, false);
    expect(native.size).toBe(1);
  });

  it('preserves a plan after an incomplete or missing page and rejects a result after pausing', async () => {
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    const initial = (await readEventReminderSettings()).subscriptions.a;
    const request = { categoryId: 'a', revision: initial.revision };
    await applyEventCategorySourceResults([request]);
    const failed = (await readEventReminderSettings()).subscriptions.a;
    expect(failed).toMatchObject({ syncedAt: initial.syncedAt, syncStatus: 'failed' });
    expect(native.size).toBe(1);
    await applyEventCategorySourceResults([
      { ...request, snapshot: { ...eventSnapshot(), records: [] } }
    ]);
    expect(native.size).toBe(1);

    await pauseEventCategorySubscription('a');
    const paused = (await readEventReminderSettings()).subscriptions.a;
    await applyEventCategorySourceResults([
      { ...request, snapshot: { ...eventSnapshot(), syncedAt: Date.now() + 1000 } }
    ]);
    expect((await readEventReminderSettings()).subscriptions.a).toEqual(paused);
    expect(native.size).toBe(0);
  });

  it('retries native cancellation after a category has already been paused', async () => {
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    jest.mocked(Notifications.cancelScheduledNotificationAsync).mockRejectedValueOnce(new Error());

    await expect(pauseEventCategorySubscription('a')).rejects.toThrow();
    const paused = (await readEventReminderSettings()).subscriptions.a;
    expect(paused.paused).toBe(true);
    expect(native.size).toBe(1);

    await pauseEventCategorySubscription('a');
    expect((await readEventReminderSettings()).subscriptions.a.revision).toBe(paused.revision);
    expect(native.size).toBe(0);
  });

  it('keeps the confirmed single schedule across a failed inventory read before delivery is due', async () => {
    await saveEventReminder(venue, rule);
    const id = 'event-reminder:e1:d1';
    const original = native.get(id);
    jest
      .mocked(Notifications.getAllScheduledNotificationsAsync)
      .mockRejectedValueOnce(new Error('native inventory unavailable'));

    await expect(refreshEventReminders()).rejects.toThrow();
    expect((await readEventReminders())['e1:d1'].status).toBe('scheduled');

    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    await refreshEventReminders();

    expect(native.get(id)).toBe(original);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('keeps a confirmed request when a save with the same time fails to read the inventory', async () => {
    await saveEventReminder(venue, rule);
    const id = 'event-reminder:e1:d1';
    const original = native.get(id);
    jest
      .mocked(Notifications.getAllScheduledNotificationsAsync)
      .mockRejectedValueOnce(new Error('native inventory unavailable'));

    await expect(saveEventReminder(venue, rule)).rejects.toThrow('native inventory unavailable');
    expect((await readEventReminders())['e1:d1'].status).toBe('scheduled');

    jest.mocked(Date.now).mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    await refreshEventReminders();
    expect(native.get(id)).toBe(original);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  });

  it.each(['single', 'category'])(
    'recovers a due %s request after verification failed following native scheduling',
    async (scope) => {
      jest
        .mocked(Notifications.getAllScheduledNotificationsAsync)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockRejectedValueOnce(new Error('final inventory unavailable'));
      const save =
        scope === 'single'
          ? saveEventReminder(venue, rule)
          : saveEventCategorySubscription(categories[0], rule, eventSnapshot());
      await expect(save).rejects.toThrow('Event reminder schedule could not be verified');
      const id = 'event-reminder:e1:d1';
      const request = native.get(id);
      expect(request).toBeDefined();

      jest.mocked(Date.now).mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
      await refreshEventReminders();
      expect(native.get(id)).toBe(request);
      expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    }
  );

  it.each([true, false])(
    'keeps another pending reminder through a cancellation failure (readable final inventory: %s)',
    async (canVerify) => {
      await saveEventReminder({ ...venue, eventId: 'e2' }, rule);
      await saveEventReminder(venue, rule);
      const id = 'event-reminder:e1:d1';
      const original = native.get(id);
      jest
        .mocked(Notifications.cancelScheduledNotificationAsync)
        .mockRejectedValueOnce(new Error('native cancellation failed'));
      if (!canVerify) {
        jest
          .mocked(Notifications.getAllScheduledNotificationsAsync)
          .mockResolvedValueOnce([...native.values()])
          .mockRejectedValueOnce(new Error('final inventory unavailable'));
      }

      await expect(pauseEventRemindersForEvent('e2', singleOnly)).rejects.toThrow(
        'Event reminder schedule could not be verified'
      );
      expect((await readEventReminders())['e1:d1'].status).toBe('scheduled');
      expect((await readEventReminders())['e2:d1'].status).toBe('paused');

      jest.mocked(Date.now).mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
      await refreshEventReminders();
      expect(native.get(id)).toBe(original);
      expect(native.has('event-reminder:e2:d1')).toBe(false);
    }
  );

  it('pauses an undelivered elapsed reminder after bookmark removal', async () => {
    await saveEventReminder(venue, rule);
    jest.mocked(getInAppPermission).mockResolvedValue(false);
    await refreshEventReminders();
    jest.mocked(Date.now).mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    await refreshEventReminders();
    const elapsed = (await readEventReminders())['e1:d1'];
    expect(elapsed.status).toBe('elapsed');
    expect(elapsed.completedAt).toBeUndefined();

    await pauseEventRemindersForEvent('e1', singleOnly);
    jest.mocked(getInAppPermission).mockResolvedValue(true);
    await applyEventReminderUpdates([
      {
        id: venue.eventId,
        title: venue.title,
        dates: [{ id: venue.occurrenceId, dateFrom: '2026-11-24', timeFrom: venue.time }]
      }
    ]);
    expect((await readEventReminders())['e1:d1'].status).toBe('paused');
    expect(native.size).toBe(0);
  });

  it('does not mark a pending due reminder as delivered when consent revokes it', async () => {
    await saveEventReminder(venue, rule);
    jest.mocked(Date.now).mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    jest.mocked(getInAppPermission).mockResolvedValue(false);

    await refreshEventReminders();
    const reminder = (await readEventReminders())['e1:d1'];
    expect(reminder.status).toBe('elapsed');
    expect(reminder.completedAt).toBeUndefined();
    expect(native.size).toBe(0);

    jest.mocked(getInAppPermission).mockResolvedValue(true);
    await applyEventReminderUpdates([
      {
        id: venue.eventId,
        title: venue.title,
        dates: [{ id: venue.occurrenceId, dateFrom: '2026-11-24', timeFrom: venue.time }]
      }
    ]);
    expect(native.get('event-reminder:e1:d1')?.content.data.reminderAt).toBe(
      Date.parse('2026-11-21T18:00:00Z')
    );
  });

  it('validates and saves a stale editor rule against the latest confirmed occurrence', async () => {
    const original = { ...venue, sourceUpdatedAt: Date.parse('2026-11-02T12:00:00Z') };
    await saveEventReminder(original, rule);
    await applyEventReminderUpdates([
      {
        id: venue.eventId,
        title: venue.title,
        updatedAt: '2026-11-03T12:00:00Z',
        dates: [{ id: venue.occurrenceId, dateFrom: '2026-11-15', timeFrom: venue.time }]
      }
    ]);
    const id = 'event-reminder:e1:d1';
    const request = native.get(id);
    const invalid = { kind: 'absolute', timestamp: Date.parse('2026-11-17T18:00:00Z') } as const;

    await expect(saveEventReminder(original, invalid)).resolves.toBe('invalid');
    expect(native.get(id)).toBe(request);
    await expect(saveEventReminder(original, { ...rule, leadDays: 1 })).resolves.toBe('scheduled');
    expect((await readEventReminders())['e1:d1'].occurrence.date).toBe('2026-11-15');
    expect(native.get(id)?.content.data.reminderAt).toBe(Date.parse('2026-11-14T18:00:00Z'));
  });

  it.each(['2026-11-20', '2026-11-23'])(
    'does not move a single reminder when its date disappears and an independent occurrence is added on %s',
    async (dateFrom) => {
      await saveEventReminder(venue, rule);
      const originalRequest = native.get('event-reminder:e1:d1');
      const updated = {
        id: venue.eventId,
        title: venue.title,
        dates: [{ id: 'independent-date', dateFrom, timeFrom: venue.time }]
      };

      await applyEventReminderUpdates([updated]);
      await applyEventReminderUpdates([updated]);

      expect(await readEventReminders()).toMatchObject({
        'e1:d1': { occurrence: { occurrenceId: 'd1' }, rule }
      });
      expect((await readEventReminders())['e1:independent-date']).toBeUndefined();
      expect([...native.keys()]).toEqual(['event-reminder:e1:d1']);
      expect(native.get('event-reminder:e1:d1')).toBe(originalRequest);
    }
  );

  it('keeps a category exclusion on the old ID and schedules a new date by its own category rule', async () => {
    const snapshot = eventSnapshot();
    await saveEventCategorySubscription(categories[0], rule, snapshot, categoryOnly);
    await setEventCategoryExclusion(venue, true, categoryOnly);
    const independentlyAdded = {
      ...snapshot.records[0],
      dates: [{ id: 'independent-date', dateFrom: '2026-11-23', timeFrom: '19:00' }]
    };
    const { subscriptions } = await readEventReminderSettings();
    await applyEventCategorySourceResults(
      [
        {
          categoryId: 'a',
          revision: subscriptions.a.revision,
          snapshot: { ...snapshot, records: [independentlyAdded] }
        }
      ],
      categoryOnly,
      [independentlyAdded]
    );

    const state = await readEventReminderSettings();
    expect(state.exclusions).toEqual({ 'e1:d1': true });
    expect(state.categoryPlan['e1:independent-date']).toMatchObject({
      categoryId: 'a',
      occurrence: { occurrenceId: 'independent-date' }
    });
    expect([...native.keys()]).toEqual(['event-reminder:e1:independent-date']);
  });

  it('removes revalidated category occurrences before scheduling when permissions return', async () => {
    const snapshot = eventSnapshot();
    await saveEventCategorySubscription(categories[0], rule, snapshot, categoryOnly);
    jest.mocked(getLocalNotificationPermission).mockResolvedValue(false);
    await refreshEventReminders(categoryOnly);
    const { subscriptions, categoryPlan } = await readEventReminderSettings();
    expect(categoryPlan['e1:d1'].status).toBe('permission');
    jest.mocked(Notifications.scheduleNotificationAsync).mockClear();

    jest.mocked(getLocalNotificationPermission).mockResolvedValue(true);
    await applyEventCategorySourceResults(
      [
        {
          categoryId: 'a',
          revision: subscriptions.a.revision,
          snapshot: { ...snapshot, records: [] }
        }
      ],
      categoryOnly,
      [{ ...snapshot.records[0], categories: [] }]
    );
    expect((await readEventReminderSettings()).categoryPlan).toEqual({});
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('schedules cached occurrences entering coverage only when the category membership is confirmed', async () => {
    const snapshot = eventSnapshot();
    const [stillInCategory, removed, unverified] = ['e1', 'e2', 'e3'].map((id) => ({
      ...snapshot.records[0],
      id
    }));
    await saveEventCategorySubscription(
      categories[0],
      rule,
      {
        ...snapshot,
        records: [stillInCategory, removed, unverified],
        coverageThrough: '2026-11-16'
      },
      categoryOnly
    );
    const { subscriptions, categoryPlan } = await readEventReminderSettings();
    expect(categoryPlan).toEqual({});
    expect(Object.keys(subscriptions.a.occurrences)).toEqual(['e1:d1', 'e2:d1', 'e3:d1']);

    await applyEventCategorySourceResults(
      [
        {
          categoryId: 'a',
          revision: subscriptions.a.revision,
          snapshot: { ...snapshot, records: [], syncedAt: snapshot.syncedAt + 1 }
        }
      ],
      categoryOnly,
      [stillInCategory, { ...removed, categories: [] }]
    );

    expect([...native.keys()]).toEqual(['event-reminder:e1:d1']);
    expect(Object.keys((await readEventReminderSettings()).subscriptions.a.occurrences)).toEqual([
      'e1:d1'
    ]);
  });

  it('keeps a delayed category request and skips overlapping rules once it leaves the queue', async () => {
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    await saveEventCategorySubscription(categories[1], { ...rule, leadDays: 1 }, eventSnapshot());
    const id = 'event-reminder:e1:d1';
    const original = native.get(id);
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    jest
      .mocked(Notifications.getAllScheduledNotificationsAsync)
      .mockRejectedValueOnce(new Error('native inventory unavailable'));
    await expect(refreshEventReminders()).rejects.toThrow();
    await refreshEventReminders();
    expect(native.get(id)).toBe(original);
    expect((await readEventReminderSettings()).categoryPlan['e1:d1'].status).toBe('scheduled');
    native.delete(id);
    await refreshEventReminders();
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(native.size).toBe(0);
  });

  it('cancels a delayed category request on confirmed removal before native delivery', async () => {
    const snapshot = eventSnapshot();
    await saveEventCategorySubscription(categories[0], rule, snapshot);
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-18T10:00:00Z'));
    await applyEventReminderUpdates([{ ...snapshot.records[0], visible: false }]);
    expect(native.size).toBe(0);
    expect((await readEventReminderSettings()).subscriptions.a.occurrences).toEqual({});
  });

  it('ranks category and single events together after existing native requests consume capacity', async () => {
    for (let index = 0; index < LOCAL_NOTIFICATION_BUDGET - 1; index++) {
      const identifier = `waste-${index}`;
      native.set(identifier, {
        identifier,
        content: { data: { query_type: 'WasteAddresses' } }
      } as Notifications.NotificationRequest);
    }

    const later = { ...venue, eventId: 'e2', date: '2026-11-21' };
    await saveEventReminder(later, rule);
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());

    const settings = await readEventReminderSettings();
    expect(settings.categoryPlan['e1:d1'].status).toBe('scheduled');
    expect(settings.singles['e2:d1'].status).toBe('capacity');
    expect(native.size).toBe(LOCAL_NOTIFICATION_BUDGET);
  });

  it('removes a category request after the source confirms the membership changed', async () => {
    const snapshot = eventSnapshot();
    await saveEventCategorySubscription(categories[0], rule, snapshot);
    await applyEventReminderUpdates([{ ...snapshot.records[0], category: null, categories: [] }]);
    expect(native.size).toBe(0);
    expect((await readEventReminderSettings()).subscriptions.a.category).toEqual(categories[0]);
  });

  it('confirms the native record and does not duplicate it on refresh', async () => {
    expect(await saveEventReminder(venue, rule)).toBe('scheduled');
    await refreshEventReminders();
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(native.get('event-reminder:e1:d1')?.content.data).toMatchObject({
      id: 'e1',
      occurrenceId: 'd1',
      reminderAt: Date.parse('2026-11-17T18:00:00Z')
    });
    await pauseEventReminder(venue);
    expect(native.size).toBe(0);
    expect((await readEventReminders())['e1:d1']).toMatchObject({ rule, status: 'paused' });
  });

  it('does not report a native request as scheduled when the inventory does not confirm it', async () => {
    (Notifications.scheduleNotificationAsync as jest.Mock).mockResolvedValueOnce('not-present');
    expect(await saveEventReminder(venue, rule)).toBe('failed');
    expect((await readEventReminders())['e1:d1'].status).toBe('failed');
  });

  it('prefers the earliest event and releases only event slots for waste', async () => {
    for (let index = 0; index < LOCAL_NOTIFICATION_BUDGET - 1; index++) {
      const identifier = `existing-${index}`;
      native.set(identifier, {
        identifier,
        content: { data: {} }
      } as Notifications.NotificationRequest);
    }

    expect(await saveEventReminder(venue, rule)).toBe('scheduled');
    const earlier = { ...venue, occurrenceId: 'earlier', date: '2026-11-19' };
    expect(await saveEventReminder(earlier, rule)).toBe('scheduled');
    expect((await readEventReminders())['e1:d1'].status).toBe('capacity');

    const restore = jest.fn();
    const unregister = registerReminderRestoration('event', restore);
    try {
      await runWasteNotificationUpdate(async () =>
        reserveWasteSlots(1, await Notifications.getAllScheduledNotificationsAsync(), [], [])
      );
      expect([...native.keys()]).toHaveLength(LOCAL_NOTIFICATION_BUDGET - 1);
      expect([...native.keys()].every((identifier) => identifier.startsWith('existing-'))).toBe(
        true
      );
      expect(restore).toHaveBeenCalledTimes(1);
    } finally {
      unregister();
    }
    await refreshEventReminders();
    expect(native.has('event-reminder:e1:earlier')).toBe(true);
  });

  it('keeps settings through permission loss and schedules again when permission returns', async () => {
    await saveEventReminder(venue, rule);
    (getLocalNotificationPermission as jest.Mock).mockResolvedValue(false);
    await refreshEventReminders();
    expect((await readEventReminders())['e1:d1'].status).toBe('permission');
    expect(native.size).toBe(0);
    (getLocalNotificationPermission as jest.Mock).mockResolvedValue(true);
    await refreshEventReminders();
    expect((await readEventReminders())['e1:d1'].status).toBe('scheduled');
  });

  it('updates a confirmed move by ID and preserves a reminder through a partial lookup', async () => {
    await saveEventReminder(venue, rule);
    const event = { id: 'e1', title: venue.title, visible: true };
    await applyEventReminderUpdates([{ ...event, dates: [] }]);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    await applyEventReminderUpdates([
      {
        ...event,
        dates: [{ id: 'd1', dateFrom: '2026-11-24', timeFrom: '19:00' }]
      }
    ]);
    expect(native.get('event-reminder:e1:d1')?.content.data.reminderAt).toBe(
      Date.parse('2026-11-21T18:00:00Z')
    );
    await applyEventReminderUpdates([{ ...event, visible: false }]);
    expect(native.size).toBe(0);
    expect(await readEventReminders()).toEqual({});
  });

  it('rejects a stale open editor after an event is unpublished and accepts a newer source version', async () => {
    const occurrence = { ...venue, sourceUpdatedAt: Date.parse('2026-10-29T10:00:00Z') };
    await saveEventReminder(occurrence, rule);
    await applyEventReminderUpdates([
      { id: venue.eventId, title: venue.title, visible: false, updatedAt: '2026-10-30T10:00:00Z' }
    ]);

    await expect(saveEventReminder(occurrence, rule)).resolves.toBe('invalid');
    expect(native.size).toBe(0);

    const republished = { ...venue, sourceUpdatedAt: Date.parse('2026-10-31T10:00:00Z') };
    await expect(saveEventReminder(republished, rule)).resolves.toBe('scheduled');
    expect(native.size).toBe(1);
  });

  it('does not restore an unpublished event through a previously inactive category', async () => {
    await saveEventCategorySubscription(categories[0], rule, eventSnapshot());
    await saveEventReminder(venue, rule);
    await applyEventReminderUpdates(
      [
        { id: venue.eventId, title: venue.title, visible: false, updatedAt: '2026-10-30T10:00:00Z' }
      ],
      singleOnly
    );

    await refreshEventReminders(categoryOnly);
    expect(native.size).toBe(0);
    expect((await readEventReminderSettings()).subscriptions.a.occurrences).toEqual({});
  });

  it('does not restore a removed category occurrence from an older event record', async () => {
    const snapshot = eventSnapshot();
    const record = { ...snapshot.records[0], updatedAt: '2026-10-29T10:00:00Z' };
    const cached = { ...snapshot, records: [record] };
    await saveEventCategorySubscription(categories[0], rule, cached, categoryOnly);
    await applyEventReminderUpdates(
      [{ ...record, categories: [categories[1]], updatedAt: '2026-10-30T10:00:00Z' }],
      categoryOnly
    );

    await saveEventCategorySubscription(categories[0], rule, cached, categoryOnly);
    expect(native.size).toBe(0);
    expect((await readEventReminderSettings()).subscriptions.a.occurrences).toEqual({});

    await saveEventCategorySubscription(
      categories[0],
      rule,
      {
        ...cached,
        records: [{ ...record, updatedAt: '2026-10-31T10:00:00Z' }],
        syncedAt: cached.syncedAt + 1
      },
      categoryOnly
    );
    expect(native.size).toBe(1);
  });

  it('marks an invalid absolute reminder for review and ignores older source data', async () => {
    const rule = { kind: 'absolute', timestamp: Date.parse('2026-11-20T17:00:00Z') } as const;
    await saveEventReminder(venue, rule);
    const event = { id: 'e1', title: venue.title, visible: true };
    await applyEventReminderUpdates([
      {
        ...event,
        updatedAt: '2026-11-05T18:00:00Z',
        dates: [{ id: 'd1', dateFrom: '2026-11-19', timeFrom: '19:00' }]
      }
    ]);
    await applyEventReminderUpdates([
      {
        ...event,
        updatedAt: '2026-11-04T18:00:00Z',
        dates: [{ id: 'd1', dateFrom: venue.date, timeFrom: venue.time }]
      }
    ]);
    expect((await readEventReminders())['e1:d1']).toMatchObject({
      occurrence: { date: '2026-11-19' },
      rule,
      status: 'review'
    });
    expect(native.size).toBe(0);
  });
});
