/* eslint-disable react/prop-types, @typescript-eslint/no-var-requires */
import React from 'react';
import { Alert, ScrollView } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { WasteCollectionScreen } from '../../src/screens/WasteCollectionScreen';
import { SettingsContext } from '../../src/SettingsProvider';
import { NetworkContext } from '../../src/NetworkProvider';

const mockRefetchStreet = jest.fn();
const mockRefetchTypes = jest.fn();
let mockStreet;
let mockTypes;
const mockNavigation = { setOptions: jest.fn(), navigate: jest.fn(), goBack: jest.fn() };

jest.mock('react-native-gesture-handler', () => ({
  ScrollView: jest.requireActual('react-native').ScrollView
}));
jest.mock('moment', () => {
  const moment = jest.requireActual('moment');
  moment.now = () => new Date('2026-11-02T12:00:00Z').valueOf();
  return moment;
});
jest.mock('../../src/SettingsProvider', () => ({
  SettingsContext: require('react').createContext({})
}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: require('react').createContext({})
}));
jest.mock('react-native-calendars', () => ({ Calendar: 'Calendar' }));
jest.mock('react-native-elements', () => ({ Overlay: 'Overlay', Divider: 'Divider' }));
jest.mock('../../src/components/DayComponent', () => ({ DayComponent: () => null }));
jest.mock('../../src/components/FeedbackFooter', () => ({ FeedbackFooter: () => null }));
jest.mock('../../src/components', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === '__esModule') return true;
        return name === 'renderArrow'
          ? jest.fn()
          : ['WasteList', 'WasteInputForm', 'CalendarListToggle', 'WasteHeader'].includes(name)
          ? name
          : ({ children }) => React.createElement(View, null, children);
      }
    }
  );
});
jest.mock('../../src/config', () => ({
  colors: {},
  consts: { CALENDAR: { DOT_SIZE: 4 } },
  device: { platform: 'ios' },
  normalize: (value) => value,
  texts: {
    wasteCalendar: {
      refresh: 'Aktualisieren',
      refreshFailed: 'Aktualisierung fehlgeschlagen',
      refreshOffline: 'Offline'
    }
  },
  Icon: { EditSetting: () => null, NamedIcon: () => null }
}));
jest.mock('../../src/helpers/calendarHelper', () => ({
  getCalendarTheme: () => ({}),
  setupLocales: jest.fn()
}));
jest.mock('../../src/helpers', () => ({
  parseListItemsFromQuery: (_, dates) =>
    Object.entries(dates).map(([listDate, value]) => ({ listDate, ...value })),
  momentFormat: jest.fn()
}));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    WASTE_STREET: 'wasteStreet',
    WASTE_ADDRESSES: 'wasteAddresses'
  }
}));
jest.mock('../../src/screens', () => ({}));
jest.mock('../../src/hooks', () => ({
  useKeyboardHeight: () => 0,
  useRenderSuggestions: () => ({
    setInputValue: jest.fn(),
    setInputValueCity: jest.fn(),
    setInputValueCitySelected: jest.fn()
  }),
  useTriggerExport: () => ({}),
  useWasteStreetEditRequest: jest.fn(),
  useWasteStreetRehydration: jest.fn(),
  useWasteStreet: ({ selectedStreetId }) => ({
    data: selectedStreetId ? mockStreet : undefined
  }),
  useWasteTypes: () => ({ data: mockTypes }),
  useWasteCollectionRefresh: () => async () => {
    const results = await Promise.allSettled([mockRefetchStreet(), mockRefetchTypes()]);
    const failure = results.find(({ status }) => status === 'rejected');
    if (failure) throw failure.reason;
  },
  useWasteUsedTypes: (...args) => require('../../src/hooks/waste').useWasteUsedTypes(...args),
  useWasteMarkedDates: (...args) => require('../../src/hooks/waste').useWasteMarkedDates(...args)
}));

