import { act, renderHook, waitFor } from '@testing-library/react-native';

import { addToStore, readFromStore, removeFromStore } from '../../src/helpers/storageHelper';
import {
  applyPersonalizedTilesSettings,
  usePersonalizedTiles
} from '../../src/hooks/personalizedTiles';
import { useVisibleItems } from '../../src/hooks/useVisibility';

jest.mock('expo-router/react-navigation', () => ({ useFocusEffect: jest.fn() }));

const createTile = (title: string, routeName = 'RouteName') => ({
  accessibilityLabel: title,
  icon: '',
  image: '',
  routeName,
  title
});

describe('applyPersonalizedTilesSettings', () => {
  it('returns empty array for empty input', () => {
    expect(applyPersonalizedTilesSettings({ data: [] })).toEqual([]);
  });

  it('sorts tiles according to stored sorter mapping', () => {
    const tiles = [createTile('A'), createTile('B'), createTile('C')];
    const result = applyPersonalizedTilesSettings({
      data: tiles,
      settings: {
        sorter: {
          A: 2,
          B: 0,
          C: 1
        }
      }
    });

    expect(result.map((item) => item.title)).toEqual(['B', 'C', 'A']);
    expect(tiles.map((item) => item.title)).toEqual(['A', 'B', 'C']);
  });

  it('filters hidden tiles when not in edit mode', () => {
    const result = applyPersonalizedTilesSettings({
      data: [createTile('A'), createTile('B')],
      isEditMode: false,
      settings: {
        toggles: {
          A: 0,
          B: 1
        }
      }
    });

    expect(result.map((item) => item.title)).toEqual(['B']);
  });

  it('keeps all tiles and marks visibility when in edit mode', () => {
    const result = applyPersonalizedTilesSettings({
      data: [createTile('A'), createTile('B')],
      isEditMode: true,
      settings: {
        toggles: {
          A: 0,
          B: 1
        }
      }
    });

    expect(result).toHaveLength(2);
    expect(result[0].title).toBe('A');
    expect(result[0].isVisible).toBe(false);
    expect(result[1].title).toBe('B');
    expect(result[1].isVisible).toBe(true);
  });

  it('treats missing toggle entries as visible', () => {
    const result = applyPersonalizedTilesSettings({
      data: [createTile('A'), createTile('B')],
      settings: {
        toggles: {
          A: 0
        }
      }
    });

    expect(result.map((item) => item.title)).toEqual(['B']);
  });

  it('supports umlaut ids used by draggable/sorter keys', () => {
    const result = applyPersonalizedTilesSettings({
      data: [createTile('Müll'), createTile('Zebra')],
      settings: {
        sorter: {
          Muell: 1,
          Zebra: 0
        },
        toggles: {
          Muell: 1,
          Zebra: 1
        }
      }
    });

    expect(result.map((item) => item.title)).toEqual(['Zebra', 'Müll']);
  });
});

describe('personalized tile editing', () => {
  const key = 'PERSONALIZED_TILES_SETTINGS';

  afterEach(async () => {
    jest.useRealTimers();
    await removeFromStore(key);
  });

  it('retains edits through a scheduled appearance, another drag and a disappearance', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 25, 10, 29, 59));
    const data = [
      createTile('Rathaus'),
      { ...createTile('Markt'), visibility: { timeStart: '10:30', timeEnd: '10:31' } },
      createTile('Müll')
    ];
    const editor = renderHook(() => {
      const state = usePersonalizedTiles(true, data, true, 'service');
      return { ...state, visible: useVisibleItems(state.tiles) };
    });
    const visible = () => editor.result.current.visible?.map((tile) => tile.title);
    await waitFor(() => expect(editor.result.current.isLoading).toBe(false));
    expect(visible()).toEqual(['Rathaus', 'Müll']);

    await act(async () => {
      editor.result.current.onToggleVisibility('Muell', true, jest.fn());
      await editor.result.current.onDragEnd({ Muell: 0, Rathaus: 1 });
    });
    act(() => jest.advanceTimersByTime(1000));
    expect(visible()).toEqual(['Müll', 'Markt', 'Rathaus']);
    expect(editor.result.current.visible?.[0].isVisible).toBe(false);

    await act(async () => {
      await editor.result.current.onDragEnd({ Markt: 0, Muell: 1, Rathaus: 2 });
    });
    act(() => jest.advanceTimersByTime(60000));
    expect(visible()).toEqual(['Müll', 'Rathaus']);
    expect(editor.result.current.visible?.[0].isVisible).toBe(false);
    editor.unmount();
    const stored = await readFromStore(key);
    expect(stored.service).toEqual({
      sorter: { Markt: 0, Muell: 1, Rathaus: 2 },
      toggles: { Muell: 0 }
    });
  });

  it('merges quick edits with the saved settings and preserves other grids', async () => {
    const data = [createTile('A'), createTile('B')];
    const other = { sorter: { X: 0 } };
    await addToStore(key, { other, service: { toggles: { B: 0 } } });
    const editor = renderHook(() => usePersonalizedTiles(true, data, true, 'service'));
    await waitFor(() => expect(editor.result.current.isLoading).toBe(false));
    await act(async () => {
      editor.result.current.onToggleVisibility('A', true, jest.fn());
      await editor.result.current.onDragEnd({ B: 0, A: 1 });
    });
    expect(await readFromStore(key)).toEqual({
      other,
      service: { sorter: { B: 0, A: 1 }, toggles: { A: 0, B: 0 } }
    });
    editor.unmount();
  });
});
