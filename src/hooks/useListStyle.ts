import { createContext, useContext, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { AccessibilityContext } from '../AccessibilityProvider';
import { ListStyleEnvironment, resolveListStyle } from '../helpers/listStyle';

import { useTheme } from './useTheme';

export const ListStylesContext = createContext<unknown>(undefined);

type Row = { picture?: { url?: string } };

const createSelector = (
  config: unknown,
  listType: string,
  query: string,
  horizontal: boolean,
  env: ListStyleEnvironment
) => {
  if (!config) return () => undefined;
  const base = resolveListStyle(config, listType, query, false, env);
  const noImage = horizontal ? base : resolveListStyle(config, listType, query, true, env);

  return (item?: Row) => (item?.picture?.url ? base : noImage);
};

// Resolve once per mounted list, not on each recycled row.
export const useListStyle = (listType: string, query: string, horizontal = false) => {
  const config = useContext(ListStylesContext);
  const { colors, isDark } = useTheme();
  const { isGrayscaleEnabled, isHighContrastEnabled, isBoldTextEnabled } =
    useContext(AccessibilityContext);
  const { width, height } = useWindowDimensions();

  return useMemo(
    () =>
      createSelector(width && height ? config : undefined, listType, query, horizontal, {
        colors,
        dark: isDark,
        grayscale: isGrayscaleEnabled,
        highContrast: isHighContrastEnabled,
        bold: isBoldTextEnabled
      }),
    [
      config,
      listType,
      query,
      horizontal,
      colors,
      isDark,
      isGrayscaleEnabled,
      isHighContrastEnabled,
      isBoldTextEnabled,
      width,
      height
    ]
  );
};
