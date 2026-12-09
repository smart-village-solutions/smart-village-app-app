/* eslint-disable @typescript-eslint/no-var-requires, react/prop-types */
import React from 'react';
import { Alert, DeviceEventEmitter, Linking, SectionList, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { useQuery } from 'react-query';
import { ListItem } from 'react-native-elements';

jest.mock('../../src/components', () => {
  const { Text, View } = require('react-native');

  return {
    AugmentedReality: () => null,
    LoadingContainer: ({ children }) => <View>{children}</View>,
    RegularText: ({ children }) => <Text>{children}</Text>,
    SafeAreaViewFlex: ({ children }) => <View>{children}</View>,
    SettingsToggle: () => null,
    TextListItem: () => null,
    Wrapper: ({ children }) => <View>{children}</View>
  };
});

jest.mock('../../src/components/settings', () => ({
  ListSettings: () => null,
  LocationSettings: () => null,
  MowasRegionSettings: () => null,
  PermanentFilterSettings: () => null,
  PersonalizedPushSettings: () => null
}));

jest.mock('../../src/components/TextListItem', () => ({
  TextListItem: jest.requireMock('../../src/components').TextListItem
}));

jest.mock('expo-router/react-navigation', () => ({
  ...jest.requireActual('expo-router/react-navigation'),
  useFocusEffect: (callback) => require('react').useEffect(callback, [callback])
}));
jest.mock('../../src/components/SectionHeader', () => ({ SectionHeader: () => null }));
jest.mock('../../src/components/Button', () => ({ Button: () => null }));
jest.mock('../../src/components/Radiobutton', () => ({ Radiobutton: () => null }));
jest.mock('../../src/components/SettingsToggle', () => ({ SettingsToggle: () => null }));
jest.mock('../../src/components/ListComponent', () => ({ ListComponent: () => null }));
jest.mock('../../src/components/Modal', () => ({
  Modal: ({ children, closeButton }) => (
    <>
      {children}
      {closeButton}
    </>
  )
}));
jest.mock('react-query', () => ({ ...jest.requireActual('react-query'), useQuery: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 })
}));

jest.mock('../../src/hooks', () => ({
  useMatomoTrackScreenView: jest.fn()
}));

jest.mock('../../src/config', () => ({
  Icon: {
    ArrowDown: () => null,
    ArrowRight: () => null,
    ArrowUp: () => null,
    Clock: () => null,
    KeyboardArrowUpDown: () => null
  },
  colors: { refreshControl: '#000000' },
  consts: {
    a11yLabel: { button: '(Taste)' },
    ROOT_ROUTE_NAMES: { EVENT_RECORDS: 'events' },
    MATOMO_TRACKING: { SCREEN_VIEW: { SETTINGS: 'Settings' } }
  },
  normalize: (value) => value,
  texts: {
    detailTitles: { eventRecord: 'Veranstaltung' },
    errors: {
      errorTitle: 'Fehler'
    },
    eventReminders: jest.requireActual('../../src/config/texts').texts.eventReminders,
    profile: {
      termsAndConditionsAlertTitle: 'Datenschutzhinweise'
    },
    pushNotifications: { activationFailed: 'Aktivierung fehlgeschlagen' },
    settingsContents: {
      analytics: {
        no: 'Nein',
        onActivate: '',
        onDeactivate: '',
        yes: 'Ja'
      },
      ar: { setting: 'AR' },
      list: { setting: 'Liste' },
      locationService: { setting: 'Standort' },
      mowasRegion: { setting: 'Mowas' },
      onboarding: {
        ok: 'OK',
        onActivate: '',
        onDeactivate: ''
      },
      permanentFilter: { setting: 'Filter' },
      personalizedPush: {
        setting: 'Push',
        eventSectionTitle: 'Erinnerungen für Veranstaltungskategorien'
      },
      termsAndConditions: {
        abort: 'Abbrechen',
        ok: 'OK',
        onDeactivate: ''
      }
    },
    settingsScreen: {
      intro: '',
      resetPersistentCaches: 'Persistente Caches zurücksetzen',
      resetPersistentCachesAbort: 'Abbrechen',
      resetPersistentCachesConfirm: 'Zurücksetzen',
      resetPersistentCachesContent: 'Sollen die persistenten Caches zurückgesetzt werden?',
      resetPersistentCachesError: 'Persistente Caches konnten nicht zurückgesetzt werden.'
    },
    settingsTitles: {
      analytics: 'Matomo Analytics',
      onboarding: 'Onboarding',
      pushNotifications: 'Push-Benachrichtigungen',
      termsAndConditions: 'Datenschutzhinweise'
    }
  }
}));

