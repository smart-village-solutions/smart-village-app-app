/* eslint-disable react/prop-types */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { useIsFocused } from 'expo-router/react-navigation';
import React from 'react';
import { Alert, Button as TestBackButton, DeviceEventEmitter } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { giftStorageKey } from '../../src/giftSeries/keys';
import { GiftSeriesRuntime } from '../../src/giftSeries/GiftSeriesRuntime';
import { useStaticContent } from '../../src/hooks/staticContent';
import { SettingsContext } from '../../src/SettingsProvider';
import { GiftSeriesCreateScreen } from '../../src/screens/GiftSeriesCreateScreen';
import { GiftSeriesEditScreen } from '../../src/screens/GiftSeriesEditScreen';
import { GiftSeriesScreen } from '../../src/screens/GiftSeriesScreen';
import {
  getInAppPermission,
  getLocalNotificationPermission,
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
  requestLocalNotificationPermission
} from '../../src/pushNotifications/PermissionHandling';

jest.mock('expo-router/react-navigation', () => ({ useIsFocused: jest.fn() }));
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
  getInAppPermission: jest.fn(),
  getLocalNotificationPermission: jest.fn(),
  requestLocalNotificationPermission: jest.fn()
}));
jest.mock('../../src/hooks/staticContent', () => ({
  useStaticContent: jest.fn(() => ({
    data: { forAbove: 'Editorial above', forBelow: 'Editorial below' }
  }))
}));
jest.mock('../../src/components/ReminderLeadDaysPicker', () => {
  const { Button, Text } = jest.requireActual('react-native');
  return {
    ReminderLeadDaysPicker: ({ selectedLeadDays, onSelectLeadDays }) => (
      <>
        <Text>{`Selected days: ${selectedLeadDays}`}</Text>
        <Button title="3 Tage vorher" onPress={() => onSelectLeadDays(3)} />
        <Button title="Am Geburtstag" onPress={() => onSelectLeadDays(0)} />
      </>
    )
  };
});
jest.mock('../../src/components', () => {
  const { Text, TextInput, View, Button, Pressable } = jest.requireActual('react-native');
  const { useController } = jest.requireActual('react-hook-form');
  return {
    BoldText: Text,
    RegularText: Text,
    SafeAreaViewFlex: jest.requireActual('../../src/components/SafeAreaViewFlex').SafeAreaViewFlex,
    DefaultKeyboardAvoidingView: View,
    Wrapper: View,
    WrapperRow: View,
    WrapperHorizontal: View,
    Switch: ({ accessibilityLabel, toggleSwitch, switchValue }) => (
      <Button
        title={accessibilityLabel}
        accessibilityLabel={accessibilityLabel}
        onPress={() => toggleSwitch(!switchValue)}
      />
    ),
    Button,
    ButtonVariants: { DELETE: 'delete' },
    TextListItem: ({ item, navigation }) => (
      <Pressable
        accessibilityLabel={item.accessibilityLabel}
        onPress={() => navigation.navigate(item.routeName, item.params)}
      >
        <Text>{item.title}</Text>
        <Text>{item.teaserTitle}</Text>
        <Text>{item.subtitle}</Text>
      </Pressable>
    ),
    EmptyMessage: ({ title }) => <Text>{title}</Text>,
    SectionHeader: ({ title }) => <Text accessibilityRole="header">{title}</Text>,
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

beforeEach(() => {
  useIsFocused.mockReturnValue(true);
  getInAppPermission.mockReset().mockResolvedValue(true);
  getLocalNotificationPermission.mockReset().mockResolvedValue(true);
  requestLocalNotificationPermission.mockReset().mockResolvedValue(true);
});

// Keep the overview mounted under the form, as the app's stack navigator does.
const Campaign = ({ giftSeries }) => {
  const [route, setRoute] = React.useState();
  const navigation = {
    navigate: (name, params) => setRoute({ name, params }),
    isFocused: () => !!route,
    goBack: () => setRoute(undefined)
  };
  return (
    <SettingsContext.Provider value={{ globalSettings: { settings: { giftSeries } } }}>
      <GiftSeriesRuntime />
      <GiftSeriesScreen navigation={navigation} />
      {route?.name === 'GiftSeriesCreate' && <GiftSeriesCreateScreen navigation={navigation} />}
      {route?.name === 'GiftSeriesEdit' && (
        <>
          <GiftSeriesEditScreen navigation={navigation} route={route} />
          <TestBackButton title="Zurück" onPress={navigation.goBack} />
        </>
      )}
    </SettingsContext.Provider>
  );
};

it('validates, saves two children, renders their next birthdays after remount and confirms deletion', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  const dialog = jest.spyOn(Alert, 'alert');
  try {
    await AsyncStorage.clear();
    let tree = render(<Campaign giftSeries={{ enabled: true, contentName: 'summerGifts' }} />);
    await tree.findByText('Es ist noch keine Geschenkserie angelegt.');
    expect(tree.UNSAFE_getByType(SafeAreaView).props.edges).toEqual(['left', 'right']);
    for (const name of ['Ada', 'Bea']) {
      fireEvent.press(tree.getByText('Neue Geschenkserie anlegen'));
      expect(tree.getByText('Angaben zum Kind')).toBeTruthy();
      expect(tree.UNSAFE_getAllByType(SafeAreaView)[1].props.edges).toEqual(['left', 'right']);
      fireEvent.press(tree.getByText('Speichern'));
      await tree.findByText('Bitte einen Vornamen eingeben.');
      fireEvent.changeText(tree.getByLabelText('Vorname'), name);
      fireEvent.press(tree.getByText('Choose birthday'));
      fireEvent.press(tree.getByText('Speichern'));
      await tree.findByText(name);
      expect(tree.queryByText('Angaben zum Kind')).toBeNull();
    }
    tree.unmount();
    tree = render(<Campaign giftSeries={{ enabled: true, contentName: 'summerGifts' }} />);
    expect(
      await tree.findAllByText('Nächster Geburtstag: 15.06.2026\nGeburtsdatum: 15.06.2010')
    ).toHaveLength(2);
    expect(useStaticContent).toHaveBeenCalledWith({ name: 'summerGifts', type: 'json' });
    expect(tree.getByText('Editorial above')).toBeTruthy();
    expect(tree.getByText('Editorial below')).toBeTruthy();
    expect(tree.queryByLabelText('Geschenkserie für Ada löschen')).toBeNull();
    fireEvent.press(tree.getByLabelText(/^Erinnerungszeitpunkt für Ada ändern/));
    expect(tree.UNSAFE_getAllByType(SafeAreaView)[1].props.edges).toEqual(['left', 'right']);
    fireEvent.press(await tree.findByLabelText('Geschenkserie für Ada löschen'));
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

it('shows the first saved child while permission is pending and schedules only while app push is on', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  const dialog = jest.spyOn(Alert, 'alert');
  try {
    await AsyncStorage.clear();
    mockAlarms.clear();
    getLocalNotificationPermission.mockResolvedValue(false);
    getInAppPermission.mockResolvedValue(false);
    let grantPermission;
    requestLocalNotificationPermission.mockImplementation(
      () =>
        new Promise((resolve) => {
          grantPermission = resolve;
        })
    );
    const tree = render(<Campaign giftSeries={{ enabled: true }} />);
    fireEvent.press(await tree.findByText('Neue Geschenkserie anlegen'));
    fireEvent.changeText(tree.getByLabelText('Vorname'), 'Ada');
    fireEvent.press(tree.getByText('Choose birthday'));
    fireEvent.press(tree.getByText('Speichern'));

    expect(await tree.findByText('Ada')).toBeTruthy();
    expect(tree.queryByText('Angaben zum Kind')).toBeNull();
    expect(requestLocalNotificationPermission).toHaveBeenCalledTimes(1);
    expect(dialog).not.toHaveBeenCalled();
    expect(mockAlarms.size).toBe(0);
    await act(async () => {
      getLocalNotificationPermission.mockResolvedValue(true);
      grantPermission(true);
    });
    expect(await tree.findByText(/aktiviere die Push-Benachrichtigungen/)).toBeTruthy();
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(dialog).toHaveBeenCalledWith('Hinweis', expect.stringContaining('App-Einstellungen'), [
      expect.objectContaining({ style: 'cancel' }),
      { text: 'App-Einstellungen öffnen', onPress: expect.any(Function) }
    ]);
    expect(mockAlarms.size).toBe(0);

    getInAppPermission.mockResolvedValue(true);
    act(() => DeviceEventEmitter.emit(PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT, true));
    await waitFor(() => expect(mockAlarms.size).toBe(4));
    getInAppPermission.mockResolvedValue(false);
    act(() => DeviceEventEmitter.emit(PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT, false));
    await waitFor(() => expect(mockAlarms.size).toBe(0));
    expect(tree.getByText('Ada')).toBeTruthy();
    expect(JSON.parse(await AsyncStorage.getItem(giftStorageKey))).toHaveLength(1);
  } finally {
    dialog.mockRestore();
    jest.useRealTimers();
  }
});

it('prompts once when the overview becomes visible and keeps settings accessible after cancel', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  const dialog = jest.spyOn(Alert, 'alert');
  try {
    await AsyncStorage.clear();
    getInAppPermission.mockResolvedValue(false);
    useIsFocused.mockReturnValue(false);
    const config = { enabled: true };
    const tree = render(<Campaign giftSeries={config} />);
    fireEvent.press(await tree.findByText('Neue Geschenkserie anlegen'));
    fireEvent.changeText(tree.getByLabelText('Vorname'), 'Ada');
    fireEvent.press(tree.getByText('Choose birthday'));
    fireEvent.press(tree.getByText('Speichern'));
    await tree.findByText('App-Einstellungen öffnen');
    expect(dialog).not.toHaveBeenCalled();

    useIsFocused.mockReturnValue(true);
    tree.rerender(<Campaign giftSeries={config} />);
    expect(dialog).toHaveBeenCalledTimes(1);
    tree.rerender(<Campaign giftSeries={config} />);
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(tree.getByText('App-Einstellungen öffnen')).toBeTruthy();
    expect(requestLocalNotificationPermission).not.toHaveBeenCalled();
  } finally {
    dialog.mockRestore();
    jest.useRealTimers();
  }
});

it('keeps direct navigation to a disabled campaign from exposing the manager', () => {
  useStaticContent.mockClear();
  const tree = render(<Campaign />);
  expect(tree.getByText('Die Geschenkserie ist zurzeit nicht verfügbar.')).toBeTruthy();
  expect(tree.queryByText('Neue Geschenkserie anlegen')).toBeNull();
  expect(useStaticContent).not.toHaveBeenCalled();
});

it('keeps the creation form unavailable when opened directly without an enabled campaign', () => {
  const navigation = { goBack: jest.fn(), isFocused: () => true };
  const tree = render(<GiftSeriesCreateScreen navigation={navigation} />);
  expect(tree.getByText('Die Geschenkserie ist zurzeit nicht verfügbar.')).toBeTruthy();
  expect(tree.queryByText('Speichern')).toBeNull();
});

const scheduledOffsets = () => [...mockAlarms.keys()].map((id) => Number(id.split(':')[3]));

it('saves a child’s chosen lead time from the creation form', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  try {
    await AsyncStorage.clear();
    mockAlarms.clear();
    const tree = render(<Campaign giftSeries={{ enabled: true }} />);
    fireEvent.press(await tree.findByText('Neue Geschenkserie anlegen'));
    expect(tree.getByText('Erinnerungszeitpunkt')).toBeTruthy();
    expect(tree.getByText('Selected days: 14')).toBeTruthy();
    fireEvent.changeText(tree.getByLabelText('Vorname'), 'Mila');
    fireEvent.press(tree.getByText('Choose birthday'));
    fireEvent.press(tree.getByText('3 Tage vorher'));
    fireEvent.press(tree.getByLabelText('Zusätzlich am Geburtstag erinnern'));
    fireEvent.press(tree.getByText('Speichern'));
    await tree.findByText('Mila');
    expect(scheduledOffsets()).toEqual([3, 3]);
  } finally {
    jest.useRealTimers();
  }
});

it('discards an unsaved edit and applies a saved edit to the selected series', async () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 8));
  try {
    await AsyncStorage.clear();
    mockAlarms.clear();
    await AsyncStorage.setItem(
      giftStorageKey,
      JSON.stringify([
        {
          id: 'child',
          firstName: 'Mila',
          birthDate: '2010-06-15',
          firstGiftAge: 16,
          timing: { leadDays: 3, onBirthday: false }
        }
      ])
    );
    const tree = render(<Campaign giftSeries={{ enabled: true }} />);
    await tree.findByText('Mila');
    const openEditor = () =>
      fireEvent.press(tree.getByLabelText(/^Erinnerungszeitpunkt für Mila ändern/));
    expect(tree.queryByText('Selected days: 3')).toBeNull();
    openEditor();
    await tree.findByText('Selected days: 3');
    expect(tree.getByText('Erinnerungszeitpunkt')).toBeTruthy();
    fireEvent.press(tree.getByText('Am Geburtstag'));
    fireEvent.press(tree.getByText('Zurück'));
    expect(tree.queryByText('Selected days: 0')).toBeNull();
    expect(scheduledOffsets()).toEqual([3, 3]);
    openEditor();
    await tree.findByText('Selected days: 3');
    fireEvent.press(tree.getByText('Am Geburtstag'));
    await tree.findByText('Selected days: 0');
    expect(tree.queryByText('Zusätzlich am Geburtstag erinnern')).toBeNull();
    fireEvent.press(tree.getByText('Speichern'));
    await waitFor(() => expect(tree.queryByText('Selected days: 0')).toBeNull());
    expect(scheduledOffsets()).toEqual([0, 0]);
  } finally {
    jest.useRealTimers();
  }
}, 15000);
