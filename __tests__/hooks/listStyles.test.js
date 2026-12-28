import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Divider } from 'react-native-elements';

import defaults from '../../docs/examples/listStyles.json';
import { AccessibilityContext } from '../../src/AccessibilityProvider';
import { CardListItem } from '../../src/components/CardListItem';
import { CategoryList } from '../../src/components/CategoryList';
import { Image } from '../../src/components/Image';
import { SueCategory, SueStatus } from '../../src/components/SUE';
import { HeadlineText, RegularText } from '../../src/components/Text';
import { consts } from '../../src/config';
import { useRenderItem } from '../../src/hooks/listHooks';
import { ListStylesContext } from '../../src/hooks/useListStyle';
import { QUERY_TYPES } from '../../src/queries';

jest.mock('../../src/config', () => ({
  ...jest.requireActual('../../src/config/consts'),
  Icon: { ArrowRight: () => null },
  texts: { categoryTitles: { pointsOfInterest: 'POIs', tours: 'Tours' } },
  device: { platform: 'ios' },
  normalize: (value) => value
}));
jest.mock('../../src/helpers', () => ({
  momentFormat: (value) => value,
  trimNewLines: (text) => text,
  imageHeight: () => 100,
  imageWidth: () => 100
}));
jest.mock('../../src/queries', () => jest.requireActual('../../src/queries/types'));
jest.mock('../../src/config/normalize', () => ({ normalize: (size) => size }));
jest.mock('../../src/components/ParticipationProjectStatusIndicator', () => ({}));
jest.mock('../../src/components/Image', () => ({ Image: () => null }));
jest.mock('../../src/components/SectionHeader', () => ({}));
jest.mock('../../src/components/SUE', () => ({ SueCategory: () => null, SueStatus: () => null }));
jest.mock('../../src/components/profile/ConversationListItem', () => ({}));
jest.mock('../../src/components/search/SearchResultSectionList', () => ({}));
jest.mock('../../src/components/volunteer/VolunteerApplicantListItem', () => ({}));
jest.mock('../../src/components/volunteer/VolunteerConversationListItem', () => ({}));
jest.mock('../../src/components/volunteer/VolunteerPostListItem', () => ({}));
jest.mock('../../src/components/vouchers/VoucherListItem', () => ({}));
jest.mock('../../src/components/waste/WasteCollectionListItem', () => ({}));

const renderRow = ({
  config,
  index = 0,
  item = {},
  listType = consts.LIST_TYPES.CARD_LIST,
  horizontal = false,
  accessibility = {}
} = {}) => {
  const Row = () => {
    const renderItem = useRenderItem(QUERY_TYPES.POINTS_OF_INTEREST, undefined, {
      listType,
      horizontal
    });
    return renderItem({ item: { title: 'Museum', ...item }, index });
  };
  const withConfig = (styles) => (
    <AccessibilityContext.Provider value={accessibility}>
      <ListStylesContext.Provider value={styles}>
        <Row />
      </ListStylesContext.Provider>
    </AccessibilityContext.Provider>
  );
  const view = render(withConfig(config));
  return {
    update: (styles) => view.rerender(withConfig(styles)),
    imageWidth: () => StyleSheet.flatten(view.UNSAFE_getByType(Image).props.style).width,
    title: () => StyleSheet.flatten(view.getByText('Museum').props.style),
    hasDivider: () =>
      view
        .UNSAFE_getAllByType(View)
        .some((node) => StyleSheet.flatten(node.props.style)?.borderBottomWidth > 0)
  };
};

describe('card content order', () => {
  const item = {
    picture: { url: 'https://example.org/poi.jpg' },
    overtitle: 'Overtitle',
    title: 'Title',
    subtitle: 'Subtitle',
    serviceName: 'Roads',
    requestedDatetime: '2026-01-01',
    address: 'Address',
    status: 'Open'
  };

  const content = (overrides, props = {}) => {
    const view = render(<CardListItem item={{ ...item, ...overrides }} {...props} />);
    const parts = new Map([
      [Image, 'Image'],
      [SueCategory, 'Category'],
      [Divider, 'Divider'],
      [SueStatus, 'Status']
    ]);
    return view.UNSAFE_root.findAll(
      (node) => parts.has(node.type) || node.type === HeadlineText || node.type === RegularText,
      { deep: false }
    ).map((node) => parts.get(node.type) ?? node.props.children);
  };

  it('keeps the standard order when the configured sequence is empty', () => {
    expect(content({ appDesignSystem: { contentSequence: [] } })).toEqual([
      'Image',
      'Overtitle',
      'Title',
      'Subtitle'
    ]);
  });

  it('places the SUE category and divider before the title', () => {
    expect(content({}, { isSue: true })).toEqual([
      'Image',
      'Overtitle',
      'Subtitle',
      'Category',
      'Divider',
      'Title',
      'Address',
      'Status'
    ]);
  });

  it('omits missing SUE content and the divider when the category is incomplete', () => {
    expect(
      content({ picture: null, requestedDatetime: null }, { isSue: true, noOvertitle: true })
    ).toEqual(['Subtitle', 'Title', 'Address', 'Status']);
  });

  it('respects explicit SUE order and ignores unknown slots', () => {
    const sueListItem = { contentSequence: ['status', 'unknown', 'title', 'overtitle'] };
    expect(
      content({ appDesignSystem: { sueListItem } }, { isSue: true, noOvertitle: true })
    ).toEqual(['Status', 'Title', 'Overtitle']);
  });
});

