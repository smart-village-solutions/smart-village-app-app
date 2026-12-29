import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import renderer from 'react-test-renderer';

import { FloatingButton } from '../../src/components/FloatingButton';
import { Image } from '../../src/components/Image';
import { Icon } from '../../src/config';
import { darkColors, lightColors } from '../../src/config/colors';
import { ThemeContext } from '../../src/ThemeContext';

const themeColors = {
  ...lightColors,
  darkText: '#111111',
  lightestText: '#ffffff',
  primary: '#000000',
  shadow: '#000000'
};

const renderFloatingButton = (props, mode = 'light', colors = themeColors) => {
  let testRenderer;

  renderer.act(() => {
    testRenderer = renderer.create(
      <ThemeContext.Provider value={{ colors, isDark: mode === 'dark', mode }}>
        <FloatingButton publicJsonFile="floatingButton" {...props} />
      </ThemeContext.Provider>
    );
  });

  return testRenderer;
};

const mockUseAccessibilityPreferences = jest.fn();
const mockUseStaticContent = jest.fn();
const mockUseHomeRefresh = jest.fn();
const mockGetCurrentRoute = jest.fn();
const mockIsReady = jest.fn();
const mockNavigate = jest.fn();
const mockAddListener = jest.fn();
const mockRemoveListener = jest.fn();
const mockGetRouteItems = jest.fn();
const mockIsRouteAvailable = jest.fn();

jest.mock('../../src/hooks', () => ({
  useAccessibilityPreferences: (...args) => mockUseAccessibilityPreferences(...args),
  useHomeRefresh: (...args) => mockUseHomeRefresh(...args),
  useStaticContent: (...args) => mockUseStaticContent(...args)
}));

jest.mock('../../src/navigation/navigationRef', () => ({
  navigationRef: {
    addListener: (...args) => mockAddListener(...args),
    getCurrentRoute: (...args) => mockGetCurrentRoute(...args),
    isReady: (...args) => mockIsReady(...args),
    navigate: (...args) => mockNavigate(...args)
  }
}));

jest.mock('../../src/ReadAloudAvailabilityProvider', () => ({
  useReadAloudAvailability: () => ({
    getRouteItems: (...args) => mockGetRouteItems(...args),
    isRouteAvailable: (...args) => mockIsRouteAvailable(...args)
  })
}));

jest.mock('../../src/components/FloatingReadAloudPlayer', () => ({
  FloatingReadAloudPlayer: 'mock-read-aloud-player'
}));

jest.mock('expo-router/react-navigation', () => ({
  useNavigationState: (selector) => selector({})
}));

jest.mock('../../src/config', () => ({
  colors: {
    primary: '#000000',
    darkText: '#111111',
    lightestText: '#ffffff',
    shadow: '#000000'
  },
  normalize: (value) => value,
  texts: {
    settingsContents: {
      accessibility: {
        readAloud: {
          expandPlayer: 'Expand player'
        }
      }
    }
  },
  Icon: {
    NamedIcon: () => null
  }
}));

jest.mock('../../src/components/Image', () => ({
  Image: () => null
}));

