import React from 'react';
import { AppState, DeviceEventEmitter, FlatList, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { useQuery } from 'react-query';

import { NetworkContext } from '../../src/NetworkProvider';
import { SettingsContext } from '../../src/SettingsProvider';
import { addToStore, readFromStore, removeFromStore } from '../../src/helpers';
import {
  addExcludeNotificationConfigurationOnServer,
  getExcludeNotificationConfigurationFromServer,
  getInAppPermission,
  getLocalNotificationPermission,
  getPushTokenFromStorage,
  loadRegisteredPushPreferences,
  PUSH_NOTIFICATION_PREFERENCES_RESTORED_EVENT,
  PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT
} from '../../src/pushNotifications';
import { onActivatePushNotifications, onDeactivatePushNotifications } from '../../src/screens';
import { SettingsToggle } from '../../src/components/SettingsToggle';
import { RegularText } from '../../src/components/Text';
import { PersonalizedPushSettings } from '../../src/components/settings/PersonalizedPushSettings';

jest.mock('../../src/config', () => ({
  texts: {
    settingsTitles: { pushNotifications: 'Push' },
    settingsContents: {
      personalizedPush: { sectionTitle: 'News categories', eventSectionTitle: 'Event categories' }
    }
  }
}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({
    isConnected: true,
    isMainserverUp: true
  })
}));
jest.mock('../../src/pushNotifications', () => ({
  addExcludeNotificationConfigurationOnServer: jest.fn(),
  getExcludeNotificationConfigurationFromServer: jest.fn(),
  getInAppPermission: jest.fn(),
  getLocalNotificationPermission: jest.fn(),
  getPushTokenFromStorage: jest.fn(),
  loadRegisteredPushPreferences: jest.fn(),
  PUSH_NOTIFICATION_PREFERENCES_RESTORED_EVENT: 'pushNotificationPreferencesRestored',
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT: 'pushNotificationPermissionChanged',
  PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT: 'pushNotificationTokenChanged'
}));
jest.mock('../../src/helpers', () => ({
  readFromStore: jest.fn(),
  addToStore: jest.fn(),
  removeFromStore: jest.fn()
}));
jest.mock('../../src/ReactQueryClient', () => ({ ReactQueryClient: jest.fn() }));
jest.mock('react-query', () => ({ useQuery: jest.fn() }));
jest.mock('../../src/queries', () => ({
  getQuery: jest.fn(),
  QUERY_TYPES: { CATEGORIES_FILTER: 'categories' }
}));
jest.mock('../../src/screens', () => ({
  onActivatePushNotifications: jest.fn(),
  onDeactivatePushNotifications: jest.fn()
}));
jest.mock('../../src/components/SettingsToggle', () => ({ SettingsToggle: () => null }));
jest.mock('../../src/components/LoadingSpinner', () => ({ LoadingSpinner: () => null }));
jest.mock('../../src/components/Text', () => ({ RegularText: () => null }));
jest.mock('../../src/components/Wrapper', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { View } = require('react-native');
  return { Wrapper: View, WrapperHorizontal: View };
});

const settings = {
  globalSettings: {
    settings: {
      personalizedPush: {
        categories: {
          queryVariables: { tagList: ['news_item'] }
        }
      }
    }
  }
};
let tree: renderer.ReactTestRenderer;
const toggle = (index = 0) => tree.root.findAllByType(SettingsToggle)[index].props.item;
const mount = async (
  context = settings,
  props: React.ComponentProps<typeof PersonalizedPushSettings> = {}
) => {
  await act(async () => {
    tree = renderer.create(
      <SettingsContext.Provider value={context as never}>
        <PersonalizedPushSettings {...props} />
      </SettingsContext.Provider>
    );
  });
};

const mockCategories = (categories: { id: string; name: string; tagList: string | string[] }[]) =>
  jest
    .mocked(useQuery)
    .mockReturnValue({ data: { categories }, isLoading: false } as ReturnType<typeof useQuery>);

