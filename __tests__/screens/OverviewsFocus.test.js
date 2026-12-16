import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, DeviceEventEmitter, Platform } from 'react-native';

import { ListComponent } from '../../src/components/ListComponent';
import { Overviews } from '../../src/components/screens/Overviews';
import { NetworkContext } from '../../src/NetworkProvider';
import { QUERY_TYPES } from '../../src/queries';
import { DETAIL_REFRESH_EVENT } from '../../src/hooks/DetailRefresh';

let mockFocus;
let mockData;
const mockFetchMore = jest.fn();
let mockLoading;
let mockError;
const mockRefetch = jest.fn();
const mockTrees = [];
beforeEach(() => {
  mockLoading = false;
  mockError = undefined;
  mockFetchMore.mockReset();
  mockRefetch.mockReset().mockImplementation(async () => ({ data: mockData }));
});
afterEach(async () => {
  await act(async () => mockTrees.splice(0).forEach((tree) => tree.unmount()));
});

jest.mock('../../src/config/secrets', () => ({ secrets: {} }), { virtual: true });
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({})
}));
jest.mock('expo-router/react-navigation', () => ({
  ...jest.requireActual('expo-router/react-navigation'),
  useFocusEffect: (callback) => {
    mockFocus = callback;
  }
}));
jest.mock('react-apollo', () => ({
  ...jest.requireActual('react-apollo'),
  useQuery: () => ({
    data: mockData,
    loading: mockLoading,
    error: mockError,
    fetchMore: mockFetchMore,
    refetch: mockRefetch
  })
}));
jest.mock('../../src/hooks', () => ({
  useLastKnownPosition: () => ({}),
  useLocationSettings: () => ({ locationSettings: {} }),
  useOpenWebScreen: jest.fn(),
  usePermanentFilter: () => ({}),
  usePosition: () => ({}),
  useStaticContent: () => ({}),
  useSystemPermission: jest.fn()
}));
jest.mock('../../src/helpers', () => ({
  PARTICIPATION_PROJECT_DEFAULT_STATUSES: [],
  filterTypesHelper: () => [],
  graphqlFetchPolicy: () => 'network-only',
  normalizeStyleValues: () => ({}),
  parseListItemsFromQuery: (query, data) => data[query],
  removeLastListItemDivider: (items) => items
}));
jest.mock('../../src/components/CategoryList', () => ({ CategoryList: () => null }));
jest.mock('../../src/components/map/LocationOverview', () => ({ LocationOverview: () => null }));
jest.mock('../../src/components/ListComponent', () => ({ ListComponent: () => null }));
jest.mock('../../src/components/filter', () => ({ Filter: () => null }));

