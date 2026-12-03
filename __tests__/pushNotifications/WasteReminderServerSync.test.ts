import * as SecureStore from 'expo-secure-store';

import {
  getReminderSettings,
  syncWasteReminderSettingsWithServer,
  updateWasteReminderSettings,
  withCurrentWasteReminderServerSync
} from '../../src/pushNotifications/WasteReminder';
import { getPushTokenFromStorage } from '../../src/pushNotifications/TokenHandling';
import { ensurePushNotificationToken } from '../../src/pushNotifications/PermissionHandling';
import {
  getWasteReminderOwnerKey,
  markWasteReminderServerSyncSynced,
  preserveWasteReminderStoreIds,
  readWasteReminderLocalState,
  readWasteReminderPendingServerDeletions,
  WasteReminderServerSyncPayload,
  writeWasteReminderLocalState,
  writeWasteReminderPendingServerDeletions
} from '../../src/pushNotifications/WasteReminderLocalStorage';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => 'access-token')
}));

jest.mock('../../src/config', () => ({
  device: { platform: 'ios' },
  secrets: {
    prignitz: {
      serverUrl: 'https://example.test'
    },
    'smart-village-app': {
      serverUrl: 'https://example.test'
    },
    staging: {
      serverUrl: 'https://example.test'
    }
  },
  staticRestSuffix: {
    wasteReminderDelete: '/notification/wastes/',
    wasteReminderRegister: '/notification/wastes.json'
  },
  texts: {
    errors: { noData: 'No data' },
    weather: { noData: 'No data' }
  }
}));

jest.mock('../../src/pushNotifications/TokenHandling', () => ({
  PushNotificationStorageKeys: { ACCESS_TOKEN: 'ACCESS_TOKEN' },
  getPushTokenFromStorage: jest.fn(async () => 'push-token'),
  serverConnectionAlert: jest.fn()
}));

jest.mock('../../src/pushNotifications/PermissionHandling', () => ({
  enqueuePushOperation: (operation: () => Promise<unknown>) => operation(),
  ensurePushNotificationToken: jest.fn(async () => undefined),
  getInAppPermission: jest.fn(async () => true)
}));

