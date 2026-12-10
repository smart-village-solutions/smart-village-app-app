import React from 'react';
import renderer from 'react-test-renderer';

jest.mock('../../src/BookmarkProvider', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ReactLocal = require('react');

  return {
    BookmarkContext: ReactLocal.createContext({ toggleBookmark: jest.fn() })
  };
});

jest.mock('../../src/SettingsProvider', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ReactLocal = require('react');

  return {
    SettingsContext: ReactLocal.createContext({ globalSettings: { settings: {} } })
  };
});

jest.mock('../../src/hooks', () => ({
  useBookmarkedStatus: () => false
}));

jest.mock('../../src/hooks/useTheme', () => ({
  useTheme: () => ({ colors: { darkText: '#141414', primary: '#107821' } })
}));

jest.mock('../../src/pushNotifications', () => ({
  togglePushDeviceAssignment: jest.fn()
}));

jest.mock('../../src/config', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ReactLocal = require('react');
  const createIcon = (type: string) => (props: unknown) => ReactLocal.createElement(type, props);

  return {
    consts: {
      a11yLabel: {
        bookmarkList: 'Lesezeichen',
        bookmarkListHint: 'Zu Lesezeichen hinzufügen',
        bookmarksHint: 'Zu den Lesezeichen wechseln',
        bookmarksIcon: 'Lesezeichen'
      }
    },
    Icon: {
      ArrowDown: createIcon('mock-arrow-down'),
      BookmarkEmpty: createIcon('mock-bookmark-empty'),
      BookmarkFilled: createIcon('mock-bookmark-filled'),
      HeartEmpty: createIcon('mock-heart-empty'),
      HeartFilled: createIcon('mock-heart-filled'),
      NamedIcon: createIcon('mock-named-icon'),
      Pin: createIcon('mock-pin'),
      PinFilled: createIcon('mock-pin-filled')
    },
    hasNamedIcon: (name: string) => ['bookmark', 'bookmark-filled', 'star'].includes(name),
    texts: {
      bookmarks: {
        bookmarks: 'Lesezeichen'
      }
    }
  };
});

jest.mock('../../src/components/Text', () => ({
  RegularText: ({ children, ...props }: { children?: React.ReactNode }) => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ReactLocal = require('react');

    return ReactLocal.createElement('mock-regular-text', props, children);
  }
}));

import { SettingsContext } from '../../src/SettingsProvider';
import { BookmarkContext } from '../../src/BookmarkProvider';
import {
  type BookmarkIconConfiguration,
  resolveBookmarkIconConfiguration
} from '../../src/components/bookmarks/BookmarkIcon';
import { BookmarkHeader } from '../../src/components/bookmarks/BookmarkHeader';
import { FavoritesHeader } from '../../src/components/FavoritesHeader';
import { HeaderIconButton } from '../../src/components/HeaderIconButton';
import { togglePushDeviceAssignment } from '../../src/pushNotifications';

const route = {
  key: 'detail-key',
  name: 'Detail',
  params: {
    query: 'newsItem',
    queryVariables: { id: '42' }
  }
} as never;

const renderWithIcon = (
  bookmarkIcon: BookmarkIconConfiguration | undefined,
  child: React.ReactNode,
  bookmarks?: Record<string, string[]>,
  toggleBookmark = jest.fn()
) => {
  let tree: renderer.ReactTestRenderer;

  renderer.act(() => {
    tree = renderer.create(
      <SettingsContext.Provider value={{ globalSettings: { settings: { bookmarkIcon } } } as never}>
        <BookmarkContext.Provider value={{ bookmarks, toggleBookmark }}>
          {child}
        </BookmarkContext.Provider>
      </SettingsContext.Provider>
    );
  });

  return tree!;
};

const renderBookmark = (bookmarkIcon?: BookmarkIconConfiguration) =>
  renderWithIcon(bookmarkIcon, <BookmarkHeader label="Nachricht merken" route={route} />);

const renderFavoritesHeader = (
  bookmarkIcon?: BookmarkIconConfiguration,
  bookmarks: Record<string, string[]> = { newsItems: ['42'] }
) =>
  renderWithIcon(
    bookmarkIcon,
    <FavoritesHeader navigation={{ navigate: jest.fn() } as never} style={{}} />,
    bookmarks
  );

