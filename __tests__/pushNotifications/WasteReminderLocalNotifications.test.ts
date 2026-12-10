import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  clearWasteReminderLocalNotifications,
  getScheduledWasteReminderNotificationCount,
  migrateWasteReminderLocalStateToCurrentOwner,
  rescheduleWasteReminderNotificationsFromLocalState,
  retryPendingWasteReminderNotificationCancellations,
  scheduleWasteReminderNotifications,
  storeWasteReminderSettingsWithoutScheduling,
  verifyWasteReminderNotificationsFromLocalState
} from '../../src/pushNotifications/WasteReminderLocalNotifications';
import {
  WASTE_REMINDER_LOCAL_STORAGE_KEY,
  WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY,
  markWasteReminderServerSyncSynced,
  readWasteReminderLocalState
} from '../../src/pushNotifications/WasteReminderLocalStorage';
import type { WasteReminderServerSyncPayload } from '../../src/pushNotifications/WasteReminderLocalStorage';
import type { WasteReminderOccurrence } from '../../src/pushNotifications/WasteReminderScheduler';
import {
  reportWasteReminderOwnerMigration,
  reportWasteReminderSchedulingTransition
} from '../../src/pushNotifications/WasteReminderDiagnostics';

let mockScheduledNotifications: Array<{
  content: { data: { query_type: string; reminderKey: string; wasteTypes?: string[] } };
  identifier: string;
}> = [];

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 'default', NONE: 0 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  cancelScheduledNotificationAsync: jest.fn(async (identifier) => {
    mockScheduledNotifications = mockScheduledNotifications.filter(
      (notification) => notification.identifier !== identifier
    );
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () => mockScheduledNotifications),
  getNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async ({ content }) => {
    const identifier = `scheduled-${content.data.reminderKey}`;
    mockScheduledNotifications.push({ content, identifier });
    return identifier;
  }),
  setNotificationChannelAsync: jest.fn(async () => undefined)
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => 'access-token')
}));

jest.mock('../../src/pushNotifications/WasteReminderDiagnostics', () => ({
  ...jest.requireActual('../../src/pushNotifications/WasteReminderDiagnostics'),
  reportWasteReminderOwnerMigration: jest.fn(),
  reportWasteReminderSchedulingTransition: jest.fn()
}));

jest.mock('../../src/pushNotifications/TokenHandling', () => ({
  PushNotificationStorageKeys: { ACCESS_TOKEN: 'ACCESS_TOKEN', PUSH_TOKEN: 'PUSH_TOKEN' }
}));

const createReminder = (
  overrides: Partial<WasteReminderOccurrence> = {}
): WasteReminderOccurrence => ({
  id: 'waste:key-1',
  pickupDates: ['2026-06-10'],
  reminderAt: new Date('2026-06-09T09:00:00.000+02:00'),
  wasteTypes: ['paper'],
  ...overrides
});

const createServerSyncPayload = (
  overrides: Partial<WasteReminderServerSyncPayload> = {}
): WasteReminderServerSyncPayload => ({
  activeTypes: { paper: { active: true, storeId: 12 } },
  locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
  notificationSettings: { paper: true },
  onDayBefore: true,
  reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
  usedTypeKeys: ['paper'],
  ...overrides
});

const paperWasteTypesData = {
  paper: { color: '#000', icon: 'paper', label: 'Papier', selected_color: '#111' }
};

const parseStoredReminderState = async () =>
  JSON.parse((await AsyncStorage.getItem(WASTE_REMINDER_LOCAL_STORAGE_KEY)) || '{}');

describe('getScheduledWasteReminderNotificationCount', () => {
  it('counts only scheduled waste reminder notifications', async () => {
    mockScheduledNotifications = [
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:key-1' } },
        identifier: 'waste-1'
      },
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:key-2' } },
        identifier: 'waste-2'
      },
      {
        content: { data: { query_type: 'OtherQuery', reminderKey: 'other:key-1' } },
        identifier: 'other-1'
      }
    ];

    await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(2);
  });
});

