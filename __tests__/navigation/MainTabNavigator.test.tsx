/* eslint-disable @typescript-eslint/no-var-requires */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import appJson from '../../app.json';
import { useTabRoutes } from '../../src/navigation/MainTabNavigator';

const mockUseStaticContent = jest.fn();
const mockDefaultTabs = [{ stackConfig: { initialRouteName: 'Home' } }];
const mockColors = {};
const mockExtra = appJson.expo.extra as Record<string, unknown>;

jest.mock('../../app.json', () => ({ expo: { extra: {} } }));
jest.mock('expo-router/js-tabs', () => ({
  createBottomTabNavigator: () => ({ Navigator: () => null, Screen: () => null })
}));
jest.mock('../../src/components', () => ({ LoadingSpinner: () => null }));
jest.mock('../../src/config', () => ({
  consts: { REFRESH_INTERVALS: { ONCE_PER_MINUTE: 'oncePerMinute' } }
}));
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
  createDynamicTabConfig: ({ screen }: { screen: string }) => ({
    stackConfig: { initialRouteName: screen }
  })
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
  beforeEach(() => {
    delete mockExtra.tabNavigation;
  });

  it('uses the bundled tab layout until a remote tab layout is available', async () => {
    mockExtra.tabNavigation = {
      activeTintColor: '#141414',
      tabConfigs: [{ screen: 'Service' }, { screen: 'Events' }]
    };
    mockUseStaticContent.mockReturnValue({ loading: false, data: undefined });
    let tree: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(<Probe />);
    });
    expect(latestRoutes.tabRoutes).toMatchObject({
      activeTintColor: '#141414',
      tabConfigs: [
        { stackConfig: { initialRouteName: 'Service' } },
        { stackConfig: { initialRouteName: 'Events' } }
      ]
    });

    mockUseStaticContent.mockReturnValue({ loading: false, data: { tabConfigs: ['Home'] } });
    await act(async () => {
      tree.update(<Probe />);
    });
    expect(latestRoutes.tabRoutes?.tabConfigs).toEqual(mockDefaultTabs);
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
