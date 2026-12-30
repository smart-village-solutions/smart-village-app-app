import { useFocusEffect } from 'expo-router/react-navigation';
import { useCallback, useEffect, useState } from 'react';

import type { Positions } from '../components/screens/DraggableItem';
import type { TServiceTile } from '../components/screens/ServiceTile';
import { umlautSwitcher } from '../helpers/umlautSwitcher';
import { addToStore, readFromStore } from '../helpers/storageHelper';

const PERSONALIZED_TILES_SETTINGS = 'PERSONALIZED_TILES_SETTINGS';

type PersonalizedTilesSettings = {
  sorter?: Positions;
  toggles?: Positions;
};

const getTileId = (item: TServiceTile) =>
  umlautSwitcher(item.title) || umlautSwitcher(item.accessibilityLabel);

export const applyPersonalizedTilesSettings = ({
  data,
  isEditMode = false,
  settings
}: {
  data: TServiceTile[];
  isEditMode?: boolean;
  settings?: PersonalizedTilesSettings;
}) => {
  const toggles = settings?.toggles;
  const sorter = settings?.sorter;
  const orderMap = new Map<string, number>();

  data.forEach((item, index) => {
    const id = getTileId(item);

    if (id) {
      orderMap.set(id, index);
    }
  });

  let personalizedTiles = [...data];

  if (sorter) {
    personalizedTiles = personalizedTiles.sort((a: TServiceTile, b: TServiceTile) => {
      const idA = getTileId(a);
      const idB = getTileId(b);

      const sortA = idA && typeof sorter[idA] === 'number' ? sorter[idA] : orderMap.get(idA) ?? 0;
      const sortB = idB && typeof sorter[idB] === 'number' ? sorter[idB] : orderMap.get(idB) ?? 0;

      return sortA - sortB;
    });
  }

  if (!toggles) {
    return personalizedTiles;
  }

  const isVisible = (item: TServiceTile) => {
    const id = getTileId(item);
    const toggleValue = id ? toggles[id] : undefined;

    return typeof toggleValue === 'number' ? toggleValue !== 0 : true;
  };

  if (isEditMode) {
    return personalizedTiles.map((item: TServiceTile) => ({
      ...item,
      isVisible: isVisible(item)
    }));
  }

  return personalizedTiles.filter((item) => isVisible(item));
};

// Drag positions refer only to visible tiles. Leave hidden tiles in their original slots.
const fullTileOrder = (tiles: TServiceTile[], positions: Positions): Positions => {
  const ids = tiles.map(getTileId);
  const slots = ids.flatMap((id, index) => (Number.isInteger(positions[id]) ? [index] : []));
  return Object.fromEntries(ids.map((id, index) => [id, slots[positions[id]] ?? index]));
};

// All grids share one storage key. A toggle and a drag must not overwrite each other.
let pendingWrite = Promise.resolve();

const saveTileSettings = (
  name: string,
  field: keyof PersonalizedTilesSettings,
  patch: Positions
) => {
  pendingWrite = pendingWrite
    .then(async () => {
      const stored = await readFromStore(PERSONALIZED_TILES_SETTINGS);
      const settings = stored?.[name];
      await addToStore(PERSONALIZED_TILES_SETTINGS, {
        ...stored,
        [name]: { ...settings, [field]: { ...settings?.[field], ...patch } }
      });
    })
    .catch(() => {
      console.warn('Could not save personalized tile settings.');
    });
  return pendingWrite;
};

export const usePersonalizedTiles = (
  isPersonalizable = false,
  data: TServiceTile[],
  isEditMode = false,
  staticJsonName: string
) => {
  const [isLoading, setIsLoading] = useState(isPersonalizable);
  const [tiles, setTiles] = useState<TServiceTile[]>(isPersonalizable ? [] : data);

  const getPersonalizedTiles = useCallback(async () => {
    setIsLoading(true);
    await pendingWrite;
    const storedPersonalizedTilesSettings = await readFromStore(PERSONALIZED_TILES_SETTINGS);
    const personalizedTiles = applyPersonalizedTilesSettings({
      data,
      isEditMode,
      settings: storedPersonalizedTilesSettings?.[staticJsonName]
    });

    setTiles(personalizedTiles);
    setIsLoading(false);
  }, [staticJsonName, data, isEditMode]);

  const onToggleVisibility = useCallback(
    (toggleableId: string, oldVisibility: boolean, setIsVisible: (isVisible: boolean) => void) => {
      const isVisible = !oldVisibility;
      setIsVisible(isVisible);
      setTiles((current) =>
        current.map((tile) => (getTileId(tile) === toggleableId ? { ...tile, isVisible } : tile))
      );
      return saveTileSettings(staticJsonName, 'toggles', { [toggleableId]: Number(isVisible) });
    },
    [staticJsonName]
  );

  const onDragEnd = useCallback(
    (positions: Positions) => {
      const sorter = fullTileOrder(tiles, positions);
      setTiles((current) =>
        applyPersonalizedTilesSettings({ data: current, isEditMode: true, settings: { sorter } })
      );
      return saveTileSettings(staticJsonName, 'sorter', sorter);
    },
    [staticJsonName, tiles]
  );

  const refreshTiles = useCallback(() => getPersonalizedTiles(), [getPersonalizedTiles]);

  useFocusEffect(
    useCallback(() => {
      isPersonalizable && !isEditMode && refreshTiles();
    }, [isPersonalizable, isEditMode, refreshTiles])
  );

  useEffect(() => {
    isPersonalizable && getPersonalizedTiles();
  }, [isPersonalizable, getPersonalizedTiles]);

  return { isLoading, tiles, onDragEnd, onToggleVisibility };
};
