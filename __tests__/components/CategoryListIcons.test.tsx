import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Image } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { CategoryList } from '../../src/components/CategoryList';
import { useMapSettings } from '../../src/hooks/map/mapFeatureConfig';
import { SettingsContext, initialContext } from '../../src/SettingsProvider';

jest.mock('../../src/config/secrets', () => ({ secrets: {} }), { virtual: true });

jest.mock('../../src/hooks/map/mapFeatureConfig', () => ({
  useMapSettings: jest.fn()
}));

const markerUri = 'https://example.com/map/haltestellenPin.png';
const mapSettings = {
  data: { markerImages: { haltestellenPin: { uri: markerUri } } },
  loading: false
};
const category = {
  id: '7057',
  title: 'Haltestelle',
  iconName: 'haltestellenPin',
  pointsOfInterestTreeCount: 1
};
const navigation = { push: jest.fn() };

const categoryList = (iconName = category.iconName, svgFolderUrl?: string, showIcons?: boolean) => (
  <SettingsContext.Provider
    value={{
      ...initialContext,
      globalSettings: {
        ...initialContext.globalSettings,
        sections: { categoryListShowIcons: showIcons },
        settings: { icons: { svgFolderUrl } }
      }
    }}
  >
    <CategoryList
      data={[{ ...category, iconName }]}
      hasSectionHeader={false}
      navigation={navigation}
      queryVariables={{}}
    />
  </SettingsContext.Provider>
);

describe('Category list icons', () => {
  beforeEach(() => {
    jest.mocked(useMapSettings).mockReturnValue(mapSettings);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the PNG registered under the same name when the category has no SVG source', () => {
    jest.mocked(useMapSettings).mockReturnValue({ data: undefined, loading: true });
    const screen = render(categoryList());
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();

    jest.mocked(useMapSettings).mockReturnValue(mapSettings);
    screen.rerender(categoryList());

    expect(screen.getByText('Haltestelle')).toBeTruthy();
    expect(screen.UNSAFE_getByType(Image).props.source).toEqual({ uri: markerUri });
    expect(screen.UNSAFE_getByType(Image).props.accessible).toBe(false);
  });

  it('keeps a valid SVG ahead of the map marker PNG', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => '<svg viewBox="0 0 24 24"><path d="M0 0L24 24"/></svg>'
    } as Response);
    const screen = render(categoryList(category.iconName, 'https://example.com/icons'));

    await waitFor(() => expect(screen.UNSAFE_getAllByType(SvgXml)).toHaveLength(2));
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
  });

  it('skips map settings when the list has no icon names', () => {
    const screen = render(categoryList(''));

    expect(useMapSettings).toHaveBeenLastCalledWith({ skip: true });
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
  });

  it('hides category icons and skips icon requests when categoryListShowIcons is false', () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: false, status: 404 } as Response);
    const screen = render(categoryList(category.iconName, 'https://example.com/icons', false));

    expect(screen.getByText('Haltestelle')).toBeTruthy();
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
    expect(screen.UNSAFE_getAllByType(SvgXml)).toHaveLength(1); // The navigation arrow stays visible.
    expect(useMapSettings).toHaveBeenLastCalledWith({ skip: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
