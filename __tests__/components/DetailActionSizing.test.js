import { act, render } from '@testing-library/react-native';
import React from 'react';
import { Dimensions } from 'react-native';

import { BookmarkHeader } from '../../src/components/bookmarks/BookmarkHeader';
import { DetailActions } from '../../src/components/detail/DetailActions';
import { ShareHeader } from '../../src/components/ShareHeader';
import { UrlSection } from '../../src/components/infoCard/UrlSection';
import { Icon } from '../../src/config';

jest.mock('../../src/components/bookmarks', () =>
  jest.requireActual('../../src/components/bookmarks/BookmarkHeader')
);
jest.mock('../../src/BookmarkProvider', () => ({
  BookmarkContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/SettingsProvider', () => ({
  SettingsContext: jest.requireActual('react').createContext({ globalSettings: {} })
}));
jest.mock('../../src/helpers', () => ({ openShare: jest.fn(), openLink: jest.fn() }));
jest.mock('../../src/helpers/shareHelper', () => ({ shareMessage: jest.fn() }));
jest.mock('../../src/helpers/participationProjectHelper', () => ({}));
jest.mock('../../src/hooks', () => ({ useBookmarkedStatus: () => mockSelected }));
jest.mock('../../src/pushNotifications', () => ({ togglePushDeviceAssignment: jest.fn() }));
jest.mock('../../src/components/Text', () => ({ RegularText: 'label' }));
jest.mock('react-native-elements', () => ({ Divider: 'divider' }));
jest.mock('../../src/config', () => ({
  consts: { a11yLabel: {} },
  Icon: { HeartEmpty: () => null, HeartFilled: () => null, Share: () => null, Url: () => null },
  normalize: jest.requireActual('../../src/config/normalize').normalize,
  texts: { detailActions: { rememberFallback: 'Merken', shareFallback: 'Teilen' } }
}));

const route = {
  key: 'event',
  name: 'Detail',
  params: { query: 'eventRecord', queryVariables: { id: '1' } }
};
const shareContent = { message: 'Event' };
const initialWindow = Dimensions.get('window');
const initialScreen = Dimensions.get('screen');
let mockSelected = false;

const resize = (width, height) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  act(() => Dimensions.set({ window, screen: window }));
};

afterEach(() => {
  mockSelected = false;
  act(() => Dimensions.set({ window: initialWindow, screen: initialScreen }));
});

it.each([false, true])(
  'resizes detail icons and their columns together (selected = %s)',
  (selected) => {
    mockSelected = selected;
    resize(393, 852);
    const tree = render(
      <>
        <UrlSection webUrls={[{ url: 'https://example.org' }]} />
        <DetailActions route={route} shareContent={shareContent} />
      </>
    );
    for (const [width, height, size, marginRight] of [
      [393, 852, 26, 12],
      [1278, 800, 39, 18],
      [320, 568, 17.5, 8],
      [852, 393, 26, 12]
    ]) {
      resize(width, height);
      const link = tree.UNSAFE_getByType(Icon.Url);
      expect(link.props.size).toBe(size);
      expect(link.parent.props.style).toMatchObject({ width: size, marginRight });
      const heart = tree.UNSAFE_getByType(selected ? Icon.HeartFilled : Icon.HeartEmpty);
      expect(heart.props.strokeWidth).toBe(1.75);
      for (const { props } of [heart, tree.UNSAFE_getByType(Icon.Share)]) {
        expect(props.size).toBe(size);
        expect(props.style).toMatchObject({ width: size, marginRight });
      }
    }
  }
);

it('keeps standalone navigation actions at the header size on a large window', () => {
  resize(1278, 800);
  const tree = render(
    <>
      <BookmarkHeader route={route} />
      <ShareHeader shareContent={shareContent} />
    </>
  );
  expect(tree.UNSAFE_getByType(Icon.HeartEmpty).props).toMatchObject({ size: 24, strokeWidth: 1 });
  expect(tree.UNSAFE_getByType(Icon.Share).props.size).toBe(24);
});
