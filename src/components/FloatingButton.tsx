import _filter from 'lodash/filter';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Platform, TouchableOpacity, View, processColor } from 'react-native';

import { Icon, normalize } from '../config';
import { normalizeStyleValues } from '../helpers/normalizeStyleValues';
import { getContrastRatio } from '../helpers/themeHelper';
import { useAccessibilityPreferences, useHomeRefresh, useStaticContent } from '../hooks';
import { navigationRef, type RootNavigationParamList } from '../navigation/navigationRef';
import { useReadAloudAvailability } from '../ReadAloudAvailabilityProvider';
import { SettingsContext } from '../SettingsProvider';
import { ScreenName, type ThemeColorPalette } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

import { FloatingReadAloudPlayer } from './FloatingReadAloudPlayer';
import { Image } from './Image';

type TButton = {
  icon?: string;
  iconName?: string;
  params?: RootNavigationParamList[ScreenName];
  accessibilityLabel?: string;
  routeName: ScreenName;
  style?: {
    backgroundColor?: string;
    borderColor?: string;
    borderWidth?: number;
    iconSize?: number;
  };
  visibleScreens?: string[];
};

const getButtonColor = (color: string | undefined, fallback: string) =>
  typeof color === 'string' && processColor(color) != null ? color : fallback;

const getButtonIconColor = (background: ReturnType<typeof processColor>, fallback: string) => {
  // processColor returns ARGB. Translucent colors depend on the underlying screen.
  if (typeof background !== 'number' || background >>> 24 !== 0xff) return fallback;

  const backgroundHex = `#${(background & 0xffffff).toString(16).padStart(6, '0')}`;
  const black = '#000000';
  const white = '#FFFFFF';
  const blackContrast = getContrastRatio(black, backgroundHex) ?? 0;
  const whiteContrast = getContrastRatio(white, backgroundHex) ?? 0;

  return blackContrast >= whiteContrast ? black : white;
};

const getButtonAppearance = (
  style: TButton['style'],
  { primary, lightestText }: Pick<ThemeColorPalette, 'primary' | 'lightestText'>
) => {
  const { backgroundColor, borderColor, borderWidth = 0, iconSize } = style ?? {};
  const processedBackground =
    typeof backgroundColor === 'string' ? processColor(backgroundColor) : undefined;
  const dimensions = normalizeStyleValues({
    borderWidth: Number.isFinite(borderWidth) && borderWidth >= 0 ? borderWidth : 0,
    iconSize:
      typeof iconSize === 'number' && Number.isFinite(iconSize) && iconSize > 0
        ? iconSize
        : undefined
  });

  return {
    buttonStyle: style && {
      backgroundColor: processedBackground == null ? primary : backgroundColor,
      borderColor: getButtonColor(borderColor, primary),
      borderWidth: dimensions.borderWidth
    },
    configuredIconSize: dimensions.iconSize,
    iconColor: getButtonIconColor(processedBackground, lightestText)
  };
};

// eslint-disable-next-line complexity
export const FloatingButton = ({
  bottomOffset = 0,
  publicJsonFile
}: {
  bottomOffset?: number;
  publicJsonFile: string;
}) => {
  const { colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { globalSettings } = useContext(SettingsContext);
  const { navigation: navigationType } = globalSettings;
  const { features } = useAccessibilityPreferences();
  const { getRouteItems, isRouteAvailable } = useReadAloudAvailability();

  // FloatingButton is rendered next to the navigator, so navigator-bound hooks
  // cannot be used here. Subscribe through the root ref to track the focused route.
  const [activeRoute, setActiveRoute] = useState(() =>
    navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined
  );

  useEffect(() => {
    const updateActiveRoute = () =>
      setActiveRoute(navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined);

    updateActiveRoute();
    return navigationRef.addListener('state', updateActiveRoute);
  }, []);

  const activeRouteName = activeRoute?.name ?? '';
  const activeRouteKey = activeRoute?.key;
  const readAloudItems = getRouteItems(activeRouteKey);
  const showReadAloudPlayer = features.readAloud && isRouteAvailable(activeRouteKey);
  const positionStyle = useMemo(
    () => ({ bottom: navigationType === 'drawer' ? '5%' : normalize(16) + bottomOffset }),
    [bottomOffset, navigationType]
  );

  const { data, loading, refetch } = useStaticContent<TButton[]>({
    refreshTimeKey: `publicJsonFile-${publicJsonFile}`,
    name: publicJsonFile,
    type: 'json'
  });

  useHomeRefresh(refetch);

  // Filter items whose `visibleScreens` list includes the current screen.
  // Items without a `visibleScreens` array are shown on every screen.
  const visibleItems = loading
    ? []
    : _filter(
        data || [],
        ({ visibleScreens }) => !visibleScreens?.length || visibleScreens.includes(activeRouteName)
      );

  if (!showReadAloudPlayer && !visibleItems.length) return null;

  return (
    <View pointerEvents="box-none" style={[styles.container, positionStyle]}>
      {showReadAloudPlayer && (
        <View pointerEvents="box-none" style={styles.readAloudRow}>
          <FloatingReadAloudPlayer items={readAloudItems} key={activeRouteKey} />
        </View>
      )}

      {!!visibleItems.length && (
        <View pointerEvents="box-none" style={styles.additionalButtons}>
          {visibleItems.map((item, index) => {
            const { buttonStyle, configuredIconSize, iconColor } = getButtonAppearance(
              item.style,
              colors
            );
            const imageStyle =
              configuredIconSize === undefined
                ? styles.icon
                : { width: configuredIconSize, height: configuredIconSize };

            return (
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityLabel={item.accessibilityLabel}
                accessibilityRole="button"
                key={`${item.accessibilityLabel}-${index}`}
                onPress={() => {
                  if (!navigationRef.isReady()) {
                    return;
                  }

                  navigationRef.navigate(item.routeName, item.params);
                }}
                style={[styles.button, styles.buttonEnabled, buttonStyle]}
              >
                {item.icon ? (
                  <Image
                    source={{ uri: item.icon }}
                    style={imageStyle}
                    resizeMode={configuredIconSize === undefined ? 'cover' : 'contain'}
                  />
                ) : item.iconName ? (
                  <Icon.NamedIcon
                    name={item.iconName}
                    color={iconColor}
                    size={configuredIconSize ?? normalize(24)}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const BUTTON_SIZE = normalize(56);

const createStyles = (colors) => ({
  button: {
    alignItems: 'center',
    borderRadius: BUTTON_SIZE / 2,
    height: BUTTON_SIZE,
    justifyContent: 'center',
    marginTop: normalize(8),
    width: BUTTON_SIZE,
    ...Platform.select({
      ios: {
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 4
      },
      android: {
        elevation: 6
      }
    })
  },

  additionalButtons: {
    alignItems: 'flex-end',
    alignSelf: 'flex-end'
  },

  buttonEnabled: {
    backgroundColor: colors.primary
  },

  container: {
    left: normalize(16),
    position: 'absolute',
    right: normalize(16)
  },

  icon: {
    height: normalize(24),
    width: normalize(24)
  },

  readAloudRow: {
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'center',
    zIndex: 1
  }
});
