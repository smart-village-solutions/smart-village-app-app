import { act, render } from '@testing-library/react-native';
import React from 'react';
import { DeviceEventEmitter, FlatList } from 'react-native';

import { SettingsContext } from '../../src/SettingsProvider';
import { About, Widgets } from '../../src/components';
import { DiagonalGradient } from '../../src/components/DiagonalGradient';
import { SectionHeader } from '../../src/components/SectionHeader';
import { VersionNumber } from '../../src/components/VersionNumber';
import { Service } from '../../src/components/screens/Service';
import { useStaticContent } from '../../src/hooks';
import { HOME_MANUAL_REFRESH_EVENT } from '../../src/hooks/HomeRefresh';
import { HomeScreen } from '../../src/screens/HomeScreen';

const mockRenderItem = jest.fn(() => null);

jest.mock('expo-router/react-navigation', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../../src/ConfigurationsProvider', () => ({
  ConfigurationsContext: jest.requireActual('react').createContext({
    appDesignSystem: { widgets: { widgetStyle: { padding: 8 } } }
  })
}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/config', () => ({
  consts: { MATOMO_TRACKING: { SCREEN_VIEW: {} }, ROOT_ROUTE_NAMES: {} },
  normalize: (value) => value,
  texts: {
    homeCategoriesNews: {},
    homeButtons: {},
    homeTitles: { service: 'Service', about: 'Über uns' },
    screenTitles: { appSettings: 'Einstellungen' }
  }
}));
jest.mock('../../src/helpers', () => ({ graphqlFetchPolicy: jest.fn() }));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    NEWS_ITEMS: 'newsItems',
    POINTS_OF_INTEREST_AND_TOURS: 'pointsOfInterestAndTours',
    EVENT_RECORDS: 'eventRecords'
  }
}));
jest.mock('../../src/types', () => ({ ScreenName: { Index: 'Index' } }));
jest.mock('../../src/hooks/useTheme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../../src/hooks', () => ({
  useHomeRefresh: jest.fn(),
  useMatomoTrackScreenView: jest.fn(),
  usePermanentFilter: () => ({}),
  useRedeemLocalVouchers: jest.fn(),
  useRenderItem: () => mockRenderItem,
  useStaticContent: jest.fn(),
  useVersionCheck: jest.fn()
}));
jest.mock('../../src/components/DiagonalGradient', () => ({
  DiagonalGradient: jest.fn(({ children }) => children)
}));
jest.mock('../../src/components/screens/Service', () => ({ Service: jest.fn(() => null) }));
jest.mock('../../src/components/SectionHeader', () => ({ SectionHeader: jest.fn(() => null) }));
jest.mock('../../src/components/VersionNumber', () => ({ VersionNumber: jest.fn(() => null) }));
jest.mock('../../src/components', () => ({
  About: jest.requireActual('../../src/components/screens/About').About,
  HomeService: jest.requireActual('../../src/components/HomeService').HomeService,
  SafeAreaViewFlex: jest.requireActual('react-native').View,
  ConnectedImagesCarousel: () => null,
  Disturber: () => null,
  HomeButtons: () => null,
  HomeSection: () => null,
  LiveTicker: () => null,
  NewsSectionPlaceholder: () => null,
  Widgets: jest.fn(() => null)
}));

const renderHome = (homeScreenConfig, isDrawer = false) =>
  render(
    <SettingsContext.Provider
      value={{
        globalSettings: {
          ...(homeScreenConfig === undefined ? {} : { homeScreenConfig }),
          widgets: ['lunch'],
          sections: { headlineService: 'Dienste', headlineAbout: 'Kontakt' }
        }
      }}
    >
      <HomeScreen navigation={{}} route={{ params: { isDrawer } }} />
    </SettingsContext.Provider>
  );

const propsOf = (component) => component.mock.calls.map(([props]) => props);
const entries = [{ type: 'homeService' }, { type: 'about' }];

