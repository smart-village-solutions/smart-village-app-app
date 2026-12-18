import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { G, Path } from 'react-native-svg';

import { InfoHeader } from '../../src/components/InfoHeader';
import { themePalettes } from '../../src/config/colors';
import { ThemeContext } from '../../src/ThemeContext';

jest.mock('react-native-elements', () => ({ Overlay: () => null }));
jest.mock('../../src/components/Text', () => ({
  HeadlineText: () => null,
  RegularText: () => null
}));
jest.mock('../../src/components/Wrapper', () => ({
  Wrapper: () => null,
  WrapperHorizontal: () => null
}));
jest.mock('../../src/config/icons/Icon', () => ({
  Icon: { NamedIcon: () => null },
  getHitSlops: () => ({})
}));
jest.mock('../../src/config', () => ({
  ...jest.requireActual('../../src/config/icons/IconUrl'),
  Icon: { Close: () => null },
  consts: { a11yLabel: {} },
  normalize: (value: number) => value
}));
jest.mock('../../src/hooks', () => ({
  useStaticContent: () => ({ data: [{ Services: { iconName: 'https://example.com/info.svg' } }] })
}));

const header = (mode: 'light' | 'dark') => (
  <ThemeContext.Provider value={{ mode, isDark: mode === 'dark', colors: themePalettes[mode] }}>
    <InfoHeader
      route={{ key: 'services', name: 'Tiles', params: { title: 'Services' } }}
      style={{}}
    />
  </ThemeContext.Provider>
);

describe('InfoHeader', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('themes the implicit letter fill while keeping the circle unfilled', async () => {
    const fetchIcon = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      text: async () =>
        '<svg viewBox="0 0 24 24"><style>.ring{fill:none;stroke:#000000}.letter{stroke:#000000}</style>' +
        '<path class="ring" d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0"/>' +
        '<g><path class="letter" d="M11 10h2v8h-2z"/></g></svg>'
    } as Response);
    const tree = render(header('light'));
    await waitFor(() => expect(tree.UNSAFE_getAllByType(Path)).toHaveLength(2));

    for (const mode of ['light', 'dark', 'light'] as const) {
      tree.rerender(header(mode));
      const [ring, letter] = tree.UNSAFE_getAllByType(Path);
      expect(ring.props.style.fill).toBe('none');
      expect(ring.props.style.stroke).toBe(themePalettes[mode].darkText);
      expect(letter.props.style.stroke).toBe(themePalettes[mode].darkText);
      expect(tree.UNSAFE_getAllByType(G)[0].props.fill).toBe(themePalettes[mode].darkText);
    }
    expect(fetchIcon).toHaveBeenCalledTimes(1);
  });

  it('respects an explicit root fill on a custom outline icon', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => '<svg fill="none"><path stroke="#000" d="M1 1h6v6z"/></svg>'
    } as Response);
    const tree = render(header('dark'));
    await waitFor(() => expect(tree.UNSAFE_getByType(G).props.fill).toBe('none'));
  });
});
