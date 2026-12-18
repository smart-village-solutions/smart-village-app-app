import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 })
}));

jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({}),
  useRoute: () => ({ name: 'Services' })
}));
jest.mock('../../src/AccessibilityProvider', () => ({
  AccessibilityContext: jest.requireActual('react').createContext({ textScaleMultiplier: 1 })
}));
jest.mock('../../src/OrientationProvider', () => ({
  OrientationContext: jest.requireActual('react').createContext({
    orientation: 'portrait',
    dimensions: { width: 402, height: 874 }
  })
}));
jest.mock('../../src/config', () => ({
  consts: { a11yLabel: { button: 'button' } },
  normalize: (value: number) => value,
  Icon: { NamedIcon: () => null, Visible: () => null }
}));
jest.mock('../../src/helpers', () => ({
  ...jest.requireActual('../../src/helpers/appDesignSystemHelper'),
  ...jest.requireActual('../../src/helpers/serviceTileStyle'),
  ...jest.requireActual('../../src/helpers/serviceTileLayout')
}));
jest.mock('../../src/components/Image', () => ({ Image: () => null }));
jest.mock('../../src/components/profile', () => ({ Badge: () => null }));
jest.mock('../../src/components/Text', () => ({ BoldText: () => null }));

import { Image } from '../../src/components/Image';
import { ServiceBox } from '../../src/components/ServiceBox';
import { ServiceTile } from '../../src/components/screens/ServiceTile';
import { BoldText } from '../../src/components/Text';
import { themePalettes } from '../../src/config/colors';
import { ThemeContext } from '../../src/ThemeContext';

const tile = (
  tileSizeFactor = 1,
  tileStyle: Record<string, unknown> = { backgroundColor: '#63C3EF', borderRadius: 8 }
) => (
  <ServiceTile
    draggableId="wohnen"
    item={{ tile: 'https://example.com/wohnen.png', accessibilityLabel: 'Wohnen' } as never}
    onToggleVisibility={jest.fn()}
    serviceTiles={{ tileStyle }}
    tileSizeFactor={tileSizeFactor}
  />
);

const imageSize = (tree: ReturnType<typeof render>) =>
  StyleSheet.flatten(tree.UNSAFE_getByType(Image).props.style);

const layout = (tree: ReturnType<typeof render>, width: number) =>
  fireEvent(tree.UNSAFE_getByType(TouchableOpacity), 'layout', {
    nativeEvent: { layout: { width, height: width } }
  });

describe('service tile artwork', () => {
  const themedTile = (mode: 'light' | 'dark', element: React.ReactElement) => (
    <ThemeContext.Provider value={{ mode, isDark: mode === 'dark', colors: themePalettes[mode] }}>
      {element}
    </ThemeContext.Provider>
  );

  it('switches artwork with the theme and restores the original image', () => {
    const element = tile();
    const item = { ...element.props.item, dark: { tile: 'https://example.com/wohnen-dark.png' } };
    const artwork = React.cloneElement(element, { item });
    const tree = render(themedTile('light', artwork));
    const uri = () => tree.UNSAFE_getByType(Image).props.source.uri;

    expect(uri()).toBe(element.props.item.tile);
    tree.rerender(themedTile('dark', artwork));
    expect(uri()).toBe(item.dark.tile);
    tree.rerender(themedTile('light', artwork));
    expect(uri()).toBe(element.props.item.tile);
  });

  it('keeps the original image in dark mode without an override', () => {
    const element = tile();
    const tree = render(themedTile('dark', element));
    expect(tree.UNSAFE_getByType(Image).props.source.uri).toBe(element.props.item.tile);
  });
});

