import React from 'react';
import { DeviceEventEmitter } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import renderer from 'react-test-renderer';

const mockRenderSuggestions = {
  setInputValue: jest.fn(),
  setInputValueCity: jest.fn(),
  setInputValueCitySelected: jest.fn()
};

const mockUsedTypes = {
  residual: { color: '#00aa00' }
};

const mockStreetData = {
  wasteAddresses: [{ id: '123', city: 'X', street: 'Y', zip: 'Z' }]
};

jest.mock('react-native-gesture-handler', () => ({
  ScrollView: jest.requireActual('react-native').ScrollView
}));

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: jest.fn()
}));

jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest
    .requireActual('react')
    .createContext({ isConnected: true, isMainserverUp: true })
}));

jest.mock('../../src/helpers/calendarHelper', () => ({
  setupLocales: jest.fn()
}));

jest.mock('../../src/helpers', () => ({
  momentFormat: jest.fn(() => '2026-07-08'),
  parseListItemsFromQuery: jest.fn(() => []),
  resolveWasteMarkedDatesForDisplay: jest.fn((markedDates) => markedDates)
}));

jest.mock('../../src/components', () => {
  const ReactLocal = require('react');

  return {
    AccessibilityHeader: () => ReactLocal.createElement('mock-accessibility-header'),
    BoldText: () => null,
    Button: 'mock-button',
    CalendarListToggle: () => null,
    DefaultKeyboardAvoidingView: ({ children, enabled }) =>
      ReactLocal.createElement('mock-keyboard-avoiding-view', { enabled }, children),
    DrawerHeader: () => ReactLocal.createElement('mock-drawer-header'),
    HeaderLeft: ({ backImage, onPress }) =>
      ReactLocal.createElement(
        'mock-header-left',
        { onPress },
        backImage ? backImage({ tintColor: '#111111' }) : null
      ),
    LoadingSpinner: () => null,
    RegularText: () => null,
    renderArrow: jest.fn(),
    SafeAreaViewFlex: ({ children }) => children,
    WasteCalendarLegend: () => null,
    WasteHeader: 'mock-waste-header',
    WasteInputForm: 'mock-waste-input',
    WasteList: 'mock-waste-list',
    Wrapper: ({ children }) => children,
    WrapperRow: ({ children, style }) =>
      ReactLocal.createElement('mock-wrapper-row', { style }, children)
  };
});

jest.mock('../../src/components/DayComponent', () => ({
  DayComponent: () => null
}));

jest.mock('../../src/components/FeedbackFooter', () => ({
  FeedbackFooter: 'mock-feedback-footer'
}));

jest.mock('../../src/hooks', () => ({
  useKeyboardHeight: jest.requireActual('../../src/hooks/keyboardHeight').useKeyboardHeight,
  useWasteStreetRehydration: jest.fn(),
  useWasteStreetEditRequest: jest.fn(),
  useRenderSuggestions: jest.fn(() => mockRenderSuggestions),
  useTriggerExport: jest.fn(() => ({
    triggerExport: jest.fn()
  })),
  useWasteMarkedDates: jest.fn(() => ({})),
  useWasteStreet: jest.fn(({ selectedStreetId }) => ({
    data: selectedStreetId ? mockStreetData : undefined,
    loading: false
  })),
  useWasteTypes: jest.fn(() => ({
    data: mockUsedTypes,
    loading: false
  })),
  useWasteUsedTypes: jest.fn(() => mockUsedTypes)
}));

jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    WASTE_STREET: 'wasteStreet'
  }
}));

jest.mock('../../src/types', () => ({
  ScreenName: {
    WasteCollectionSettings: 'WasteCollectionSettings'
  }
}));

jest.mock('../../src/config', () => {
  const ReactLocal = require('react');

  return {
    colors: {
      darkText: '#222222'
    },
    consts: {
      CALENDAR: {
        DOT_SIZE: 6
      },
      a11yLabel: {
        closeIcon: 'Schließen'
      }
    },
    device: {
      platform: 'ios'
    },
    Icon: {
      Close: () => null,
      EditSetting: (props: unknown) => ReactLocal.createElement('mock-edit-icon', props)
    },
    normalize: (value: number) => value,
    texts: {
      close: 'Schließen',
      wasteCalendar: {
        calendarIntro: 'Intro',
        exportButton: 'Export',
        hintCityAndStreet: 'Hint',
        hintStreet: 'Hint',
        wasteReminderFailedAction: 'Retry'
      }
    }
  };
});

