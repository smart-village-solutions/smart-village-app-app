import { render } from '@testing-library/react-native';
import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { Overlay } from 'react-native-elements';

import { ThemeContext } from '../../src/ThemeContext';
import { Image } from '../../src/components/Image';
import { LoginModal } from '../../src/components/profile/LoginModal';
import { Icon } from '../../src/config';
import { darkColors, lightColors } from '../../src/config/colors';

const mockUseStaticContent = jest.fn();

jest.mock('react-native-elements', () => ({ Overlay: 'Overlay' }));
jest.mock('react-query', () => ({ useQuery: () => ({}) }));
jest.mock('../../src/config', () => ({
  Icon: { Close: 'CloseIcon' },
  normalize: (value: number) => value,
  texts: { accessibilityLabels: { actions: { close: 'Close' } }, profile: {} }
}));
jest.mock('../../src/helpers', () => ({
  ...jest.requireActual('../../src/helpers/themeHelper'),
  ...jest.requireActual('../../src/helpers/appDesignSystemHelper')
}));
jest.mock('../../src/hooks', () => ({ useStaticContent: () => mockUseStaticContent() }));
jest.mock('../../src/ProfileProvider', () => ({
  useProfileContext: () => ({ isLoading: false, isLoggedIn: false })
}));
jest.mock('../../src/queries', () => ({ QUERY_TYPES: { PROFILE: {} } }));
jest.mock('../../src/queries/profile', () => ({}));
jest.mock('../../src/types', () => ({}));
jest.mock('../../src/components/Button', () => ({ Button: () => null }));
jest.mock('../../src/components/Image', () => ({ Image: () => null }));
jest.mock('../../src/components/Text', () => ({ HeadlineText: 'Text', RegularText: 'Text' }));
jest.mock('../../src/components/Wrapper', () => ({
  Wrapper: 'View',
  WrapperHorizontal: 'View',
  WrapperVertical: 'View'
}));

const navigation = { addListener: jest.fn() } as never;
const modal = (isDark: boolean) => (
  <ThemeContext.Provider
    value={{ isDark, colors: isDark ? darkColors : lightColors, mode: isDark ? 'dark' : 'light' }}
  >
    <LoginModal navigation={navigation} publicJsonFile="loginModal" />
  </ThemeContext.Provider>
);

const expectBackground = (tree: ReturnType<typeof render>, color: string) => {
  expect(
    StyleSheet.flatten(tree.UNSAFE_getByType(Overlay).props.overlayStyle).backgroundColor
  ).toBe(color);
  expect(StyleSheet.flatten(tree.UNSAFE_getByType(ScrollView).props.style).backgroundColor).toBe(
    color
  );
};

describe('LoginModal theme', () => {
  it('keeps the original picture and uses the dark surface for light-only content', () => {
    const picture = { uri: 'default.png' };
    mockUseStaticContent.mockReturnValue({ data: { backgroundColor: '#fafafa', picture } });
    const tree = render(modal(false));
    expectBackground(tree, '#fafafa');
    tree.rerender(modal(true));
    expectBackground(tree, darkColors.surface);
    expect(tree.UNSAFE_getByType(Image).props.source).toEqual(picture);
    expect(tree.UNSAFE_getByType(Icon.Close).props.color).toBe(darkColors.text);
    expect(tree.UNSAFE_getByType(TouchableOpacity).props.style.backgroundColor).toBe(
      darkColors.surface
    );
  });

  it('switches both overrides with the theme and preserves the picture aspect ratio', () => {
    const aspectRatio = { HEIGHT: 0.5, WIDTH: 1 };
    const picture = { uri: 'day.png', dark: { uri: 'night.png' }, aspectRatio };
    mockUseStaticContent.mockReturnValue({
      data: { dark: { backgroundColor: '#202020' }, picture }
    });
    const tree = render(modal(true));
    expectBackground(tree, '#202020');
    expect(tree.UNSAFE_getByType(Image).props).toMatchObject({
      source: { uri: 'night.png' },
      aspectRatio
    });
    expect(tree.UNSAFE_getByType(Image).props.source).not.toHaveProperty('dark');
    expect(picture.uri).toBe('day.png');
    tree.rerender(modal(false));
    expectBackground(tree, lightColors.surface);
    expect(tree.UNSAFE_getByType(Image).props.source.uri).toBe('day.png');
  });

  it('merges a picture from the root dark object without inheriting a light background', () => {
    const aspectRatio = { HEIGHT: 0.5, WIDTH: 1 };
    mockUseStaticContent.mockReturnValue({
      data: {
        backgroundColor: '#fafafa',
        picture: { uri: 'day.png', aspectRatio },
        dark: { picture: { uri: 'night.png' } }
      }
    });
    const tree = render(modal(true));
    expectBackground(tree, darkColors.surface);
    expect(tree.UNSAFE_getByType(Image).props).toMatchObject({
      source: { uri: 'night.png' },
      aspectRatio
    });
  });

  it('ignores invalid dark overrides', () => {
    mockUseStaticContent.mockReturnValue({
      data: {
        dark: { backgroundColor: 'invalid' },
        picture: { uri: 'day.png', dark: { uri: '  ' } }
      }
    });
    const tree = render(modal(true));
    expectBackground(tree, darkColors.surface);
    expect(tree.UNSAFE_getByType(Image).props.source.uri).toBe('day.png');
  });
});
