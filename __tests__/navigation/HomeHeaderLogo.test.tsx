import { render } from '@testing-library/react-native';
import React from 'react';
import { Image, StyleSheet } from 'react-native';

import { OrientationContext } from '../../src/OrientationProvider';
import { ThemeContext } from '../../src/ThemeContext';
import type { HomeHeaderLogo } from '../../src/config/branding';
import { lightColors, themePalettes } from '../../src/config/colors';
import { getScreenOptions } from '../../src/navigation/screenOptions';

jest.mock('../../src/components', () => ({}));
jest.mock('../../src/config', () => ({ normalize: (value: number) => value }));
jest.mock('../../src/config/normalize', () => ({ normalize: (value: number) => value }));

const logo: HomeHeaderLogo = {
  label: 'Town',
  source: 1,
  portrait: { width: 90, height: 32 },
  landscape: { width: 72, height: 24 }
};

const optionsFor = (homeHeaderLogo?: HomeHeaderLogo) =>
  getScreenOptions({ homeHeaderLogo })({
    navigation: {} as never,
    route: { params: { title: 'Home' } } as never
  });

const header = (config: HomeHeaderLogo, mode: 'light' | 'dark', orientation = 'portrait') => {
  const title = optionsFor(config).headerTitle;
  if (typeof title !== 'function') throw new Error('Expected a logo renderer');

  return (
    <ThemeContext.Provider value={{ colors: themePalettes[mode], isDark: mode === 'dark', mode }}>
      <OrientationContext.Provider value={{ orientation, dimensions: { width: 390, height: 840 } }}>
        {title({ children: 'Home' })}
      </OrientationContext.Provider>
    </ThemeContext.Provider>
  );
};

describe('home header branding', () => {
  it('leaves the route title and any existing header renderer alone without a logo', () => {
    const options = optionsFor();
    expect(options.title).toBe('Home');
    expect(options).not.toHaveProperty('headerTitle');
  });

  it('switches artwork and size when the theme and orientation change', () => {
    const config = { ...logo, dark: { source: 2 } };
    const tree = render(header(config, 'light'));
    const image = () => tree.UNSAFE_getByType(Image).props;
    expect(image()).toMatchObject({ source: 1, accessibilityLabel: 'Town', resizeMode: 'contain' });
    expect(StyleSheet.flatten(image().style)).toMatchObject(logo.portrait);

    tree.rerender(header(config, 'dark', 'landscape'));
    expect(image().source).toBe(2);
    expect(StyleSheet.flatten(image().style)).toMatchObject(logo.landscape);
    expect(StyleSheet.flatten(image().style).backgroundColor).toBeUndefined();
    expect(image().tintColor).toBeUndefined();
  });

  it('tints a transparent monochrome logo only in dark mode', () => {
    const config = { ...logo, dark: { tintColor: '#FFFFFF' } };
    const tree = render(header(config, 'dark'));
    const image = () => tree.UNSAFE_getByType(Image).props;
    expect(image()).toMatchObject({ source: 1, tintColor: '#FFFFFF' });
    expect(StyleSheet.flatten(image().style).backgroundColor).toBeUndefined();
    tree.rerender(header(config, 'light'));
    expect(image().source).toBe(1);
    expect(image().tintColor).toBeUndefined();
  });

  it('keeps the original logo on a light surface if dark artwork is unavailable', () => {
    const tree = render(header(logo, 'dark'));
    const image = tree.UNSAFE_getByType(Image).props;
    expect(image.source).toBe(logo.source);
    expect(StyleSheet.flatten(image.style).backgroundColor).toBe(lightColors.surface);
  });
});