const withTags = (...tagList: string[]) => ({
  globalSettings: {
    settings: { personalizedPush: { categories: { queryVariables: { tagList } } } }
  }
});

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(AppState.addEventListener).mockReturnValue({ remove: jest.fn() });
  mockCategories([{ id: '1', name: 'News', tagList: ['news_item'] }]);
  jest.mocked(getInAppPermission).mockResolvedValue(true);
  jest.mocked(getLocalNotificationPermission).mockResolvedValue(true);
  jest.mocked(getPushTokenFromStorage).mockResolvedValue('token-a');
  jest
    .mocked(getExcludeNotificationConfigurationFromServer)
    .mockResolvedValue({ news_item: { '1': {} }, other: { '2': {} } });
  jest.mocked(loadRegisteredPushPreferences).mockResolvedValue({ news_item: { '1': {} } });
  jest.mocked(addExcludeNotificationConfigurationOnServer).mockResolvedValue(true);
  jest.mocked(readFromStore).mockResolvedValue(null);
  jest.mocked(onActivatePushNotifications).mockResolvedValue(true);
  jest.mocked(onDeactivatePushNotifications).mockResolvedValue(true);
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
});

it('loads existing exclusions without writing or resetting them', async () => {
  await mount();
  expect(toggle(1).value).toBe(false);
  expect(addExcludeNotificationConfigurationOnServer).not.toHaveBeenCalled();
});

it('keeps shared categories in remote news preferences without writing event preferences', async () => {
  mockCategories([{ id: '1', name: 'Kultur &#x2F; Freizeit', tagList: 'news_item, event_record' }]);
  jest.mocked(getExcludeNotificationConfigurationFromServer).mockResolvedValue({
    news_item: { '1': {} },
    event_record: { '3': { '17': {} } }
  });
  await mount(withTags('news_item', 'event_record'));

  expect(tree.root.findAllByType(RegularText).map(({ props }) => props.children)).toEqual([
    'News categories'
  ]);
  expect(toggle(1)).toMatchObject({ title: 'Kultur / Freizeit', value: false });
  expect(tree.root.findAllByType(SettingsToggle)).toHaveLength(2);
  expect(useQuery).toHaveBeenLastCalledWith(
    ['categories', { tagList: ['news_item'] }],
    expect.any(Function),
    { enabled: true }
  );
  await act(async () => {
    await toggle(1).onActivate(jest.fn());
  });
  expect(toggle(1).value).toBe(true);
  expect(addExcludeNotificationConfigurationOnServer).toHaveBeenLastCalledWith('token-a', {
    news_item: {},
    event_record: { '3': { '17': {} } }
  });
});

it('leaves the category list to the local reminders footer when only event_record is configured', async () => {
  mockCategories([
    { id: '1', name: 'News', tagList: ['news_item'] },
    { id: '2', name: 'Events', tagList: ['event_record'] }
  ]);
  const footer = jest.fn(() => <View />);
  await mount(withTags('event_record'), { footer });

  expect(tree.root.findByType(FlatList).props.ListFooterComponent.type).toBe(View);
  expect(footer).toHaveBeenLastCalledWith(true);
  expect(tree.root.findAllByType(RegularText)).toHaveLength(0);
  expect(tree.root.findAllByType(SettingsToggle).map(({ props }) => props.item.title)).toEqual([
    'Push'
  ]);
  expect(getExcludeNotificationConfigurationFromServer).not.toHaveBeenCalled();
});