import { useWasteStreet, useWasteTypes } from '../../src/hooks';
import { device } from '../../src/config';
import { SettingsContext } from '../../src/SettingsProvider';
import { createStyles, WasteCollectionScreen } from '../../src/screens/WasteCollectionScreen';

describe('WasteCollectionScreen header', () => {
  it('uses the active theme surface for the calendar day overlay', () => {
    expect(createStyles({ surface: '#1E1E1E' }).overlay).toMatchObject({
      backgroundColor: '#1E1E1E'
    });
  });

  it('renders settings before accessibility and keeps drawer at the far right', () => {
    const navigation = {
      goBack: jest.fn(),
      navigate: jest.fn(),
      setOptions: jest.fn()
    };

    let screenTree: renderer.ReactTestRenderer;
    renderer.act(() => {
      screenTree = renderer.create(
        <SettingsContext.Provider
          value={
            {
              globalSettings: {
                navigation: 'drawer',
                settings: {
                  wasteAddresses: {}
                },
                waste: {
                  streetId: 123,
                  selectedTypeKeys: []
                }
              }
            } as never
          }
        >
          <WasteCollectionScreen navigation={navigation as never} route={{} as never} />
        </SettingsContext.Provider>
      );
    });

    const headerRightConfig = navigation.setOptions.mock.calls.find(
      ([options]) => typeof options.headerRight === 'function'
    )?.[0];

    let headerTree: renderer.ReactTestRenderer;

    renderer.act(() => {
      headerTree = renderer.create(headerRightConfig.headerRight());
    });

    const renderedOrder = headerTree!.root.findAll(
      (node) => typeof node.type === 'string' && node.type.startsWith('mock-')
    );

    expect(renderedOrder.map((node) => node.type)).toEqual([
      'mock-wrapper-row',
      'mock-header-left',
      'mock-edit-icon',
      'mock-accessibility-header',
      'mock-drawer-header'
    ]);

    expect(headerTree!.root.findByType('mock-wrapper-row').props.style).toMatchObject({
      paddingRight: 8
    });
    expect(headerTree!.root.findByType('mock-edit-icon').props.size).toBe(20);

    renderer.act(() => {
      headerTree!.unmount();
      screenTree!.unmount();
    });
  });
});

describe('WasteCollectionScreen address form', () => {
  let tree: renderer.ReactTestRenderer | undefined;

  afterEach(() => {
    renderer.act(() => tree?.unmount());
    tree = undefined;
    device.platform = 'ios';
  });

  const renderAddressForm = () => {
    renderer.act(() => {
      tree = renderer.create(
        <SettingsContext.Provider
          value={{ globalSettings: { navigation: 'tab', settings: {}, waste: {} } } as never}
        >
          <WasteCollectionScreen
            navigation={{ setOptions: jest.fn() } as never}
            route={{} as never}
          />
        </SettingsContext.Provider>
      );
    });
    return tree!;
  };

  it.each(['ios', 'android'])('uses one keyboard avoidance mechanism on %s', (platform) => {
    device.platform = platform;
    const tree = renderAddressForm();
    const avoidingView = tree.root.find((node) => node.type === 'mock-keyboard-avoiding-view');

    expect(avoidingView.props.enabled).toBe(platform === 'android');
    expect(avoidingView.findByType(ScrollView).props.automaticallyAdjustKeyboardInsets).toBe(
      platform === 'ios'
    );
  });

  it('restores the feedback footer when the hidden keyboard frame still has a height', () => {
    const addressForm = renderAddressForm();
    const getFooter = () =>
      addressForm.root.findAll((node) => node.type === 'mock-feedback-footer');

    expect(getFooter()).toHaveLength(1);

    renderer.act(() => {
      DeviceEventEmitter.emit('keyboardDidShow', { endCoordinates: { height: 202, screenY: 200 } });
    });
    expect(getFooter()).toHaveLength(0);

    renderer.act(() => {
      DeviceEventEmitter.emit('keyboardDidHide', { endCoordinates: { height: 202, screenY: 402 } });
    });
    expect(getFooter()).toHaveLength(1);
  });
});