describe('BookmarkHeader icon configuration', () => {
  it('keeps the usual bookmark assignment unless the press handler saves locally', async () => {
    jest.mocked(togglePushDeviceAssignment).mockClear();
    const toggleBookmark = jest.fn();
    const tree = renderWithIcon(
      undefined,
      <BookmarkHeader
        route={route}
        onBookmarkPress={(_, setBookmarked) => setBookmarked(true, false)}
      />,
      undefined,
      toggleBookmark
    );
    renderer.act(() => tree.root.findByType(HeaderIconButton).props.onPress());
    expect(toggleBookmark).toHaveBeenCalledWith('newsItem', '42', '', true);
    expect(togglePushDeviceAssignment).not.toHaveBeenCalled();

    const usualBookmark = renderBookmark();
    await renderer.act(async () => usualBookmark.root.findByType(HeaderIconButton).props.onPress());
    expect(togglePushDeviceAssignment).toHaveBeenCalledWith('42', 'NewsItem', 'POST');
  });

  it('sends DELETE when a retained handler removes an event it saved locally', async () => {
    let setBookmarked!: (bookmarked: boolean, syncPushAssignment?: boolean) => Promise<void>;
    const toggleBookmark = jest.fn();
    const eventRoute = {
      key: 'event',
      name: 'Detail',
      params: { query: 'eventRecord', queryVariables: { id: '42' } }
    };
    const tree = renderWithIcon(
      undefined,
      <BookmarkHeader
        route={eventRoute}
        onBookmarkPress={(_, updateBookmark) => {
          setBookmarked = updateBookmark;
        }}
      />,
      undefined,
      toggleBookmark
    );
    renderer.act(() => tree.root.findByType(HeaderIconButton).props.onPress());
    jest.mocked(togglePushDeviceAssignment).mockClear();

    await renderer.act(async () => setBookmarked(true, false));
    expect(togglePushDeviceAssignment).not.toHaveBeenCalled();

    await renderer.act(async () => setBookmarked(false));
    expect(toggleBookmark).toHaveBeenLastCalledWith('eventRecord', '42', '', false);
    expect(togglePushDeviceAssignment).toHaveBeenCalledWith('42', 'EventRecord', 'DELETE');
  });

  it('uses the heart icon pair by default', () => {
    expect(renderBookmark().root.findByType('mock-heart-empty')).toBeTruthy();
    expect(renderFavoritesHeader().root.findByType('mock-heart-filled')).toBeTruthy();
  });

  it('uses the configured preset in detail actions and the header-left shortcut', () => {
    expect(renderBookmark('bookmark').root.findByType('mock-bookmark-empty')).toBeTruthy();
    expect(renderFavoritesHeader('bookmark').root.findByType('mock-bookmark-filled')).toBeTruthy();
  });

  it('shows the empty header-left shortcut when no bookmarks exist', () => {
    expect(renderFavoritesHeader(undefined, {}).root.findByType('mock-heart-empty')).toBeTruthy();
    expect(
      renderFavoritesHeader('bookmark', { newsItems: [] }).root.findByType('mock-bookmark-empty')
    ).toBeTruthy();
  });

  it('uses the same iconName and activeIconName contract as custom tabs', () => {
    const configuration = {
      activeIconName: 'PinFilled',
      iconName: 'Pin'
    };

    expect(renderBookmark(configuration).root.findByType('mock-pin')).toBeTruthy();
    expect(renderFavoritesHeader(configuration).root.findByType('mock-pin-filled')).toBeTruthy();
  });

  it('renders raw Tabler names through NamedIcon and supports default/selected aliases', () => {
    const configuration = {
      default: 'star',
      selected: 'bookmark-filled'
    };

    expect(renderBookmark(configuration).root.findByType('mock-named-icon').props.name).toBe(
      'star'
    );
    expect(renderFavoritesHeader(configuration).root.findByType('mock-named-icon').props.name).toBe(
      'bookmark-filled'
    );
  });

  it('supports mixing a raw Tabler name with an Icon registry name', () => {
    const configuration = {
      activeIconName: 'ArrowDown',
      iconName: 'bookmark'
    };

    expect(renderBookmark(configuration).root.findByType('mock-named-icon').props.name).toBe(
      'bookmark'
    );
    expect(renderFavoritesHeader(configuration).root.findByType('mock-arrow-down')).toBeTruthy();
  });

  it('falls back to heart for an invalid configuration', () => {
    expect(resolveBookmarkIconConfiguration('does-not-exist')).toEqual({
      activeIconName: 'HeartFilled',
      iconName: 'HeartEmpty'
    });

    expect(renderBookmark('does-not-exist').root.findByType('mock-heart-empty')).toBeTruthy();
  });
});
