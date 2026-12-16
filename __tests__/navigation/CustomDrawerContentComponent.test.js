import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { darkColors, lightColors } from '../../src/config/colors';
import { CustomDrawerContentComponent } from '../../src/navigation/CustomDrawerContentComponent';
import { ThemeContext } from '../../src/ThemeContext';

jest.mock('../../src/components', () => {
  const ReactLocal = jest.requireActual('react');
  const { TouchableOpacity, View } = jest.requireActual('react-native');

  const DrawerText = ({ children, style }) =>
    ReactLocal.createElement('mock-drawer-text', { style }, children);

  return {
    BoldText: DrawerText,
    DiagonalGradient: View,
    SafeAreaViewFlex: ({ children, style }) =>
      ReactLocal.createElement('mock-drawer-safe-area', { style }, children),
    Text: DrawerText,
    Touchable: TouchableOpacity,
    Wrapper: View,
    WrapperHorizontal: View
  };
});

jest.mock('../../src/config', () => ({
  consts: { a11yLabel: { closeMenuIcon: 'Close menu', closeMenuHint: 'Closes the menu' } },
  normalize: (value) => value,
  texts: { screenTitles: { settings: 'Settings', appSettings: 'App settings' } }
}));

jest.mock('../../src/helpers', () => ({
  getHeaderHeight: () => 44,
  statusBarHeight: () => 20
}));

jest.mock('react-native-elements', () => {
  const ReactLocal = jest.requireActual('react');

  return {
    Divider: () => null,
    Icon: ({ name, color }) => ReactLocal.createElement('mock-drawer-icon', { name, color })
  };
});

describe('CustomDrawerContentComponent', () => {
  it.each([
    ['light', lightColors, '#FFFFFF'],
    ['dark', darkColors, '#121212']
  ])('keeps the branded drawer readable in %s mode', (mode, palette, onPrimary) => {
    const colors = { ...palette, onPrimary, lightestText: '#808080' };
    const drawerRoutes = {
      Home: {
        screen: 'Home',
        params: { title: 'Home', rootRouteName: 'AppStack' }
      }
    };
    let tree;

    act(() => {
      tree = renderer.create(
        <ThemeContext.Provider value={{ colors, isDark: mode === 'dark', mode }}>
          <CustomDrawerContentComponent
            navigation={{ closeDrawer: jest.fn() }}
            state={{ routes: [], index: 0 }}
            drawerRoutes={drawerRoutes}
          />
        </ThemeContext.Provider>
      );
    });

    expect(StyleSheet.flatten(tree.root.findByType('mock-drawer-safe-area').props.style)).toEqual({
      backgroundColor: 'transparent'
    });
    expect(tree.root.findByType('mock-drawer-icon').props.color).toBe(onPrimary);
    expect(
      tree.root
        .findAllByType('mock-drawer-text')
        .map(({ props }) => StyleSheet.flatten(props.style).color)
    ).toEqual([onPrimary, onPrimary, onPrimary]);
  });
});