it('shows the event footer without remote categories and leaves remote preferences alone', async () => {
  const footer = () => <View />;
  const context = { globalSettings: { settings: {} } } as typeof settings;
  await mount(context, { footer });

  const list = tree.root.findByType(FlatList);
  expect(list.props.ListFooterComponent.type).toBe(View);
  expect(list.props.ListHeaderComponent).toBeNull();
  expect(list.props.data).toEqual([]);
  expect(toggle()).toMatchObject({ value: true, isDisabled: false });
  expect(getExcludeNotificationConfigurationFromServer).not.toHaveBeenCalled();
  expect(addExcludeNotificationConfigurationOnServer).not.toHaveBeenCalled();
});

it('places individual event reminders after the news rows and event categories', async () => {
  const categories = <View testID="event-categories" />;
  const reminders = <View testID="individual-reminders" />;
  await mount(withTags('news_item', 'event_record'), {
    footer: () => categories,
    children: reminders
  });

  const { data, ListFooterComponent } = tree.root.findByType(FlatList).props;
  expect(data).toHaveLength(1);
  const [eventSection, reminderSection] = ListFooterComponent.props.children;
  expect(eventSection).toBe(categories);
  expect(reminderSection.props.children).toBe(reminders);
});

it('refreshes system permission on return and only enables category controls after both opt-ins', async () => {
  const footer = jest.fn(() => <View />);
  const listen = jest.mocked(AppState.addEventListener);
  jest.mocked(getInAppPermission).mockResolvedValue(false);
  jest.mocked(getLocalNotificationPermission).mockResolvedValue(false);
  await mount(settings, { footer });
  expect(toggle(1)).toMatchObject({ isDisabled: true, value: false });
  expect(footer).toHaveBeenLastCalledWith(false);

  jest.mocked(getLocalNotificationPermission).mockResolvedValue(true);
  await act(async () => listen.mock.calls.at(-1)?.[1]('active'));
  expect(toggle(1)).toMatchObject({ isDisabled: true, value: false });
  expect(footer).toHaveBeenLastCalledWith(false);

  await act(async () => toggle().onActivate(jest.fn()));
  expect(toggle(1).isDisabled).toBe(false);
  expect(footer).toHaveBeenLastCalledWith(true);

  jest.mocked(getLocalNotificationPermission).mockResolvedValue(false);
  await act(async () => listen.mock.calls.at(-1)?.[1]('active'));
  expect(toggle(1)).toMatchObject({ isDisabled: true, value: false });
  expect(footer).toHaveBeenLastCalledWith(false);
});

it('offers the app switch for event-only municipalities without starting remote registration', async () => {
  jest.mocked(getInAppPermission).mockResolvedValue(false);
  await mount(withTags('event_record'), { footer: () => <View />, showRemotePush: false });
  const revert = jest.fn();
  await act(async () => toggle().onActivate(revert));
  expect(onActivatePushNotifications).toHaveBeenCalledWith(revert, false, true);
  expect(tree.root.findAllByType(SettingsToggle)[0].props.needsConnection).toBe(false);
  expect(getPushTokenFromStorage).not.toHaveBeenCalled();
});

