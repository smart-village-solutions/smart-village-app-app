import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppState } from 'react-native';

import { EventReminderRuntime } from '../src/EventReminderRuntime';
import type { EventReminderSettingsState } from '../src/helpers/eventReminderPlan';
import {
  applyEventCategorySourceResults,
  readEventReminderSettings
} from '../src/pushNotifications/EventReminderLocalNotifications';
import {
  fetchEventCategorySnapshot,
  fetchEventReminderRecords
} from '../src/queries/eventReminderRecords';

jest.mock('expo-notifications', () => ({}));
jest.mock('../src/NetworkProvider', () => ({
  NetworkContext: jest
    .requireActual('react')
    .createContext({ isConnected: true, isMainserverUp: true })
}));
jest.mock('../src/SettingsProvider', () => ({
  SettingsContext: jest.requireActual('react').createContext({ globalSettings: { settings: {} } })
}));
jest.mock('../src/pushNotifications/EventReminderLocalNotifications', () => ({
  EVENT_REMINDER_SUBSCRIPTIONS_CHANGED: 'eventReminderSubscriptionsChanged',
  applyEventCategorySourceResults: jest.fn(),
  applyEventReminderUpdates: jest.fn(),
  getEventReminderModes: () => ({ singleEnabled: false, categoryEnabled: true }),
  readEventReminderSettings: jest.fn(),
  refreshEventReminders: jest.fn(async () => undefined)
}));
jest.mock('../src/pushNotifications/LocalNotificationCapacity', () => ({
  registerEventReminderRestoration: () => undefined
}));
jest.mock('../src/pushNotifications/PermissionHandling', () => ({
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT: 'pushNotificationPermissionChanged'
}));
jest.mock('../src/queries/eventReminderRecords', () => ({
  fetchEventCategorySnapshot: jest.fn(),
  fetchEventReminderRecords: jest.fn()
}));

test('revalidates pending plans and occurrences entering the expanded coverage window', async () => {
  const previousAppState = AppState.currentState;
  AppState.currentState = 'active';
  try {
    const occurrences = [
      ['capacity', '2099-06-15'],
      ['permission', '2099-06-15'],
      ['newly-covered', '2099-06-18'],
      ['beyond-coverage', '2099-06-30']
    ].map(([eventId, date]) => ({
      eventId,
      occurrenceId: 'date',
      title: eventId,
      date,
      time: '20:00'
    }));
    const states = ['capacity', 'permission'] as const;
    const state: EventReminderSettingsState = {
      singles: {},
      subscriptions: {
        culture: {
          category: { id: 'culture', name: 'Kultur' },
          rule: { kind: 'relative', leadDays: 3 },
          revision: 1,
          syncStatus: 'synced',
          sourceCoverageThrough: '2099-06-14',
          occurrences: Object.fromEntries(
            occurrences.map((occurrence) => [occurrence.eventId, occurrence])
          )
        }
      },
      exclusions: {},
      categoryPlan: Object.fromEntries(
        states.map((status, index) => [
          status,
          { occurrence: occurrences[index], status, when: 1, categoryId: 'culture' }
        ])
      ),
      elapsedCategoryReminders: {},
      revision: 1
    };
    const snapshot = { records: [], coverageThrough: '2099-06-20', syncedAt: 2 };
    const records = occurrences.slice(0, 3).map(({ eventId: id, title }) => ({
      id,
      title,
      categories: [],
      dates: []
    }));
    jest.mocked(readEventReminderSettings).mockResolvedValue(state);
    jest.mocked(fetchEventCategorySnapshot).mockResolvedValue(snapshot);
    jest.mocked(fetchEventReminderRecords).mockResolvedValue(records);

    render(<EventReminderRuntime />);

    await waitFor(() =>
      expect(applyEventCategorySourceResults).toHaveBeenCalledWith(
        [{ categoryId: 'culture', revision: 1, snapshot }],
        { singleEnabled: false, categoryEnabled: true },
        records
      )
    );
    expect(fetchEventReminderRecords).toHaveBeenCalledWith([
      'capacity',
      'permission',
      'newly-covered'
    ]);
  } finally {
    AppState.currentState = previousAppState;
  }
});