it.each([QUERY_TYPES.NEWS_ITEMS, QUERY_TYPES.TOURS])(
  'keeps loaded %s pages on focus and still allows manual refresh',
  async (query) => {
    mockRefetch.mockClear();
    mockData = {
      [query]: Array.from({ length: 40 }, (_, i) => ({
        id: String(i + 1),
        title: `News ${i + 1}`
      }))
    };
    let tree;
    try {
      await act(async () => {
        tree = renderer.create(
          <NetworkContext.Provider value={{ isConnected: true, isMainserverUp: true }}>
            <Overviews
              navigation={{}}
              route={{ params: { query, queryVariables: { limit: 20 } } }}
            />
          </NetworkContext.Provider>
        );
      });

      await act(async () => mockFocus());
      expect(mockRefetch).not.toHaveBeenCalled();
      expect(tree.root.findByType(ListComponent).props.data).toHaveLength(40);

      await act(async () =>
        tree.root.findByType(ListComponent).props.refreshControl.props.onRefresh()
      );
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);

const newsScreen = (online = true, category = 'a') => (
  <NetworkContext.Provider value={{ isConnected: online, isMainserverUp: online }}>
    <Overviews
      navigation={{}}
      route={{
        params: {
          query: QUERY_TYPES.NEWS_ITEMS,
          queryVariables: { limit: 20, categoryIds: [category] }
        }
      }}
    />
  </NetworkContext.Provider>
);
const renderNews = async (online = true) => {
  mockData = {
    newsItems: Array.from({ length: 40 }, (_, id) => ({ id: String(id), title: `News ${id}` }))
  };
  let tree;
  await act(async () => {
    tree = renderer.create(newsScreen(online));
  });
  mockTrees.push(tree);
  return tree;
};

it('reconciles the loaded filtered news range after a save and keeps unchanged visits cached', async () => {
  const tree = await renderNews();
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenCalledWith({ limit: 40, categoryIds: ['a'] });
  expect(tree.root.findByType(ListComponent).props.data).toHaveLength(40);
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenCalledTimes(1);
  await act(async () => tree.root.findByType(ListComponent).props.refreshControl.props.onRefresh());
  expect(mockRefetch).toHaveBeenLastCalledWith({ limit: 20, categoryIds: ['a'] });
});

it('retains a failed news invalidation for the next focus without discarding loaded rows', async () => {
  const tree = await renderNews();
  mockRefetch.mockRejectedValueOnce(new Error('temporary network failure'));
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  expect(tree.root.findByType(ListComponent).props.data).toHaveLength(40);
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenCalledTimes(2);
  expect(mockRefetch).toHaveBeenLastCalledWith({ limit: 40, categoryIds: ['a'] });
});

it('keeps offline invalidations pending until online focus', async () => {
  const tree = await renderNews(false);
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  expect(mockRefetch).not.toHaveBeenCalled();
  await act(async () => tree.update(newsScreen(true)));
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenCalledWith({ limit: 40, categoryIds: ['a'] });
});

it('does not let an older successful refresh undo a newer acknowledged invalidation', async () => {
  await renderNews();
  let finishOld;
  mockRefetch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishOld = resolve;
      })
  );
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  await act(async () => finishOld({ data: {} }));
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenCalledTimes(2);
});

it('retains the pre-detail range when an awaited news deletion refetch first shrinks the cache', async () => {
  const tree = await renderNews();
  let blur;
  act(() => {
    blur = mockFocus();
  });
  expect(mockRefetch).not.toHaveBeenCalled();
  act(() => blur());
  // NewsItem awaits Apollo's ordinary first-page refetch before onCompleted emits the event.
  mockData = { newsItems: mockData.newsItems.slice(0, 20) };
  await act(async () => tree.update(newsScreen()));
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenLastCalledWith({ limit: 40, categoryIds: ['a'] });
  // An explicit refresh and the next detail visit use the newly visible first-page range.
  await act(async () => tree.root.findByType(ListComponent).props.refreshControl.props.onRefresh());
  act(() => {
    blur = mockFocus();
  });
  act(() => blur());
  act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
  await act(async () => mockFocus());
  expect(mockRefetch).toHaveBeenLastCalledWith({ limit: 20, categoryIds: ['a'] });
});

it.each([false, true])(
  'retains failed deletion reconciliation across blur unless manually reset (%s)',
  async (manualReset) => {
    const tree = await renderNews();
    let blur;
    act(() => {
      blur = mockFocus();
    });
    act(() => blur());
    mockData = { newsItems: mockData.newsItems.slice(0, 20) };
    await act(async () => tree.update(newsScreen()));
    mockRefetch.mockRejectedValueOnce(new Error('reconciliation failed'));
    act(() => DeviceEventEmitter.emit(DETAIL_REFRESH_EVENT));
    await act(async () => {
      blur = mockFocus();
    });
    expect(mockRefetch).toHaveBeenLastCalledWith({ limit: 40, categoryIds: ['a'] });
    if (manualReset) {
      await act(async () =>
        tree.root.findByType(ListComponent).props.refreshControl.props.onRefresh()
      );
    }
    act(() => blur());
    await act(async () => mockFocus());
    expect(mockRefetch).toHaveBeenLastCalledWith({
      limit: manualReset ? 20 : 40,
      categoryIds: ['a']
    });
  }
);