it('allows local events before the remote token is available and updates news after registration', async () => {
  const footer = jest.fn(() => <View />);
  jest.mocked(getInAppPermission).mockResolvedValue(false);
  jest.mocked(getPushTokenFromStorage).mockResolvedValue(null);
  await mount(settings, { footer });
  const revert = jest.fn();
  await act(async () => toggle().onActivate(revert));
  expect(onActivatePushNotifications).toHaveBeenCalledWith(revert, true, true);
  expect(footer).toHaveBeenLastCalledWith(true);
  expect(toggle(1).isDisabled).toBe(true);
  expect(getExcludeNotificationConfigurationFromServer).not.toHaveBeenCalled();

  jest.mocked(getInAppPermission).mockResolvedValue(true);
  jest.mocked(getPushTokenFromStorage).mockResolvedValue('token-a');
  await act(async () => DeviceEventEmitter.emit(PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT, 'added'));
  expect(toggle(1).isDisabled).toBe(false);
});
it('keeps the screen usable and blocks category writes after a failed read', async () => {
  jest.mocked(getExcludeNotificationConfigurationFromServer).mockResolvedValue(undefined);
  await mount();
  expect(toggle().isDisabled).toBe(false);
  expect(toggle(1).isDisabled).toBe(true);
  expect(addExcludeNotificationConfigurationOnServer).not.toHaveBeenCalled();
});
it('awaits registration and handles missing cached categories on activation', async () => {
  jest.mocked(getInAppPermission).mockResolvedValue(false);
  jest.mocked(getPushTokenFromStorage).mockResolvedValueOnce(null).mockResolvedValue('token-b');
  let complete: (value: boolean) => void = () => undefined;
  jest.mocked(onActivatePushNotifications).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    })
  );
  await mount();
  let activation: Promise<void>;
  await act(async () => {
    activation = toggle().onActivate(jest.fn());
  });
  expect(getExcludeNotificationConfigurationFromServer).not.toHaveBeenCalled();
  expect(toggle().isDisabled).toBe(true);
  await act(async () => {
    complete(true);
    await activation;
  });
  expect(toggle().value).toBe(true);
  expect(getExcludeNotificationConfigurationFromServer).toHaveBeenCalledWith('token-b');
  expect(addExcludeNotificationConfigurationOnServer).not.toHaveBeenCalled();
});
it('does not fetch or write preferences when registration fails', async () => {
  jest.mocked(getInAppPermission).mockResolvedValue(false);
  jest.mocked(onActivatePushNotifications).mockResolvedValue(false);
  await mount();
  await act(async () => {
    await toggle().onActivate(jest.fn());
  });
  expect(toggle().value).toBe(false);
  expect(getExcludeNotificationConfigurationFromServer).not.toHaveBeenCalled();
});
it('restores cached exclusions and preserves other tags before deleting the cache', async () => {
  jest.mocked(readFromStore).mockResolvedValue([{ id: '3', tags: ['news_item'] }]);
  await mount();
  expect(addExcludeNotificationConfigurationOnServer).toHaveBeenCalledWith('token-a', {
    news_item: { '3': {} },
    other: { '2': {} }
  });
  expect(removeFromStore).toHaveBeenCalledWith('PERSONALIZED_PUSH_SETTINGS');
});
it('retains the local cache when restoring preferences fails', async () => {
  jest.mocked(readFromStore).mockResolvedValue([]);
  jest.mocked(addExcludeNotificationConfigurationOnServer).mockResolvedValue(false);
  await mount();
  expect(removeFromStore).not.toHaveBeenCalled();
  expect(toggle(1).isDisabled).toBe(true);
});
it('saves a category change without dropping exclusions for other tags', async () => {
  await mount();
  await act(async () => {
    await toggle(1).onActivate(jest.fn());
  });
  expect(addExcludeNotificationConfigurationOnServer).toHaveBeenCalledWith('token-a', {
    news_item: {},
    other: { '2': {} }
  });
  expect(toggle(1).value).toBe(true);
});
it('reverts category UI and preserves exclusions when saving fails', async () => {
  await mount();
  jest.mocked(addExcludeNotificationConfigurationOnServer).mockResolvedValue(false);
  const revert = jest.fn();
  await act(async () => {
    await toggle(1).onActivate(revert);
  });
  expect(revert).toHaveBeenCalled();
  expect(toggle(1).value).toBe(false);
});
it('backs up preferences on opt-out and reads the fresh token when re-enabled', async () => {
  await mount();
  await act(async () => {
    await toggle().onDeactivate(jest.fn());
  });
  expect(addToStore).toHaveBeenCalledWith(
    'PERSONALIZED_PUSH_SETTINGS',
    expect.arrayContaining([{ id: '1', tags: ['news_item'] }])
  );
  expect(toggle().value).toBe(false);
  jest.mocked(getPushTokenFromStorage).mockResolvedValue('token-b');
  await act(async () => {
    await toggle().onActivate(jest.fn());
  });
  expect(getExcludeNotificationConfigurationFromServer).toHaveBeenLastCalledWith('token-b');
});
it('ignores a delayed read after unmount without writing cached preferences', async () => {
  let complete: (value: Record<string, Record<string, unknown>>) => void = () => undefined;
  jest.mocked(getExcludeNotificationConfigurationFromServer).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    })
  );
  jest.mocked(readFromStore).mockResolvedValue([]);
  await mount();
  await act(async () => tree.unmount());
  await act(async () => {
    complete({});
  });
  expect(addExcludeNotificationConfigurationOnServer).not.toHaveBeenCalled();
});

