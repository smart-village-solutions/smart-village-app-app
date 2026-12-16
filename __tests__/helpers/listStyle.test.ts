import defaults from '../../docs/examples/listStyles.json';
import { darkColors, lightColors } from '../../src/config/colors';
import { resolveListStyle } from '../../src/helpers/listStyle';

jest.mock('../../src/config/normalize', () => ({ normalize: (size: number) => size * 2 }));

const env = {
  colors: lightColors,
  bold: false,
  highContrast: false,
  grayscale: false,
  dark: false
};
const card = (config: unknown, overrides = {}, query = 'pointsOfInterest', noImage = true) =>
  resolveListStyle(config, 'cardList', query, noImage, { ...env, ...overrides });

describe('listStyles', () => {
  it.each<[string, string, string, number, number]>([
    ['cardList', 'newsItems', 'condbold', 17, 23],
    ['textList', 'newsItems', 'condbold', 17, 23],
    ['imageTextList', 'eventRecords', 'condbold', 17, 23],
    ['groupedList', 'eventRecords', 'bold', 16, 22],
    ['groupedList', 'search', 'condbold', 17, 23],
    ['groupedList', 'wasteStreet', 'regular', 16, 22],
    ['categoryList', 'categories', 'bold', 16, 22]
  ])('resolves the complete template for %s on %s', (type, query, fontFamily, size, height) => {
    for (const colors of [lightColors, darkColors]) {
      const style = resolveListStyle(defaults, type, query, true, {
        ...env,
        colors,
        dark: colors === darkColors
      });
      expect(style?.titleStyle).toEqual({
        fontFamily,
        fontSize: size * 2,
        lineHeight: height * 2,
        color: colors.text
      });
    }
  });

  it('leaves device and row-specific defaults to the components', () => {
    const mixed = resolveListStyle(defaults, 'cardTextList', 'newsItems', false, env);
    expect(mixed?.titleStyle).toEqual({ fontFamily: 'condbold', color: lightColors.text });
    expect(mixed?.divider).toBeUndefined();
    expect(card(defaults)?.containerStyle?.paddingHorizontal).toBeUndefined();
    expect(card(defaults)?.divider?.width).toBeUndefined();
  });

  it.each([
    null,
    undefined,
    'broken',
    [],
    {},
    { cardListStyle: [] },
    {
      cardListStyle: {
        titleStyle: { fontSize: -1, color: 'red' },
        containerStyle: { height: 0, opacity: 0 }
      }
    }
  ])('ignores missing or unsupported content %j', (config: unknown) => {
    expect(card(config)).toBeUndefined();
  });

  it('enables the POI example independently of the general card styles', () => {
    const { pointsOfInterest } = defaults.queries;
    const example = { queries: { pointsOfInterest: { ...pointsOfInterest, enabled: true } } };
    expect(pointsOfInterest.enabled).toBe(false);
    expect(card(defaults)).toEqual(card(defaults, {}, 'tours'));
    expect(card({ queries: defaults.queries })).toBeUndefined();
    expect(card(defaults, { dark: true, colors: darkColors })).toMatchObject({
      titleStyle: { fontSize: 34, lineHeight: 46, color: darkColors.text },
      divider: { visible: false, color: darkColors.border }
    });
    expect(card(example)).toEqual({
      titleStyle: { fontSize: 32, lineHeight: 44, fontFamily: 'bold' },
      containerStyle: { minHeight: 48 },
      divider: { visible: true }
    });
    expect(card(example, {}, 'tours')).toBeUndefined();
    expect(card(example, {}, 'pointsOfInterest', false)).toBeUndefined();
  });

  it('resolves each field separately across type, query, image and dark overrides', () => {
    const config = {
      cardListStyle: {
        titleStyle: { fontSize: 24, fontWeight: 'bold', lineHeight: 30 },
        withoutImage: { titleStyle: { fontSize: 17 } },
        divider: { visible: true, width: 1 }
      },
      queries: {
        pointsOfInterest: {
          cardListStyle: {
            titleStyle: { fontSize: 15, fontWeight: 'bogus' },
            withoutImage: {
              titleStyle: { fontSize: 12, lineHeight: null },
              dark: { titleStyle: { fontSize: 14 }, divider: { visible: false } }
            }
          }
        }
      }
    };
    const original = JSON.stringify(config);
    expect(card(config)?.titleStyle).toEqual({ fontSize: 24, fontWeight: 'bold', lineHeight: 60 });
    expect(card(config, { dark: true })).toMatchObject({
      titleStyle: { fontSize: 28, fontWeight: 'bold' },
      divider: { visible: false, width: 2 }
    });
    expect(card(config, {}, 'pointsOfInterest', false)?.titleStyle?.fontSize).toBe(30);
    expect(JSON.stringify(config)).toEqual(original);
  });

  it('respects accessibility preferences and rejects unreadable color pairs', () => {
    const config = {
      cardListStyle: {
        containerStyle: { backgroundColor: '#FFFFFF', paddingVertical: 0 },
        titleStyle: { color: '#870000', fontWeight: 'normal', fontFamily: 'regular' },
        subtitleStyle: { color: '#EEEEEE' },
        iconStyle: { color: '#111111' },
        divider: { visible: true, color: '#123456' }
      }
    };
    expect(card(config)?.subtitleStyle).toBeUndefined();
    expect(card(config, { grayscale: true })?.titleStyle?.color).toMatch(/^rgb\((\d+), \1, \1\)$/);
    expect(card(config, { bold: true, highContrast: true })).toEqual({
      containerStyle: { paddingVertical: 0, minHeight: 48 },
      divider: { visible: true }
    });
    expect(
      card({ cardListStyle: { containerStyle: { backgroundColor: '#111111' } } })
    ).toBeUndefined();
  });

  it.each(['textList', 'cardTextList', 'imageTextList', 'groupedList', 'categoryList'])(
    'isolates %s from other types',
    (listType: string) => {
      const config = {
        [listType + 'Style']: { titleStyle: { fontSize: 12 }, imageStyle: { borderRadius: 0 } }
      };
      expect(resolveListStyle(config, listType, 'newsItems', false, env)).toMatchObject({
        titleStyle: { fontSize: 24 },
        imageStyle: { borderRadius: 0 }
      });
      expect(card(config)).toBeUndefined();
    }
  );
});