jest.mock('../../src/helpers', () => ({
  addToStore: jest.fn(),
  createMatomoUserId: jest.fn(),
  getAccessibilitySettingsEntryEnabled: jest.fn(() => false),
  matomoSettings: jest.fn(),
  parseListItemsFromQuery: (query, data) => data[query],
  readFromStore: jest.fn(),
  removeMatomoUserId: jest.fn()
}));

jest.mock('../../src/pushNotifications', () => ({
  handleSystemPermissions: jest.fn(),
  PushNotificationStorageKeys: {},
  setInAppPermission: jest.fn(),
  showSystemPermissionMissingDialog: jest.fn()
}));

jest.mock('../../src/OnboardingManager', () => ({
  HAS_TERMS_AND_CONDITIONS_STORE_KEY: 'hasTermsAndConditions',
  ONBOARDING_STORE_KEY: 'onboarding',
  TERMS_AND_CONDITIONS_STORE_KEY: 'termsAndConditions'
}));

jest.mock('../../src/types', () => ({
  ScreenName: { Settings: 'Settings' }
}));

jest.mock('../../src/ReactQueryProvider', () => ({
  clearPersistentCaches: jest.fn()
}));

jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: require('react').createContext({ isConnected: false, isMainserverUp: false })
}));

import { clearPersistentCaches } from '../../src/ReactQueryProvider';
import { Button } from '../../src/components/Button';
import { EmptyMessage } from '../../src/components/EmptyMessage';
import {
  EventBookmarkReminder,
  EventReminderSettings
} from '../../src/components/EventReminderControls';
import { ListComponent } from '../../src/components/ListComponent';
import { Modal } from '../../src/components/Modal';
import { ReminderLeadDaysPicker } from '../../src/components/ReminderLeadDaysPicker';
import { SectionHeader } from '../../src/components/SectionHeader';
import { SettingsToggle } from '../../src/components/SettingsToggle';
import { TextListItem } from '../../src/components/TextListItem';
import { PersonalizedPushSettings } from '../../src/components/settings';
import * as eventReminders from '../../src/pushNotifications/EventReminderLocalNotifications';
import {
  SETTINGS_SCREENS,
  SettingsScreen,
  confirmResetPersistentCaches,
  onActivatePushNotifications,
  onDeactivatePushNotifications
} from '../../src/screens/SettingsScreen';
import { handleSystemPermissions, setInAppPermission } from '../../src/pushNotifications';
import { SettingsContext, initialContext } from '../../src/SettingsProvider';

