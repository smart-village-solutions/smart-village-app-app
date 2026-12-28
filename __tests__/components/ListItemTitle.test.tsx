import { fireEvent, render } from '@testing-library/react-native';
import { Image } from 'expo-image';
import React from 'react';

import { CardListItem } from '../../src/components/CardListItem';
import { ListItemTitle, ListItemTitleOptions } from '../../src/components/ListItemTitle';
import { TextListItem } from '../../src/components/TextListItem';
import { lightColors } from '../../src/config/colors';
import { navigateToRoute } from '../../src/helpers';

jest.mock('../../src/config', () => ({
  colors: jest.requireActual('../../src/config/colors').lightColors,
  consts: { a11yLabel: { button: '(Taste)' } },
  device: { platform: 'ios' },
  Icon: { ArrowRight: () => null },
  normalize: (value: number) => value
}));

jest.mock('../../src/AccessibilityProvider', () => ({
  AccessibilityContext: jest.requireActual('react').createContext({})
}));

jest.mock('../../src/helpers', () => ({
  imageHeight: () => 100,
  imageWidth: () => 300,
  navigateToRoute: jest.fn(),
  trimNewLines: jest.requireActual('../../src/helpers/htmlViewHelper').trimNewLines
}));

jest.mock('../../src/components/Image', () => ({ Image: () => null }));

jest.mock('../../src/components/SUE', () => ({}));

const renderTitle = (title: string, options: ListItemTitleOptions = {}) =>
  render(<ListItemTitle item={options}>{title}</ListItemTitle>);

describe('List item titles', () => {
  it('colors an existing prefix once and keeps the theme color for the title', () => {
    const screen = renderTitle('ⓘ Einfache Infoseite', {
      titlePrefix: { text: 'ⓘ', color: '#C00000' }
    });

    expect(screen.getByText('ⓘ Einfache Infoseite')).toHaveStyle({ color: lightColors.text });
    expect(screen.getByText('ⓘ')).toHaveStyle({ color: '#C00000' });
  });

  it('prepends a missing prefix and allows it to override the title color', () => {
    const screen = renderTitle('Einfache Infoseite', {
      titleColor: '#123456',
      titlePrefix: { text: 'ⓘ', color: '#C00000' }
    });

    expect(screen.getByText('ⓘ Einfache Infoseite')).toHaveStyle({ color: '#123456' });
    expect(screen.getByText('ⓘ')).toHaveStyle({ color: '#C00000' });
  });

  it('applies titleColor to the entire title without a separate prefix', () => {
    const screen = renderTitle('ℹ️ Einfache Infoseite', { titleColor: '#C00000' });

    expect(screen.getByText('ℹ️ Einfache Infoseite')).toHaveStyle({ color: '#C00000' });
  });

  it.each([{}, { titleColor: 'bad', titleImage: ' ', titlePrefix: { text: '' } }])(
    'keeps the default title for missing or invalid options %j',
    (options) => {
      const screen = renderTitle('Untermenü öffnen', options);

      expect(screen.getByText('Untermenü öffnen')).toHaveStyle({ color: lightColors.text });
      expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    }
  );

  it('preserves the configured card typography when applying a title color', () => {
    const item = {
      appDesignSystem: { textsStyle: { titleStyle: { fontSize: 20 } } },
      title: 'Weiterführende Infos',
      titleColor: '#C00000'
    };
    const screen = render(<CardListItem {...{ index: 0, item, navigation: {} }} />);

    expect(screen.getByText(item.title)).toHaveStyle({ color: '#C00000', fontSize: 20 });
  });

  it('keeps the menu link accessible and usable when its decorative image fails', () => {
    const params = { name: 'submenu', title: 'Zweite Ebene' };
    const titleImage = 'https://example.org/circle.png';
    const item = {
      id: '1',
      params,
      routeName: 'NestedInfo',
      title: 'Weiterführende Infos',
      titleImage
    };
    const navigation = { push: jest.fn() } as never;
    const screen = render(<TextListItem item={item} navigation={navigation} />);
    const image = screen.UNSAFE_getByType(Image);

    expect(image.props).toMatchObject({
      accessible: false,
      contentFit: 'contain',
      source: { uri: titleImage }
    });
    fireEvent(image, 'error');
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    expect(screen.getByText(item.title)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('(Weiterführende Infos) (Taste)'));
    expect(navigateToRoute).toHaveBeenCalledWith(
      expect.objectContaining({ navigation, params, routeName: 'NestedInfo' })
    );
  });
});