describe('image tile sizing', () => {
  it('allows titled artwork cells to grow in viewing mode', () => {
    const element = tile();
    const labelledTile = React.cloneElement(element, {
      item: { ...element.props.item, title: 'Community services', style: { numberOfLines: 2 } }
    });
    const tree = render(labelledTile);
    layout(tree, 120);

    expect(tree.UNSAFE_getByType(ServiceBox).props.fitContent).toBe(true);
    expect(tree.UNSAFE_getByType(TouchableOpacity).props.style).toBeFalsy();
    expect(imageSize(tree).height).toBe(118);
    expect(imageSize(tree).marginBottom).toBe(7);
    expect(tree.UNSAFE_getByType(BoldText).props.numberOfLines).toBe(2);

    tree.rerender(React.cloneElement(labelledTile, { isEditMode: true }));
    expect(tree.UNSAFE_getByType(ServiceBox).props.fitContent).toBe(false);
  });

  it('uses the configured width-to-height ratio for the image and its cell on resize', () => {
    const tree = render(tile(0.8, { aspectRatio: 1.5, borderRadius: 8 }));
    for (const width of [120, 180]) {
      layout(tree, width);
      const image = imageSize(tree);
      expect(StyleSheet.flatten(tree.UNSAFE_getByType(ServiceBox).props.style).aspectRatio).toBe(
        1.5
      );
      expect(image.width).toBeCloseTo((width - 2) * 0.8);
      expect(image.height).toBeCloseTo(image.width / 1.5);
    }
  });

  it.each([
    { aspectRatio: 0 },
    { aspectRatio: -1 },
    { aspectRatio: '1.5' },
    { aspectRatio: 1.5, isEditMode: true },
    { aspectRatio: 1.5, item: { tile: 'tile.png', title: 'Services' } }
  ])(
    'keeps square cells for invalid ratios, edit mode and labelled artwork',
    ({ aspectRatio, ...props }) => {
      const tree = render(React.cloneElement(tile(1, { aspectRatio }), props));
      expect(StyleSheet.flatten(tree.UNSAFE_getByType(ServiceBox).props.style).aspectRatio).toBe(
        props.item ? undefined : 1
      );
      expect(imageSize(tree).height).toBe(imageSize(tree).width);
    }
  );

  it('uses an item tile style in place of the global style', () => {
    const withItemStyle = (tileStyle: Record<string, unknown>) => {
      const element = tile(1, { aspectRatio: 1.4375 });
      return React.cloneElement(element, { item: { ...element.props.item, style: { tileStyle } } });
    };
    const tree = render(withItemStyle({ aspectRatio: 2 }));
    layout(tree, 120);
    expect(imageSize(tree).height).toBe(imageSize(tree).width / 2);
    tree.rerender(withItemStyle({ backgroundColor: '#fff' }));
    expect(imageSize(tree).height).toBe(imageSize(tree).width);
  });

  it('keeps the same inset in full and incomplete rows and after resizing', () => {
    const tree = render(tile());

    for (const width of [119.67, 123.33, 180, 90]) {
      layout(tree, width);
      const image = imageSize(tree);
      expect((width - image.width) / 2).toBeCloseTo(1);
      expect(image.height).toBe(image.width);
    }
  });

  it('preserves the configured tile size factor and bounds oversized images', () => {
    const tree = render(tile(0.8));
    layout(tree, 120);
    expect(imageSize(tree).width).toBeCloseTo(118 * 0.8);

    tree.rerender(tile(2));
    expect(imageSize(tree).width).toBe(120);
    layout(tree, 0);
    expect(imageSize(tree).width).toBe(0);
  });

  it('preserves the default layout for image tiles without a configured background', () => {
    const tree = render(tile(1, {}));
    expect(tree.UNSAFE_getByType(TouchableOpacity).props.onLayout).toBeInstanceOf(Function);
    expect(tree.UNSAFE_getByType(TouchableOpacity).props.disabled).toBe(true);
    expect(imageSize(tree).width).toBe(0);
    layout(tree, 90);
    expect(tree.UNSAFE_getByType(TouchableOpacity).props.disabled).toBe(false);
    expect(imageSize(tree).width).toBe(83);
    expect(imageSize(tree).height).toBe(83);
  });
});