describe('SettingsScreen', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  const route = {};
  const resetCachesLabel = 'Persistente Caches zurücksetzen';

  beforeEach(() => {
    jest.clearAllMocks();
    useQuery.mockReturnValue({});
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    [false, false, true, true, true],
    [false, false, true, false, false],
    [true, false, true, false, true],
    [false, true, true, false, true],
    [true, true, true, true, true],
    [false, true, false, false, true]
  ])(
    'places the entry and sections with single reminders %s, category reminders %s, remote push %s, and remote categories %s',
    async (singleEnabled, categoryEnabled, showRemotePush, remoteCategories, showPushPage) => {
      const globalSettings = {
        ...initialContext.globalSettings,
        settings: {
          pushNotifications: showRemotePush,
          personalizedPush: {
            ...(remoteCategories || categoryEnabled
              ? {
                  categories: {
                    queryVariables: {
                      tagList: [
                        ...(remoteCategories ? ['news_item'] : []),
                        ...(categoryEnabled ? ['event_record'] : [])
                      ]
                    }
                  }
                }
              : {}),
            eventReminders: { singleEnabled }
          }
        }
      };
      const screen = (params) => (
        <SettingsContext.Provider value={{ ...initialContext, globalSettings }}>
          <SettingsScreen navigation={navigation} route={{ params }} />
        </SettingsContext.Provider>
      );
      let tree;
      await act(async () => {
        tree = renderer.create(screen());
      });
      const entries = tree.root.findByType(SectionList).props.sections.flatMap(({ data }) => data);
      expect(entries.includes(SETTINGS_SCREENS.EVENT_REMINDERS)).toBe(false);
      expect(entries.includes(SETTINGS_SCREENS.PERSONALIZED_PUSH)).toBe(showPushPage);

      await act(async () => {
        tree.update(screen({ setting: SETTINGS_SCREENS.PERSONALIZED_PUSH }));
      });
      const {
        children: entry,
        footer,
        showRemotePush: remoteToggle
      } = tree.root.findByType(PersonalizedPushSettings).props;
      expect(entry ? entry.props.item.params.setting : null).toBe(
        singleEnabled ? SETTINGS_SCREENS.EVENT_REMINDERS : null
      );
      if (entry) expect(entry.props.item.isHeadlineTitle).toBe(false);
      expect(footer?.(true).props.embeddedCategories ?? false).toBe(categoryEnabled);
      expect(remoteToggle).toBe(showRemotePush);

      await act(async () => {
        tree.update(screen({ setting: SETTINGS_SCREENS.EVENT_REMINDERS }));
      });
      const groups = tree.root.findAllByType(SectionHeader).map(({ props }) => props.title);
      expect(groups).not.toContain('Einzelne Erinnerungen');
      expect(tree.root.findAllByType(SettingsToggle)).toHaveLength(0);
      await act(async () => tree.unmount());
    }
  );

  it('lists available event categories and keeps a saved subscription usable when missing from the catalog', async () => {
    const previewSnapshot = { records: [], coverageThrough: '2099-06-30' };
    useQuery.mockImplementation(([key]) => ({
      data:
        key === 'event-reminder-categories'
          ? [{ id: '1', name: 'Kultur &#x2F; Musik' }]
          : previewSnapshot
    }));
    const local = {
      singles: {},
      exclusions: {},
      subscriptions: {
        2: {
          category: { id: '2', name: 'Sport &#47; Spiel' },
          rule: { kind: 'relative', leadDays: 3 }
        },
        3: {
          category: { id: '3', name: '&#196;rger &amp; Spa&szlig;' },
          paused: true,
          rule: { kind: 'relative', leadDays: 1 },
          syncedAt: Date.UTC(2026, 10, 25, 14),
          syncStatus: 'failed'
        }
      },
      categoryPlan: {}
    };
    const read = jest
      .spyOn(eventReminders, 'readEventReminderSettings')
      .mockImplementation(async () => ({ ...local }));
    const permission = jest
      .spyOn(eventReminders, 'getEventReminderPermission')
      .mockResolvedValue('allowed');
    const publish = () => DeviceEventEmitter.emit(eventReminders.EVENT_REMINDERS_CHANGED);
    const pause = jest
      .spyOn(eventReminders, 'pauseEventCategorySubscription')
      .mockImplementation(async (id) => {
        local.subscriptions[id].paused = true;
        publish();
      });
    const save = jest
      .spyOn(eventReminders, 'saveEventCategorySubscription')
      .mockImplementation(async (category, rule, _, __, { paused }) => {
        local.subscriptions[category.id] = {
          ...local.subscriptions[category.id],
          category,
          rule,
          paused
        };
        publish();
        return 'saved';
      });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const globalSettings = {
      settings: {
        personalizedPush: {
          categories: {
            queryVariables: { tagList: ['event_record'] },
            eventSectionTitle: 'Veranstaltungskategorien im Test'
          }
        }
      }
    };
    const screen = (children) => (
      <SettingsContext.Provider value={{ ...initialContext, globalSettings }}>
        {children}
      </SettingsContext.Provider>
    );
    const categoryPage = (params) => <SettingsScreen navigation={navigation} route={{ params }} />;
    let tree;
    await act(async () => {
      tree = renderer.create(
        screen(<EventReminderSettings embeddedCategories navigation={navigation} />)
      );
    });
    const [paused, available, subscribed] = tree.root
      .findAllByType(TextListItem)
      .map(({ props }) => props);
    expect(available.accessibilityLabel).toBe('Kultur / Musik (Taste)');
    expect(available.item.rightIcon).toBeUndefined();
    expect(paused.accessibilityLabel).toBe('Ärger & Spaß (Taste)');
    expect(paused.item.rightIcon).toBeUndefined();
    expect(subscribed.accessibilityLabel).toContain('Sport / Spiel, An');
    expect(available.item.bottomDivider).toBe(true);
    expect(subscribed.item.bottomDivider).toBe(false);
    expect(paused.item.params).toMatchObject({
      setting: SETTINGS_SCREENS.EVENT_REMINDER_CATEGORY,
      eventCategory: { id: '3' },
      title: 'Ärger & Spaß'
    });
    const containsText = (text) =>
      tree.root.findAll(
        (node) => typeof node.props.children === 'string' && node.props.children.includes(text)
      ).length > 0;
    const expectNoDeleteAction = () =>
      expect(
        tree.root.findAllByProps({ accessibilityLabel: 'Kategorie-Abo löschen' })
      ).toHaveLength(0);
    expect(containsText('Veranstaltungskategorien im Test')).toBe(true);
    expect(tree.root.findAllByType(SettingsToggle)).toHaveLength(0);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    await act(async () => tree.update(screen(categoryPage(paused.item.params))));
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    const toggle = (title = 'Erinnerungen für diese Kategorie') =>
      tree.root.findAllByType(SettingsToggle).find(({ props }) => props.item.title === title)?.props
        .item;
    const picker = () => tree.root.findByType(ReminderLeadDaysPicker).props;
    const expectRuleControlsHidden = () => {
      expect(tree.root.findAllByType(ReminderLeadDaysPicker)).toHaveLength(0);
      expect(toggle('Feste Uhrzeit')).toBeUndefined();
      expect(tree.root.findAllByType(Button)).toHaveLength(0);
      expect(containsText('Planungsdetails')).toBe(false);
    };
    const modes = { singleEnabled: false, categoryEnabled: true };
    expect(toggle()).toMatchObject({ value: false, bottomDivider: false });
    expectRuleControlsHidden();
    expectNoDeleteAction();
    await act(async () => toggle().onActivate(jest.fn()));
    expect(save).toHaveBeenLastCalledWith(
      paused.item.params.eventCategory,
      { kind: 'relative', leadDays: 1 },
      previewSnapshot,
      modes,
      { paused: false }
    );
    expect(toggle()).toMatchObject({ value: true, bottomDivider: true });
    expect(picker()).toMatchObject({ selectedLeadDays: 1, maxLeadDays: 14 });
    expect(containsText('Keine passenden Termine')).toBe(false);
    expect(containsText('Derzeit keine Erinnerungen geplant.')).toBe(true);
    act(() => picker().onSelectLeadDays(0));
    expect(toggle('Feste Uhrzeit').description).toContain('Eine Stunde vor Veranstaltungsbeginn');
    expect(toggle('Feste Uhrzeit').bottomDivider).toBe(false);
    act(() => toggle('Feste Uhrzeit').onActivate());
    expect(toggle('Feste Uhrzeit')).toMatchObject({ value: true, bottomDivider: true });
    act(() => picker().onSelectLeadDays(14));
    expect(containsText('Keine passenden Termine in der Vorschau.')).toBe(true);
    await act(async () => tree.root.findByType(Button).props.onPress());
    const rule = { kind: 'relative', leadDays: 14, time: '12:00' };
    expect(save).toHaveBeenLastCalledWith(
      paused.item.params.eventCategory,
      rule,
      previewSnapshot,
      modes,
      { paused: false }
    );
    expect(toggle().value).toBe(true);
    expectNoDeleteAction();
    expect(containsText('Derzeit keine Erinnerungen geplant.')).toBe(true);
    expect(containsText('Keine passenden Termine in der Vorschau.')).toBe(false);
    expect(containsText('Letzter erfolgreicher Abgleich')).toBe(true);
    expect(containsText('Datenabgleich derzeit nicht möglich')).toBe(true);
    expect(containsText('Planungsdetails')).toBe(false);
    expect(containsText('Derzeit keine bestätigte Planungsabdeckung.')).toBe(false);
    local.categoryPlan = {
      first: { categoryId: '3', status: 'scheduled', when: Date.UTC(2099, 5, 1, 10) },
      pending: { categoryId: '3', status: 'capacity', when: Date.UTC(2099, 5, 2, 10) }
    };
    await act(async () => publish());
    expect(containsText('1 Erinnerung geplant.')).toBe(true);
    expect(containsText('1 Erinnerung konnte noch nicht geplant werden.')).toBe(true);
    expect(containsText('Bestätigte Planung bis')).toBe(true);
    expect(containsText('Keine passenden Termine in der Vorschau.')).toBe(false);
    act(() => {
      picker().onSelectLeadDays(7);
      toggle('Feste Uhrzeit').onDeactivate();
    });
    act(() => toggle().onDeactivate(jest.fn()));
    const confirm = async () => {
      await act(async () =>
        alert.mock.lastCall[2].find(({ style }) => style === 'destructive').onPress()
      );
    };
    expect(pause).not.toHaveBeenCalled();
    await confirm();
    expect(pause).toHaveBeenCalledWith('3', modes);
    expect(toggle().value).toBe(false);
    expectRuleControlsHidden();
    expectNoDeleteAction();
    await act(async () => toggle().onActivate(jest.fn()));
    expect(save).toHaveBeenLastCalledWith(
      paused.item.params.eventCategory,
      rule,
      previewSnapshot,
      modes,
      { paused: false }
    );
    expect(picker().selectedLeadDays).toBe(14);
    expect(toggle('Feste Uhrzeit').value).toBe(true);
    expect(containsText('12:00')).toBe(true);
    permission.mockResolvedValue('app');
    await act(async () => tree.update(screen(categoryPage(subscribed.item.params))));
    expect(toggle()).toMatchObject({ value: true, isDisabled: false });
    expectRuleControlsHidden();
    expect(containsText('Benachrichtigungen sind derzeit deaktiviert.')).toBe(true);
    permission.mockResolvedValue('system');
    await act(async () => tree.update(screen(categoryPage(available.item.params))));
    expect(toggle()).toMatchObject({ value: false, isDisabled: true });
    expectRuleControlsHidden();

    const renderActions = jest.fn(() => null);
    permission.mockResolvedValue('allowed');
    await act(async () =>
      tree.update(
        screen(
          <EventBookmarkReminder
            eventId="1"
            modes={modes}
            categories={[paused.item.params.eventCategory]}
            occurrences={[{ eventId: '1', occurrenceId: '1', title: 'Test', date: '2099-06-15' }]}
            navigation={navigation}
            renderActions={renderActions}
          />
        )
      )
    );
    act(() => renderActions.mock.lastCall[0](true, jest.fn()));
    expect(tree.root.findByType(Modal)).toBeTruthy();
    const bookmarkToggle = toggle('Push-Benachrichtigungen');
    expect(bookmarkToggle.value).toBe(true);
    act(() => bookmarkToggle.onDeactivate(jest.fn()));
    expect(alert.mock.lastCall[0]).toBe('Kategorie-Abo deaktivieren');
    expectNoDeleteAction();
    await act(async () => tree.unmount());
    alert.mockRestore();
    pause.mockRestore();
    save.mockRestore();
    permission.mockRestore();
    read.mockRestore();
  });

  it('keeps saving a multi-date bookmark separate from enabling and removing reminders', async () => {
    const permission = jest
      .spyOn(eventReminders, 'getEventReminderPermission')
      .mockResolvedValue('allowed');
    const save = jest.spyOn(eventReminders, 'saveEventReminder').mockResolvedValue('scheduled');
    const pause = jest.spyOn(eventReminders, 'pauseEventRemindersForEvent').mockResolvedValue();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const renderActions = jest.fn(() => null);
    const toggleBookmark = jest.fn();
    const modes = { singleEnabled: true, categoryEnabled: false };
    const occurrence = {
      eventId: '1',
      occurrenceId: '1',
      title: 'Test',
      date: '2099-06-15',
      time: '20:00'
    };
    const later = { ...occurrence, occurrenceId: '2', date: '2099-06-16' };
    const event = (
      <EventBookmarkReminder
        eventId="1"
        modes={modes}
        categories={[]}
        occurrences={[occurrence, later]}
        navigation={navigation}
        renderActions={renderActions}
      />
    );
    let tree;
    await act(async () => {
      tree = renderer.create(event);
    });
    const modal = () => tree.root.findByType(Modal);
    const modalAction = (label) =>
      modal()
        .findAllByType(TouchableOpacity)
        .find(({ props }) => props.accessibilityLabel === label);
    const pushToggle = () => modal().findByType(SettingsToggle).props.item;
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    await act(async () => renderActions.mock.lastCall[0](false, toggleBookmark));
    expect(toggleBookmark).toHaveBeenCalledWith(true, false);
    expect(alert).not.toHaveBeenCalled();
    expect(pushToggle()).toMatchObject({ value: false, isDisabled: false, bottomDivider: false });
    expect(modal().findAllByType(TextListItem)).toHaveLength(0);
    expect(modal().findAllByType(Button)).toHaveLength(0);
    expect(modalAction('Aus Merkliste entfernen')).toBeDefined();
    act(() => modalAction('Schließen').props.onPress());
    expect(permission).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);

    act(() => renderActions.mock.lastCall[0](true, toggleBookmark));
    expect(toggleBookmark).toHaveBeenCalledTimes(1);
    const openedModal = modal();
    act(() => pushToggle().onActivate());
    expect(pushToggle()).toMatchObject({ value: true, bottomDivider: true });
    expect(save).not.toHaveBeenCalled();
    act(() => openedModal.findAllByType(TextListItem)[1].props.item.onPress());
    expect(modal()).toBe(openedModal);
    expect(modal().findAllByProps({ children: 'Tag(e) vor Veranstaltung' }).length).toBeGreaterThan(
      0
    );
    expect(
      modal()
        .findAllByType(ListItem)
        .filter(({ props }) => props.accessibilityRole === 'button')
        .map(({ props }) => props.accessibilityLabel)
    ).toEqual(['Uhrzeit ändern, 20:00']);
    expect(
      modal().findAll(
        ({ props }) =>
          typeof props.children === 'string' && props.children.startsWith('Erinnerung am')
      )
    ).toHaveLength(0);
    act(() => modal().findByType(ReminderLeadDaysPicker).props.onSelectLeadDays(14));
    await act(async () => modal().findByType(Button).props.onPress());
    expect(save).toHaveBeenCalledWith(later, { kind: 'relative', leadDays: 14 }, modes, undefined);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);

    const removeText = {
      bookmarkRemoveLabel: 'Aus Favoriten entfernen',
      bookmarkRemoveConfirmation: 'Einzelne Erinnerungen für diesen Favoriten werden deaktiviert.'
    };
    await act(async () =>
      tree.update(
        <SettingsContext.Provider
          value={{
            ...initialContext,
            globalSettings: { settings: { personalizedPush: { eventReminders: removeText } } }
          }}
        >
          {event}
        </SettingsContext.Provider>
      )
    );
    act(() => renderActions.mock.lastCall[0](true, toggleBookmark));
    const removal = modalAction(removeText.bookmarkRemoveLabel);
    const modalControls = modal().findAll(
      (node) => node === removal || node.type === SettingsToggle
    );
    expect(modalControls[0]).toBe(removal);
    act(() => removal.props.onPress());
    expect(alert.mock.lastCall.slice(0, 2)).toEqual([
      removeText.bookmarkRemoveLabel,
      removeText.bookmarkRemoveConfirmation
    ]);
    expect(pause).not.toHaveBeenCalled();
    expect(toggleBookmark).toHaveBeenCalledTimes(1);
    const [cancel, confirm] = alert.mock.lastCall[2];
    expect(cancel.style).toBe('cancel');
    pause.mockRejectedValueOnce(new Error('Native cancellation failed'));
    await act(async () => confirm.onPress());
    expect(toggleBookmark).toHaveBeenCalledTimes(1);
    expect(modalAction(removeText.bookmarkRemoveLabel)).toBeDefined();
    act(() => modalAction(removeText.bookmarkRemoveLabel).props.onPress());
    await act(async () => alert.mock.lastCall[2][1].onPress());
    expect(pause).toHaveBeenLastCalledWith('1', modes);
    expect(toggleBookmark).toHaveBeenLastCalledWith(false);
    expect(pause.mock.invocationCallOrder[1]).toBeLessThan(
      toggleBookmark.mock.invocationCallOrder[1]
    );
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    await act(async () => tree.unmount());
    alert.mockRestore();
    pause.mockRestore();
    permission.mockRestore();
    save.mockRestore();
  });

  it('hides paused single reminders from settings and restores them from the event detail', async () => {
    const entry = (id, status) => ({
      occurrence: { eventId: id, occurrenceId: id, title: id, date: '2099-06-15', time: '20:00' },
      rule: { kind: 'relative', leadDays: 1 },
      status
    });
    const savedRule = { kind: 'relative', leadDays: 7, time: '09:30' };
    const local = {
      singles: {
        '1:1': { ...entry('1', 'scheduled'), rule: savedRule },
        '2:2': entry('2', 'elapsed'),
        '3:3': entry('3', 'paused')
      },
      subscriptions: {}
    };
    const read = jest
      .spyOn(eventReminders, 'readEventReminderSettings')
      .mockImplementation(async () => ({ ...local }));
    const pauseReminder = jest
      .spyOn(eventReminders, 'pauseEventReminder')
      .mockImplementation(async () => {
        local.singles['1:1'].status = 'paused';
        DeviceEventEmitter.emit(eventReminders.EVENT_REMINDERS_CHANGED);
      });
    const saveReminder = jest
      .spyOn(eventReminders, 'saveEventReminder')
      .mockImplementation(async () => {
        local.singles['1:1'].status = 'scheduled';
        DeviceEventEmitter.emit(eventReminders.EVENT_REMINDERS_CHANGED);
        return 'scheduled';
      });
    const reminderSettings = (
      <SettingsContext.Provider
        value={{
          globalSettings: {
            settings: { personalizedPush: { eventReminders: { singleEnabled: true } } }
          }
        }}
      >
        <EventReminderSettings navigation={navigation} />
      </SettingsContext.Provider>
    );
    let tree;
    await act(async () => {
      tree = renderer.create(reminderSettings);
    });
    const list = tree.root.findByType(ListComponent).props;
    expect(list).toMatchObject({ query: 'eventRecords', horizontal: false, sectionByDate: true });
    expect(list.ListEmptyComponent.type).toBe(EmptyMessage);
    expect(list.ListEmptyComponent.props).toEqual({
      title: 'Sie haben keine aktiven Einzelerinnerungen.',
      showIcon: true
    });
    expect(list.navigation).toBe(navigation);
    expect(list.data.map(({ id }) => id)).toEqual(['1:1']);
    const action = (label) =>
      tree.root
        .findByType(Modal)
        .findAllByType(TouchableOpacity)
        .find(({ props }) => props.accessibilityLabel === label);
    act(() => list.data[0].onPress());
    expect(action('Einzelerinnerung löschen')).toBeUndefined();
    const toggle = () => tree.root.findByType(Modal).findByType(SettingsToggle).props.item;
    expect(toggle().value).toBe(true);
    expect(action('Erinnerung deaktivieren')).toBeUndefined();
    await act(async () => toggle().onDeactivate(jest.fn()));
    const modes = { singleEnabled: true, categoryEnabled: false };
    const { occurrence } = local.singles['1:1'];
    expect(pauseReminder).toHaveBeenCalledWith(occurrence, modes);
    expect(tree.root.findByType(ListComponent).props.data).toEqual([]);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);

    const renderActions = jest.fn(() => null);
    await act(async () => {
      tree.update(
        <EventBookmarkReminder
          eventId="1"
          categories={[]}
          modes={modes}
          navigation={navigation}
          occurrences={[occurrence]}
          renderActions={renderActions}
        />
      );
    });
    act(() => renderActions.mock.lastCall[0](true, jest.fn()));
    expect(action('Einzelerinnerung löschen')).toBeUndefined();
    expect(action('Erinnerung deaktivieren')).toBeUndefined();
    expect(toggle().value).toBe(false);
    expect(tree.root.findAllByType(Button)).toHaveLength(0);
    act(() => toggle().onActivate());
    const save = tree.root.findByType(Button);
    expect(save.props.title).toBe('Speichern');
    await act(async () => save.props.onPress());
    expect(saveReminder).toHaveBeenCalledWith(occurrence, savedRule, modes, undefined);
    await act(async () => tree.update(reminderSettings));
    expect(tree.root.findByType(ListComponent).props.data.map(({ id }) => id)).toEqual(['1:1']);
    await act(async () => tree.unmount());
    pauseReminder.mockRestore();
    saveReminder.mockRestore();
    read.mockRestore();
  });

  it.each([
    ['app', 'Aktivieren Sie Push-Benachrichtigungen in den App-Einstellungen.'],
    ['system', 'Aktivieren Sie Benachrichtigungen in den Systemeinstellungen.']
  ])(
    'shows the %s permission guidance inside the bookmark modal when saving a reminder',
    async (permission, message) => {
      const checkPermission = jest
        .spyOn(eventReminders, 'getEventReminderPermission')
        .mockResolvedValue(permission);
      const save = jest.spyOn(eventReminders, 'saveEventReminder').mockResolvedValue('permission');
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const openSystemSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
      const occurrence = {
        eventId: '1',
        occurrenceId: '1',
        title: 'Test',
        date: '2099-06-15',
        time: '20:00'
      };
      const renderActions = jest.fn(() => null);
      let tree;
      await act(async () => {
        tree = renderer.create(
          <EventBookmarkReminder
            eventId="1"
            modes={{ singleEnabled: true, categoryEnabled: false }}
            categories={[]}
            occurrences={[occurrence]}
            navigation={navigation}
            renderActions={renderActions}
          />
        );
      });
      const toggle = jest.fn();
      await act(async () => renderActions.mock.lastCall[0](false, toggle));
      const modal = tree.root.findByType(Modal);
      expect(toggle).toHaveBeenCalledWith(true, false);
      expect(checkPermission).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
      act(() => modal.findByType(SettingsToggle).props.item.onActivate());
      await act(async () => modal.findByType(Button).props.onPress());
      expect(save).toHaveBeenCalledTimes(1);
      expect(tree.root.findAllByType(Modal)).toHaveLength(1);
      expect(modal.findAllByProps({ children: message }).length).toBeGreaterThan(0);
      expect(alert).not.toHaveBeenCalled();
      const settingsLabel =
        permission === 'app' ? 'App-Einstellungen öffnen' : 'Systemeinstellungen öffnen';
      const settings = modal
        .findAllByType(TouchableOpacity)
        .find(({ props }) => props.accessibilityLabel === settingsLabel);
      act(() => settings.props.onPress());
      expect(tree.root.findAllByType(Modal)).toHaveLength(0);
      if (permission === 'app') {
        expect(navigation.navigate).toHaveBeenCalledWith('Settings', {
          setting: SETTINGS_SCREENS.PERSONALIZED_PUSH,
          title: 'Push-Benachrichtigungen'
        });
      } else {
        expect(openSystemSettings).toHaveBeenCalledTimes(1);
      }
      await act(async () => tree.unmount());
      checkPermission.mockRestore();
      openSystemSettings.mockRestore();
      alert.mockRestore();
    }
  );

  it('shows a dev-only persistent cache reset link and clears caches after confirmation', async () => {
    jest.mocked(clearPersistentCaches).mockResolvedValue(undefined);
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const globalSettings = {
      ...initialContext.globalSettings,
      settings: {
        pushNotifications: false
      }
    };
    let tree;

    await act(async () => {
      tree = renderer.create(
        <SettingsContext.Provider value={{ ...initialContext, globalSettings }}>
          <SettingsScreen navigation={navigation} route={route} />
        </SettingsContext.Provider>
      );
    });

    expect(tree.root.findAllByProps({ children: resetCachesLabel }).length).toBeGreaterThan(0);

    const resetLink = tree.root
      .findAllByType(TouchableOpacity)
      .find((node) => node.findAllByProps({ children: resetCachesLabel }).length > 0);

    await act(async () => {
      resetLink.props.onPress();
    });

    expect(alertSpy).toHaveBeenCalledWith(
      'Persistente Caches zurücksetzen',
      'Sollen die persistenten Caches zurückgesetzt werden?',
      expect.arrayContaining([
        expect.objectContaining({ text: 'Abbrechen', style: 'cancel' }),
        expect.objectContaining({ text: 'Zurücksetzen' })
      ]),
      { cancelable: true }
    );

    const confirmButton = alertSpy.mock.calls[0][2][1];

    await act(async () => {
      await confirmButton.onPress();
    });

    expect(clearPersistentCaches).toHaveBeenCalledTimes(1);
    alertSpy.mockRestore();
  });

  it('surfaces persistent cache reset failures from the confirm action', async () => {
    const error = new Error('cache reset failed');
    jest.mocked(clearPersistentCaches).mockRejectedValue(error);
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    confirmResetPersistentCaches();

    const confirmButton = alertSpy.mock.calls[0][2][1];

    await act(async () => {
      await confirmButton.onPress();
    });

    expect(clearPersistentCaches).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      'An error occurred while resetting persistent caches:',
      error
    );
    expect(alertSpy).toHaveBeenLastCalledWith(
      'Fehler',
      'Persistente Caches konnten nicht zurückgesetzt werden.'
    );
    warnSpy.mockRestore();
    alertSpy.mockRestore();
  });
});

