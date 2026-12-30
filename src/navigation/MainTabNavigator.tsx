/* eslint-disable complexity */
import { createBottomTabNavigator } from 'expo-router/js-tabs';
import React, { useContext, useEffect, useMemo, useState } from 'react';

import { LoadingSpinner } from '../components';
import { consts } from '../config';
import {
  createDefaultTabNavigatorConfig,
  createDynamicTabConfig
} from '../config/navigation/tabConfig';
import { resolveTabBarColors } from '../helpers/tabNavigationHelper';
import { useStaticContent, useTheme } from '../hooks';
import { useVisibility } from '../hooks/useVisibility';
import { OrientationContext } from '../OrientationProvider';
import { CustomTab, TabConfig, TabNavigationStaticContent, TabNavigatorConfig } from '../types';

import { createStackNavigatorResolver } from './AppStackNavigator';
import { renderThemeAwareBottomTabBar } from './ThemeAwareBottomTabBar';

const { REFRESH_INTERVALS } = consts;
const hiddenTabOptions = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: 'none' as const }
};

type ResolvedTabRoutes = Omit<TabNavigatorConfig, 'tabConfigs'> & {
  tabConfigs: TabConfig[];
  initialRouteName?: string;
  fallbackHome?: boolean;
};

const isTabConfig = (
  tabConfig: CustomTab | TabConfig | string | undefined
): tabConfig is TabConfig =>
  !!tabConfig && typeof tabConfig !== 'string' && 'stackConfig' in tabConfig;

const withTabPosition = (tab: TabConfig, position: number, count: number) => {
  const options = tab.tabOptions;
  if (!options || typeof options !== 'object' || typeof options.tabBarLabel !== 'string')
    return tab;

  return {
    ...tab,
    tabOptions: {
      ...options,
      tabBarAccessibilityLabel: `${options.tabBarLabel} (Tab ${position + 1} von ${count})`
    }
  };
};

export const useTabRoutes = () => {
  const { colors, mode } = useTheme();
  const defaultTabRoutes = useMemo(() => createDefaultTabNavigatorConfig(colors), [colors]);
  const [lastData, setLastData] = useState<TabNavigationStaticContent | null>();
  const { data, loading } = useStaticContent<TabNavigationStaticContent>({
    name: 'tabNavigation',
    refreshInterval: REFRESH_INTERVALS.ONCE_PER_MINUTE,
    type: 'json'
  });

  // Reapply session and time rules even while the last JSON is being refreshed.
  const tabRoutesData = loading ? lastData ?? undefined : data;
  const isVisible = useVisibility(tabRoutesData?.tabConfigs);
  const freshTabRoutes = useMemo<ResolvedTabRoutes>(() => {
    const tabConfigs = tabRoutesData?.tabConfigs ?? defaultTabRoutes.tabConfigs;
    const tabBarColors = resolveTabBarColors(defaultTabRoutes, tabRoutesData, mode);
    const defaultIconFillOnFocus = tabRoutesData?.tabBarIconFillOnFocus ?? false;
    const configuredDefaultTabRoutes = createDefaultTabNavigatorConfig(
      colors,
      defaultIconFillOnFocus
    );

    const visible = tabConfigs.map((tab) => isVisible(tab));
    const count = visible.filter(Boolean).length;
    const home = configuredDefaultTabRoutes.tabConfigs.find(isTabConfig);
    if (!count && home) {
      const fallback = withTabPosition(home, 0, 1);
      return {
        ...tabBarColors,
        tabConfigs: [
          fallback,
          ...tabConfigs.slice(1).map(() => ({ ...home, tabOptions: hiddenTabOptions }))
        ],
        initialRouteName: 'Stack0',
        fallbackHome: true
      };
    }

    let position = -1;
    const dynamicTabs = (tabConfigs as (CustomTab | TabConfig | string)[])?.map(
      (tabConfig, index) => {
        // Keep Stack0 for links and preserve every targetTabIndex across visibility changes.
        if (!visible[index] && home) return { ...home, tabOptions: hiddenTabOptions };
        position++;
        if (typeof tabConfig === 'string') {
          // Here we compare default tabs with the array on main-server. A matching
          // initial route automatically selects the themed default tab definition.
          const tab = configuredDefaultTabRoutes.tabConfigs.find(
            (defaultTab): defaultTab is TabConfig =>
              typeof defaultTab !== 'string' &&
              'stackConfig' in defaultTab &&
              defaultTab.stackConfig.initialRouteName === tabConfig
          );
          return tab && count !== tabConfigs.length ? withTabPosition(tab, position, count) : tab;
        } else if ('stackConfig' in tabConfig) {
          return tabConfig;
        } else {
          return createDynamicTabConfig({
            ...tabConfig,
            colors,
            index: position,
            tabBarIconFillOnFocus: tabConfig.tabBarIconFillOnFocus ?? defaultIconFillOnFocus,
            themeMode: mode,
            totalCount: count
          });
        }
      }
    );

    return {
      ...tabBarColors,
      initialRouteName: visible[0] ? undefined : `Stack${visible.indexOf(true)}`,
      tabConfigs: dynamicTabs.filter(isTabConfig)
    };
  }, [colors, defaultTabRoutes, isVisible, mode, tabRoutesData]);

  useEffect(() => {
    // Keep the navigator mounted when a background tab configuration request starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!loading) setLastData(data ?? null);
  }, [data, loading]);

  const tabRoutes = loading && lastData === undefined ? undefined : freshTabRoutes;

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
      initialRouteName={tabRoutes?.initialRouteName}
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
        // A nested stack reads its initial route only on mount.
        let navigationKey: string | undefined;
        if (tabConfig.tabOptions === hiddenTabOptions) navigationKey = 'hidden';
        else if (index === 0 && tabRoutes?.fallbackHome) navigationKey = 'fallback-home';

        return (
          <Tab.Screen
            key={stackName}
            navigationKey={navigationKey}
            name={stackName}
            component={resolveStackNavigator(stackName, tabConfig.stackConfig)}
            options={tabConfig.tabOptions}
          />
        );
      })}
    </Tab.Navigator>
  );
};
