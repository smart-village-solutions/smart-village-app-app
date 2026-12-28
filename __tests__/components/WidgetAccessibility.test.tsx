import { useNavigation } from 'expo-router/react-navigation';
import React from 'react';
import { render } from '@testing-library/react-native';
import { useQuery } from 'react-apollo';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { CustomWidget } from '../../src/components/widgets/CustomWidget';
import { DefaultWidget } from '../../src/components/widgets/DefaultWidget';
import { WeatherWidget } from '../../src/components/widgets/WeatherWidget';
import { WebWidget } from '../../src/components/widgets/WebWidget';
import { WidgetLayoutContext } from '../../src/components/widgets/WidgetLayoutContext';
import { themePalettes } from '../../src/config/colors';
import { getContrastRatio } from '../../src/helpers/themeHelper';
import { ThemeContext } from '../../src/ThemeContext';

jest.mock('expo-router/react-navigation', () => ({
  useNavigation: jest.fn()
}));

jest.mock('react-apollo', () => ({
  useQuery: jest.fn()
}));

jest.mock('../../src/config', () => ({
  consts: {
    a11yLabel: {
      button: '(Taste)'
    },
    POLL_INTERVALS: {
      WEATHER: 3600000
    }
  },
  Icon: {
    NamedIcon: () => null,
    Url: ({ color }: { color?: string }) => {
      const MockView = jest.requireActual('react-native').View;

      return <MockView testID="web-widget-icon" color={color} />;
    }
  },
  IconUrl: (props: Record<string, unknown>) => {
    const MockView = jest.requireActual('react-native').View;

    return <MockView {...props} testID="widget-svg" />;
  },
  normalize: (value: number) => value,
  texts: {
    screenTitles: {
      weather: 'Wetter'
    },
    widgets: {
      custom: 'Custom',
      weather: 'Wetter'
    }
  }
}));

jest.mock('../../src/components/Image', () => ({
  Image: (props: Record<string, unknown>) => {
    const MockView = jest.requireActual('react-native').View;

    return <MockView {...props} testID="widget-image" />;
  }
}));

jest.mock('../../src/components/Text', () => ({
  BoldText: ({ children }: { children?: React.ReactNode }) => children,
  RegularText: ({ children }: { children?: React.ReactNode }) => children
}));

jest.mock('../../src/components/Wrapper', () => ({
  WrapperRow: ({ children }: { children?: React.ReactNode }) => children,
  WrapperVertical: ({ children }: { children?: React.ReactNode }) => children
}));

jest.mock('../../src/helpers', () => ({
  graphqlFetchPolicy: () => 'cache-first',
  normalizeStyleValues: (value: unknown) => value
}));

jest.mock('../../src/hooks', () => ({
  useHomeRefresh: () => {}
}));

jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({
    isConnected: true,
    isMainserverUp: true
  })
}));

jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    WEATHER_MAP_CURRENT: 'WEATHER_MAP_CURRENT'
  },
  getQuery: () => 'WEATHER_QUERY'
}));

