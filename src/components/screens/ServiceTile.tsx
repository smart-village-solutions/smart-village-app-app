import { useNavigation, useRoute } from 'expo-router/react-navigation';
import { StackNavigationProp } from 'expo-router/js-stack';
import React, { ComponentProps, useCallback, useContext, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';

import { AccessibilityContext } from '../../AccessibilityProvider';
import { consts, Icon, IconSet, IconUrl, normalize } from '../../config';
import {
  DEFAULT_TILE_GRID_COLUMNS,
  resolveServiceTileIconSize,
  resolveServiceTileStyle,
  resolveThemeOverrides
} from '../../helpers';
import { hasServiceTileBoxStyle, resolveServiceTileColumns } from '../../helpers/serviceTileLayout';
import { IconLibrary } from '../../IconProvider';
import { OrientationContext } from '../../OrientationProvider';
import { Image } from '../Image';
import { Badge } from '../profile';
import { ServiceBox } from '../ServiceBox';
import { BoldText } from '../Text';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useTheme } from '../../hooks/useTheme';

export type TServiceTile = {
  accessibilityLabel: string;
  dark?: { tile?: string };
  icon: string;
  iconName?: ComponentProps<typeof IconSet>['name'];
  iconSet?: IconLibrary;
  image: string;
  isVisible?: boolean;
  numberOfTiles?: {
    landscape?: number;
    portrait?: number;
  };
  params?: any;
  query?: string;
  routeName: string;
  style?: {
    fontStyle?: any;
    iconStyle?: any;
    numberOfLines?: number;
    tileStyle?: any;
  };
  svg?: string;
  tile?: string;
  tileSizeFactor?: number;
  title: string;
};

const omitTileDimensionOverrides = (style: { [key: string]: any } = {}) => {
  const sanitizedStyle = { ...style };

  delete sanitizedStyle.width;
  delete sanitizedStyle.height;
  delete sanitizedStyle.minWidth;
  delete sanitizedStyle.minHeight;
  delete sanitizedStyle.maxWidth;
  delete sanitizedStyle.maxHeight;

  return sanitizedStyle;
};

