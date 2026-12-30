/* eslint-disable @typescript-eslint/no-var-requires */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { MainTabNavigator, useTabRoutes } from '../../src/navigation/MainTabNavigator';

const mockUseStaticContent = jest.fn();
const mockDefaultTabs = [{ stackConfig: { initialRouteName: 'Home' } }];
const mockColors = {};

jest.mock('expo-router/js-tabs', () => ({
  createBottomTabNavigator: () => ({
    Navigator: ({ children }: { children: React.ReactNode }) => children,
    Screen: 'mock-tab-screen'
  })
}));
jest.mock('../../src/config', () => ({ consts: { REFRESH_INTERVALS: {} } }));
jest.mock('../../src/components', () => ({ LoadingSpinner: () => null }));
jest.mock('../../src/navigation/AppStackNavigator', () => ({
  createStackNavigatorResolver: () => () => null
}));
jest.mock('../../src/navigation/ThemeAwareBottomTabBar', () => ({
  renderThemeAwareBottomTabBar: () => null
}));
jest.mock('../../src/config/navigation/tabConfig', () => ({
  createDefaultTabNavigatorConfig: () => ({
    activeBackgroundColor: '#fff',
    activeTintColor: '#000',
    inactiveBackgroundColor: '#fff',
    inactiveTintColor: '#000',
    tabConfigs: mockDefaultTabs
  }),
  createDynamicTabConfig: jest.fn()
}));
jest.mock('../../src/hooks', () => ({
  useStaticContent: (...args: unknown[]) => mockUseStaticContent(...args),
  useTheme: () => ({ colors: mockColors, mode: 'light' })
}));

let latestRoutes: ReturnType<typeof useTabRoutes>;
const Probe = () => {
  const routes = useTabRoutes();
  React.useEffect(() => {
    latestRoutes = routes;
  }, [routes]);
  return null;
};

describe('useTabRoutes', () => {
  it('preserves stack positions and falls back to Home if all tabs are hidden', async () => {
    const hidden = { stackConfig: { initialRouteName: 'Profile' }, visibility: { enabled: false } };
    mockUseStaticContent.mockReturnValue({
      loading: false,
      data: { tabConfigs: [hidden, 'Home'] }
    });
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<Probe />);
    });
    expect(latestRoutes.tabRoutes?.initialRouteName).toBe('Stack1');
    expect(latestRoutes.tabRoutes?.tabConfigs).toMatchObject([
      {
        stackConfig: { initialRouteName: 'Home' },
        tabOptions: { tabBarItemStyle: { display: 'none' } }
      },
      { stackConfig: { initialRouteName: 'Home' } }
    ]);

    mockUseStaticContent.mockReturnValue({ loading: false, data: { tabConfigs: [hidden] } });
    await act(async () => {
      tree.update(<Probe />);
    });
    expect(latestRoutes.tabRoutes?.tabConfigs).toEqual(mockDefaultTabs);
    await act(async () => tree.unmount());
  });

  it('resets Stack0 only when switching between fallback Home and the first configured tab', async () => {
    const showProfile = (enabled: boolean) =>
      mockUseStaticContent.mockReturnValue({
        loading: false,
        data: {
          tabConfigs: [{ stackConfig: { initialRouteName: 'Profile' }, visibility: { enabled } }]
        }
      });
    const currentScreen = () => tree.root.findByType('mock-tab-screen' as never).props;
    showProfile(false);
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<MainTabNavigator />);
    });
    expect(currentScreen()).toMatchObject({ name: 'Stack0', navigationKey: 'fallback-home' });

    showProfile(true);
    await act(async () => {
      tree.update(<MainTabNavigator />);
    });
    expect(currentScreen()).toMatchObject({ name: 'Stack0', navigationKey: undefined });

    showProfile(false);
    await act(async () => {
      tree.update(<MainTabNavigator />);
    });
    expect(currentScreen()).toMatchObject({ name: 'Stack0', navigationKey: 'fallback-home' });
    await act(async () => tree.unmount());
  });

  it('keeps the resolved tabs while their static content is refetched', async () => {
    mockUseStaticContent.mockReturnValue({ loading: false, data: undefined });
    let tree: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(<Probe />);
    });
    expect(latestRoutes.tabRoutes?.tabConfigs).toEqual(mockDefaultTabs);

    mockUseStaticContent.mockReturnValue({ loading: true, data: undefined });
    await act(async () => {
      tree.update(<Probe />);
    });
    expect(latestRoutes.loading).toBe(true);
    expect(latestRoutes.tabRoutes?.tabConfigs).toEqual(mockDefaultTabs);
  });
});
