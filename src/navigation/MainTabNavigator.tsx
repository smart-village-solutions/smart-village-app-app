/* eslint-disable complexity */
import { createBottomTabNavigator } from 'expo-router/js-tabs';
import React, { useContext, useEffect, useMemo, useState } from 'react';

import appJson from '../../app.json';
import { LoadingSpinner } from '../components';
import { consts } from '../config';
import {
  createDefaultTabNavigatorConfig,
  createDynamicTabConfig
} from '../config/navigation/tabConfig';
import { resolveTabBarColors } from '../helpers/tabNavigationHelper';
import { useStaticContent, useTheme } from '../hooks';
import { OrientationContext } from '../OrientationProvider';
import { CustomTab, TabConfig, TabNavigationStaticContent, TabNavigatorConfig } from '../types';

import { createStackNavigatorResolver } from './AppStackNavigator';
import { renderThemeAwareBottomTabBar } from './ThemeAwareBottomTabBar';

const { REFRESH_INTERVALS } = consts;

const isTabConfig = (
  tabConfig: CustomTab | TabConfig | string | undefined
): tabConfig is TabConfig =>
  !!tabConfig && typeof tabConfig !== 'string' && 'stackConfig' in tabConfig;

export const useTabRoutes = () => {
  const { colors, mode } = useTheme();
  const defaultTabRoutes = useMemo(() => createDefaultTabNavigatorConfig(colors), [colors]);
  const [lastTabRoutes, setLastTabRoutes] = useState<TabNavigatorConfig>();
  const { data: tabRoutesData, loading } = useStaticContent<TabNavigationStaticContent>({
    name: 'tabNavigation',
    refreshInterval: REFRESH_INTERVALS.ONCE_PER_MINUTE,
    type: 'json'
  });
  const bundledTabNavigation = (appJson.expo.extra as Record<string, unknown>)?.tabNavigation as
    | TabNavigationStaticContent
    | undefined;
  const navigationConfig = tabRoutesData ?? bundledTabNavigation;

  const freshTabRoutes = useMemo(() => {
    const { tabConfigs } = navigationConfig ?? defaultTabRoutes;
    const tabBarColors = resolveTabBarColors(defaultTabRoutes, navigationConfig, mode);
    const defaultIconFillOnFocus = navigationConfig?.tabBarIconFillOnFocus ?? false;
    const configuredDefaultTabRoutes = createDefaultTabNavigatorConfig(
      colors,
      defaultIconFillOnFocus
    );

    const dynamicTabs = (tabConfigs as (CustomTab | TabConfig | string)[])?.map(
      (tabConfig, index) => {
        if (typeof tabConfig === 'string') {
          // Here we compare default tabs with the array on main-server. A matching
          // initial route automatically selects the themed default tab definition.
          return configuredDefaultTabRoutes.tabConfigs.find(
            (defaultTab): defaultTab is TabConfig =>
              typeof defaultTab !== 'string' &&
              'stackConfig' in defaultTab &&
              defaultTab.stackConfig.initialRouteName === tabConfig
          );
        } else if ('stackConfig' in tabConfig) {
          return tabConfig;
        } else {
          return createDynamicTabConfig({
            ...tabConfig,
            colors,
            index,
            tabBarIconFillOnFocus: tabConfig.tabBarIconFillOnFocus ?? defaultIconFillOnFocus,
            themeMode: mode,
            totalCount: tabConfigs.length
          });
        }
      }
    );

    return {
      ...tabBarColors,
      tabConfigs: dynamicTabs.filter(isTabConfig)
    };
  }, [colors, defaultTabRoutes, mode, navigationConfig]);

  useEffect(() => {
    // Keep the navigator mounted when a background tab configuration request starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!loading) setLastTabRoutes(freshTabRoutes);
  }, [freshTabRoutes, loading]);

  const tabRoutes = loading ? lastTabRoutes : freshTabRoutes;

  return { defaultTabRoutes, loading, tabRoutes };
};

const Tab = createBottomTabNavigator();

export const MainTabNavigator = () => {
  const resolveStackNavigator = useMemo(() => createStackNavigatorResolver(), []);
  const { defaultTabRoutes, tabRoutes } = useTabRoutes();
  const { orientation } = useContext(OrientationContext);
  const isPortrait = orientation === 'portrait';

  const tabConfigs = tabRoutes?.tabConfigs;

  if (!tabConfigs) return <LoadingSpinner loading />;

  const { inactiveBackgroundColor: backgroundColor } = tabRoutes || defaultTabRoutes;

  return (
    <Tab.Navigator
      tabBar={renderThemeAwareBottomTabBar}
      screenOptions={{
        headerShown: false,
        tabBarAllowFontScaling: false,
        tabBarStyle: { backgroundColor },
        tabBarActiveBackgroundColor:
          tabRoutes?.activeBackgroundColor || defaultTabRoutes.activeBackgroundColor,
        tabBarActiveTintColor: tabRoutes?.activeTintColor || defaultTabRoutes.activeTintColor,
        tabBarHideOnKeyboard: true,
        tabBarInactiveBackgroundColor: backgroundColor,
        tabBarInactiveTintColor: tabRoutes?.inactiveTintColor || defaultTabRoutes.inactiveTintColor,
        tabBarLabelPosition: isPortrait ? 'below-icon' : 'beside-icon'
      }}
    >
      {tabConfigs?.map((tabConfig, index) => {
        const stackName = `Stack${index}`;

        return (
          <Tab.Screen
            key={stackName}
            name={stackName}
            component={resolveStackNavigator(stackName, tabConfig.stackConfig)}
            options={tabConfig.tabOptions}
          />
        );
      })}
    </Tab.Navigator>
  );
};
