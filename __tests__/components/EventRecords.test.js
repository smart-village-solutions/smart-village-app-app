import { NavigationContext } from 'expo-router/react-navigation';
import { InMemoryCache } from 'apollo-cache-inmemory';
import { ApolloClient } from 'apollo-client';
import { ApolloLink, Observable } from 'apollo-link';
import React from 'react';
import { ApolloProvider } from 'react-apollo';
import { DeviceEventEmitter, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { ConfigurationsContext } from '../../src/ConfigurationsProvider';
import { NetworkContext } from '../../src/NetworkProvider';
import { PermanentFilterContext } from '../../src/PermanentFilterProvider';
import { SettingsContext } from '../../src/SettingsProvider';
import { Filter } from '../../src/components/filter';
import { DropdownFilter } from '../../src/components/filter/DropdownFilter';
import { EventRecords } from '../../src/components/screens/EventRecords';
import {
  GET_EVENT_RECORDS_ADDRESSES,
  GET_EVENT_RECORDS_AND_CATEGORIES
} from '../../src/queries/eventRecords';

jest.unmock('@apollo/react-hooks');

const mockRefetch = jest.fn();
jest.mock('react-query', () => ({ useInfiniteQuery: () => ({ refetch: mockRefetch }) }));
jest.mock('../../src/ConfigurationsProvider', () => ({
  ConfigurationsContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/PermanentFilterProvider', () => ({
  PermanentFilterContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/SettingsProvider', () => ({
  SettingsContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/hooks/useTheme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../../src/hooks/useThemeStyles', () => ({ useThemeStyles: () => ({}) }));
jest.mock('../../src/graphqlAuth', () => ({ AUTH_MODE_PUBLIC: 'public' }));
jest.mock('../../src/helpers/eventListHelper', () => ({ visibleAdditionalEventData: jest.fn() }));
jest.mock('../../src/ReactQueryClient', () => ({}));
jest.mock('../../src/queries', () => ({
  ...jest.requireActual('../../src/queries/types'),
  getQuery: (type) => {
    const queries = jest.requireActual('../../src/queries/eventRecords');
    return type === 'eventRecordsAddresses'
      ? queries.GET_EVENT_RECORDS_ADDRESSES
      : queries.GET_EVENT_RECORDS_AND_CATEGORIES;
  }
}));
jest.mock('../../src/reducers', () => ({ ResourceFiltersActions: { AddResourceFilter: 'save' } }));
jest.mock('../../src/types', () => ({ GenericType: {} }));
jest.mock('../../src/config', () => ({
  Icon: { Close: 'CloseIcon', Filter: 'FilterIcon' },
  colors: {},
  consts: { a11yLabel: {}, EVENT_SUGGESTION_BUTTON: { BOTTOM_FLOATING: 'bottom' } },
  normalize: (n) => n,
  texts: {
    accessibilityLabels: { actions: { close: 'Close' } },
    empty: {},
    filter: { filter: 'Apply', showFilter: 'Open' }
  }
}));
jest.mock('../../src/helpers', () => ({
  ...jest.requireActual('../../src/helpers/filterTypesHelper'),
  ...jest.requireActual('../../src/helpers/filterObjectHelper'),
  parseListItemsFromQuery: () => []
}));
jest.mock('../../src/hooks', () => ({
  useGenericItemEvents: () => ({ data: [] }),
  useLastKnownPosition: () => ({}),
  useLocationSettings: () => ({ locationSettings: {} }),
  useOpenWebScreen: jest.fn(),
  usePosition: () => ({}),
  useSystemPermission: jest.fn(),
  useVolunteerData: () => ({})
}));
jest.mock('../../src/components', () => jest.requireActual('../../src/components/DropdownHeader'));
jest.mock('../../src/components/DropdownSelect', () => ({ DropdownSelect: 'DropdownSelect' }));
jest.mock('../../src/components/Calendar', () => ({
  Calendar: 'Calendar',
  REFRESH_CALENDAR: 'refreshCalendar'
}));
jest.mock('../../src/components/CalendarListToggle', () => ({
  CalendarListToggle: 'CalendarListToggle'
}));
jest.mock('../../src/components/EmptyMessage', () => ({ EmptyMessage: 'EmptyMessage' }));
jest.mock('../../src/components/EventSuggestionButton', () => ({}));
jest.mock('../../src/components/filter', () =>
  jest.requireActual('../../src/components/filter/Filter')
);
jest.mock('../../src/components/filter/FilterComponent', () => ({
  FilterComponent: 'FilterComponent'
}));
jest.mock('../../src/components/Button', () => ({ Button: 'Button' }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: 'SafeAreaProvider',
  SafeAreaView: 'SafeAreaView'
}));
jest.mock('react-native-elements', () => ({ Divider: 'Divider', Header: 'Header' }));
jest.mock('../../src/components/ListComponent', () => ({ ListComponent: 'List' }));
jest.mock('../../src/components/LoadingContainer', () => ({ LoadingContainer: 'Loading' }));
jest.mock('../../src/components/SafeAreaViewFlex', () => ({ SafeAreaViewFlex: 'Screen' }));
jest.mock('../../src/components/Text', () => ({
  RegularText: 'RegularText',
  BoldText: 'BoldText'
}));
jest.mock('../../src/components/Wrapper', () => ({ Wrapper: 'Wrapper', WrapperRow: 'WrapperRow' }));

const addresses = (cities) => ({
  eventRecordsAddresses: cities.map((city) => ({ __typename: 'Address', city }))
});

describe('event location filters', () => {
  let client, tree, response, request, listeners;
  const save = jest.fn();
  const filter = () => tree.root.findByType(Filter).props;
  const cities = () => filter().filterTypes[0].data.map((item) => item.value);
  const pull = () =>
    act(async () => {
      await tree.root.findByType('List').props.refreshControl.props.onRefresh();
    });

  beforeEach(() => {
    jest.clearAllMocks();
    listeners = {};
    response = ['New'];
    request = jest.fn(
      () =>
        new Observable((observer) => {
          if (response instanceof Error) {
            observer.error(response);
            return;
          }
          observer.next({ data: addresses(response) });
          observer.complete();
        })
    );
    const cache = new InMemoryCache();
    cache.writeQuery({
      query: GET_EVENT_RECORDS_AND_CATEGORIES,
      data: { eventRecords: [], categories: [] }
    });
    client = new ApolloClient({ cache, link: new ApolloLink(request), resolvers: {} });
  });

  afterEach(async () => {
    await act(async () => tree?.unmount());
    tree = undefined;
    client.stop();
    jest.restoreAllMocks();
  });

  const render = async ({ cached, online = true, enabled = true, saved = {} } = {}) => {
    if (cached) client.writeQuery({ query: GET_EVENT_RECORDS_ADDRESSES, data: addresses(cached) });
    const navigation = {
      isFocused: () => true,
      addListener: (name, fn) => {
        listeners[name] = fn;
        return () => delete listeners[name];
      }
    };
    const resourceFilters = [{ dataResourceType: 'eventRecords', config: { location: {} } }];
    const screen = (
      <ApolloProvider client={client}>
        <NavigationContext.Provider value={navigation}>
          <NetworkContext.Provider value={{ isConnected: online, isMainserverUp: online }}>
            <SettingsContext.Provider
              value={{
                globalSettings: {
                  filter: { eventLocations: enabled },
                  settings: { calendarToggle: true }
                }
              }}
            >
              <ConfigurationsContext.Provider value={{ resourceFilters }}>
                <PermanentFilterContext.Provider
                  value={{
                    resourceFiltersState: { eventRecords: saved },
                    resourceFiltersDispatch: save
                  }}
                >
                  <EventRecords
                    navigation={navigation}
                    route={{ params: { query: 'eventRecords' } }}
                  />
                </PermanentFilterContext.Provider>
              </ConfigurationsContext.Provider>
            </SettingsContext.Provider>
          </NetworkContext.Provider>
        </NavigationContext.Provider>
      </ApolloProvider>
    );
    await act(async () => {
      if (tree) tree.update(screen);
      else tree = renderer.create(screen);
    });
  };

  it.each([undefined, ['Old'], ['Other']])(
    'loads the current list once with cache %j',
    async (cached) => {
      await render({ cached });
      expect(cities()).toEqual(['New']);
      expect(request).toHaveBeenCalledTimes(1);
      expect(client.readQuery({ query: GET_EVENT_RECORDS_ADDRESSES })).toEqual(addresses(response));
    }
  );

  it('refreshes events and locations on pull, then refreshes the filter when opened', async () => {
    await render();
    response = ['Changed'];
    await pull();
    expect(mockRefetch).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);
    expect(cities()).toEqual(response);
    response = ['Latest'];
    await act(async () => tree.root.findByType(TouchableOpacity).props.onPress());
    expect(cities()).toEqual(response);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('also refreshes the locations in calendar view', async () => {
    const emit = jest.spyOn(DeviceEventEmitter, 'emit');
    await render();
    await act(async () => tree.root.findByType('CalendarListToggle').props.setShowCalendar(true));
    response = ['Calendar'];
    await pull();
    expect(emit).toHaveBeenCalledWith('refreshCalendar');
    expect(mockRefetch).not.toHaveBeenCalled();
    expect(cities()).toEqual(response);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])(
    'stays offline with cached locations = %s and reloads on reconnect',
    async (hasCache) => {
      await render({ online: false, cached: hasCache ? ['Old'] : undefined });
      await pull();
      expect(request).not.toHaveBeenCalled();
      expect(cities()).toEqual(hasCache ? ['Old'] : []);
      await render();
      expect(cities()).toEqual(response);
      expect(request).toHaveBeenCalledTimes(1);
    }
  );

  it('keeps cached data and the selection on failure and recovers on the next pull', async () => {
    response = new Error('unavailable');
    await render({ cached: ['Old'], saved: { location: 'Old' } });
    await pull();
    expect(cities()).toEqual(['Old']);
    expect(filter().queryVariables.location).toBe('Old');
    expect(tree.root.findByType('List').props.refreshControl.props.refreshing).toBe(false);
    response = ['New'];
    await pull();
    expect(cities()).toEqual(response);
    expect(filter().queryVariables).not.toHaveProperty('location');
  });

  it('only removes unavailable saved locations and preserves other filters', async () => {
    const saved = { saveable: true, categoryId: '7', locations: ['New', 'Gone'] };
    await render({ cached: ['Gone'], saved });
    expect(filter().queryVariables).toEqual({ ...saved, locations: ['New'] });
    response = [];
    await pull();
    expect(cities()).toEqual([]);
    expect(save.mock.calls.pop()[0].payload.value).toEqual({ saveable: true, categoryId: '7' });
  });

  it('reloads on return without fetching on ordinary rerenders', async () => {
    await render();
    await act(async () => filter().setQueryVariables({ categoryId: '5' }));
    expect(request).toHaveBeenCalledTimes(1);
    response = ['Next'];
    await act(async () => {
      listeners.blur();
      listeners.focus();
    });
    expect(cities()).toEqual(response);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('shares the pending request between filter opening and pull-to-refresh', async () => {
    await render();
    response = ['Final'];
    await act(async () => {
      await Promise.all([
        filter().onOpen(),
        tree.root.findByType('List').props.refreshControl.props.onRefresh()
      ]);
    });
    expect(cities()).toEqual(response);
    expect(request).toHaveBeenCalledTimes(2);
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('does not restore an obsolete selection when applying a draft after a refresh', async () => {
    await render({ saved: { location: 'New', saveable: true } });
    expect(filter().queryVariables.location).toBe('New');
    response = ['Changed'];
    await act(async () => tree.root.findByType(TouchableOpacity).props.onPress());
    const draft = tree.root.findByType('FilterComponent').props;
    await act(async () => draft.setFilters({ ...draft.filters, categoryId: '7' }));
    await act(async () => tree.root.findByProps({ title: 'Apply' }).props.onPress());
    const expected = { categoryId: '7', saveable: true };
    expect(filter().queryVariables).toEqual(expected);
    expect(save.mock.calls.pop()[0].payload.value).toEqual(expected);
  });

  it('skips location requests when disabled', async () => {
    await render({ enabled: false });
    await pull();
    expect(request).not.toHaveBeenCalled();
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['categoryId', '7', false],
    ['categoryIds', ['7'], true],
    ['locations', ['Keep'], true]
  ])(
    'keeps %s values when changing dropdown selections',
    async (name, expected, multipleSelect) => {
      const setFilters = jest.fn();
      const value =
        name === 'locations' ? { value: 'Keep' } : { id: '7', filterValue: '7', value: 'Category' };
      await act(async () => {
        tree = renderer.create(
          <DropdownFilter
            name={name}
            multipleSelect={multipleSelect}
            setFilters={setFilters}
            filters={{ search: 'test' }}
            data={[{ ...value, index: 1 }]}
          />
        );
      });
      const { data, setData } = tree.root.findByType('DropdownSelect').props;
      await act(async () => setData(data.map((item) => ({ ...item, selected: item.index === 1 }))));
      expect(setFilters).toHaveBeenCalledWith({ search: 'test', [name]: expected });
      await act(async () => setData(data));
      expect(setFilters).toHaveBeenLastCalledWith({ search: 'test' });
    }
  );

  it('updates a mounted dropdown without changing the draft selection', async () => {
    const setFilters = jest.fn();
    const dropdown = (city) => (
      <DropdownFilter
        name="location"
        setFilters={setFilters}
        filters={{ location: 'Keep' }}
        data={['Keep', city].map((value, index) => ({
          value,
          filterValue: value,
          index: index + 1
        }))}
      />
    );
    await act(async () => {
      tree = renderer.create(dropdown('Old'));
    });
    await act(async () => tree.update(dropdown('New')));
    const { data } = tree.root.findByType('DropdownSelect').props;
    expect(data.filter((item) => item.index).map((item) => item.value)).toEqual(['Keep', 'New']);
    expect(data.find((item) => item.selected).value).toBe('Keep');
    expect(setFilters).not.toHaveBeenCalled();
  });
});