describe('registration receipts after a newer local save', () => {
  const ownerKey = 'anonymous';
  const makePayload = (active: boolean, flexible: boolean): WasteReminderServerSyncPayload => ({
    ...(flexible
      ? {
          activeReminderRegistrations: [
            {
              active,
              leadDays: 0,
              slotId: 'morning',
              time: '08:00',
              typeKey: 'paper'
            }
          ]
        }
      : {}),
    activeTypes: { paper: { active } },
    locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
    notificationSettings: { paper: active },
    reminderTime: '2000-01-01T08:00:00.000Z',
    usedTypeKeys: ['paper']
  });
  const save = (serverSyncPayload: WasteReminderServerSyncPayload) =>
    writeWasteReminderLocalState({
      ownerKey,
      scheduledNotificationIds: [],
      scheduledReminderKeys: [],
      serverSyncPayload,
      serverSyncStatus: 'pending'
    });

  it('updates current fallback coverage while an unrelated deletion needs another retry', async () => {
    const active = makePayload(true, false);
    await save(active);
    const currentOwner = await getWasteReminderOwnerKey();
    await writeWasteReminderPendingServerDeletions(currentOwner, [999]);
    const fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 123 }) });
    globalThis.fetch = fetch;

    await withCurrentWasteReminderServerSync({ payload: active, ownerKey }, (mode, payload) =>
      syncWasteReminderSettingsWithServer(payload, undefined, mode)
    );

    expect(fetch.mock.calls.map(([, request]) => request.method)).toEqual(['DELETE', 'POST']);
    expect(await readWasteReminderPendingServerDeletions(currentOwner)).toEqual([999]);
    await writeWasteReminderPendingServerDeletions(currentOwner, []);
  });

  it('uses the committed legacy ID when stale screen state disables the reminder', async () => {
    const previous = {
      ...makePayload(true, false),
      activeTypes: { paper: { active: true, storeId: 123 } }
    };
    const disabled = { ...makePayload(false, false), activeTypes: { paper: { active: true } } };
    await save(preserveWasteReminderStoreIds(disabled, previous));
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 });

    await withCurrentWasteReminderServerSync({ payload: disabled, ownerKey }, (mode, payload) =>
      syncWasteReminderSettingsWithServer(payload, undefined, mode)
    );

    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://example.test/notification/wastes/123.json?token=push-token',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('keeps the active legacy ID after a failed POST so a later save can delete it', async () => {
    const active = {
      ...makePayload(true, false),
      activeTypes: { paper: { active: true, storeId: 123 } }
    };
    await save(active);
    const fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ id: 999 }) })
      .mockResolvedValueOnce({ ok: true, status: 204 });
    globalThis.fetch = fetch;

    await withCurrentWasteReminderServerSync({ payload: active, ownerKey }, (mode, payload) =>
      syncWasteReminderSettingsWithServer(payload, undefined, mode)
    );

    const state = await readWasteReminderLocalState();
    expect(state).toMatchObject({ serverSyncPayload: active, serverSyncStatus: 'pending' });
    const disabled = makePayload(false, false);
    await save(preserveWasteReminderStoreIds(disabled, state?.serverSyncPayload));
    await withCurrentWasteReminderServerSync({ payload: disabled, ownerKey }, (mode, payload) =>
      syncWasteReminderSettingsWithServer(payload, undefined, mode)
    );
    expect(fetch).toHaveBeenLastCalledWith(
      'https://example.test/notification/wastes/123.json?token=push-token',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it.each([false, true])(
    'drops a failed deletion after the same ID is re-enabled (flexible %p)',
    async (flexible) => {
      const active = makePayload(true, flexible);
      await save(active);
      const currentOwner = await getWasteReminderOwnerKey();
      await writeWasteReminderPendingServerDeletions(currentOwner, ['123', 999]);
      const fetch = jest
        .fn()
        .mockImplementation(async (_url, request) =>
          request.method === 'POST'
            ? { ok: true, json: async () => ({ id: 123 }) }
            : { ok: false, status: 503 }
        );
      globalThis.fetch = fetch;

      await withCurrentWasteReminderServerSync(
        { payload: active, ownerKey },
        async (mode, payload) => {
          const result = await syncWasteReminderSettingsWithServer(payload, undefined, mode);
          await markWasteReminderServerSyncSynced(result.serverSyncPayload, payload, ownerKey);
          return result;
        }
      );

      expect(await readWasteReminderPendingServerDeletions(currentOwner)).toEqual([999]);
      const state = await readWasteReminderLocalState();
      fetch.mockResolvedValue({ ok: true, status: 204 });
      fetch.mockClear();
      const sync = jest.fn();
      await withCurrentWasteReminderServerSync(
        { payload: state!.serverSyncPayload!, ownerKey },
        sync
      );
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([
        'https://example.test/notification/wastes/999.json?token=push-token'
      ]);
      expect(sync).not.toHaveBeenCalled();
    }
  );

  it.each([false, true])(
    'keeps a successful registration ID when newer coverage supersedes its POST (flexible %p)',
    async (flexible) => {
      const active = makePayload(true, flexible);
      await save(active);

      let finishPost!: (response: unknown) => void;
      let postStarted!: () => void;
      const started = new Promise<void>((resolve) => {
        postStarted = resolve;
      });
      const fetch = jest
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finishPost = resolve;
              postStarted();
            })
        )
        .mockResolvedValueOnce({ ok: false, status: 503 })
        .mockResolvedValueOnce({ ok: true, status: 204 });
      globalThis.fetch = fetch;

      const syncing = withCurrentWasteReminderServerSync(
        { payload: active, ownerKey },
        async (mode, payload) => {
          const result = await syncWasteReminderSettingsWithServer(payload, undefined, mode);
          await markWasteReminderServerSyncSynced(result.serverSyncPayload, payload, ownerKey, {
            value: undefined
          });
          return result;
        }
      );
      await Promise.race([
        started,
        syncing.then(() => {
          if (!finishPost) throw new Error('The initial POST was skipped');
        })
      ]);
      const coverage = new Date('2026-07-01T08:00:00Z');
      const priorState = (await readWasteReminderLocalState())!;
      await writeWasteReminderLocalState({
        ...priorState,
        localCoverageUntil: coverage.toISOString(),
        scheduledNotificationIds: ['new-native-alarm'],
        serverSyncMode: 'coverage-only'
      });
      finishPost({ ok: true, json: async () => ({ id: 123 }) });
      await syncing;

      const state = await readWasteReminderLocalState();
      expect(state).toMatchObject({
        localCoverageUntil: coverage.toISOString(),
        scheduledNotificationIds: ['new-native-alarm'],
        serverSyncMode: 'coverage-only',
        serverSyncStatus: 'pending',
        serverSyncPayload: flexible
          ? { activeReminderRegistrations: [{ storeId: 123, active: true }] }
          : { activeTypes: { paper: { storeId: 123, active: true } } }
      });
      expect(
        await readWasteReminderPendingServerDeletions(await getWasteReminderOwnerKey())
      ).toEqual([]);
      await withCurrentWasteReminderServerSync(
        { payload: active, ownerKey, coverage },
        (mode, payload) => syncWasteReminderSettingsWithServer(payload, coverage, mode)
      );

      const disabled = makePayload(false, flexible);
      await save(
        preserveWasteReminderStoreIds(
          disabled,
          (
            await readWasteReminderLocalState()
          )?.serverSyncPayload
        )
      );
      await withCurrentWasteReminderServerSync({ payload: disabled, ownerKey }, (mode, payload) =>
        syncWasteReminderSettingsWithServer(payload, undefined, mode)
      );
      expect(fetch.mock.calls.map(([, request]) => request.method)).toEqual([
        'POST',
        'POST',
        'DELETE'
      ]);
      expect(fetch).toHaveBeenLastCalledWith(
        'https://example.test/notification/wastes/123.json?token=push-token',
        expect.objectContaining({ method: 'DELETE' })
      );
    }
  );

  it.each([false, true])(
    'removes a newly created registration after disabling it (flexible %p)',
    async (flexible) => {
      const enabled = makePayload(true, flexible);
      const disabled = makePayload(false, flexible);
      await save(enabled);

      let finishPost!: (response: unknown) => void;
      let postStarted!: () => void;
      const started = new Promise<void>((resolve) => {
        postStarted = resolve;
      });
      const deleteResponse = { ok: true, status: 204 };
      const fetch = jest
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finishPost = resolve;
              postStarted();
            })
        )
        .mockResolvedValueOnce({ ok: false, status: 503 })
        .mockResolvedValueOnce(deleteResponse);
      globalThis.fetch = fetch;

      const syncing = withCurrentWasteReminderServerSync({ payload: enabled, ownerKey }, (mode) =>
        syncWasteReminderSettingsWithServer(enabled, undefined, mode)
      );
      await Promise.race([
        started,
        syncing.then(() => {
          if (!finishPost) throw new Error('The initial POST was skipped');
        })
      ]);
      await save(disabled);
      finishPost({ ok: true, json: async () => ({ id: 123 }) });
      await syncing;

      const currentOwner = await getWasteReminderOwnerKey();
      expect(await readWasteReminderPendingServerDeletions(currentOwner)).toEqual([123]);
      await withCurrentWasteReminderServerSync({ payload: disabled, ownerKey }, (mode) =>
        syncWasteReminderSettingsWithServer(disabled, undefined, mode)
      );
      expect(fetch.mock.calls.map(([url, request]) => [String(url), request.method])).toEqual([
        ['https://example.test/notification/wastes.json', 'POST'],
        ['https://example.test/notification/wastes/123.json?token=push-token', 'DELETE'],
        ['https://example.test/notification/wastes/123.json?token=push-token', 'DELETE']
      ]);
      expect(await readWasteReminderPendingServerDeletions(currentOwner)).toEqual([]);
    }
  );
});

