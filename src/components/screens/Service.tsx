import { useNavigation, useRoute } from 'expo-router/react-navigation';
import { StackNavigationProp } from 'expo-router/js-stack';
import React, { useCallback, useContext, useMemo, useState } from 'react';
import { LayoutChangeEvent, TouchableOpacity, View } from 'react-native';

import { AccessibilityContext } from '../../AccessibilityProvider';
import { consts, normalize, texts } from '../../config';
import { ConfigurationsContext } from '../../ConfigurationsProvider';
import { filterProfileEditorialTiles } from '../../helpers/profileEditorialContentHelper';
import {
  DEFAULT_TILE_GRID_COLUMNS,
  groupServiceTileRows,
  resolveTileGridLayout
} from '../../helpers/serviceTileLayout';
import { umlautSwitcher } from '../../helpers/umlautSwitcher';
import { usePersonalizedTiles } from '../../hooks';
import { OrientationContext } from '../../OrientationProvider';
import { ProfileContext } from '../../ProfileProvider';
import { SettingsContext } from '../../SettingsProvider';
import { ScreenName } from '../../types';
import { DiagonalGradient } from '../DiagonalGradient';
import { LoadingSpinner } from '../LoadingSpinner';
import { RegularText } from '../Text';
import { WrapperWrap } from '../Wrapper';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useVisibleItems } from '../../hooks/useVisibility';
import { useTheme } from '../../hooks/useTheme';

import { DraggableGrid } from './DraggableGrid';
import { ServiceTile, TServiceTile } from './ServiceTile';

const { MATOMO_TRACKING } = consts;
const draggableId = (item: TServiceTile) =>
  umlautSwitcher(item.title) || umlautSwitcher(item.accessibilityLabel);

