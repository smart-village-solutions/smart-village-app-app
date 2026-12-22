/* eslint-disable @typescript-eslint/no-var-requires */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { InMemoryCache } from 'apollo-cache-inmemory';
import ApolloClient from 'apollo-client';
import { ApolloLink, Observable } from 'apollo-link';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { ApolloProvider } from 'react-apollo';
import { AppState, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { useWasteReminderSync } from '../../src/hooks/wasteReminderSync';
import {
  getWasteReminderOwnerKey,
  writeWasteReminderLocalState
} from '../../src/pushNotifications/WasteReminderLocalStorage';

jest.unmock('@apollo/react-hooks');
jest.mock('../../src/components', () => ({}));
jest.mock('../../src/config', () => ({
  consts: { REFRESH_INTERVALS: {} },
  texts: { wasteCalendar: { localReminderNotificationTitle: 'Abfallkalender' } }
}));
jest.mock('../../src/helpers', () => ({
  graphqlFetchPolicy: () => 'cache-first',
  refreshTimeFor: async () => Number.MAX_SAFE_INTEGER
}));
jest.mock('../../src/screens', () => ({
  getLocationData: ({ wasteAddresses }: { wasteAddresses: unknown[] }) => wasteAddresses[0]
}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: require('react').createContext({ isConnected: true, isMainserverUp: true })
}));
jest.mock('../../src/SettingsProvider', () => ({
  SettingsContext: require('react').createContext({ globalSettings: { waste: { streetId: 12 } } })
}));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    WASTE_STREET: 'street',
    WASTE_ADDRESSES: 'wasteAddresses',
    PUBLIC_JSON_FILE: 'types'
  },
  getQuery: (key: string) =>
    key === 'street'
      ? require('../../src/queries/waste').WASTE_STREET
      : require('../../src/queries/publicJsonFiles').GET_PUBLIC_JSON_FILE
}));
jest.mock('../../src/pushNotifications', () => ({
  ...jest.requireActual('../../src/pushNotifications/WasteReminderLocalNotifications'),
  ...jest.requireActual('../../src/pushNotifications/WasteReminderLocalStorage'),
  getInAppPermission: async () => true,
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT: 'permission',
  PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT: 'token',
  reportWasteReminderMaintenanceSync: jest.fn(),
  syncWasteReminderSettingsWithServer: async (serverSyncPayload: unknown) => ({
    serverSyncPayload,
    success: true
  })
}));
jest.mock('../../src/pushNotifications/WasteReminderDiagnostics', () => ({
  reportWasteReminderOwnerMigration: jest.fn(),
  reportWasteReminderSchedulingTransition: jest.fn(),
  classifyWasteReminderError: (_error: unknown, fallback: string) => fallback
}));
jest.mock('../../src/pushNotifications/TokenHandling', () => ({
  PushNotificationStorageKeys: { PUSH_TOKEN: 'test' }
}));
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => 'device' }));

const mockNative = new Map<string, Notifications.NotificationRequest>();
let mockId = 0;
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { NONE: 0, DEFAULT: 3 },
  getNotificationChannelAsync: async () => ({ importance: 3 }),
  getPermissionsAsync: async () => ({ granted: true }),
  getAllScheduledNotificationsAsync: async () => Array.from(mockNative.values()),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => mockNative.delete(id)),
  scheduleNotificationAsync: jest.fn(async (request: Notifications.NotificationRequest) => {
    const identifier = 'local-' + ++mockId;
    mockNative.set(identifier, { ...request, identifier });
    return identifier;
  })
}));

const Runtime = () => {
  useWasteReminderSync();
  return null;
};
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
const originalOs = Platform.OS;
afterEach(() => {
  Platform.OS = originalOs;
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockNative.clear();
});

it.each(['ios', 'android'] as const)(
  'refreshes a saved street on %s without opening the calendar and splits coincident pickups',
  async (os: 'ios' | 'android') => {
    Platform.OS = os;
    await AsyncStorage.clear();
    const locationData = { city: 'Test', street: 'Testweg', zip: '12345' };
    await writeWasteReminderLocalState({
      ownerKey: await getWasteReminderOwnerKey(),
      scheduledNotificationIds: [],
      scheduledReminderKeys: [],
      serverSyncPayload: {
        locationData,
        activeTypes: { paper: { active: true }, bio: { active: true } },
        notificationSettings: { paper: true, bio: true },
        usedTypeKeys: ['paper', 'bio'],
        reminderTime: new Date(2000, 0, 1, 9),
        onDayBefore: true
      },
      serverSyncStatus: 'synced'
    });
    let active: () => void;
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_: string, fn: (state: 'active') => void) => {
        active = () => fn('active');
        return { remove: jest.fn() };
      });
    let paper = '2099-12-22';
    let fail = false;
    const requests: { ids?: number }[] = [];
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            const isTypes = !!operation.variables.name;
            requests.push(operation.variables);
            if (fail && isTypes) {
              observer.error(new Error('offline'));
              return;
            }
            const data = isTypes
              ? {
                  publicJsonFile: {
                    __typename: 'PublicJsonFile',
                    content: { paper: { label: 'Papier' }, bio: { label: 'Bio' } }
                  }
                }
              : {
                  wasteAddresses: [
                    {
                      __typename: 'WasteAddress',
                      ...locationData,
                      id: '12',
                      wasteLocationTypes: ['paper', 'bio'].map((wasteType) => ({
                        __typename: 'WasteLocationType',
                        id: wasteType,
                        wasteType,
                        pickUpTimes: [
                          {
                            __typename: 'WastePickUpTime',
                            pickupDate: wasteType === 'paper' ? paper : '2099-12-21',
                            note: null
                          }
                        ]
                      }))
                    }
                  ]
                };
            observer.next({ data });
            observer.complete();
          })
      )
    });
    let tree: renderer.ReactTestRenderer;
    const resume = async () => {
      await act(async () => {
        active();
        await flush();
      });
    };
    try {
      await act(async () => {
        tree = renderer.create(
          <ApolloProvider client={client}>
            <Runtime />
          </ApolloProvider>
        );
      });
      await act(async () => {
        await flush();
      });
      expect(requests).toHaveLength(2);
      expect(mockNative.size).toBe(2);
      const original = [...mockNative.keys()];
      paper = '2099-12-21';
      fail = true;
      await resume();
      expect([...mockNative.keys()]).toEqual(original);
      fail = false;
      await resume();
      expect(requests.filter((v) => v.ids === 12)).toHaveLength(3);
      const updated = [...mockNative.values()];
      expect(updated.map(({ content }) => content.body).sort()).toEqual([
        'Testweg: Am 21.12.2099 wird Bio abgeholt.',
        'Testweg: Am 21.12.2099 wird Papier abgeholt.'
      ]);
      expect(updated.map(({ trigger }) => trigger)).toEqual(
        [0, 1].map(() => expect.objectContaining({ date: new Date(2099, 11, 20, 9) }))
      );
      expect(new Set(updated.map(({ content }) => content.data?.reminderKey)).size).toBe(2);
      jest.clearAllMocks();
      await resume();
      expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
      expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    } finally {
      act(() => tree?.unmount());
      client.stop();
    }
  }
);