const paper = { color: 'blue' };
const bio = { color: 'green' };
const street = (id, date, type = 'paper') => ({
  wasteAddresses: [
    { id, wasteLocationTypes: [{ wasteType: type, pickUpTimes: [{ pickupDate: date }] }] }
  ]
});
let tree;
let saved;
let online;
let hasHeaderSearchBarOption;
const render = () =>
  tree.update(
    <NetworkContext.Provider value={{ isConnected: online, isMainserverUp: online }}>
      <SettingsContext.Provider
        value={{
          globalSettings: {
            waste: saved,
            settings: { wasteAddresses: { hasExport: false, hasHeaderSearchBarOption } }
          }
        }}
      >
        <WasteCollectionScreen navigation={mockNavigation} route={{}} />
      </SettingsContext.Provider>
    </NetworkContext.Provider>
  );
const refresh = () => tree.root.findByType('WasteList').props.refreshControl.props.onRefresh();
const dates = () => tree.root.findByType('WasteList').props.data.map((item) => item.listDate);

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  saved = { streetId: 'A', selectedTypeKeys: ['paper'] };
  online = true;
  hasHeaderSearchBarOption = false;
  mockTypes = { paper };
  mockStreet = street('A', '2027-01-01');
  mockRefetchStreet.mockImplementation(async () => {
    mockStreet = street(saved.streetId, '2028-02-01', 'BIO A');
    render();
  });
  mockRefetchTypes.mockImplementation(async () => {
    mockTypes = { paper, 'BIO A': bio };
    render();
  });
  await act(async () => {
    tree = renderer.create(null);
    render();
  });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

it('reloads both sources and removes deleted dates without enabling an unselected Bio fraction', async () => {
  expect(dates()).toEqual(['2027-01-01']);
  await act(async () => {
    await refresh();
  });
  expect(mockRefetchStreet).toHaveBeenCalledTimes(1);
  expect(mockRefetchTypes).toHaveBeenCalledTimes(1);
  expect(dates()).toEqual([]);
  expect(saved.selectedTypeKeys).toEqual(['paper']);
});

it('shows newly configured Bio dates when there is no saved fraction decision', async () => {
  delete saved.selectedTypeKeys;
  await act(async () => {
    render();
  });
  await act(async () => {
    await refresh();
  });
  expect(dates()).toEqual(['2028-02-01']);
});

it('preserves an explicitly empty fraction selection', async () => {
  saved.selectedTypeKeys = [];
  await act(async () => {
    render();
  });
  await act(async () => {
    await refresh();
  });
  expect(dates()).toEqual([]);
  expect(saved.selectedTypeKeys).toEqual([]);
});

it('keeps cached dates offline and allows an explicit online retry after a failure', async () => {
  online = false;
  await act(async () => {
    render();
  });
  await act(async () => {
    await refresh();
  });
  expect(mockRefetchStreet).not.toHaveBeenCalled();
  expect(mockRefetchTypes).not.toHaveBeenCalled();
  expect(dates()).toEqual(['2027-01-01']);
  online = true;
  mockRefetchStreet.mockRejectedValueOnce(new Error('network'));
  await act(async () => {
    render();
  });
  await act(async () => {
    await refresh();
  });
  expect(Alert.alert).toHaveBeenCalled();
  expect(dates()).toEqual(['2027-01-01']);
  await act(async () => {
    await refresh();
  });
  expect(dates()).toEqual([]);
});

it('waits for both requests before allowing another refresh after one fails', async () => {
  let finishTypes;
  mockRefetchStreet.mockRejectedValueOnce(new Error('network'));
  mockRefetchTypes.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishTypes = resolve;
      })
  );
  let pending;
  await act(async () => {
    pending = refresh();
  });
  await act(async () => {
    await refresh();
  });
  expect(mockRefetchStreet).toHaveBeenCalledTimes(1);
  expect(mockRefetchTypes).toHaveBeenCalledTimes(1);
  expect(Alert.alert).not.toHaveBeenCalled();
  await act(async () => {
    finishTypes();
    await pending;
  });
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  await act(async () => {
    await refresh();
  });
  expect(mockRefetchStreet).toHaveBeenCalledTimes(2);
});