it('allows local opt-out while news preferences are still being read', async () => {
  jest.mocked(loadRegisteredPushPreferences).mockReturnValue(new Promise(() => {}));
  await mount(settings, { footer: () => <View /> });

  expect(toggle()).toMatchObject({ value: true, isDisabled: false });
  expect(toggle(1).isDisabled).toBe(true);
  const revert = jest.fn();
  await act(async () => toggle().onDeactivate(revert));

  expect(onDeactivatePushNotifications).toHaveBeenCalledWith(revert, true, true);
  expect(addToStore).not.toHaveBeenCalled();
  expect(toggle().value).toBe(false);
});

it('reloads exclusions when a background retry succeeds with the same token', async () => {
  jest
    .mocked(loadRegisteredPushPreferences)
    .mockResolvedValueOnce(undefined)
    .mockResolvedValue({
      news_item: { '1': {} }
    });
  await mount(settings, { footer: () => <View /> });
  expect(toggle(1).isDisabled).toBe(true);

  await act(async () => DeviceEventEmitter.emit(PUSH_NOTIFICATION_PREFERENCES_RESTORED_EVENT));

  expect(loadRegisteredPushPreferences).toHaveBeenLastCalledWith('token-a', ['news_item']);
  expect(toggle(1)).toMatchObject({ value: false, isDisabled: false });
});

it('reloads remote preferences after connectivity returns while the settings screen stays open', async () => {
  const footer = () => <View />;
  const screen = (online: boolean) => (
    <NetworkContext.Provider value={{ isConnected: online, isMainserverUp: online }}>
      <SettingsContext.Provider value={settings as never}>
        <PersonalizedPushSettings footer={footer} />
      </SettingsContext.Provider>
    </NetworkContext.Provider>
  );
  jest.mocked(loadRegisteredPushPreferences).mockResolvedValueOnce(undefined);
  await act(async () => {
    tree = renderer.create(screen(true));
  });
  expect(toggle(1).isDisabled).toBe(true);

  await act(async () => tree.update(screen(false)));
  await act(async () => tree.update(screen(true)));

  expect(loadRegisteredPushPreferences).toHaveBeenCalledTimes(2);
  expect(toggle(1)).toMatchObject({ value: false, isDisabled: false });
});

it('preserves the enabled state and categories when device removal fails', async () => {
  await mount();
  jest.mocked(onDeactivatePushNotifications).mockResolvedValue(false);
  await act(async () => {
    await toggle().onDeactivate(jest.fn());
  });
  expect(toggle().value).toBe(true);
  expect(toggle(1).value).toBe(false);
});

it('blocks overlapping toggle operations', async () => {
  await mount();
  let complete: (value: boolean) => void = () => undefined;
  jest.mocked(onDeactivatePushNotifications).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    })
  );
  const main = toggle();
  let deactivation: Promise<void>;
  await act(async () => {
    deactivation = main.onDeactivate(jest.fn());
  });
  const revert = jest.fn();
  await act(async () => {
    await main.onActivate(revert);
  });
  expect(revert).toHaveBeenCalled();
  expect(onActivatePushNotifications).not.toHaveBeenCalled();
  await act(async () => {
    complete(true);
    await deactivation;
  });
});
