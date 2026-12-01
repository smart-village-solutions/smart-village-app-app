/* eslint-disable react/prop-types */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { Alert } from 'react-native';

import { GiftSeriesRuntime } from '../../src/giftSeries/GiftSeriesRuntime';
import { useStaticContent } from '../../src/hooks/staticContent';
import { SettingsContext } from '../../src/SettingsProvider';
import { GiftSeriesScreen } from '../../src/screens/GiftSeriesScreen';

jest.mock('../../src/SettingsProvider', () => ({
  SettingsContext: jest.requireActual('react').createContext({ globalSettings: { settings: {} } })
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => String(++mockId) }));
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: () => Promise.resolve([...mockAlarms.values()]),
  scheduleNotificationAsync: async (request) => mockAlarms.set(request.identifier, request),
  cancelScheduledNotificationAsync: jest.fn(async (id) => mockAlarms.delete(id))
}));
jest.mock('../../src/pushNotifications/PermissionHandling', () => ({
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT: 'permissionChange',
  getLocalNotificationPermission: async () => true,
  requestLocalNotificationPermission: async () => true
}));
jest.mock('../../src/hooks/staticContent', () => ({
  useStaticContent: jest.fn(() => ({
    data: { forAbove: 'Editorial above', forBelow: 'Editorial below' }
  }))
}));
jest.mock('../../src/components', () => {
  const { Text, TextInput, View, Button } = jest.requireActual('react-native');
  const { useController } = jest.requireActual('react-hook-form');
  return {
    BoldText: Text,
    RegularText: Text,
    SafeAreaViewFlex: View,
    DefaultKeyboardAvoidingView: View,
    Wrapper: View,
    Button,
    ButtonVariants: { DELETE: 'delete' },
    LoadingSpinner: () => null,
    HtmlView: ({ html }) => <Text>{html}</Text>,
    Input: ({ control, name, rules, label, errorMessage }) => {
      const { field } = useController({ control, name, rules });
      return (
        <>
          <TextInput accessibilityLabel={label} value={field.value} onChangeText={field.onChange} />
          <Text>{errorMessage}</Text>
        </>
      );
    },
    DateTimeInput: ({ control, name, required, onChange }) => {
      useController({ control, name, rules: { required } });
      return <Button title="Choose birthday" onPress={() => onChange(new Date(2010, 5, 15))} />;
    }
  };
});
let mockId = 0;
const mockAlarms = new Map();

const campaign = (giftSeries) => (
  <SettingsContext.Provider value={{ globalSettings: { settings: { giftSeries } } }}>
    <GiftSeriesRuntime />
    <GiftSeriesScreen />
  </SettingsContext.Provider>
);

it('validates, saves two children, renders their next birthdays after remount and confirms deletion', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  const dialog = jest.spyOn(Alert, 'alert');
  try {
    await AsyncStorage.clear();
    let tree = render(campaign({ enabled: true, contentName: 'summerGifts' }));
    await tree.findByText('Es ist noch keine Geschenkserie angelegt.');
    for (const name of ['Ada', 'Bea']) {
      fireEvent.press(tree.getByText('Neue Geschenkserie anlegen'));
      fireEvent.press(tree.getByText('Speichern'));
      await tree.findByText('Bitte einen Vornamen eingeben.');
      fireEvent.changeText(tree.getByLabelText('Vorname'), name);
      fireEvent.press(tree.getByText('Choose birthday'));
      fireEvent.press(tree.getByText('Speichern'));
      await tree.findByText(name);
    }
    tree.unmount();
    tree = render(campaign({ enabled: true, contentName: 'summerGifts' }));
    expect(await tree.findAllByText('Nächster Geburtstag: 15.06.2026')).toHaveLength(2);
    expect(useStaticContent).toHaveBeenCalledWith({ name: 'summerGifts', type: 'json' });
    expect(tree.getByText('Editorial above')).toBeTruthy();
    expect(tree.getByText('Editorial below')).toBeTruthy();
    fireEvent.press(tree.getByLabelText('Geschenkserie für Ada löschen'));
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    await act(async () =>
      dialog.mock.calls[0][2].find((button) => button.style === 'destructive').onPress()
    );
    await waitFor(() => expect(tree.queryByText('Ada')).toBeNull());
    expect(tree.getByText('Bea')).toBeTruthy();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(4);
  } finally {
    dialog.mockRestore();
    jest.useRealTimers();
  }
});

it('keeps direct navigation to a disabled campaign from exposing the manager', () => {
  useStaticContent.mockClear();
  const tree = render(<GiftSeriesScreen />);
  expect(tree.getByText('Die Geschenkserie ist zurzeit nicht verfügbar.')).toBeTruthy();
  expect(tree.queryByText('Neue Geschenkserie anlegen')).toBeNull();
  expect(useStaticContent).not.toHaveBeenCalled();
});
