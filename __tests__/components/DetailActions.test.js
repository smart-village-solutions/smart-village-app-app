import React from 'react';
import renderer from 'react-test-renderer';

import { SettingsContext } from '../../src/SettingsProvider';
import { DetailActions } from '../../src/components/detail/DetailActions';
import { QUERY_TYPES } from '../../src/queries/types';

jest.mock('../../src/components/bookmarks', () => ({
  BookmarkHeader: 'mock-bookmark-action'
}));

jest.mock('../../src/components/ShareHeader', () => ({
  ShareHeader: 'mock-share-action'
}));

jest.mock('../../src/components/Wrapper', () => ({
  WrapperHorizontal: 'mock-wrapper-horizontal'
}));

jest.mock('react-native-elements', () => ({
  Divider: 'mock-divider'
}));

jest.mock('../../src/helpers/shareHelper', () => ({
  shareMessage: (data) => `Teilen: ${data.title}`
}));

jest.mock('../../src/helpers/participationProjectHelper', () => ({
  getParticipationProjectType: (data) => data.payload?.type || data.categories?.[0]?.name
}));

jest.mock('../../src/config', () => ({
  normalize: (value) => value,
  texts: {
    detailActions: {
      remember: '{{title}} merken',
      rememberFallback: 'Merken',
      share: '{{title}} teilen',
      shareFallback: 'Teilen'
    }
  }
}));

const route = {
  key: 'detail-key',
  name: 'Detail',
  params: {
    query: QUERY_TYPES.NEWS_ITEM,
    queryVariables: { id: '42' },
    shareContent: { message: 'Share me' },
    title: 'Nachricht'
  }
};

const renderDetailActions = (props = {}, settings = {}) => {
  let tree;

  renderer.act(() => {
    tree = renderer.create(
      <SettingsContext.Provider value={{ globalSettings: { settings } }}>
        <DetailActions route={route} {...props} />
      </SettingsContext.Provider>
    );
  });

  return tree;
};

describe('DetailActions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders bookmark and share actions without duplicating the header accessibility action', () => {
    const tree = renderDetailActions();

    expect(tree.root.findAllByType('mock-bookmark-action')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-divider')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-share-action')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-wrapper-horizontal')).toHaveLength(1);
    expect(tree.root.findAll((node) => node.props.accessibilityRole === 'switch')).toHaveLength(0);
    expect(tree.root.findByType('mock-bookmark-action').props.label).toBe('Nachricht merken');
    expect(tree.root.findByType('mock-share-action').props.label).toBe('Nachricht teilen');
    expect(tree.root.findByType('mock-bookmark-action').props.buttonStyle).toMatchObject({
      flexDirection: 'row',
      paddingVertical: 16,
      width: '100%'
    });
    expect(tree.root.findByProps({ accessibilityRole: 'toolbar' }).props.style).not.toHaveProperty(
      'flexDirection',
      'row'
    );
    expect(tree.root.findByType('mock-divider').props.style).toMatchObject({
      backgroundColor: expect.any(String),
      width: '100%'
    });
  });

  it('does not render a divider when only one action is available', () => {
    const tree = renderDetailActions({
      route: {
        ...route,
        params: {
          ...route.params,
          shareContent: undefined
        }
      }
    });

    expect(tree.root.findAllByType('mock-bookmark-action')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-divider')).toHaveLength(0);
    expect(tree.root.findAllByType('mock-share-action')).toHaveLength(0);
  });

  it.each([
    [QUERY_TYPES.NEWS_ITEM, { news: { showShare: false } }, 0],
    [QUERY_TYPES.EVENT_RECORD, { eventDetail: { showShare: false } }, 0],
    [QUERY_TYPES.NEWS_ITEM, { eventDetail: { showShare: false } }, 1],
    [QUERY_TYPES.EVENT_RECORD, { news: { showShare: false } }, 1],
    [QUERY_TYPES.GENERIC_ITEM, { news: { showShare: false }, eventDetail: { showShare: false } }, 1]
  ])('applies sharing settings to %s with %j', (query, settings, shareActionCount) => {
    const tree = renderDetailActions(
      { route: { ...route, params: { ...route.params, query } } },
      settings
    );

    expect(tree.root.findAllByType('mock-bookmark-action')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-share-action')).toHaveLength(shareActionCount);
    expect(tree.root.findAllByType('mock-divider')).toHaveLength(shareActionCount);
  });

  it('hides sharing derived from the loaded event when event sharing is disabled', () => {
    const tree = renderDetailActions(
      {
        route: {
          ...route,
          params: { ...route.params, query: QUERY_TYPES.EVENT_RECORD, shareContent: undefined }
        },
        data: { id: '42', title: 'Stadtfest' }
      },
      { eventDetail: { showShare: false } }
    );

    expect(tree.root.findAllByType('mock-bookmark-action')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-share-action')).toHaveLength(0);
  });

  it('renders an additional action after sharing with a divider', () => {
    const tree = renderDetailActions({ additionalAction: <mock-report-action /> });
    const children = tree.root.findByType('mock-wrapper-horizontal').children;

    expect(tree.root.findAllByType('mock-divider')).toHaveLength(2);
    expect(tree.root.findAllByType('mock-report-action')).toHaveLength(1);
    expect(children.at(-1).type).toBe('mock-report-action');
  });

  it('routes reminder interaction through the existing bookmark action', () => {
    const onBookmarkPress = jest.fn();
    const tree = renderDetailActions({ onBookmarkPress });
    expect(tree.root.findByType('mock-bookmark-action').props.onBookmarkPress).toBe(
      onBookmarkPress
    );
    expect(tree.root.findAllByType('mock-divider')).toHaveLength(1);
    expect(tree.root.findAllByType('mock-share-action')).toHaveLength(1);
  });

  it('derives missing share content and the bookmark category from loaded detail data', () => {
    const routeWithoutActionMetadata = {
      ...route,
      params: {
        ...route.params,
        shareContent: undefined
      }
    };
    const tree = renderDetailActions({
      data: { id: '42', title: 'Beteiligung zum Stadtpark' },
      route: routeWithoutActionMetadata,
      suffix: 'ParticipationProject'
    });

    expect(tree.root.findByType('mock-bookmark-action').props.suffix).toBe('ParticipationProject');
    expect(tree.root.findByType('mock-share-action').props.shareContent.message).toContain(
      'Beteiligung zum Stadtpark'
    );
  });

  it.each([
    ['payload type', { payload: { type: 'Dialog' } }, 'Dialog'],
    ['category', { categories: [{ name: 'Umfrage' }] }, 'Umfrage']
  ])('uses the participation %s in action labels', (_source, data, expectedTitle) => {
    const tree = renderDetailActions({
      data,
      suffix: 'ParticipationProject'
    });

    expect(tree.root.findByType('mock-bookmark-action').props.label).toBe(
      `${expectedTitle} merken`
    );
    expect(tree.root.findByType('mock-share-action').props.label).toBe(`${expectedTitle} teilen`);
  });
});