describe('updateWasteReminderSettings server sync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.fetch = jest.fn(async () => ({
      json: async () => ({ id: 123 }),
      ok: true,
      status: 201
    })) as jest.Mock;
  });

  it('sends local coverage when provided', async () => {
    await updateWasteReminderSettings({
      isActive: true,
      localCoverageUntil: new Date('2026-10-15T09:00:00.000+02:00'),
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      onDayBefore: true,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      typeKey: 'paper'
    });

    const requestBody = JSON.parse((globalThis.fetch as jest.Mock).mock.calls[0][1].body);

    expect(requestBody.waste_registration.local_coverage_until).toBe('2026-10-15T07:00:00.000Z');
  });

  it('does not include reminder payload fields in internal server logs', async () => {
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => undefined);

    await updateWasteReminderSettings({
      isActive: true,
      localCoverageUntil: new Date('2026-10-15T09:00:00.000+02:00'),
      locationData: { city: 'private-city', street: 'private-street', zip: 'private-zip' },
      onDayBefore: true,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      typeKey: 'private-waste-type'
    });

    const serializedLogs = JSON.stringify(infoSpy.mock.calls);
    [
      'private-city',
      'private-street',
      'private-zip',
      'private-waste-type',
      'push-token',
      '2026-10-15'
    ].forEach((forbiddenValue) => expect(serializedLogs).not.toContain(forbiddenValue));
    expect(serializedLogs).toContain('"outcome":"started"');
    infoSpy.mockRestore();
  });

  it('keeps the old payload shape when local coverage is not provided', async () => {
    await updateWasteReminderSettings({
      isActive: true,
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      onDayBefore: true,
      reminderTime: new Date('2000-01-01T10:01:00.000+01:00'),
      typeKey: 'paper'
    });

    const requestBody = JSON.parse((globalThis.fetch as jest.Mock).mock.calls[0][1].body);

    expect(requestBody.waste_registration).not.toHaveProperty('local_coverage_until');
    expect(requestBody.waste_registration).not.toHaveProperty('reminder_slot_id');
    expect(requestBody.waste_registration.notify_at).toBe('10:01');
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith('ACCESS_TOKEN');
  });

  it('writes separate legacy coverage values and explicitly withdraws outdated coverage', async () => {
    const payload = {
      activeTypes: { paper: { active: true }, glass: { active: true } },
      notificationSettings: { paper: true, glass: true },
      reminderTime: '2000-01-01T09:00:00.000+01:00',
      usedTypeKeys: ['paper', 'glass']
    };

    await syncWasteReminderSettingsWithServer(payload, {
      paper: new Date('2026-10-15T07:00:00.000Z')
    });
    await syncWasteReminderSettingsWithServer(payload);

    const sentRegistrations = jest
      .mocked(fetch)
      .mock.calls.map(([, options]) => JSON.parse(options?.body as string).waste_registration);
    expect(sentRegistrations).toEqual([
      expect.objectContaining({
        notify_for_waste_type: 'paper',
        local_coverage_until: '2026-10-15T07:00:00.000Z'
      }),
      expect.objectContaining({ notify_for_waste_type: 'glass', local_coverage_until: null }),
      expect.objectContaining({ notify_for_waste_type: 'paper', local_coverage_until: null }),
      expect.objectContaining({ notify_for_waste_type: 'glass', local_coverage_until: null })
    ]);
  });

  it('uses a generated push token in dev when no stored token exists', async () => {
    (getPushTokenFromStorage as jest.Mock).mockResolvedValueOnce(undefined);

    await updateWasteReminderSettings({
      isActive: true,
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      onDayBefore: true,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      typeKey: 'paper'
    });

    const requestBody = JSON.parse((globalThis.fetch as jest.Mock).mock.calls[0][1].body);

    expect(requestBody.notification_device.token).toBe('ExponentPushToken[dev-waste-reminder]');
  });

  it('does not create or fake a push token when only reading reminder settings', async () => {
    (getPushTokenFromStorage as jest.Mock).mockResolvedValueOnce(undefined);

    const result = await getReminderSettings();

    expect(result).toEqual({ status: 'unavailable' });
    expect(ensurePushNotificationToken).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('distinguishes valid empty settings from an unavailable request', async () => {
    globalThis.fetch = jest.fn(async () => ({
      json: async () => [],
      ok: true,
      status: 200
    })) as jest.Mock;

    await expect(getReminderSettings()).resolves.toEqual({ status: 'ok', settings: [] });
  });

  it('reports malformed reminder settings as invalid', async () => {
    globalThis.fetch = jest.fn(async () => ({
      json: async () => [{ id: 'not-a-number' }],
      ok: true,
      status: 200
    })) as jest.Mock;

    await expect(getReminderSettings()).resolves.toEqual({ status: 'invalid' });
  });

  it('reports non-success responses and transport failures as unavailable', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 500
    })) as jest.Mock;

    await expect(getReminderSettings()).resolves.toEqual({ status: 'unavailable' });

    globalThis.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as jest.Mock;

    await expect(getReminderSettings()).resolves.toEqual({ status: 'unavailable' });
  });

  it('reports a failed sync when deleting a disabled server registration fails', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 500
    })) as jest.Mock;

    const result = await syncWasteReminderSettingsWithServer({
      activeTypes: { paper: { active: true, storeId: 123 } },
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      notificationSettings: { paper: false },
      onDayBefore: true,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      usedTypeKeys: ['paper']
    });

    expect(result.success).toBe(false);
  });

  it('sends one server registration for each active reminder registration', async () => {
    await syncWasteReminderSettingsWithServer(
      {
        activeReminderRegistrations: [
          { active: true, leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'paper' },
          { active: true, leadDays: 7, slotId: 'second', time: '18:30', typeKey: 'paper' }
        ],
        activeTypes: {},
        locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
        notificationSettings: {},
        reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
        usedTypeKeys: []
      },
      new Date('2026-10-15T09:00:00.000+02:00')
    );

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);

    const requestBodies = (globalThis.fetch as jest.Mock).mock.calls.map((call) =>
      JSON.parse(call[1].body)
    );

    expect(requestBodies.map((body) => body.waste_registration.notify_for_waste_type)).toEqual([
      'paper',
      'paper'
    ]);
    expect(requestBodies.map((body) => body.waste_registration.notify_days_before)).toEqual([
      '1',
      '7'
    ]);
    expect(requestBodies.map((body) => body.waste_registration.reminder_slot_id)).toEqual([
      'first',
      'second'
    ]);
    expect(requestBodies.map((body) => body.waste_registration.notify_at)).toEqual([
      '09:00',
      '18:30'
    ]);
    expect(requestBodies.map((body) => body.waste_registration.local_coverage_until)).toEqual([
      '2026-10-15T07:00:00.000Z',
      '2026-10-15T07:00:00.000Z'
    ]);
  });

  it('deletes inactive flexible reminder registrations with stored server ids', async () => {
    const result = await syncWasteReminderSettingsWithServer({
      activeReminderRegistrations: [
        {
          active: false,
          leadDays: 1,
          slotId: 'first',
          storeId: 456,
          time: '09:00',
          typeKey: 'paper'
        }
      ],
      activeTypes: { paper: { active: true, storeId: 456 } },
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      notificationSettings: { paper: false },
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      usedTypeKeys: ['paper']
    });

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect((globalThis.fetch as jest.Mock).mock.calls[0][0]).toBe(
      'https://example.test/notification/wastes/456.json?token=push-token'
    );
    expect((globalThis.fetch as jest.Mock).mock.calls[0][1].method).toBe('DELETE');
    expect(result.success).toBe(true);
    expect(result.serverSyncPayload?.activeReminderRegistrations?.[0]).toEqual({
      active: false,
      leadDays: 1,
      slotId: 'first',
      time: '09:00',
      typeKey: 'paper'
    });
  });

  it('returns a server sync payload with new flexible registration ids', async () => {
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        json: async () => ({ id: 321 }),
        ok: true,
        status: 201
      })
      .mockResolvedValueOnce({
        json: async () => ({ id: 654 }),
        ok: true,
        status: 201
      }) as jest.Mock;

    const result = await syncWasteReminderSettingsWithServer({
      activeReminderRegistrations: [
        { active: true, leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'paper' },
        { active: true, leadDays: 7, slotId: 'second', time: '18:30', typeKey: 'paper' }
      ],
      activeTypes: {},
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      notificationSettings: { paper: true },
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      usedTypeKeys: ['paper']
    });

    expect(result.serverSyncPayload?.activeReminderRegistrations).toEqual([
      {
        active: true,
        leadDays: 1,
        slotId: 'first',
        storeId: 321,
        time: '09:00',
        typeKey: 'paper'
      },
      {
        active: true,
        leadDays: 7,
        slotId: 'second',
        storeId: 654,
        time: '18:30',
        typeKey: 'paper'
      }
    ]);
  });

  it('withdraws flexible coverage in place for queued server jobs', async () => {
    jest.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ id: 456 }),
      ok: true,
      status: 201
    } as Response);

    const result = await syncWasteReminderSettingsWithServer(
      {
        activeReminderRegistrations: [
          {
            active: true,
            leadDays: 2,
            slotId: 'first',
            storeId: 456,
            time: '10:15',
            typeKey: 'paper'
          }
        ],
        activeTypes: { paper: { active: true, storeId: 456 } },
        locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
        notificationSettings: { paper: true },
        reminderTime: '2000-01-01T09:00:00.000+01:00',
        usedTypeKeys: ['paper']
      },
      undefined,
      'coverage-only'
    );

    const calls = jest.mocked(fetch).mock.calls;
    expect(calls.map(([, options]) => options?.method)).toEqual(['POST']);
    expect(JSON.parse(calls[0][1]?.body as string).waste_registration).toMatchObject({
      local_coverage_until: null,
      reminder_slot_id: 'first'
    });
    expect(result.serverSyncPayload.activeReminderRegistrations?.[0].storeId).toBe(456);
  });

  it('replaces existing active flexible registrations before creating updated server fallback ids', async () => {
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 204
      })
      .mockResolvedValueOnce({
        json: async () => ({ id: 987 }),
        ok: true,
        status: 201
      }) as jest.Mock;

    const result = await syncWasteReminderSettingsWithServer({
      activeReminderRegistrations: [
        {
          active: true,
          leadDays: 2,
          slotId: 'first',
          storeId: 456,
          time: '10:15',
          typeKey: 'paper'
        }
      ],
      activeTypes: { paper: { active: true, storeId: 456 } },
      locationData: { city: 'Berlin', street: 'Test Street', zip: '12345' },
      notificationSettings: { paper: true },
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      usedTypeKeys: ['paper']
    });

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect((globalThis.fetch as jest.Mock).mock.calls[0][0]).toBe(
      'https://example.test/notification/wastes/456.json?token=push-token'
    );
    expect((globalThis.fetch as jest.Mock).mock.calls[0][1].method).toBe('DELETE');
    expect((globalThis.fetch as jest.Mock).mock.calls[1][1].method).toBe('POST');
    expect(result.success).toBe(true);
    expect(result.serverSyncPayload?.activeReminderRegistrations?.[0]).toEqual({
      active: true,
      leadDays: 2,
      slotId: 'first',
      storeId: 987,
      time: '10:15',
      typeKey: 'paper'
    });
  });
});