describe('listStyles in rendered rows', () => {
  const example = {
    ...defaults,
    queries: {
      ...defaults.queries,
      pointsOfInterest: { ...defaults.queries.pointsOfInterest, enabled: true }
    }
  };
  const picture = { url: 'https://example.org/poi.jpg' };
  it.each([
    { listType: 'cardList' },
    { listType: 'cardList', horizontal: true, item: { picture } },
    { listType: 'textList', item: { bottomDivider: false } },
    { listType: 'imageTextList', item: { picture } },
    { listType: 'cardTextList', item: { picture } },
    { listType: 'cardTextList', item: { picture }, index: 1 },
    { listType: 'cardTextList' }
  ])('keeps the default title and divider when copying the template for %j', (options) => {
    const row = renderRow(options);
    const title = row.title();
    const divider = row.hasDivider();
    row.update(defaults);
    expect(row.title()).toEqual(title);
    expect(row.hasDivider()).toBe(divider);
  });

  it('applies category rules independently of text and card styles', () => {
    const view = render(
      <ListStylesContext.Provider
        value={{
          categoryListStyle: { titleStyle: { fontSize: 18 } },
          textListStyle: { titleStyle: { fontSize: 13 } }
        }}
      >
        <CategoryList
          data={[{ id: '1', title: 'Museums', pointsOfInterestTreeCount: 2 }]}
          hasSectionHeader={false}
          navigation={{}}
        />
      </ListStylesContext.Provider>
    );
    expect(StyleSheet.flatten(view.getByText('Museums').props.style).fontSize).toBe(18);
  });

  it('keeps the card image inside both configured paddings', () => {
    const row = renderRow({ item: { picture: { url: 'https://example.org/poi.jpg' } } });
    const originalWidth = row.imageWidth();
    row.update({
      cardListStyle: {
        containerStyle: { paddingHorizontal: 8 },
        contentContainerStyle: { paddingHorizontal: 4 }
      }
    });
    expect(row.imageWidth()).toBe(originalWidth - 24);
  });

  it('keeps the original style until JSON arrives and restores it after removal', () => {
    const row = renderRow();
    const original = row.title();
    expect(row.hasDivider()).toBe(false);
    row.update(example);
    expect(row.title()).toMatchObject({ fontSize: 16, lineHeight: 22, fontFamily: 'bold' });
    expect(row.hasDivider()).toBe(true);
    row.update(defaults);
    expect(row.title()).toEqual(original);
    expect(row.hasDivider()).toBe(false);
    row.update(undefined);
    expect(row.title()).toEqual(original);
    expect(row.hasDivider()).toBe(false);
  });

  it.each([{ horizontal: true }, { item: { picture: { url: 'https://example.org/poi.jpg' } } }])(
    'does not apply withoutImage to %j',
    (options) => {
      const row = renderRow(options);
      const before = row.title();
      row.update(example);
      expect(row.title()).toEqual(before);
      expect(row.hasDivider()).toBe(false);
    }
  );

  it('preserves existing item styles and scales the merged typography exactly once', () => {
    const row = renderRow({
      item: {
        appDesignSystem: {
          textsStyle: { titleStyle: { fontSize: 24, fontWeight: 'bold', lineHeight: 30 } }
        }
      },
      config: { cardListStyle: { titleStyle: { fontSize: 12 } } },
      accessibility: { textScaleMultiplier: 1.5 }
    });
    expect(row.title()).toMatchObject({ fontSize: 18, fontWeight: 'bold', lineHeight: 45 });
  });

  it.each(['textList', 'imageTextList', 'cardTextList'])(
    'styles the %s title without overriding bold text preferences',
    (listType) => {
      const row = renderRow({
        listType,
        config: {
          [listType + 'Style']: {
            titleStyle: { fontSize: 32, fontFamily: 'regular' },
            divider: { visible: false }
          }
        },
        accessibility: { isBoldTextEnabled: true }
      });
      expect(row.title()).toMatchObject({ fontSize: 32, lineHeight: 40, fontFamily: 'bold' });
      expect(row.hasDivider()).toBe(false);
    }
  );
});