describe('scheduleWasteReminderNotifications', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockScheduledNotifications = [];
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('access-token');
    await AsyncStorage.clear();
  });

  it('removes native-only reminders from an older schedule after replacement', async () => {
    mockScheduledNotifications = [
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:legacy' } },
        identifier: 'legacy-id'
      },
      {
        content: { data: { query_type: 'OtherQuery', reminderKey: 'other:key-1' } },
        identifier: 'other-id'
      }
    ];

    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(1);
    expect(mockScheduledNotifications.map(({ identifier }) => identifier)).toEqual([
      'other-id',
      'scheduled-waste:key-1'
    ]);
  });

  it.each([
    { reason: 'no-pickup-dates', wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [] }] },
    { reason: 'no-matching-waste-types', wasteLocationTypes: [{ wasteType: 'glass' }] }
  ])(
    'keeps scheduled reminders while waiting for $reason',
    async ({ reason, wasteLocationTypes }) => {
      await AsyncStorage.setItem(
        WASTE_REMINDER_LOCAL_STORAGE_KEY,
        JSON.stringify({
          scheduledNotificationIds: ['current-id'],
          scheduledReminderKeys: ['waste:current'],
          serverSyncPayload: createServerSyncPayload(),
          serverSyncStatus: 'synced'
        })
      );
      mockScheduledNotifications = [
        {
          content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:current' } },
          identifier: 'current-id'
        },
        {
          content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:legacy' } },
          identifier: 'legacy-id'
        }
      ];
      const now = new Date('2026-06-08T00:00:00');

      await expect(
        rescheduleWasteReminderNotificationsFromLocalState({ now, wasteLocationTypes })
      ).resolves.toEqual({ status: 'waiting-for-data' });

      expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
      await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(2);
      expect(await parseStoredReminderState()).toMatchObject({
        scheduledNotificationIds: ['current-id'],
        scheduling: { reason, status: 'waiting-for-data' }
      });

      await expect(
        rescheduleWasteReminderNotificationsFromLocalState({
          now,
          wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] }]
        })
      ).resolves.toMatchObject({ status: 'scheduled' });
      await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(1);
      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('legacy-id');
      expect((await parseStoredReminderState()).serverSyncStatus).toBe('pending');
    }
  );

  it.each([true, false])(
    'preserves both types in a partial calendar with tracked glass reminder %s',
    async (trackedGlassReminder) => {
      const payload = createServerSyncPayload({
        notificationSettings: { paper: true, glass: true },
        usedTypeKeys: ['paper', 'glass']
      });
      const now = new Date('2026-06-08T00:00:00');
      const localCoverageUntil = new Date('2026-06-09T09:00:00');
      await scheduleWasteReminderNotifications({
        now,
        localCoverageUntil,
        reminders: [
          createReminder({ id: 'waste:paper', wasteTypes: ['paper'] }),
          createReminder({ id: 'waste:glass', wasteTypes: ['glass'] })
        ],
        serverSyncPayload: payload
      });

      const trackedIds = ['scheduled-waste:paper'];
      if (trackedGlassReminder) {
        trackedIds.push('scheduled-waste:glass');
      } else {
        await AsyncStorage.setItem(
          WASTE_REMINDER_LOCAL_STORAGE_KEY,
          JSON.stringify({
            ...(await parseStoredReminderState()),
            scheduledNotificationIds: trackedIds
          })
        );
      }

      await expect(
        rescheduleWasteReminderNotificationsFromLocalState({
          now,
          wasteLocationTypes: [
            { wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] },
            { wasteType: 'glass', pickUpTimes: [] }
          ]
        })
      ).resolves.toEqual({
        ...(trackedGlassReminder ? { localCoverageUntil } : {}),
        status: 'waiting-for-data'
      });

      expect(await parseStoredReminderState()).toMatchObject({
        scheduledNotificationIds: trackedIds
      });
      await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(2);
      expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    }
  );

  it.each([true, false])(
    'keeps verified coverage after removing a disabled type from a mixed reminder with slots %s',
    async (hasFlexibleSlots) => {
      const payload = createServerSyncPayload({
        activeReminderRegistrations: hasFlexibleSlots
          ? ['paper', 'glass'].map((typeKey) => ({
              active: true,
              leadDays: 1,
              slotId: 'first',
              time: '09:00',
              typeKey
            }))
          : undefined,
        notificationSettings: { paper: true, glass: true },
        usedTypeKeys: ['paper', 'glass']
      });
      const now = new Date('2026-06-08T00:00:00');
      const reminderAt = new Date('2026-06-09T09:00:00');
      const mixedKey = `waste:${reminderAt.toISOString()}:glass,paper:2026-06-10`;
      await scheduleWasteReminderNotifications({
        now,
        localCoverageUntil: reminderAt,
        reminders: [
          createReminder({ id: mixedKey, reminderAt, wasteTypes: ['glass', 'paper'] }),
          createReminder({ id: 'waste:glass', reminderAt, wasteTypes: ['glass'] })
        ],
        serverSyncPayload: payload
      });

      await expect(
        scheduleWasteReminderNotifications({
          now,
          reminders: [],
          scheduleReason: 'no-pickup-dates',
          serverSyncPayload: {
            ...payload,
            activeReminderRegistrations: payload.activeReminderRegistrations?.map(
              (registration) => ({
                ...registration,
                active: registration.typeKey === 'paper'
              })
            ),
            notificationSettings: { paper: true, glass: hasFlexibleSlots }
          }
        })
      ).resolves.toEqual({ localCoverageUntil: reminderAt, status: 'waiting-for-data' });

      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
        `scheduled-${mixedKey}`
      );
      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
        'scheduled-waste:glass'
      );
      expect(mockScheduledNotifications.map(({ content }) => content.data.wasteTypes)).toEqual([
        ['paper']
      ]);
      const paperKey = `waste:${reminderAt.toISOString()}:paper:2026-06-10`;
      expect(await parseStoredReminderState()).toMatchObject({
        localCoverageUntil: reminderAt.toISOString(),
        scheduledNotificationIds: [`scheduled-${paperKey}`],
        scheduledReminderKeys: [paperKey]
      });
    }
  );

  it('starts a partial native plan and reports coverage only for the available type', async () => {
    const payload = createServerSyncPayload({
      notificationSettings: { paper: true, glass: true },
      usedTypeKeys: ['paper', 'glass'],
      reminderTime: new Date('2000-01-01T09:00:00')
    });
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: [],
        scheduledReminderKeys: [],
        serverSyncPayload: payload,
        serverSyncStatus: 'synced'
      })
    );
    const now = new Date('2026-06-08T00:00:00');
    const paperReminderAt = new Date('2026-06-09T09:00:00');
    const result = await rescheduleWasteReminderNotificationsFromLocalState({
      now,
      wasteLocationTypes: [
        { wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] },
        { wasteType: 'glass', pickUpTimes: [] }
      ]
    });

    expect(result).toEqual({
      localCoverageUntil: { paper: paperReminderAt },
      status: 'waiting-for-data'
    });
    await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(1);
    expect(await parseStoredReminderState()).toMatchObject({
      localCoverageUntilByType: { paper: paperReminderAt.toISOString() },
      serverSyncStatus: 'pending'
    });
  });

  it.each([false, true])(
    'drops old-address alarms with an incomplete new calendar and available dates %p',
    async (hasDates) => {
      const now = new Date('2026-06-08T00:00:00');
      const reminderAt = new Date('2026-06-09T09:00:00');
      await scheduleWasteReminderNotifications({
        now,
        localCoverageUntil: reminderAt,
        reminders: [createReminder({ id: 'waste:old-address', reminderAt })],
        serverSyncPayload: createServerSyncPayload()
      });

      const locationData = { city: 'Berlin', street: 'New Street', zip: '12345' };
      await expect(
        scheduleWasteReminderNotifications({
          now,
          localCoverageUntil: hasDates ? reminderAt : undefined,
          reminders: hasDates ? [createReminder({ id: 'waste:new-address', reminderAt })] : [],
          scheduleReason: 'no-pickup-dates',
          serverSyncPayload: createServerSyncPayload({ locationData })
        })
      ).resolves.toMatchObject({ status: 'waiting-for-data' });

      const expectedIds = hasDates ? ['scheduled-waste:new-address'] : [];
      expect(mockScheduledNotifications.map(({ identifier }) => identifier)).toEqual(expectedIds);
      expect(await parseStoredReminderState()).toMatchObject({
        scheduledNotificationIds: expectedIds,
        serverSyncPayload: { locationData },
        serverSyncStatus: 'pending'
      });
    }
  );

  it('schedules available pickups after removing the last disabled-type alarm', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const reminderAt = new Date('2026-06-09T09:00:00');
    await scheduleWasteReminderNotifications({
      now,
      reminders: [createReminder({ id: 'waste:glass', reminderAt, wasteTypes: ['glass'] })],
      serverSyncPayload: createServerSyncPayload({ notificationSettings: { glass: true } })
    });

    const result = await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil: reminderAt,
      reminders: [createReminder({ id: 'waste:paper', reminderAt })],
      scheduleReason: 'no-pickup-dates',
      serverSyncPayload: createServerSyncPayload({
        notificationSettings: { glass: false, paper: true, organic: true },
        usedTypeKeys: ['glass', 'paper', 'organic']
      })
    });

    expect(result).toEqual({
      localCoverageUntil: { paper: reminderAt },
      status: 'waiting-for-data'
    });
    expect(mockScheduledNotifications.map(({ identifier }) => identifier)).toEqual([
      'scheduled-waste:paper'
    ]);
  });

  it('preserves the original mixed alarm if storing the verified replacement fails', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const reminderAt = new Date('2026-06-09T09:00:00');
    const mixedKey = `waste:${reminderAt.toISOString()}:glass,paper:2026-06-10`;
    const originalId = `scheduled-${mixedKey}`;
    const payload = createServerSyncPayload({
      notificationSettings: { paper: true, glass: true },
      usedTypeKeys: ['paper', 'glass']
    });
    await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil: reminderAt,
      reminders: [createReminder({ id: mixedKey, reminderAt, wasteTypes: ['glass', 'paper'] })],
      serverSyncPayload: payload
    });
    const save = () =>
      scheduleWasteReminderNotifications({
        now,
        reminders: [],
        scheduleReason: 'no-pickup-dates',
        serverSyncPayload: { ...payload, notificationSettings: { paper: true, glass: false } }
      });
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('Storage unavailable'));

    await expect(save()).rejects.toThrow('Storage unavailable');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(originalId);
    await verifyWasteReminderNotificationsFromLocalState({ force: true, now });
    expect(mockScheduledNotifications.map(({ identifier }) => identifier)).toEqual([originalId]);

    await save();
    expect(mockScheduledNotifications.map(({ content }) => content.data.wasteTypes)).toEqual([
      ['paper']
    ]);
  });

  it('saves settings without scheduling when a queued screen save follows an opt-out', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const payload = createServerSyncPayload();
    await scheduleWasteReminderNotifications({
      now,
      reminders: [createReminder()],
      serverSyncPayload: payload
    });
    const clearing = clearWasteReminderLocalNotifications();
    const savedPayload = { ...payload, onDayBefore: false };
    const save = scheduleWasteReminderNotifications({
      hasInAppPermission: async () => false,
      now,
      reminders: [createReminder()],
      serverSyncPayload: savedPayload
    });

    await clearing;
    await expect(save).resolves.toEqual({ status: 'permission-required' });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(await parseStoredReminderState()).toMatchObject({
      scheduledNotificationIds: [],
      serverSyncPayload: { onDayBefore: false }
    });
  });

  it('keeps saved types and coverage consistent when a later mixed replacement cannot be stored', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const firstAt = new Date('2026-06-09T09:00:00');
    const secondAt = new Date('2026-06-10T09:00:00');
    const mixed = (reminderAt: Date, pickupDate: string) =>
      createReminder({
        id: `waste:${reminderAt.toISOString()}:glass,paper:${pickupDate}`,
        pickupDates: [pickupDate],
        reminderAt,
        wasteTypes: ['glass', 'paper']
      });
    const first = mixed(firstAt, '2026-06-10');
    const second = mixed(secondAt, '2026-06-11');
    const payload = createServerSyncPayload({
      notificationSettings: { paper: true, glass: true },
      usedTypeKeys: ['paper', 'glass']
    });
    await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil: secondAt,
      reminders: [first, second],
      serverSyncPayload: payload,
      serverSyncStatus: 'synced'
    });
    const originalId = `scheduled-${first.id}`;
    const cancel = jest.mocked(Notifications.cancelScheduledNotificationAsync);
    const originalCancel = cancel.getMockImplementation()!;
    cancel.mockImplementation(async (id) => {
      if (id === originalId) {
        jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('Storage unavailable'));
      }
      return originalCancel(id);
    });

    try {
      await expect(
        scheduleWasteReminderNotifications({
          now,
          reminders: [],
          scheduleReason: 'no-pickup-dates',
          serverSyncPayload: { ...payload, notificationSettings: { paper: true, glass: false } }
        })
      ).rejects.toThrow('Storage unavailable');
    } finally {
      cancel.mockImplementation(originalCancel);
    }

    const replacementKey = `waste:${firstAt.toISOString()}:paper:2026-06-10`;
    expect(await parseStoredReminderState()).toMatchObject({
      localCoverageUntil: secondAt.toISOString(),
      scheduledNotificationIds: [`scheduled-${second.id}`, `scheduled-${replacementKey}`],
      scheduledReminderKeys: [second.id, replacementKey],
      scheduling: { status: 'waiting-for-data' },
      serverSyncPayload: { notificationSettings: { paper: true, glass: false } },
      serverSyncStatus: 'pending'
    });
    expect(cancel).toHaveBeenCalledWith(originalId);
    expect(cancel).not.toHaveBeenCalledWith(`scheduled-${second.id}`);
    await rescheduleWasteReminderNotificationsFromLocalState({ now });
    expect(mockScheduledNotifications.map(({ content }) => content.data.wasteTypes)).toEqual([
      ['paper'],
      ['paper']
    ]);
  });

  it('withdraws synced coverage if a future native notification has disappeared while data is missing', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const reminderAt = new Date('2026-06-09T09:00:00');
    await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil: reminderAt,
      reminders: [
        createReminder({ id: `waste:${reminderAt.toISOString()}:paper:2026-06-10`, reminderAt })
      ],
      serverSyncPayload: createServerSyncPayload(),
      serverSyncStatus: 'synced'
    });
    mockScheduledNotifications = [];

    await expect(rescheduleWasteReminderNotificationsFromLocalState({ now })).resolves.toEqual({
      status: 'waiting-for-data'
    });

    const state = await parseStoredReminderState();
    expect(state.localCoverageUntil).toBeUndefined();
    expect(state.serverSyncStatus).toBe('pending');
  });

  it.each(['failed', 'no-future-reminders'])(
    'marks a coverage withdrawal pending after a %s replacement',
    async (status) => {
      const now = new Date('2026-06-08T00:00:00');
      const reminderAt = new Date('2026-06-09T09:00:00');
      const payload = createServerSyncPayload({ reminderTime: new Date('2000-01-01T09:00:00') });
      await scheduleWasteReminderNotifications({
        now,
        localCoverageUntil: reminderAt,
        reminders: [
          createReminder({ id: `waste:${reminderAt.toISOString()}:paper:2026-06-10`, reminderAt })
        ],
        serverSyncPayload: payload,
        serverSyncStatus: 'synced'
      });

      await markWasteReminderServerSyncSynced(
        payload,
        payload,
        (
          await parseStoredReminderState()
        ).ownerKey,
        {
          value: reminderAt
        }
      );

      if (status === 'failed') {
        mockScheduledNotifications = [];
        await verifyWasteReminderNotificationsFromLocalState({ force: true, now });
        jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error());
      }

      await rescheduleWasteReminderNotificationsFromLocalState({
        now,
        wasteLocationTypes: [
          {
            wasteType: 'paper',
            pickUpTimes: [{ pickupDate: status === 'failed' ? '2026-06-10' : '2026-06-01' }]
          }
        ]
      });

      const state = await parseStoredReminderState();
      expect(state.localCoverageUntil).toBeUndefined();
      expect(state).toMatchObject({
        scheduling: { status },
        serverSyncStatus: 'pending',
        serverSyncMode: 'coverage-only'
      });
    }
  );

  it('keeps already verified coverage when an unchanged replacement fails', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const reminderAt = new Date('2026-06-09T09:00:00');
    const payload = createServerSyncPayload({ reminderTime: new Date('2000-01-01T09:00:00') });
    const reminder = createReminder({
      id: `waste:${reminderAt.toISOString()}:paper:2026-06-10`,
      reminderAt
    });
    await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil: reminderAt,
      reminders: [reminder],
      serverSyncPayload: payload,
      serverSyncStatus: 'synced'
    });

    await markWasteReminderServerSyncSynced(
      payload,
      payload,
      (
        await parseStoredReminderState()
      ).ownerKey,
      {
        value: reminderAt
      }
    );

    jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error());
    await rescheduleWasteReminderNotificationsFromLocalState({
      now,
      wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] }]
    });

    expect(await parseStoredReminderState()).toMatchObject({
      localCoverageUntil: reminderAt.toISOString(),
      scheduledNotificationIds: [`scheduled-${reminder.id}`],
      scheduling: { status: 'failed' },
      serverSyncStatus: 'synced'
    });
  });

  it('withdraws coverage only for the type whose pending alarm disappeared', async () => {
    const payload = createServerSyncPayload({
      notificationSettings: { paper: true, glass: true, organic: true },
      usedTypeKeys: ['paper', 'glass', 'organic'],
      reminderTime: new Date('2000-01-01T09:00:00')
    });
    const now = new Date('2026-06-08T00:00:00');
    const wasteLocationTypes = [
      { wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] },
      {
        wasteType: 'glass',
        pickUpTimes: [{ pickupDate: '2026-06-11' }, { pickupDate: '2026-06-14' }]
      },
      { wasteType: 'organic', pickUpTimes: [] }
    ];
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: [],
        scheduledReminderKeys: [],
        serverSyncPayload: payload,
        serverSyncStatus: 'synced'
      })
    );
    await rescheduleWasteReminderNotificationsFromLocalState({ now, wasteLocationTypes });

    const verifiedState = await parseStoredReminderState();
    expect(Object.keys(verifiedState.localCoverageUntilByType)).toEqual(['paper', 'glass']);
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({ ...verifiedState, serverSyncStatus: 'synced' })
    );
    mockScheduledNotifications = mockScheduledNotifications.filter(
      ({ content }) => !content.data.reminderKey.endsWith(':glass:2026-06-11')
    );

    await rescheduleWasteReminderNotificationsFromLocalState({ now, wasteLocationTypes });

    expect(await parseStoredReminderState()).toMatchObject({
      localCoverageUntilByType: { paper: verifiedState.localCoverageUntilByType.paper },
      serverSyncStatus: 'pending'
    });
    expect((await parseStoredReminderState()).localCoverageUntilByType).not.toHaveProperty('glass');
  });

  it('reuses a verified mixed replacement across repeated native cancellation failures', async () => {
    const now = new Date('2026-06-08T00:00:00');
    const reminderAt = new Date('2026-06-09T09:00:00');
    const mixedKey = `waste:${reminderAt.toISOString()}:glass,paper:2026-06-10`;
    const originalId = `scheduled-${mixedKey}`;
    const replacementKey = `waste:${reminderAt.toISOString()}:paper:2026-06-10`;
    const payload = createServerSyncPayload({
      notificationSettings: { paper: true, glass: true },
      usedTypeKeys: ['paper', 'glass']
    });
    await scheduleWasteReminderNotifications({
      now,
      hasMoreReminders: true,
      localCoverageUntil: new Date('2026-08-31T09:00:00'),
      reminders: [
        createReminder({
          id: mixedKey,
          reminderAt,
          wasteTypes: ['glass', 'paper'],
          pickupDatesByType: { glass: ['2026-06-10'], paper: ['2026-06-10'] }
        }),
        createReminder({ id: 'later-paper', reminderAt: new Date('2026-08-31T09:00:00') })
      ],
      serverSyncPayload: payload
    });

    const storedBefore = await parseStoredReminderState();
    const cancel = jest.mocked(Notifications.cancelScheduledNotificationAsync);
    const originalCancel = cancel.getMockImplementation()!;
    const save = () =>
      scheduleWasteReminderNotifications({
        now,
        reminders: [],
        scheduleReason: 'no-pickup-dates',
        serverSyncPayload: { ...payload, notificationSettings: { paper: true, glass: false } }
      });

    cancel.mockImplementation(async (id) => {
      if (id === originalId) throw new Error('Cancel failed');
      return originalCancel(id);
    });
    try {
      await save();
      await save();

      expect(
        mockScheduledNotifications.filter(
          ({ content }) => content.data.reminderKey === replacementKey
        )
      ).toHaveLength(1);
      expect(await parseStoredReminderState()).toMatchObject({
        scheduledNotificationIds: [
          'scheduled-later-paper',
          `scheduled-${replacementKey}`,
          ...storedBefore.scheduledCoverageReminderNotificationIds
        ],
        scheduledReminderKeys: ['later-paper', replacementKey]
      });
    } finally {
      cancel.mockImplementation(originalCancel);
    }

    await retryPendingWasteReminderNotificationCancellations();
    expect(mockScheduledNotifications.map(({ identifier }) => identifier)).not.toContain(
      originalId
    );
  });

  it.each(['mapped', 'legacy', 'rejected', 'unconfirmed'])(
    'keeps the enabled reminder when replacing a %s mixed notification',
    async (scenario) => {
      const now = new Date('2026-06-08T00:00:00');
      const reminderAt = new Date('2026-06-09T09:00:00');
      const mixedKey = `waste:${reminderAt.toISOString()}:glass,paper:2026-06-10,2026-06-11`;
      const payload = createServerSyncPayload({
        notificationSettings: { paper: true, glass: true },
        usedTypeKeys: ['paper', 'glass']
      });
      await scheduleWasteReminderNotifications({
        now,
        localCoverageUntil: reminderAt,
        reminders: [
          createReminder({
            id: mixedKey,
            pickupDates: ['2026-06-10', '2026-06-11'],
            pickupDatesByType:
              scenario === 'legacy' ? undefined : { paper: ['2026-06-11'], glass: ['2026-06-10'] },
            reminderAt,
            wasteTypes: ['glass', 'paper']
          })
        ],
        serverSyncPayload: payload
      });

      if (scenario === 'rejected') {
        jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error());
      }
      if (scenario === 'unconfirmed') {
        jest
          .mocked(Notifications.scheduleNotificationAsync)
          .mockResolvedValueOnce('missing-native-id');
      }

      const save = () =>
        scheduleWasteReminderNotifications({
          now,
          reminders: [],
          scheduleReason: 'no-pickup-dates',
          serverSyncPayload: {
            ...payload,
            reminderTime: new Date('2000-01-01T10:00:00'),
            notificationSettings: { paper: true, glass: false }
          }
        });
      await save();

      if (scenario === 'rejected' || scenario === 'unconfirmed') {
        expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(
          `scheduled-${mixedKey}`
        );
        expect((await parseStoredReminderState()).scheduledNotificationIds).toEqual([
          `scheduled-${mixedKey}`
        ]);
        await rescheduleWasteReminderNotificationsFromLocalState({ now });
      }

      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
        `scheduled-${mixedKey}`
      );
      expect(mockScheduledNotifications).toHaveLength(1);
      expect(mockScheduledNotifications[0].content.data).toMatchObject({
        pickupDates: scenario === 'legacy' ? [] : ['2026-06-11'],
        wasteTypes: ['paper']
      });
    }
  );

  it('refreshes the saved settings when maintenance overlaps a save', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: [],
        serverSyncPayload: createServerSyncPayload()
      })
    );
    let finishRegistration!: () => void;
    const pendingRegistration = new Promise<void>((resolve) => {
      finishRegistration = resolve;
    });
    let signalRegistrationStarted!: () => void;
    const registrationStarted = new Promise<void>((resolve) => {
      signalRegistrationStarted = resolve;
    });
    jest
      .mocked(Notifications.scheduleNotificationAsync)
      .mockImplementationOnce(async ({ content }) => {
        signalRegistrationStarted();
        await pendingRegistration;
        const identifier = 'newly-saved';
        mockScheduledNotifications.push({
          content: {
            data: { query_type: 'WasteAddresses', reminderKey: String(content.data?.reminderKey) }
          },
          identifier
        });
        return identifier;
      });

    const save = scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload({ onDayBefore: false })
    });
    await registrationStarted;

    const refresh = rescheduleWasteReminderNotificationsFromLocalState({
      now: new Date('2026-06-08T00:00:00'),
      wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] }]
    });
    await new Promise((resolve) => setImmediate(resolve));
    finishRegistration();
    await Promise.all([save, refresh]);

    const storedState = await parseStoredReminderState();
    expect(storedState.serverSyncPayload.onDayBefore).toBe(false);
    expect(jest.mocked(Notifications.scheduleNotificationAsync).mock.lastCall?.[0].trigger).toEqual(
      expect.objectContaining({ date: new Date('2026-06-10T09:00:00') })
    );
  });

  it('keeps the saved plan while maintenance has pickup data for an older address', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['current-id'],
        serverSyncPayload: createServerSyncPayload()
      })
    );

    await expect(
      rescheduleWasteReminderNotificationsFromLocalState({
        locationData: { city: 'Berlin', street: 'Previous Street', zip: '12345' },
        now: new Date('2026-06-08T00:00:00'),
        wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] }]
      })
    ).resolves.toEqual({ status: 'waiting-for-data' });

    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect((await parseStoredReminderState()).scheduledNotificationIds).toEqual(['current-id']);
  });

  it('cancels previous local waste reminders before scheduling replacements', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1', 'old-2'],
        serverSyncStatus: 'synced'
      })
    );

    await scheduleWasteReminderNotifications({
      localCoverageUntil: new Date('2026-06-09T09:00:00.000+02:00'),
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload(),
      streetName: 'Test Street',
      wasteTypesData: paperWasteTypesData
    });

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old-1');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old-2');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          body: 'Test Street: Am 10.06.2026 wird Papier abgeholt.',
          data: expect.objectContaining({
            pickupDates: ['2026-06-10']
          })
        })
      })
    );

    const storedState = await parseStoredReminderState();

    expect(storedState.scheduledNotificationIds).toEqual(['scheduled-waste:key-1']);
    expect(storedState.scheduledReminderKeys).toEqual(['waste:key-1']);
    expect(storedState.ownerKey).toBeDefined();
    expect(storedState.serverSyncStatus).toBe('pending');
  });

  it('persists failed cancellation ids and retries them with the next replacement', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        serverSyncStatus: 'synced'
      })
    );
    (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockRejectedValueOnce(
      new Error('cancel failed')
    );

    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(
      JSON.parse(
        (await AsyncStorage.getItem(WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY)) || '[]'
      )
    ).toEqual(['old-1']);

    await scheduleWasteReminderNotifications({
      reminders: [createReminder({ id: 'waste:key-2' })],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old-1');
    expect(await AsyncStorage.getItem(WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY)).toBeNull();
  });

  it('retains failed cancellation ids when reminders become inactive', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        serverSyncStatus: 'synced'
      })
    );
    mockScheduledNotifications = [
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:legacy' } },
        identifier: 'legacy-id'
      }
    ];
    (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockRejectedValueOnce(
      new Error('cancel failed')
    );

    await scheduleWasteReminderNotifications({
      reminders: [],
      scheduleReason: 'no-active-types',
      serverSyncPayload: createServerSyncPayload()
    });

    await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(0);
    expect((await parseStoredReminderState()).scheduling.status).toBe('inactive');
    expect(
      JSON.parse(
        (await AsyncStorage.getItem(WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY)) || '[]'
      )
    ).toEqual(['old-1']);
  });

  it('preserves pending cancellation ids when replacement scheduling fails', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY,
      JSON.stringify(['orphan-1'])
    );
    (Notifications.scheduleNotificationAsync as jest.Mock).mockRejectedValueOnce(
      new Error('schedule failed')
    );
    (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockRejectedValueOnce(
      new Error('cancel still failing')
    );

    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(
      JSON.parse(
        (await AsyncStorage.getItem(WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY)) || '[]'
      )
    ).toEqual(['orphan-1']);
  });

  it('serializes concurrent retries of pending notification cancellations', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY,
      JSON.stringify(['orphan-1'])
    );
    let rejectFirstCancellation: (error: Error) => void = () => undefined;
    (Notifications.cancelScheduledNotificationAsync as jest.Mock)
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFirstCancellation = reject;
          })
      )
      .mockResolvedValueOnce(undefined);

    const firstRetry = retryPendingWasteReminderNotificationCancellations();
    const secondRetry = retryPendingWasteReminderNotificationCancellations();
    await new Promise((resolve) => setImmediate(resolve));

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);

    rejectFirstCancellation(new Error('cancel failed'));
    await firstRetry;
    await secondRetry;

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY)).toBeNull();
  });

  it('schedules app-open sync reminders when local reminders do not cover all known pickups', async () => {
    await scheduleWasteReminderNotifications({
      hasMoreReminders: true,
      localCoverageUntil: new Date('2026-08-31T09:00:00.000+02:00'),
      now: new Date('2026-07-01T08:00:00.000+02:00'),
      reminders: [
        createReminder({
          pickupDates: ['2026-08-31'],
          reminderAt: new Date('2026-08-31T09:00:00.000+02:00')
        })
      ],
      serverSyncPayload: createServerSyncPayload(),
      streetName: 'Test Street',
      wasteTypesData: paperWasteTypesData
    });

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
    for (const [request] of jest.mocked(Notifications.scheduleNotificationAsync).mock.calls) {
      expect(request.trigger).toEqual(expect.objectContaining({ channelId: 'default' }));
    }
    expect(Notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        content: expect.objectContaining({
          body: 'Bitte öffne die App, um Abfalltermine und Erinnerungen zu synchronisieren.',
          data: expect.objectContaining({
            query_type: 'WasteAddresses',
            reminderKey: 'waste-sync:one-month-before'
          }),
          title: 'Abfallkalender aktualisieren'
        }),
        trigger: expect.objectContaining({
          date: new Date('2026-07-31T09:00:00.000+02:00')
        })
      })
    );
    expect(Notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        content: expect.objectContaining({
          data: expect.objectContaining({
            reminderKey: 'waste-sync:one-week-before'
          })
        }),
        trigger: expect.objectContaining({
          date: new Date('2026-08-24T09:00:00.000+02:00')
        })
      })
    );

    const storedState = await parseStoredReminderState();

    expect(storedState.scheduledNotificationIds).toEqual([
      'scheduled-waste:key-1',
      'scheduled-waste-sync:one-month-before',
      'scheduled-waste-sync:one-week-before'
    ]);
    expect(storedState.scheduledCoverageReminderNotificationIds).toEqual([
      'scheduled-waste-sync:one-month-before',
      'scheduled-waste-sync:one-week-before'
    ]);
    expect(storedState.scheduledReminderKeys).toEqual(['waste:key-1']);
  });

  it('reads coverage reminder copy from texts', async () => {
    jest.resetModules();
    jest.clearAllMocks();

    const customTexts = {
      wasteCalendar: {
        localReminderCoverageNotificationBody: 'Custom coverage body',
        localReminderCoverageNotificationTitle: 'Custom coverage title',
        localReminderNotificationTitle: 'Custom pickup title'
      }
    };

    jest.doMock('../../src/config', () => ({
      texts: customTexts
    }));

    /* eslint-disable @typescript-eslint/no-var-requires */
    const FreshNotifications = require('expo-notifications');
    const {
      scheduleWasteReminderNotifications: scheduleNotificationsWithMockedTexts
    } = require('../../src/pushNotifications/WasteReminderLocalNotifications');
    /* eslint-enable @typescript-eslint/no-var-requires */

    await scheduleNotificationsWithMockedTexts({
      hasMoreReminders: true,
      localCoverageUntil: new Date('2026-08-31T09:00:00.000+02:00'),
      now: new Date('2026-07-01T08:00:00.000+02:00'),
      reminders: [
        createReminder({
          pickupDates: ['2026-08-31'],
          reminderAt: new Date('2026-08-31T09:00:00.000+02:00')
        })
      ],
      serverSyncPayload: createServerSyncPayload(),
      streetName: 'Test Street',
      wasteTypesData: paperWasteTypesData
    });

    expect(FreshNotifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        content: expect.objectContaining({
          title: 'Custom pickup title'
        })
      })
    );
    expect(FreshNotifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        content: expect.objectContaining({
          body: 'Custom coverage body',
          title: 'Custom coverage title'
        })
      })
    );
  });

  it('clamps the one-month coverage reminder to the previous month when day would overflow', async () => {
    await scheduleWasteReminderNotifications({
      hasMoreReminders: true,
      localCoverageUntil: new Date('2026-03-31T09:00:00.000+02:00'),
      now: new Date('2026-02-01T08:00:00.000+01:00'),
      reminders: [
        createReminder({
          pickupDates: ['2026-03-31'],
          reminderAt: new Date('2026-03-31T09:00:00.000+02:00')
        })
      ],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(Notifications.scheduleNotificationAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        trigger: expect.objectContaining({
          date: new Date('2026-02-28T09:00:00.000+01:00')
        })
      })
    );
  });

  it('does not schedule app-open sync reminders when all known pickups fit locally', async () => {
    await scheduleWasteReminderNotifications({
      hasMoreReminders: false,
      localCoverageUntil: new Date('2026-08-31T09:00:00.000+02:00'),
      now: new Date('2026-07-01T08:00:00.000+02:00'),
      reminders: [
        createReminder({
          pickupDates: ['2026-08-31'],
          reminderAt: new Date('2026-08-31T09:00:00.000+02:00')
        })
      ],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('replaces old app-open sync reminders when local reminders are refreshed on app open', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        localCoverageUntil: '2026-08-31T07:00:00.000Z',
        scheduledCoverageReminderNotificationIds: ['old-month', 'old-week'],
        scheduledNotificationIds: ['old-pickup', 'old-month', 'old-week'],
        scheduledReminderKeys: ['old-key'],
        serverSyncPayload: {
          activeReminderRegistrations: [
            { active: true, leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'paper' }
          ],
          activeTypes: { paper: { active: true, storeId: 12 } },
          locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
          notificationSettings: { paper: true },
          reminderTime: '2000-01-01T08:00:00.000Z',
          usedTypeKeys: ['paper']
        },
        serverSyncStatus: 'synced'
      })
    );

    await rescheduleWasteReminderNotificationsFromLocalState({
      now: new Date('2026-07-01T08:00:00.000+02:00'),
      streetName: 'Test Street',
      wasteLocationTypes: [
        {
          wasteType: 'paper',
          pickUpTimes: Array.from({ length: 60 }, (_, index) => {
            const pickupDate = new Date('2026-08-01T00:00:00.000+02:00');
            pickupDate.setDate(pickupDate.getDate() + index);

            return { pickupDate: pickupDate.toISOString().slice(0, 10) };
          })
        }
      ],
      wasteTypesData: {
        paper: { color: '#000', icon: 'paper', label: 'Papier', selected_color: '#111' }
      }
    });

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old-pickup');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old-month');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('old-week');

    const storedState = await parseStoredReminderState();

    expect(storedState.serverSyncStatus).toBe('pending');
    expect(storedState.scheduledCoverageReminderNotificationIds).toHaveLength(2);
    expect(storedState.scheduledNotificationIds).toContain(
      storedState.scheduledCoverageReminderNotificationIds[0]
    );
  });

  it('stores pending settings and classified health if local scheduling fails', async () => {
    (Notifications.scheduleNotificationAsync as jest.Mock).mockRejectedValueOnce(
      new Error('schedule failed')
    );

    await expect(
      scheduleWasteReminderNotifications({
        localCoverageUntil: new Date('2026-06-09T09:00:00.000+02:00'),
        reminders: [createReminder()],
        serverSyncPayload: createServerSyncPayload(),
        streetName: 'Test Street',
        wasteTypesData: paperWasteTypesData
      })
    ).resolves.toEqual({ errorClass: 'native-schedule-error', status: 'failed' });

    const storedState = await parseStoredReminderState();
    expect(storedState.scheduling).toEqual(
      expect.objectContaining({
        attemptCount: 1,
        errorClass: 'native-schedule-error',
        expectedCount: 1,
        status: 'failed'
      })
    );
    expect(storedState.serverSyncPayload.notificationSettings).toEqual({ paper: true });
  });

  it('keeps previous local reminders when replacement scheduling fails', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1', 'old-2'],
        scheduledReminderKeys: ['old-key'],
        serverSyncStatus: 'synced'
      })
    );
    (Notifications.scheduleNotificationAsync as jest.Mock)
      .mockResolvedValueOnce('new-1')
      .mockRejectedValueOnce(new Error('schedule failed'));

    await expect(
      scheduleWasteReminderNotifications({
        reminders: [
          createReminder(),
          createReminder({
            id: 'waste:key-2',
            pickupDates: ['2026-06-11'],
            reminderAt: new Date('2026-06-10T09:00:00.000+02:00')
          })
        ],
        serverSyncPayload: createServerSyncPayload(),
        streetName: 'Test Street',
        wasteTypesData: paperWasteTypesData
      })
    ).resolves.toEqual({ errorClass: 'native-schedule-error', status: 'failed' });

    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('old-1');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('old-2');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('new-1');

    const storedState = await parseStoredReminderState();

    expect(storedState.scheduledNotificationIds).toEqual(['old-1', 'old-2']);
    expect(storedState.serverSyncStatus).toBe('pending');
    expect(storedState.scheduling.errorClass).toBe('native-schedule-error');
  });

  it('preserves old reminders when native verification finds no new registrations', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        serverSyncStatus: 'synced'
      })
    );
    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([]);

    await expect(
      scheduleWasteReminderNotifications({
        reminders: [createReminder()],
        serverSyncPayload: createServerSyncPayload()
      })
    ).resolves.toEqual({
      errorClass: 'native-verification-mismatch',
      status: 'failed'
    });

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'scheduled-waste:key-1'
    );
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('old-1');
    expect((await parseStoredReminderState()).scheduledNotificationIds).toEqual(['old-1']);
  });

  it('does not cancel old reminders when persisting a verified replacement fails', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        serverSyncStatus: 'synced'
      })
    );
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('storage unavailable'));

    await expect(
      scheduleWasteReminderNotifications({
        reminders: [createReminder()],
        serverSyncPayload: createServerSyncPayload()
      })
    ).resolves.toEqual({ errorClass: 'storage-error', status: 'failed' });

    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('old-1');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'scheduled-waste:key-1'
    );
    const storedState = await parseStoredReminderState();
    expect(storedState.scheduledNotificationIds).toEqual(['old-1']);
    expect(storedState.scheduling.errorClass).toBe('storage-error');
  });

  it('keeps a verified replacement when only cleanup queue persistence fails', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        serverSyncStatus: 'synced'
      })
    );
    (AsyncStorage.removeItem as jest.Mock).mockRejectedValueOnce(
      new Error('cleanup storage unavailable')
    );

    await expect(
      scheduleWasteReminderNotifications({
        reminders: [createReminder()],
        serverSyncPayload: createServerSyncPayload()
      })
    ).resolves.toEqual({ actualCount: 1, expectedCount: 1, status: 'scheduled' });

    expect((await parseStoredReminderState()).scheduledNotificationIds).toEqual([
      'scheduled-waste:key-1'
    ]);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(
      'scheduled-waste:key-1'
    );
  });

  it('persists a classified failure when native availability lookup rejects', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockRejectedValueOnce(
      new Error('permission lookup failed')
    );

    await expect(
      scheduleWasteReminderNotifications({
        reminders: [createReminder()],
        serverSyncPayload: createServerSyncPayload()
      })
    ).resolves.toEqual({ errorClass: 'native-schedule-error', status: 'failed' });

    expect((await parseStoredReminderState()).scheduling.status).toBe('failed');
  });

  it('persists permission-required without scheduling or removing old reminders', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key']
      })
    );
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      status: 'denied'
    });

    await expect(
      scheduleWasteReminderNotifications({
        reminders: [createReminder()],
        serverSyncPayload: createServerSyncPayload()
      })
    ).resolves.toEqual({ status: 'permission-required' });

    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    const storedState = await parseStoredReminderState();
    expect(storedState.scheduledNotificationIds).toEqual(['old-1']);
    expect(storedState.scheduling.status).toBe('permission-required');
  });

  it('reports recovery when scheduling succeeds after permission-required', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      status: 'denied'
    });
    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });
    (reportWasteReminderSchedulingTransition as jest.Mock).mockClear();

    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(reportWasteReminderSchedulingTransition).toHaveBeenCalledWith(
      expect.objectContaining({ schedulingStatus: 'scheduled' })
    );
  });

  it('throttles foreground verification for a recently verified schedule', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        scheduling: {
          actualCount: 1,
          attemptCount: 0,
          expectedCount: 1,
          lastAttemptAt: '2026-07-23T10:00:00.000Z',
          status: 'scheduled'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );

    await expect(
      verifyWasteReminderNotificationsFromLocalState({
        now: new Date('2026-07-23T11:00:00.000Z')
      })
    ).resolves.toEqual({ checked: false, status: 'scheduled' });
    expect(Notifications.getAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  });

  it('persists a failure when foreground availability lookup rejects', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        scheduling: {
          attemptCount: 0,
          expectedCount: 1,
          lastAttemptAt: '2026-07-23T10:00:00.000Z',
          status: 'scheduled'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );
    (Notifications.getPermissionsAsync as jest.Mock).mockRejectedValueOnce(
      new Error('permission lookup failed')
    );

    await expect(verifyWasteReminderNotificationsFromLocalState()).resolves.toEqual({
      checked: true,
      errorClass: 'native-verification-error',
      status: 'failed'
    });
    expect((await parseStoredReminderState()).scheduling.status).toBe('failed');
  });

  it('cleans up native-only reminders while keeping a verified schedule', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        scheduling: {
          attemptCount: 0,
          expectedCount: 1,
          lastAttemptAt: '2026-07-23T01:00:00.000Z',
          status: 'scheduled'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );
    mockScheduledNotifications = [
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'old-key' } },
        identifier: 'old-1'
      },
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'old-key' } },
        identifier: 'duplicate-id'
      }
    ];

    await expect(
      verifyWasteReminderNotificationsFromLocalState({
        now: new Date('2026-07-23T10:00:00.000Z')
      })
    ).resolves.toEqual({ checked: true, status: 'scheduled' });
    await expect(getScheduledWasteReminderNotificationCount()).resolves.toBe(1);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect((await parseStoredReminderState()).scheduling.actualCount).toBe(1);
  });

  it('removes orphaned reminders when an expected reminder is already missing', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1', 'old-2'],
        scheduledReminderKeys: ['old-key'],
        scheduling: {
          attemptCount: 0,
          expectedCount: 2,
          lastAttemptAt: '2026-07-23T01:00:00.000Z',
          status: 'scheduled'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );

    mockScheduledNotifications = [
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'old-key' } },
        identifier: 'old-1'
      },
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'orphaned-key' } },
        identifier: 'orphan'
      }
    ];

    await expect(
      verifyWasteReminderNotificationsFromLocalState({
        now: new Date('2026-07-23T10:00:00.000Z')
      })
    ).resolves.toEqual({
      checked: true,
      errorClass: 'native-verification-mismatch',
      status: 'failed'
    });
    expect((await parseStoredReminderState()).scheduling.attemptCount).toBe(1);
    expect(mockScheduledNotifications.map(({ identifier }) => identifier)).toEqual(['old-1']);
  });

  it('keeps opt-out cleared when verification and maintenance overlap it', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['active-id'],
        scheduling: {
          attemptCount: 0,
          expectedCount: 1,
          lastAttemptAt: '2026-06-07T10:00:00.000Z',
          status: 'scheduled'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );
    mockScheduledNotifications = [
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:active' } },
        identifier: 'active-id'
      },
      {
        content: { data: { query_type: 'WasteAddresses', reminderKey: 'waste:legacy' } },
        identifier: 'orphan'
      }
    ];
    let finishCancellation!: () => void;
    const pendingCancellation = new Promise<void>((resolve) => {
      finishCancellation = resolve;
    });
    let signalCancellationStarted!: () => void;
    const cancellationStarted = new Promise<void>((resolve) => {
      signalCancellationStarted = resolve;
    });
    jest.mocked(Notifications.cancelScheduledNotificationAsync).mockImplementationOnce(async () => {
      signalCancellationStarted();
      await pendingCancellation;
      mockScheduledNotifications = mockScheduledNotifications.filter(
        ({ identifier }) => identifier !== 'orphan'
      );
    });

    const verify = verifyWasteReminderNotificationsFromLocalState({ force: true });
    await cancellationStarted;
    const optOut = clearWasteReminderLocalNotifications();
    const refresh = rescheduleWasteReminderNotificationsFromLocalState({
      hasInAppPermission: async () => false,
      now: new Date('2026-06-08T00:00:00'),
      wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-06-10' }] }]
    });
    await new Promise((resolve) => setImmediate(resolve));
    finishCancellation();
    await Promise.all([verify, optOut, refresh]);

    expect(mockScheduledNotifications).toEqual([]);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect((await parseStoredReminderState()).scheduledNotificationIds).toEqual([]);
  });

  it('detects foreground permission denial before the verification throttle', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        scheduling: {
          attemptCount: 0,
          expectedCount: 1,
          lastAttemptAt: '2026-07-23T10:00:00.000Z',
          status: 'scheduled'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      status: 'denied'
    });

    await expect(
      verifyWasteReminderNotificationsFromLocalState({
        now: new Date('2026-07-23T11:00:00.000Z')
      })
    ).resolves.toEqual({ checked: true, status: 'permission-required' });
    expect(Notifications.getAllScheduledNotificationsAsync).not.toHaveBeenCalled();
    expect((await parseStoredReminderState()).scheduling.status).toBe('permission-required');
  });

  it.each([
    ['verification', 'permission', 'permission-required'],
    ['verification', 'channel', 'failed'],
    ['waiting-for-data', 'permission', 'waiting-for-data'],
    ['waiting-for-data', 'channel', 'waiting-for-data']
  ])('withdraws Android coverage during %s when %s is blocked', async (path, blocked, status) => {
    const now = new Date('2026-06-08T09:00:00.000+02:00');
    const localCoverageUntil = new Date('2026-06-09T09:00:00.000+02:00');
    await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil,
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    const storedState = await parseStoredReminderState();
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        ...storedState,
        localCoverageUntil: path === 'verification' ? localCoverageUntil.toISOString() : undefined,
        localCoverageUntilByType:
          path === 'waiting-for-data' ? { paper: localCoverageUntil.toISOString() } : undefined,
        serverSyncStatus: 'synced'
      })
    );

    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      if (blocked === 'permission') {
        jest.mocked(Notifications.getPermissionsAsync).mockResolvedValueOnce({
          granted: false,
          status: 'denied',
          canAskAgain: false,
          expires: 'never'
        } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
      } else {
        (Notifications.getNotificationChannelAsync as jest.Mock).mockResolvedValueOnce({
          importance: Notifications.AndroidImportance.NONE
        });
      }

      const result =
        path === 'verification'
          ? await verifyWasteReminderNotificationsFromLocalState({ now })
          : await rescheduleWasteReminderNotificationsFromLocalState({ now });

      expect(result).toMatchObject({ status });
      expect(await parseStoredReminderState()).toMatchObject({
        scheduledNotificationIds: storedState.scheduledNotificationIds,
        scheduling: { status },
        serverSyncMode: 'coverage-only',
        serverSyncStatus: 'pending'
      });
      const reconciledState = await parseStoredReminderState();
      expect(reconciledState).not.toHaveProperty('localCoverageUntil');
      expect(reconciledState).not.toHaveProperty('localCoverageUntilByType');
      expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    } finally {
      platform.restore();
    }
  });

  it('keeps waiting Android coverage when channel availability cannot be read', async () => {
    const now = new Date('2026-06-08T09:00:00.000+02:00');
    const localCoverageUntil = new Date('2026-06-09T09:00:00.000+02:00');
    await scheduleWasteReminderNotifications({
      now,
      localCoverageUntil,
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    const storedState = await parseStoredReminderState();
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({ ...storedState, serverSyncStatus: 'synced' })
    );

    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      jest.mocked(Notifications.getNotificationChannelAsync).mockRejectedValueOnce(new Error());

      await rescheduleWasteReminderNotificationsFromLocalState({ now });

      expect(await parseStoredReminderState()).toMatchObject({
        localCoverageUntil: localCoverageUntil.toISOString(),
        scheduledNotificationIds: storedState.scheduledNotificationIds,
        scheduling: { status: 'waiting-for-data' },
        serverSyncStatus: 'synced'
      });
    } finally {
      platform.restore();
    }
  });

  it('stores updated server sync payload when marking sync as complete', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: [],
        scheduledReminderKeys: [],
        serverSyncPayload: {
          activeReminderRegistrations: [
            { active: true, leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'paper' }
          ],
          activeTypes: {},
          notificationSettings: { paper: true },
          reminderTime: '2000-01-01T08:00:00.000Z',
          usedTypeKeys: ['paper']
        },
        serverSyncStatus: 'pending'
      })
    );

    const { serverSyncPayload } = await parseStoredReminderState();
    await markWasteReminderServerSyncSynced(
      {
        activeReminderRegistrations: [
          {
            active: true,
            leadDays: 1,
            slotId: 'first',
            storeId: 789,
            time: '09:00',
            typeKey: 'paper'
          }
        ],
        activeTypes: { paper: { active: true, storeId: 789 } },
        notificationSettings: { paper: true },
        reminderTime: '2000-01-01T08:00:00.000Z',
        usedTypeKeys: ['paper']
      },
      serverSyncPayload,
      undefined
    );

    const storedState = await parseStoredReminderState();

    expect(storedState.serverSyncStatus).toBe('synced');
    expect(storedState.serverSyncPayload.activeReminderRegistrations[0].storeId).toBe(789);
  });

  it('ignores a server sync response for an older saved plan', async () => {
    const originalPayload = createServerSyncPayload();
    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload({ onDayBefore: false })
    });
    const ownerKey = (await parseStoredReminderState()).ownerKey;

    await markWasteReminderServerSyncSynced(originalPayload, originalPayload, ownerKey);

    const storedState = await parseStoredReminderState();
    expect(storedState.serverSyncPayload.onDayBefore).toBe(false);
    expect(storedState.serverSyncStatus).toBe('pending');
  });

  it('does not acknowledge stale server coverage for the same reminder settings', async () => {
    const payload = createServerSyncPayload();
    const localCoverageUntil = new Date('2026-06-09T09:00:00');
    await scheduleWasteReminderNotifications({
      localCoverageUntil,
      reminders: [createReminder()],
      serverSyncPayload: payload
    });
    const ownerKey = (await parseStoredReminderState()).ownerKey;

    await markWasteReminderServerSyncSynced(payload, payload, ownerKey, { value: undefined });

    expect((await parseStoredReminderState()).serverSyncStatus).toBe('pending');
  });

  it('ignores corrupt persisted local reminder state', async () => {
    await AsyncStorage.setItem(WASTE_REMINDER_LOCAL_STORAGE_KEY, '{broken json');

    await expect(readWasteReminderLocalState()).resolves.toBeUndefined();
    expect(await AsyncStorage.getItem(WASTE_REMINDER_LOCAL_STORAGE_KEY)).toBeNull();
  });

  it('migrates reminder state without cancelling notifications when the owner changes', async () => {
    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('different-push-token');

    await expect(migrateWasteReminderLocalStateToCurrentOwner()).resolves.toBe('migrated');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(WASTE_REMINDER_LOCAL_STORAGE_KEY)).not.toBeNull();
  });

  it('keeps new reminders when owner migration overlaps a settings save', async () => {
    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    let finishOwnerLookup!: (token: string) => void;
    jest.mocked(SecureStore.getItemAsync).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOwnerLookup = resolve;
        })
    );
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('rotated-push-token');

    const migrate = migrateWasteReminderLocalStateToCurrentOwner();
    await new Promise((resolve) => setImmediate(resolve));
    const save = scheduleWasteReminderNotifications({
      reminders: [createReminder({ id: 'waste:new-plan' })],
      serverSyncPayload: createServerSyncPayload({ onDayBefore: false })
    });
    await new Promise((resolve) => setImmediate(resolve));
    finishOwnerLookup('rotated-push-token');
    await Promise.all([migrate, save]);
    await verifyWasteReminderNotificationsFromLocalState({ force: true });

    expect((await parseStoredReminderState()).serverSyncPayload.onDayBefore).toBe(false);
    expect(mockScheduledNotifications.map(({ identifier }) => identifier)).toEqual([
      'scheduled-waste:new-plan'
    ]);
  });

  it('preserves cancellation debt and scrubs token-bound store ids during migration', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        localCoverageUntil: '2026-08-31T00:00:00.000Z',
        ownerKey: 'push:old-owner',
        scheduledCoverageReminderNotificationIds: ['coverage-1'],
        scheduledNotificationIds: ['old-1'],
        scheduledReminderKeys: ['old-key'],
        scheduling: {
          actualCount: 0,
          attemptCount: 3,
          errorClass: 'native-verification-mismatch',
          expectedCount: 2,
          lastAttemptAt: '2026-07-23T10:00:00.000Z',
          nextRetryAt: '2026-07-23T10:05:00.000Z',
          reason: 'has-reminders',
          status: 'failed'
        },
        serverSyncPayload: createServerSyncPayload({
          activeReminderRegistrations: [
            {
              active: true,
              leadDays: 1,
              slotId: 'first',
              storeId: 45,
              time: '09:00',
              typeKey: 'paper'
            },
            {
              active: false,
              leadDays: 2,
              slotId: 'second',
              storeId: 46,
              time: '18:00',
              typeKey: 'organic'
            }
          ],
          activeTypes: {
            organic: { active: false, storeId: 23 },
            paper: { active: true, storeId: 12 }
          }
        }),
        serverSyncStatus: 'synced'
      })
    );
    await AsyncStorage.setItem(
      WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY,
      JSON.stringify(['debt-1'])
    );
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('different-push-token');

    await expect(migrateWasteReminderLocalStateToCurrentOwner()).resolves.toBe('migrated');
    const state = await parseStoredReminderState();
    expect(state.serverSyncStatus).toBe('pending');
    expect(state.serverSyncPayload.activeTypes).toEqual({
      organic: { active: false },
      paper: { active: true }
    });
    expect(state.serverSyncPayload.activeReminderRegistrations).toEqual([
      {
        active: true,
        leadDays: 1,
        slotId: 'first',
        time: '09:00',
        typeKey: 'paper'
      },
      {
        active: false,
        leadDays: 2,
        slotId: 'second',
        time: '18:00',
        typeKey: 'organic'
      }
    ]);
    expect(state.serverSyncPayload.locationData).toEqual({
      city: 'Berlin',
      street: 'Test Street',
      zip: '12345'
    });
    expect(state.serverSyncPayload.notificationSettings).toEqual({ paper: true });
    expect(state.serverSyncPayload.onDayBefore).toBe(true);
    expect(state.serverSyncPayload.reminderTime).toBe('2000-01-01T08:00:00.000Z');
    expect(state.serverSyncPayload.usedTypeKeys).toEqual(['paper']);
    expect(state.localCoverageUntil).toBe('2026-08-31T00:00:00.000Z');
    expect(state.scheduledCoverageReminderNotificationIds).toEqual(['coverage-1']);
    expect(state.scheduledNotificationIds).toEqual(['old-1']);
    expect(state.scheduledReminderKeys).toEqual(['old-key']);
    expect(state.scheduling).toEqual({
      actualCount: 0,
      attemptCount: 3,
      errorClass: 'native-verification-mismatch',
      expectedCount: 2,
      lastAttemptAt: '2026-07-23T10:00:00.000Z',
      nextRetryAt: '2026-07-23T10:05:00.000Z',
      reason: 'has-reminders',
      status: 'failed'
    });
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(
      JSON.parse(
        (await AsyncStorage.getItem(WASTE_REMINDER_PENDING_CANCELLATION_STORAGE_KEY)) || '[]'
      )
    ).toEqual(['debt-1']);

    const writeCountAfterMigration = (AsyncStorage.setItem as jest.Mock).mock.calls.length;
    await expect(migrateWasteReminderLocalStateToCurrentOwner()).resolves.toBe('unchanged');
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(writeCountAfterMigration);
    expect(reportWasteReminderOwnerMigration).toHaveBeenLastCalledWith('unchanged');
  });

  it('reports unchanged without writing when no local reminder state exists', async () => {
    await expect(migrateWasteReminderLocalStateToCurrentOwner()).resolves.toBe('unchanged');

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(reportWasteReminderOwnerMigration).toHaveBeenCalledWith('unchanged');
  });

  it('logs only aggregate local-state and notification inventory fields', async () => {
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => undefined);

    await storeWasteReminderSettingsWithoutScheduling(
      createServerSyncPayload({
        activeReminderRegistrations: [
          {
            active: true,
            leadDays: 1,
            slotId: 'private-slot',
            storeId: 45,
            time: '09:00',
            typeKey: 'private-waste-type'
          }
        ],
        locationData: {
          city: 'private-city',
          street: 'private-street',
          zip: 'private-zip'
        }
      })
    );

    const serializedLogs = JSON.stringify(infoSpy.mock.calls);
    [
      'private-city',
      'private-street',
      'private-zip',
      'private-waste-type',
      'private-slot',
      'access-token',
      'storeId',
      'notificationId'
    ].forEach((forbiddenValue) => expect(serializedLogs).not.toContain(forbiddenValue));
    expect(serializedLogs).toContain('activeRegistrationCount');
    expect(serializedLogs).toContain('scheduledCount');
    infoSpy.mockRestore();
  });

  it('does not report the same scheduling failure state more than once', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: [],
        scheduledReminderKeys: [],
        scheduling: {
          attemptCount: 1,
          errorClass: 'native-schedule-error',
          expectedCount: 1,
          lastAttemptAt: '2026-07-23T10:00:00.000Z',
          status: 'failed'
        },
        serverSyncPayload: createServerSyncPayload()
      })
    );
    (Notifications.scheduleNotificationAsync as jest.Mock).mockRejectedValue(
      new Error('schedule failed')
    );

    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    expect(reportWasteReminderSchedulingTransition).not.toHaveBeenCalled();
  });

  it('keeps local waste reminder state when the current push token is temporarily unavailable', async () => {
    await scheduleWasteReminderNotifications({
      reminders: [createReminder()],
      serverSyncPayload: createServerSyncPayload()
    });

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(undefined);

    const before = await AsyncStorage.getItem(WASTE_REMINDER_LOCAL_STORAGE_KEY);
    await expect(migrateWasteReminderLocalStateToCurrentOwner()).resolves.toBe('deferred-no-token');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(WASTE_REMINDER_LOCAL_STORAGE_KEY)).toBe(before);
  });

  it('keeps anonymous reminder configuration when a push token becomes available later', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: [],
        scheduledReminderKeys: [],
        serverSyncPayload: createServerSyncPayload({
          activeReminderRegistrations: [
            {
              active: true,
              leadDays: 1,
              slotId: 'first',
              storeId: 45,
              time: '09:00',
              typeKey: 'paper'
            }
          ]
        }),
        serverSyncStatus: 'pending'
      })
    );
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('new-push-token');

    await expect(migrateWasteReminderLocalStateToCurrentOwner()).resolves.toBe('migrated');

    const storedState = await parseStoredReminderState();

    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(storedState.serverSyncPayload.activeTypes.paper).toEqual({ active: true });
    expect(storedState.serverSyncPayload.activeReminderRegistrations[0]).not.toHaveProperty(
      'storeId'
    );
    expect(storedState.ownerKey).not.toBe('anonymous');
  });

  it('clears locally scheduled waste reminders and keeps reminder configuration on push opt-out', async () => {
    const serverSyncPayload = createServerSyncPayload({
      activeReminderRegistrations: [
        {
          active: true,
          leadDays: 2,
          slotId: 'first',
          time: '11:30',
          typeKey: 'paper'
        }
      ]
    });

    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['stored-pickup', 'stored-coverage'],
        scheduledReminderKeys: ['waste:key-1'],
        serverSyncPayload,
        serverSyncStatus: 'synced'
      })
    );
    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
      {
        content: {
          data: {
            query_type: 'WasteAddresses',
            reminderKey: 'orphaned-waste:key-2'
          }
        },
        identifier: 'orphaned-waste'
      },
      {
        content: {
          data: {
            query_type: 'Other'
          }
        },
        identifier: 'other-notification'
      }
    ]);

    await clearWasteReminderLocalNotifications();

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('stored-pickup');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('stored-coverage');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('orphaned-waste');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(
      'other-notification'
    );

    const storedState = await parseStoredReminderState();

    expect(storedState.scheduledNotificationIds).toEqual([]);
    expect(storedState.scheduledReminderKeys).toEqual([]);
    expect(storedState.scheduledCoverageReminderNotificationIds).toEqual([]);
    expect(storedState.serverSyncPayload).toEqual({
      ...serverSyncPayload,
      reminderTime: serverSyncPayload.reminderTime.toISOString()
    });
    expect(storedState.serverSyncStatus).toBe('synced');
  });

  it('stores reminder configuration without scheduled notification ids while global push is disabled', async () => {
    await AsyncStorage.setItem(
      WASTE_REMINDER_LOCAL_STORAGE_KEY,
      JSON.stringify({
        scheduledNotificationIds: ['stored-pickup'],
        scheduledReminderKeys: ['waste:key-1'],
        serverSyncPayload: createServerSyncPayload({ notificationSettings: { paper: false } }),
        serverSyncStatus: 'synced'
      })
    );

    const serverSyncPayload = createServerSyncPayload({
      activeReminderRegistrations: [
        {
          active: true,
          leadDays: 2,
          slotId: 'first',
          time: '11:30',
          typeKey: 'paper'
        }
      ]
    });

    await storeWasteReminderSettingsWithoutScheduling(serverSyncPayload);

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('stored-pickup');

    const storedState = await parseStoredReminderState();

    expect(storedState.scheduledNotificationIds).toEqual([]);
    expect(storedState.scheduledReminderKeys).toEqual([]);
    expect(storedState.scheduledCoverageReminderNotificationIds).toEqual([]);
    expect(storedState.serverSyncPayload).toEqual({
      ...serverSyncPayload,
      reminderTime: serverSyncPayload.reminderTime.toISOString()
    });
    expect(storedState.serverSyncStatus).toBe('pending');
  });
});