/* eslint-disable complexity */
export const Service = ({
  data,
  isEditMode = false,
  alignIncompleteRowsLeft = false,
  rowHorizontalPadding = 0,
  tileLayoutColumns,
  staticJsonName,
  hasDiagonalGradientBackground
}: {
  data: any;
  isEditMode?: boolean;
  alignIncompleteRowsLeft?: boolean;
  rowHorizontalPadding?: number;
  tileLayoutColumns?: {
    landscape?: number;
    portrait?: number;
  };
  staticJsonName: string;
  hasDiagonalGradientBackground?: boolean;
}) => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { globalSettings } = useContext(SettingsContext);
  const { orientation } = useContext(OrientationContext);
  const { currentUserData } = useContext(ProfileContext);
  const roles = currentUserData?.roles || undefined;
  const route = useRoute();
  const { textScaleMultiplier = 1 } = useContext(AccessibilityContext);
  const { settings = {} } = globalSettings;
  const { personalizedTiles: isPersonalizable = false, tileSizeFactor = 1 } = settings;
  const { appDesignSystem } = useContext(ConfigurationsContext);
  const { serviceTiles = {} } = appDesignSystem;
  const [measurement, setMeasurement] = useState<{ orientation: string; width: number }>();
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width } = event.nativeEvent.layout;
      setMeasurement((previous) =>
        previous?.orientation === orientation && previous.width === width
          ? previous
          : { orientation, width }
      );
    },
    [orientation]
  );
  const gridWidth =
    measurement && measurement.orientation === orientation
      ? Math.max(0, measurement.width - 2 * rowHorizontalPadding)
      : 0;
  const gridGap = normalize(5);
  const navigation = useNavigation<StackNavigationProp<any>>();
  const { isLoading, tiles, onDragEnd, onToggleVisibility } = usePersonalizedTiles(
    isPersonalizable,
    data,
    isEditMode,
    staticJsonName
  );
  const tileGridLayout = useMemo(
    () => resolveTileGridLayout(orientation as 'portrait' | 'landscape', textScaleMultiplier),
    [orientation, textScaleMultiplier]
  );
  const defaultColumnsByOrientation =
    orientation === 'portrait'
      ? DEFAULT_TILE_GRID_COLUMNS.portrait
      : DEFAULT_TILE_GRID_COLUMNS.landscape;
  const itemsPerRow =
    typeof tileGridLayout.columns === 'number' && tileGridLayout.columns > 0
      ? tileGridLayout.columns
      : defaultColumnsByOrientation;

  const onPress = useCallback(
    () =>
      isEditMode
        ? navigation.goBack()
        : navigation.push(ScreenName.TilesScreen, {
            matomoString: MATOMO_TRACKING.SCREEN_VIEW.SERVICE,
            staticJsonName,
            titleFallback: texts.homeTitles.service,
            isEditMode: true,
            hasDiagonalGradientBackground
          }),
    [isEditMode, hasDiagonalGradientBackground, navigation, staticJsonName]
  );
  const configureTile = useCallback(
    (item: TServiceTile) =>
      tileLayoutColumns
        ? {
            ...item,
            numberOfTiles: {
              landscape: tileLayoutColumns.landscape ?? item.numberOfTiles?.landscape,
              portrait: tileLayoutColumns.portrait ?? item.numberOfTiles?.portrait
            }
          }
        : item,
    [tileLayoutColumns]
  );
  const renderItem = useCallback(
    (item: TServiceTile, index: number) => (
      <ServiceTile
        draggableId={draggableId(item)}
        draggableKey={`item${item.title || item.accessibilityLabel}-index${index}`}
        hasDiagonalGradientBackground={hasDiagonalGradientBackground}
        isEditMode={isEditMode}
        item={item}
        key={`item${item.title || item.accessibilityLabel}-index${index}`}
        onToggleVisibility={onToggleVisibility}
        serviceTiles={serviceTiles}
        staticJsonName={staticJsonName}
        gridWidth={isEditMode ? undefined : gridWidth}
        gridGap={isEditMode ? undefined : gridGap}
        layoutColumns={itemsPerRow}
        tileSizeFactor={tileSizeFactor}
      />
    ),
    [
      isEditMode,
      hasDiagonalGradientBackground,
      onToggleVisibility,
      serviceTiles,
      itemsPerRow,
      tileSizeFactor,
      staticJsonName,
      gridWidth,
      gridGap
    ]
  );
  const toggler = isPersonalizable && (
    <View style={styles.toggler}>
      <TouchableOpacity
        accessibilityLabel={
          isEditMode
            ? texts.accessibilityLabels.actions.finishEditing
            : texts.accessibilityLabels.actions.edit
        }
        onPress={onPress}
      >
        <RegularText lightest={hasDiagonalGradientBackground} center small underline>
          {isEditMode ? texts.serviceTiles.done : texts.serviceTiles.edit}
        </RegularText>
      </TouchableOpacity>
    </View>
  );

  const eligibleTiles = useMemo(() => {
    if (isEditMode) {
      return tiles;
    }

    if (route.name === ScreenName.Profile) {
      return filterProfileEditorialTiles(tiles, roles);
    }

    return tiles;
  }, [tiles, route.name, isEditMode, roles]);

  const visibleTiles = useVisibleItems(eligibleTiles);

  if (isLoading && isEditMode) return <LoadingSpinner loading />;

  if (!isEditMode && !gridWidth) {
    return <View key={orientation} onLayout={onLayout} />;
  }

  const rows = groupServiceTileRows(
    (visibleTiles ?? []).map(configureTile),
    orientation as 'portrait' | 'landscape',
    itemsPerRow,
    serviceTiles.tileStyle
  );

  return isEditMode ? (
    <DiagonalGradient
      colors={!hasDiagonalGradientBackground ? [colors.surface, colors.surface] : undefined}
      style={styles.diagonalGradient}
    >
      {/* Rebuild positions only when membership changes. Dragging already updates the grid. */}
      <DraggableGrid
        key={JSON.stringify(
          (visibleTiles ?? []).map(draggableId).sort((a, b) => a.localeCompare(b))
        )}
        columns={itemsPerRow}
        onDragEnd={onDragEnd}
      >
        {(visibleTiles ?? []).map((item, index) => renderItem(configureTile(item), index))}
      </DraggableGrid>
      {toggler}
    </DiagonalGradient>
  ) : (
    <View key={orientation} onLayout={onLayout}>
      {rows.map((row) => {
        const isLastRow = rows[rows.length - 1] === row;
        const isIncompleteRow = row.fill < 1 - 1e-6;
        // Remount rows when the grid changes so native percentage sizes are recalculated.
        const rowKey = JSON.stringify([
          orientation,
          itemsPerRow,
          row.fill,
          ...row.tiles.map((tile) => tile.title || tile.accessibilityLabel)
        ]);
        const isLastAndIncompleteRow = isLastRow && isIncompleteRow;
        const shouldCenterIncompleteRow = isLastAndIncompleteRow && !alignIncompleteRowsLeft;
        return (
          <WrapperWrap
            key={rowKey}
            center={shouldCenterIncompleteRow}
            spaceBetween={!isLastAndIncompleteRow}
            // Rows are already grouped above; native wrapping would split them a second time.
            style={{
              ...styles.gridRow,
              columnGap: gridGap,
              paddingHorizontal: rowHorizontalPadding
            }}
          >
            {row.tiles.map((item, index) => renderItem(item, index))}
          </WrapperWrap>
        );
      })}
      {!!visibleTiles?.length && toggler}
    </View>
  );
};
/* eslint-enable complexity */

const createStyles = () => ({
  gridRow: {
    flexWrap: 'nowrap'
  },

  diagonalGradient: {
    flex: 1
  },

  toggler: {
    paddingVertical: normalize(14)
  }
});