/* eslint-disable complexity */
export const ServiceTile = ({
  draggableId,
  hasDiagonalGradientBackground = false,
  isEditMode = false,
  item,
  layoutColumns = 3,
  onToggleVisibility,
  serviceTiles,
  staticJsonName,
  gridWidth,
  gridGap,
  tileSizeFactor = 1
}: {
  draggableId: string;
  hasDiagonalGradientBackground?: boolean;
  isEditMode?: boolean;
  item: TServiceTile;
  layoutColumns?: number;
  onToggleVisibility: (
    toggleableId: string,
    isVisible: boolean,
    setIsVisible: (isVisible: boolean) => void
  ) => void;
  serviceTiles?: any;
  staticJsonName?: string;
  gridWidth?: number;
  gridGap?: number;
  tileSizeFactor?: number;
}) => {
  const { colors, mode } = useTheme();
  const tileUri = item.dark?.tile
    ? resolveThemeOverrides({ tile: item.tile, dark: item.dark }, mode).tile
    : item.tile;

  const styles = useThemeStyles(createStyles);
  const navigation = useNavigation<StackNavigationProp<any>>();
  const route = useRoute();
  const { textScaleMultiplier = 1 } = useContext(AccessibilityContext);
  const { orientation } = useContext(OrientationContext);
  const columns = resolveServiceTileColumns(
    item.numberOfTiles,
    orientation as 'portrait' | 'landscape',
    layoutColumns
  );
  const defaultColumns =
    orientation === 'landscape'
      ? DEFAULT_TILE_GRID_COLUMNS.landscape
      : DEFAULT_TILE_GRID_COLUMNS.portrait;
  const [contentWidth, setContentWidth] = useState(0);
  const [isVisible, setIsVisible] = useState(item.isVisible ?? true);
  const onPress = useCallback(
    () =>
      isEditMode
        ? onToggleVisibility(draggableId, isVisible, setIsVisible)
        : navigation.push(item.routeName, {
            ...(item.params ?? {}),
            navigationSourceStaticJsonName: staticJsonName,
            navigationSourceRouteName: route.name
          }),
    [
      isEditMode,
      onToggleVisibility,
      draggableId,
      isVisible,
      item,
      navigation,
      route.name,
      staticJsonName
    ]
  );
  const ToggleVisibilityIcon = isVisible ? Icon.Visible : Icon.Unvisible;
  const { fontStyle = {}, iconStyle = {}, numberOfLines, tileStyle = {} } = serviceTiles;
  const { style: itemStyle } = item;
  const {
    fontStyle: itemFontStyle = {},
    iconStyle: itemIconStyle = {},
    numberOfLines: itemNumberOfLines,
    tileStyle: itemTileStyle = {}
  } = itemStyle || {};

  const normalizedFontStyle = resolveServiceTileStyle({
    fallbackStyle: fontStyle,
    itemStyle: itemFontStyle
  });
  const normalizedIconStyle = resolveServiceTileStyle({
    fallbackStyle: iconStyle,
    itemStyle: itemIconStyle
  });
  const { aspectRatio: imageAspectRatio, ...normalizedTileStyle } = omitTileDimensionOverrides(
    resolveServiceTileStyle({
      fallbackStyle: tileStyle,
      itemStyle: itemTileStyle
    })
  );
  const hasTileStyle = hasServiceTileBoxStyle(itemTileStyle) || hasServiceTileBoxStyle(tileStyle);
  const hasTileArtwork = !!item.tile && !item.icon && !item.iconName && !item.svg;
  const fitTitle = hasTileArtwork && !!item.title && !isEditMode;
  const imageOnly = hasTileArtwork && !item.title && !item.query;
  const aspectRatio =
    imageOnly &&
    !isEditMode &&
    typeof imageAspectRatio === 'number' &&
    Number.isFinite(imageAspectRatio) &&
    imageAspectRatio > 0
      ? imageAspectRatio
      : 1;
  const waitingForWidth = !!item.tile && contentWidth <= 0;
  const inset = hasTileStyle ? 2 * normalize(1) : normalize(14) / 2;
  const imageSize = Math.max(0, Math.min(contentWidth, (contentWidth - inset) * tileSizeFactor));
  const bigTileContentStyle = !!item.tile && [styles.bigTileContent, { width: imageSize }];
  const serviceIconColor = normalizedIconStyle.color
    ? normalizedIconStyle.color
    : hasDiagonalGradientBackground
    ? colors.lightestText
    : colors.primary;
  const serviceIconSize = resolveServiceTileIconSize({
    columns,
    defaultColumns,
    fallbackSize: normalize(30),
    size: normalizedIconStyle.size,
    textScaleMultiplier
  });
  const serviceIconFallback = (
    <Icon.NamedIcon color={serviceIconColor} hasNoHitSlop name="photo-off" size={serviceIconSize} />
  );

  return (
    <ServiceBox
      fitContent={fitTitle}
      bigTile={!!item.tile}
      columns={columns}
      gridWidth={gridWidth}
      gridGap={gridGap}
      hasTileStyle={hasTileStyle}
      orientation={orientation}
      style={[
        normalizedTileStyle,
        !fitTitle && { aspectRatio },
        isEditMode && styles.editableTile,
        waitingForWidth && styles.unmeasured
      ]}
      accessibilityElementsHidden={waitingForWidth}
      importantForAccessibility={waitingForWidth ? 'no-hide-descendants' : 'auto'}
    >
      <TouchableOpacity
        style={!fitTitle && (hasTileStyle || aspectRatio !== 1) && styles.button}
        onLayout={
          item.tile ? ({ nativeEvent: { layout } }) => setContentWidth(layout.width) : undefined
        }
        disabled={waitingForWidth}
        onPress={onPress}
        accessibilityLabel={
          item.accessibilityLabel
            ? `(${item.accessibilityLabel}) ${consts.a11yLabel.button}`
            : undefined
        }
      >
        {isEditMode && (
          <ToggleVisibilityIcon
            color={colors.placeholder}
            size={normalize(20)}
            style={[styles.toggleVisibilityIcon, !!item.tile && styles.toggleVisibilityIconBigTile]}
          />
        )}
        <View style={[!isVisible && styles.invisible]}>
          {item.iconName ? (
            <Icon.NamedIcon
              color={serviceIconColor}
              fillColor={normalizedIconStyle.fillColor}
              iconSet={item.iconSet}
              name={item.iconName}
              size={serviceIconSize}
              strokeColor={normalizedIconStyle.strokeColor}
              strokeWidth={normalizedIconStyle.strokeWidth}
              style={[styles.serviceIcon, normalizedIconStyle]}
            />
          ) : item.svg ? (
            <IconUrl
              color={serviceIconColor}
              fallback={serviceIconFallback}
              fillColor={normalizedIconStyle.fillColor}
              iconName={item.svg}
              size={serviceIconSize}
              strokeColor={normalizedIconStyle.strokeColor}
              strokeWidth={normalizedIconStyle.strokeWidth}
              style={[styles.serviceIcon, normalizedIconStyle]}
            />
          ) : item.icon || item.tile ? (
            <Image
              FallbackContent={serviceIconFallback}
              source={{ uri: item.icon || tileUri }}
              style={[
                styles.serviceImage,
                !!item.icon && {
                  height: serviceIconSize
                },
                bigTileContentStyle,
                !!item.tile && { height: imageSize / aspectRatio },
                fitTitle && styles.artworkWithTitle
              ]}
              PlaceholderContent={null}
              resizeMode="contain"
            />
          ) : (
            <View style={[styles.serviceIcon, normalizedIconStyle]}>{serviceIconFallback}</View>
          )}

          {!!item?.query && <Badge />}

          {!!item.title && (
            <BoldText
              small
              lightest={hasDiagonalGradientBackground}
              primary={!hasDiagonalGradientBackground}
              center
              accessibilityLabel={`(${item.title}) ${consts.a11yLabel.button}`}
              numberOfLines={itemNumberOfLines || numberOfLines}
              style={[normalizedFontStyle, bigTileContentStyle, fitTitle && styles.artworkTitle]}
            >
              {item.title}
            </BoldText>
          )}
        </View>
      </TouchableOpacity>
    </ServiceBox>
  );
};
/* eslint-enable complexity */

const createStyles = (colors) => ({
  button: {
    alignItems: 'center',
    height: '100%',
    justifyContent: 'center',
    width: '100%'
  },

  editableTile: {
    flex: 1,
    marginBottom: 0,
    width: '100%'
  },

  bigTileContent: {
    marginBottom: 0
  },

  artworkWithTitle: {
    marginBottom: normalize(7)
  },

  artworkTitle: {
    alignSelf: 'center'
  },

  serviceIcon: {
    alignSelf: 'center',
    paddingVertical: normalize(7.5)
  },

  serviceImage: {
    alignSelf: 'center',
    marginBottom: normalize(7),
    width: '100%'
  },

  toggleVisibilityIcon: {
    backgroundColor: colors.surface,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 1
  },

  toggleVisibilityIconBigTile: {
    top: normalize(2)
  },

  unmeasured: {
    opacity: 0
  },

  invisible: {
    opacity: 0.2
  }
});