describe('Widget accessibility labels', () => {
  beforeEach(() => {
    (useNavigation as jest.Mock).mockReturnValue({ navigate: jest.fn() });
    (useQuery as jest.Mock).mockReturnValue({
      data: undefined,
      refetch: jest.fn()
    });
  });

  it('uses the widget title when no explicit accessibility label is provided', () => {
    const { UNSAFE_getByType } = render(
      <DefaultWidget Icon={() => null} onPress={() => {}} text="Wetter" />
    );

    expect(UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe('Wetter (Taste)');
  });

  it('prefers an explicit accessibility label on default widgets', () => {
    const { UNSAFE_getByType } = render(
      <DefaultWidget
        accessibilityLabel="Gehe zu Wetter"
        Icon={() => null}
        onPress={() => {}}
        text="Wetter"
      />
    );

    expect(UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe(
      'Gehe zu Wetter (Taste)'
    );
  });

  it.each(['light', 'dark'] as const)(
    'keeps an icon-only compact web widget visible in %s mode and honors an explicit color',
    (mode) => {
      const colors = themePalettes[mode];
      const content = (color?: string) => (
        <ThemeContext.Provider value={{ colors, mode, isDark: mode === 'dark' }}>
          <WidgetLayoutContext.Provider value={{ mode: 'compact' }}>
            <WebWidget widgetStyle={{ iconStyle: { color } }} />
          </WidgetLayoutContext.Provider>
        </ThemeContext.Provider>
      );
      const tree = render(content());
      const color = tree.getByTestId('web-widget-icon').props.color;

      expect(color).toBe(colors.textMuted);
      expect(getContrastRatio(color, colors.background)).toBeGreaterThanOrEqual(3);
      expect(getContrastRatio(color, colors.surface)).toBeGreaterThanOrEqual(3);

      tree.rerender(content('#123456'));

      expect(tree.getByTestId('web-widget-icon').props.color).toBe('#123456');
    }
  );

  it('renders a configured SVG with theme-aware icon style properties', () => {
    const { getByTestId, queryByTestId } = render(
      <DefaultWidget
        Icon={() => <View testID="default-widget-icon" />}
        onPress={() => {}}
        svg="https://example.com/widget.svg"
        text="SVG widget"
        widgetStyle={{
          iconStyle: {
            color: '#123456',
            fillColor: '#234567',
            strokeColor: '#345678',
            strokeWidth: 2
          }
        }}
      />
    );

    expect(getByTestId('widget-svg').props).toEqual(
      expect.objectContaining({
        color: '#123456',
        fillColor: '#234567',
        iconName: 'https://example.com/widget.svg',
        isMonochrome: true,
        strokeColor: '#345678',
        strokeWidth: 2
      })
    );
    expect(queryByTestId('default-widget-icon')).toBeNull();
  });

  it('keeps an existing image configuration ahead of the optional SVG', () => {
    const { getByTestId, queryByTestId } = render(
      <DefaultWidget
        Icon={() => <View testID="default-widget-icon" />}
        image={{ uri: 'https://example.com/widget.png' }}
        onPress={() => {}}
        svg="https://example.com/widget.svg"
        text="Image widget"
      />
    );

    expect(getByTestId('widget-image').props.source).toEqual({
      uri: 'https://example.com/widget.png'
    });
    expect(queryByTestId('widget-svg')).toBeNull();
    expect(queryByTestId('default-widget-icon')).toBeNull();
  });

  it('applies the configured tint only to the custom widget image', () => {
    const widget = (tintColor?: string) => (
      <CustomWidget
        additionalProps={{
          image: { uri: 'https://example.com/widget.png', tintColor },
          routeName: 'Web'
        }}
        text="Schwarzes Brett"
      />
    );
    const tree = render(widget('#1F90BC'));

    expect(StyleSheet.flatten(tree.getByTestId('widget-image').props.style).tintColor).toBe(
      '#1F90BC'
    );
    tree.rerender(widget());
    expect(
      StyleSheet.flatten(tree.getByTestId('widget-image').props.style).tintColor
    ).toBeUndefined();
  });

  it('describes external web widgets with their target host', () => {
    const { UNSAFE_getByType } = render(
      <WebWidget additionalProps={{ webUrl: 'https://www.magdeburg.de' }} text="Website" />
    );

    expect(UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe(
      'Gehe zu magdeburg.de (Taste)'
    );
  });

  it('describes weather widgets with current value and destination', () => {
    (useQuery as jest.Mock).mockReturnValue({
      data: {
        weatherMap: {
          current: {
            temp: 19.2,
            weather: [{ description: 'leicht bewölkt', icon: '02d' }]
          }
        }
      },
      refetch: jest.fn()
    });

    const { UNSAFE_getByType } = render(<WeatherWidget text="Wetter" />);

    expect(UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe(
      'Wetter (Aktuell 19 °C) (Gehe zur Wetterübersicht) (Taste)'
    );
  });

  it('merges custom widget label text with an explicit destination label', () => {
    const { UNSAFE_getByType } = render(
      <CustomWidget
        additionalProps={{
          accessibilityActionLabel: 'Gehe zum Beteiligungsportal',
          accessibilityLabel: 'Beteiligung',
          routeName: 'Web'
        }}
        text="Beteiligung"
      />
    );

    expect(UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe(
      'Beteiligung (Gehe zum Beteiligungsportal) (Taste)'
    );
  });
});