describe('WasteCollectionScreen street edit recovery', () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn(), setOptions: jest.fn() };
  let tree: renderer.ReactTestRenderer;
  let header: renderer.ReactTestRenderer | undefined;

  const screen = (twoStep: boolean) => (
    <SettingsContext.Provider
      value={
        {
          globalSettings: {
            settings: { wasteAddresses: { twoStep } },
            waste: { streetId: 123 }
          }
        } as never
      }
    >
      <WasteCollectionScreen navigation={navigation as never} route={{} as never} />
    </SettingsContext.Provider>
  );

  const latestHeader = () =>
    [...navigation.setOptions.mock.calls].reverse().find(([options]) => options.headerLeft)?.[0];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    renderer.act(() => {
      tree.unmount();
      header?.unmount();
    });
    header = undefined;
  });

  it.each([false, true])(
    'cancels an edit back to the confirmed street with twoStep=%s',
    (twoStep) => {
      renderer.act(() => {
        tree = renderer.create(screen(twoStep));
      });

      renderer.act(() => {
        tree.root.findByType('mock-waste-header').props.onPress();
      });
      expect(tree.root.findAllByType('mock-waste-input')).toHaveLength(1);
      expect(tree.root.findAllByType('mock-button')).toHaveLength(0);
      expect(useWasteStreet).toHaveBeenLastCalledWith({ selectedStreetId: 123 });

      renderer.act(() => {
        header = renderer.create(latestHeader().headerLeft());
      });
      renderer.act(() => {
        header!.root.findByType('mock-header-left').props.onPress();
      });

      expect(tree.root.findAllByType('mock-waste-input')).toHaveLength(0);
      expect(tree.root.findByType('mock-waste-header').props.locationData.street).toBe('Y');
      expect(tree.root.findAllByType('mock-waste-list')).toHaveLength(1);
      expect(navigation.goBack).not.toHaveBeenCalled();
    }
  );

  it('retries the saved address from the recovery form', async () => {
    const refetchStreet = jest.fn().mockResolvedValue(undefined);
    const refetchTypes = jest.fn().mockResolvedValue(undefined);
    jest.mocked(useWasteStreet).mockReturnValueOnce({
      data: { wasteAddresses: [] },
      loading: false,
      refetch: refetchStreet
    } as ReturnType<typeof useWasteStreet>);
    jest.mocked(useWasteTypes).mockReturnValueOnce({
      data: mockUsedTypes,
      loading: false,
      error: false,
      refetch: refetchTypes
    });

    renderer.act(() => {
      tree = renderer.create(screen(true));
    });
    expect(latestHeader().headerLeft().props.onPress).toBe(navigation.goBack);
    expect(tree.root.findAllByType('mock-waste-input')).toHaveLength(1);

    await renderer.act(async () => {
      await tree.root.findByProps({ title: 'Retry' }).props.onPress();
    });

    expect(refetchStreet).toHaveBeenCalledTimes(1);
    expect(refetchTypes).toHaveBeenCalledTimes(1);
    expect(useWasteStreet).toHaveBeenLastCalledWith({ selectedStreetId: 123 });
  });

  it.each([
    { wasteAddresses: [] },
    { wasteAddresses: [{ id: '123', city: 'X' }] },
    { wasteAddresses: [{ id: 'other', street: 'Different street' }] },
    undefined
  ])('offers address recovery when the current query returns %j', (data) => {
    renderer.act(() => {
      tree = renderer.create(screen(true));
    });
    renderer.act(() => {
      tree.root.findByType('mock-waste-header').props.onPress();
    });

    jest.mocked(useWasteStreet).mockReturnValueOnce({
      data,
      loading: false
    } as ReturnType<typeof useWasteStreet>);
    renderer.act(() => {
      tree.update(screen(true));
    });

    expect(tree.root.findAllByType('mock-waste-input')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-waste-header')).toHaveLength(0);
    expect(tree.root.findAllByType('mock-waste-list')).toHaveLength(0);
    expect(tree.root.findAllByType('mock-button')).toHaveLength(0);
    expect(latestHeader().headerLeft().props.onPress).toBe(navigation.goBack);
  });
});