describe('homeScreenConfig', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useStaticContent.mockImplementation(({ name }) => ({ data: [{ title: name }] }));
  });

  afterEach(() => jest.useRealTimers());

  it('only emits the manual event on pull-to-refresh', () => {
    const listener = jest.fn();
    const subscription = DeviceEventEmitter.addListener(HOME_MANUAL_REFRESH_EVENT, listener);
    const home = renderHome();
    act(() => jest.advanceTimersByTime(500));
    expect(listener).not.toHaveBeenCalled();
    act(() => home.UNSAFE_getByType(FlatList).props.refreshControl.props.onRefresh());
    expect(listener).toHaveBeenCalledTimes(1);
    subscription.remove();
  });

  it.each([[undefined], [null], [[]]])('preserves the built-in layout for %j', (config) => {
    const home = renderHome(config, true);
    const sections = home.UNSAFE_getByType(FlatList).props.data;

    expect(sections.map((entry) => entry.type || entry.query)).toEqual([
      'liveTicker',
      'carousel',
      'widgets',
      'disturber',
      'newsItems',
      'pointsOfInterestAndTours',
      'eventRecords',
      'homeService',
      'homeButtons',
      'about'
    ]);
    expect(
      sections.filter((entry) => entry.query).map((entry) => entry.queryVariables)
    ).toMatchObject([
      { limit: 3 },
      { limit: 10, orderPoi: 'RAND', orderTour: 'RAND', onlyWithImage: true },
      { limit: 3, order: 'listDate_ASC' }
    ]);
    expect(propsOf(Widgets)).toMatchObject([{ widgetConfigs: ['lunch'] }]);
  });

  it.each([undefined, [], entries].map((config) => [config]))(
    'keeps drawer defaults for %j',
    (config) => {
      renderHome(config, true);

      expect(propsOf(useStaticContent).map(({ name }) => name)).toEqual([
        'homeService',
        'homeAbout'
      ]);
      expect(propsOf(SectionHeader).map(({ title }) => title)).toEqual(['Dienste', 'Kontakt']);
      expect(DiagonalGradient).toHaveBeenCalled();
      expect(VersionNumber).toHaveBeenCalled();
    }
  );

  it.each([undefined, [], entries].map((config) => [config]))(
    'keeps drawer sections out of tabs for %j',
    (config) => {
      renderHome(config);
      expect(useStaticContent).not.toHaveBeenCalled();
    }
  );

  it('applies visibility to query and static sections without overriding existing gates', () => {
    const hidden = { enabled: false };
    const home = renderHome([
      { type: 'widgets', visibility: hidden },
      { type: 'widgets', show: false, visibility: { enabled: true } },
      { type: 'about', visibility: { enabled: true } },
      { query: 'eventRecords', visibility: hidden },
      { query: 'newsItems' }
    ]);
    expect(Widgets).not.toHaveBeenCalled();
    expect(useStaticContent).not.toHaveBeenCalled();
    expect(
      home
        .UNSAFE_getByType(FlatList)
        .props.data.filter((entry) => entry.query)
        .map((entry) => entry.query)
    ).toEqual(['newsItems']);
  });

  it('omits restricted About links and empty service blocks', () => {
    const hidden = { title: 'Intern', visibility: { enabled: false } };
    useStaticContent.mockImplementation(({ name }) => ({
      data: name === 'homeService' ? [hidden] : [hidden, { title: 'Hilfe' }]
    }));
    renderHome(entries, true);
    expect(Service).not.toHaveBeenCalled();
    expect(propsOf(mockRenderItem).map(({ item }) => item.title)).toEqual(['Hilfe']);
  });

  it('keeps independent groups in order with shared styles and skips empty or hidden groups', () => {
    const custom = { widgetName: 'custom', text: 'Rathaus', additionalProps: { routeName: 'Web' } };
    renderHome([
      { type: 'widgets', widgets: ['weather', null, custom] },
      { type: 'widgets', widgets: [] },
      { type: 'widgets', show: false, widgets: ['water'] },
      { type: 'widgets' },
      { type: 'widgets', widgets: ['event', 'survey'] },
      { type: 'widgets', widgets: 'invalid' }
    ]);

    expect(propsOf(Widgets).map(({ widgetConfigs }) => widgetConfigs)).toEqual([
      ['weather', custom],
      ['lunch'],
      ['event', 'survey'],
      ['lunch']
    ]);
    for (const props of propsOf(Widgets)) {
      expect(props.widgetStyle).toEqual({ widgetStyle: { padding: 8 } });
    }
  });

  it('renders different service groups and an About block in tabs without leaking options', () => {
    renderHome([
      {
        type: 'homeService',
        navigationTypes: ['tab'],
        title: 'Schnellzugriff',
        publicJsonFile: 'quick',
        showGradient: false
      },
      {
        type: 'homeService',
        navigationTypes: ['drawer', 'tab'],
        title: 'Bürgerservice',
        publicJsonFile: 'citizen'
      },
      {
        type: 'about',
        navigationTypes: ['tab'],
        title: 'Öffnungszeiten',
        publicJsonFile: 'hours',
        showVersionNumber: false
      },
      { type: 'about', navigationTypes: ['tab'], show: false }
    ]);

    expect(propsOf(Service)).toMatchObject([
      { staticJsonName: 'quick', hasDiagonalGradientBackground: false },
      { staticJsonName: 'citizen', hasDiagonalGradientBackground: true }
    ]);
    expect(DiagonalGradient).toHaveBeenCalledTimes(1);
    expect(propsOf(SectionHeader).map(({ title }) => title)).toEqual([
      'Schnellzugriff',
      'Bürgerservice',
      'Öffnungszeiten'
    ]);
    expect(propsOf(useStaticContent).map(({ name }) => name)).toEqual([
      'quick',
      'citizen',
      'hours'
    ]);
    expect(VersionNumber).not.toHaveBeenCalled();
  });

  it('respects navigation exclusions and falls back for invalid options', () => {
    renderHome(
      [
        { type: 'about', navigationTypes: ['tab'] },
        { type: 'homeService', navigationTypes: [] },
        { type: 'homeService', navigationTypes: ['unknown'], title: 42, showGradient: 'false' },
        { type: 'about', navigationTypes: 'tab', showVersionNumber: 'false' }
      ],
      true
    );

    expect(propsOf(SectionHeader).map(({ title }) => title)).toEqual(['Dienste', 'Kontakt']);
    expect(DiagonalGradient).toHaveBeenCalled();
    expect(VersionNumber).toHaveBeenCalled();
  });

  it('also hides the version fallback for empty About content', () => {
    useStaticContent.mockReturnValue({ data: [] });
    renderHome([{ type: 'about', showVersionNumber: false }], true);
    expect(VersionNumber).not.toHaveBeenCalled();
  });

  it('keeps the standalone Settings link out of a shared home record', () => {
    const data = Object.freeze([Object.freeze({ title: 'Impressum' })]);
    useStaticContent.mockReturnValue({ data });
    const standalone = render(<About navigation={{}} withSettings />);
    expect(propsOf(mockRenderItem).map(({ item }) => item.title)).toEqual([
      'Impressum',
      'Einstellungen'
    ]);
    standalone.unmount();

    mockRenderItem.mockClear();
    renderHome([{ type: 'about', publicJsonFile: 'about' }], true);
    expect(propsOf(mockRenderItem).map(({ item }) => item.title)).toEqual(['Impressum']);
  });
});