describe('push notification toggle completion', () => {
  beforeEach(() => jest.clearAllMocks());

  it('waits for registration before reporting successful activation', async () => {
    handleSystemPermissions.mockResolvedValue(true);
    let complete;
    setInAppPermission.mockReturnValue(
      new Promise((resolve) => {
        complete = resolve;
      })
    );
    const revert = jest.fn();
    let settled = false;
    const result = onActivatePushNotifications(revert).then((value) => {
      settled = true;
      return value;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    complete(true);
    await expect(result).resolves.toBe(true);
    expect(revert).not.toHaveBeenCalled();
  });

  it('reports denied system permission as an unsuccessful activation', async () => {
    handleSystemPermissions.mockResolvedValue(false);
    const revert = jest.fn();
    await expect(onActivatePushNotifications(revert)).resolves.toBe(false);
    expect(revert).toHaveBeenCalledTimes(1);
    expect(setInAppPermission).not.toHaveBeenCalled();
  });

  it.each([onActivatePushNotifications, onDeactivatePushNotifications])(
    'reverts the toggle on failed server transitions',
    async (toggle) => {
      handleSystemPermissions.mockResolvedValue(true);
      setInAppPermission.mockResolvedValue(false);
      const revert = jest.fn();
      await expect(toggle(revert)).resolves.toBe(false);
      expect(revert).toHaveBeenCalledTimes(1);
    }
  );

  it('reverts activation when reading system permissions rejects', async () => {
    handleSystemPermissions.mockRejectedValue(new Error('permission read failed'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const revert = jest.fn();
    await expect(onActivatePushNotifications(revert)).resolves.toBe(false);
    expect(revert).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