it.each(['network', 'graphql', 'offline'])(
  'retains the last list on %s refresh failure',
  async (failure) => {
    const tree = await renderNews(failure !== 'offline');
    const previous = mockData.newsItems;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.useFakeTimers();
    try {
      mockRefetch.mockImplementationOnce(async () => {
        mockError = new Error('failed');
        if (failure === 'network') {
          mockData = undefined;
          throw mockError;
        }
        mockData = { newsItems: [] };
        return { data: mockData, errors: [mockError] };
      });
      await act(async () =>
        tree.root.findByType(ListComponent).props.refreshControl.props.onRefresh()
      );
      const list = tree.root.findByType(ListComponent).props;
      expect(list.data).toEqual(previous);
      expect(list.refreshControl.props.refreshing).toBe(false);
      if (Platform.OS === 'ios') expect(alert).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(500));
      expect(alert).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      alert.mockRestore();
    }
  }
);

it('keeps rows while refreshing and accepts a valid empty page', async () => {
  const tree = await renderNews();
  const list = () => tree.root.findByType(ListComponent).props;
  let finish;
  mockRefetch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  act(() => {
    mockLoading = true;
    mockData = undefined;
    void list().refreshControl.props.onRefresh();
  });
  expect(list().refreshControl.props.refreshing).toBe(true);
  expect(list().data).toHaveLength(40);
  await list().fetchMoreData();
  expect(mockFetchMore).not.toHaveBeenCalled();
  await act(async () => {
    mockLoading = false;
    mockData = { newsItems: [] };
    finish({ data: mockData });
  });
  expect(list().data).toEqual([]);
  expect(list().refreshControl.props.refreshing).toBe(false);
});

it('ignores a delayed Perleberg page and continues from the refreshed POI count', async () => {
  const query = QUERY_TYPES.POINTS_OF_INTEREST;
  const queryVariables = { category: 'Perleberg', limit: 15, order: 'name_ASC' };
  const old = { id: '1553453' };
  const current = { id: '1553460' };
  mockData = { [query]: [old, current] };
  let tree;
  await act(async () => {
    tree = renderer.create(
      <NetworkContext.Provider value={{ isConnected: true, isMainserverUp: true }}>
        <Overviews
          navigation={{ setOptions: jest.fn() }}
          route={{ params: { query, queryVariables } }}
        />
      </NetworkContext.Provider>
    );
  });
  mockTrees.push(tree);
  const list = () => tree.root.findByType(ListComponent).props;
  let finish;
  mockFetchMore.mockImplementationOnce(
    ({ updateQuery }) =>
      new Promise((resolve) => {
        finish = () => {
          const page = { [query]: [old] };
          mockData = updateQuery(mockData, { fetchMoreResult: page }) || mockData;
          resolve({ data: page });
        };
      })
  );
  const version = list().paginationVersion;
  const pending = list().fetchMoreData();
  mockRefetch.mockImplementationOnce(async () => {
    mockData = { [query]: [current] };
    return { data: mockData };
  });
  await act(async () => list().refreshControl.props.onRefresh());
  expect(mockRefetch).toHaveBeenCalledTimes(1);
  expect(mockRefetch).toHaveBeenCalledWith(queryVariables);
  expect(list().paginationVersion).not.toBe(version);
  finish();
  expect(await pending).toBeUndefined();
  expect(mockData[query]).toEqual([current]);
  expect(list().data).toEqual([current]);
  await list().fetchMoreData();
  expect(mockFetchMore).toHaveBeenCalledTimes(2);
  expect(mockFetchMore.mock.calls[1][0].variables).toEqual({ ...queryVariables, offset: 1 });
});

it('discards a page from a previous category even when both lists have the same size', async () => {
  const tree = await renderNews();
  const list = () => tree.root.findByType(ListComponent).props;
  let finish;
  mockFetchMore.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const pending = list().fetchMoreData();
  const { updateQuery } = mockFetchMore.mock.calls[0][0];
  await act(async () => tree.update(newsScreen(true, 'b')));
  const page = { newsItems: [{ id: 'previous-category' }] };
  expect(updateQuery(mockData, { fetchMoreResult: page })).toBeUndefined();
  finish({ data: page });
  expect(await pending).toBeUndefined();
});