describe('FloatingButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockUseStaticContent.mockReturnValue({
      data: [],
      loading: false,
      refetch: jest.fn()
    });
    mockUseAccessibilityPreferences.mockReturnValue({
      features: { readAloud: false },
      preferences: { readAloudEnabled: false },
      setPreference: jest.fn()
    });

    mockGetRouteItems.mockReturnValue([]);
    mockIsRouteAvailable.mockReturnValue(false);
    mockGetCurrentRoute.mockReturnValue({ key: 'home-key', name: 'Home' });
    mockIsReady.mockReturnValue(true);
    mockAddListener.mockReturnValue(mockRemoveListener);
  });

  it('renders null while loading', () => {
    mockUseStaticContent.mockReturnValue({
      data: undefined,
      loading: true,
      refetch: jest.fn()
    });

    const tree = renderFloatingButton({ bottomOffset: 0 }).toJSON();

    expect(tree).toBeNull();
  });

  it('renders null when data is empty', () => {
    mockUseStaticContent.mockReturnValue({
      data: [],
      loading: false,
      refetch: jest.fn()
    });

    const tree = renderFloatingButton({ bottomOffset: 0 }).toJSON();

    expect(tree).toBeNull();
  });

  it('renders outside a navigator context and subscribes through navigationRef', () => {
    const testRenderer = renderFloatingButton({ bottomOffset: 0 });

    expect(testRenderer.toJSON()).toBeNull();
    expect(mockAddListener).toHaveBeenCalledWith('state', expect.any(Function));

    renderer.act(() => {
      testRenderer.unmount();
    });
    expect(mockRemoveListener).toHaveBeenCalled();
  });

  it('does not read the current route before navigation is ready', () => {
    mockIsReady.mockReturnValue(false);
    mockGetCurrentRoute.mockImplementation(() => {
      throw new Error('navigation is not ready');
    });
    mockUseStaticContent.mockReturnValue({
      data: [
        {
          accessibilityLabel: 'Visible everywhere',
          routeName: 'Search'
        }
      ],
      loading: false,
      refetch: jest.fn()
    });

    const tree = renderFloatingButton({ bottomOffset: 0 }).toJSON();

    expect(tree).not.toBeNull();
    expect(mockGetCurrentRoute).not.toHaveBeenCalled();
  });

  it('filters items by active route and keeps global items', () => {
    mockUseStaticContent.mockReturnValue({
      data: [
        {
          accessibilityLabel: 'Visible on Home',
          routeName: 'Home',
          visibleScreens: ['Home']
        },
        {
          accessibilityLabel: 'Hidden on Home',
          routeName: 'Web',
          visibleScreens: ['Index']
        },
        {
          accessibilityLabel: 'Visible everywhere',
          routeName: 'Search'
        }
      ],
      loading: false,
      refetch: jest.fn()
    });

    const testRenderer = renderFloatingButton({ bottomOffset: 0 });

    const buttons = testRenderer.root.findAllByType(TouchableOpacity);

    expect(buttons).toHaveLength(2);
    expect(buttons.map((button) => button.props.accessibilityLabel)).toEqual([
      'Visible on Home',
      'Visible everywhere'
    ]);
    expect(testRenderer.toJSON()).toMatchSnapshot();
  });

  it('updates visible items when navigationRef reports a route change', () => {
    mockUseStaticContent.mockReturnValue({
      data: [
        {
          accessibilityLabel: 'Visible on Index',
          routeName: 'Index',
          visibleScreens: ['Index']
        }
      ],
      loading: false,
      refetch: jest.fn()
    });

    const testRenderer = renderFloatingButton({ bottomOffset: 0 });
    expect(testRenderer.root.findAllByType(TouchableOpacity)).toHaveLength(0);

    mockGetCurrentRoute.mockReturnValue({ name: 'Index' });
    const stateListener = mockAddListener.mock.calls[0][1];
    renderer.act(() => {
      stateListener();
    });

    expect(testRenderer.root.findAllByType(TouchableOpacity)).toHaveLength(1);
  });

  it('navigates on press with configured route and params', () => {
    mockUseStaticContent.mockReturnValue({
      data: [
        {
          accessibilityLabel: 'Open Web',
          routeName: 'Web',
          params: { webUrl: 'https://example.com' }
        }
      ],
      loading: false,
      refetch: jest.fn()
    });

    const testRenderer = renderFloatingButton({ bottomOffset: 0 });

    const button = testRenderer.root.findByType(TouchableOpacity);
    renderer.act(() => {
      button.props.onPress();
    });

    expect(mockNavigate).toHaveBeenCalledWith('Web', { webUrl: 'https://example.com' });
  });

  it('applies a static-content style only to the button that declares it', () => {
    const icon = 'https://example.com/chatbot.png';
    mockUseStaticContent.mockReturnValue({
      data: [
        {
          accessibilityLabel: 'Chatbot',
          icon,
          routeName: 'Web',
          style: {
            backgroundColor: '#FFFFFF',
            borderColor: '#24634A',
            borderWidth: 2,
            iconSize: 36
          }
        },
        { accessibilityLabel: 'Default button', icon, routeName: 'Web' }
      ],
      loading: false,
      refetch: jest.fn()
    });

    const { root } = renderFloatingButton();
    const [customButton, defaultButton] = root.findAllByType(TouchableOpacity);
    const [customImage, defaultImage] = root.findAllByType(Image);

    expect(StyleSheet.flatten(customButton.props.style)).toMatchObject({
      backgroundColor: '#FFFFFF',
      borderColor: '#24634A',
      borderWidth: 2,
      width: 56,
      height: 56
    });
    expect(customImage.props).toMatchObject({
      resizeMode: 'contain',
      style: { width: 36, height: 36 }
    });
    expect(StyleSheet.flatten(defaultButton.props.style).backgroundColor).toBe(themeColors.primary);
    expect(defaultImage.props).toMatchObject({
      resizeMode: 'cover',
      style: { width: 24, height: 24 }
    });
  });

  it.each([
    ['light', lightColors],
    ['dark', darkColors]
  ])('uses a contrasting named icon on overrides in %s mode', (mode, colors) => {
    const button = { iconName: 'search', routeName: 'Search' };
    mockUseStaticContent.mockReturnValue({
      data: [
        { ...button, style: { backgroundColor: '#FFFFFF' } },
        { ...button, style: { backgroundColor: 'hsl(0, 0%, 0%)' } },
        button,
        { ...button, style: { iconSize: 32 } },
        { ...button, style: { backgroundColor: 'invalid' } },
        { ...button, style: { backgroundColor: 'transparent' } }
      ],
      loading: false,
      refetch: jest.fn()
    });

    const { root } = renderFloatingButton({}, mode, colors);
    const icons = root.findAllByType(Icon.NamedIcon);
    expect(icons.map(({ props }) => props.color)).toEqual([
      '#000000',
      '#FFFFFF',
      colors.lightestText,
      colors.lightestText,
      colors.lightestText,
      colors.lightestText
    ]);
    expect(icons[3].props.size).toBe(32);
  });

  it('keeps the always-active centered player visible when content is available', () => {
    mockIsRouteAvailable.mockReturnValue(true);
    mockUseAccessibilityPreferences.mockReturnValue({
      features: { readAloud: true }
    });

    const testRenderer = renderFloatingButton({ bottomOffset: 0 });
    const player = testRenderer.root.findByType('mock-read-aloud-player');

    expect(player.props.isEnabled).toBeUndefined();
    expect(player.props.onEnable).toBeUndefined();
    expect(player.props.onDisable).toBeUndefined();
  });

  it('shows the redesigned player while global read aloud is enabled', () => {
    mockIsRouteAvailable.mockReturnValue(true);
    mockUseAccessibilityPreferences.mockReturnValue({
      features: { readAloud: true }
    });

    const testRenderer = renderFloatingButton({ bottomOffset: 0 });

    expect(testRenderer.root.findAllByType(TouchableOpacity)).toHaveLength(0);
    expect(testRenderer.root.findByType('mock-read-aloud-player')).toBeTruthy();
  });
});