it('shows refreshed list data in the calendar after pull-to-refresh without another request', async () => {
  delete saved.selectedTypeKeys;
  await act(async () => {
    render();
  });
  expect(dates()).toEqual(['2027-01-01']);
  await act(async () => {
    await refresh();
  });
  expect(dates()).toEqual(['2028-02-01']);
  await act(async () => {
    tree.root.findByType('CalendarListToggle').props.setShowCalendar(true);
  });
  expect(Object.keys(tree.root.findByType('Calendar').props.markedDates)).toEqual(['2028-02-01']);
  expect(mockRefetchStreet).toHaveBeenCalledTimes(1);
  expect(mockRefetchTypes).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'shares refreshed dates between calendar and list with header search set to %s',
  async (headerSearch) => {
    hasHeaderSearchBarOption = headerSearch;
    delete saved.selectedTypeKeys;
    await act(async () => {
      render();
      tree.root.findByType('CalendarListToggle').props.setShowCalendar(true);
    });
    expect(Object.keys(tree.root.findByType('Calendar').props.markedDates)).toEqual(['2027-01-01']);
    const calendarScroll = tree.root.findByType(ScrollView);
    expect(calendarScroll.props.alwaysBounceVertical).toBe(true);
    expect(calendarScroll.props.contentContainerStyle.flexGrow).toBe(1);
    await act(async () => {
      await calendarScroll.props.refreshControl.props.onRefresh();
    });
    expect(Object.keys(tree.root.findByType('Calendar').props.markedDates)).toEqual(['2028-02-01']);
    await act(async () => {
      tree.root.findByType('CalendarListToggle').props.setShowCalendar(false);
    });
    expect(dates()).toEqual(['2028-02-01']);
    expect(mockRefetchStreet).toHaveBeenCalledTimes(1);
    expect(mockRefetchTypes).toHaveBeenCalledTimes(1);
  }
);

it('finishes a failed calendar refresh and retains cached dates for retry', async () => {
  mockRefetchStreet.mockRejectedValueOnce(new Error('network'));
  mockRefetchTypes.mockResolvedValue(undefined);
  await act(async () => {
    tree.root.findByType('CalendarListToggle').props.setShowCalendar(true);
  });
  await act(async () => {
    await tree.root.findByType(ScrollView).props.refreshControl.props.onRefresh();
  });
  expect(Alert.alert).toHaveBeenCalled();
  expect(tree.root.findByType(ScrollView).props.refreshControl.props.refreshing).toBe(false);
  expect(Object.keys(tree.root.findByType('Calendar').props.markedDates)).toEqual(['2027-01-01']);
});

it('shows the address form when a calendar refresh removes the saved address in header search mode', async () => {
  hasHeaderSearchBarOption = true;
  await act(async () => {
    render();
    tree.root.findByType('CalendarListToggle').props.setShowCalendar(true);
  });
  mockRefetchStreet.mockImplementationOnce(async () => {
    mockStreet = { wasteAddresses: [] };
    render();
  });

  await act(async () => {
    await tree.root.findByType(ScrollView).props.refreshControl.props.onRefresh();
  });

  expect(tree.root.findAllByType('Calendar')).toHaveLength(0);
  expect(tree.root.findAllByType('WasteInputForm')).toHaveLength(1);
});

it('suppresses a late refresh error after the user starts editing the address', async () => {
  hasHeaderSearchBarOption = true;
  let rejectStreet;
  mockRefetchStreet.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectStreet = reject;
      })
  );
  let pending;
  await act(async () => {
    pending = refresh();
  });
  await act(async () => {
    tree.root.findByType('WasteHeader').props.onPress();
  });

  expect(tree.root.findAllByType('WasteInputForm')).toHaveLength(1);
  await act(async () => {
    rejectStreet(new Error('network'));
    await pending;
  });
  expect(Alert.alert).not.toHaveBeenCalled();
});
